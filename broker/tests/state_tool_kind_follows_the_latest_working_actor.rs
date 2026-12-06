// 스펙: specs/2026-12-06-work-variety.md
// A2 브로커: phase가 `working`일 때만 `tool`을 싣고, 갈래 다섯과 모르는 이름(other), 묶음 안의 우선순위, 주체가 여럿일 때
//    가장 늦게 시작한 주체, 권한 대기가 풀린 뒤의 갈래를 테스트한다. 녹화한 세션 재생 테스트가 그대로 통과한다
// D1 브로커는 주체마다 도구 갈래를 기억해 세션 phase가 `working`일 때만 `session` 메시지의 선택 필드 `tool`(아니면 뺌)로 싣는다.
//    갈래는 read·edit·shell·web·other이고, 한 주체의 갈래는 마지막 `PostToolBatch` 뒤에 시작한 도구들 가운데
//    shell > web > edit > read > other 순으로 가장 앞선 것이며(`PermissionRequest`의 `tool_name`도 셈), 도구를 실행 중인 주체가
//    여럿이면 가장 늦게 도구를 시작한 주체의 갈래다
mod common;
use std::collections::BTreeMap;

use cat_broker::state::{Core, HookEvent, Ms, Output, Phase, Tool};
use common::*;
use serde_json::Value;

/// ws로 나가는 JSON. 엔진이 읽는 키가 이것이다.
fn json(output: &Output) -> Value {
    serde_json::to_value(output).unwrap()
}

/// 세션 메시지의 `tool`. 키가 없으면 None이다.
fn tool_of(message: &Value) -> Option<String> {
    message.get("tool").map(|tool| tool.as_str().expect("tool is a string").to_string())
}

fn shown(core: &mut Core, now: Ms) -> Option<String> {
    let message = core.snapshot(now).iter().map(json).find(|m| m["session_id"] == S).expect("session");
    tool_of(&message)
}

/// 이벤트 하나를 그 시각에 넣고 나간 세션 메시지들의 `tool`을 낸다.
fn send(core: &mut Core, now: Ms, event: HookEvent) -> Vec<Option<String>> {
    core.on_event(now, &event).1.iter().map(json).filter(|m| m["type"] == "session").map(|m| tool_of(&m)).collect()
}

fn tool_ev(name: &str, tool: &str) -> HookEvent {
    HookEvent { tool_name: Some(tool.into()), ..ev(S, name) }
}

fn agent_tool_ev(name: &str, agent: &str, tool: &str) -> HookEvent {
    HookEvent { tool_name: Some(tool.into()), ..agent_ev(S, name, agent) }
}

/// 시작해서 프롬프트를 받은(생각 중인) 세션.
fn prompted() -> Core {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    core.on_event(500, &ev(S, "UserPromptSubmit"));
    core
}

fn some(kind: &str) -> Option<String> {
    Some(kind.to_string())
}

#[test]
fn each_tool_name_falls_in_its_kind_and_anything_else_is_other() {
    let kinds = [
        (Tool::Read, &["Read", "Grep", "Glob", "LS", "NotebookRead"][..]),
        (Tool::Edit, &["Edit", "Write", "MultiEdit", "NotebookEdit"][..]),
        (Tool::Shell, &["Bash", "PowerShell", "BashOutput", "KillShell", "Monitor"][..]),
        (Tool::Web, &["WebSearch", "WebFetch"][..]),
        (Tool::Other, &["Agent", "SubagentHandback", "TaskStop", "TodoWrite", "mcp__claude-in-chrome__navigate", "bash", ""][..]),
    ];
    for (kind, names) in kinds {
        for name in names {
            assert_eq!(Tool::of(Some(name)), kind, "{name}");
        }
    }
    assert_eq!(Tool::of(None), Tool::Other);
    // 엔진이 읽는 값
    for (kind, text) in [(Tool::Read, "read"), (Tool::Edit, "edit"), (Tool::Shell, "shell"), (Tool::Web, "web"), (Tool::Other, "other")] {
        assert_eq!(serde_json::to_value(kind).unwrap(), text);
    }
}

#[test]
fn a_started_tool_is_sent_with_its_kind() {
    for (name, kind) in [("Read", "read"), ("Edit", "edit"), ("Bash", "shell"), ("WebFetch", "web"), ("Agent", "other"), ("mcp__x__y", "other")] {
        let mut core = prompted();
        assert_eq!(send(&mut core, 1_000, tool_ev("PreToolUse", name)), [some(kind)], "{name}");
        assert_eq!(phase(&mut core, S, 1_000), Some(Phase::Working));
    }
    // 이름 없이 온 PreToolUse
    let mut core = prompted();
    assert_eq!(send(&mut core, 1_000, ev(S, "PreToolUse")), [some("other")]);
}

#[test]
fn the_kind_is_left_out_unless_the_session_is_working() {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    assert_eq!(shown(&mut core, 0), None, "쉬는 중");
    core.on_event(500, &ev(S, "UserPromptSubmit"));
    assert_eq!(shown(&mut core, 500), None, "생각 중");
    core.on_event(1_000, &tool_ev("PreToolUse", "Bash"));
    assert_eq!(shown(&mut core, 1_000), some("shell"));
    assert_eq!(send(&mut core, 1_100, tool_ev("PermissionRequest", "Bash")), [None], "권한 대기");
    assert_eq!(phase(&mut core, S, 16_100), Some(Phase::PermissionLate));
    assert_eq!(shown(&mut core, 16_100), None, "권한 지연");
    assert_eq!(send(&mut core, 20_000, ev(S, "PostToolBatch")), [None]);
    assert_eq!(phase(&mut core, S, 20_000), Some(Phase::Thinking));
    core.on_event(21_000, &tool_ev("PreToolUse", "Read"));
    assert_eq!(send(&mut core, 22_000, ev(S, "Stop")), [None]);
    assert_eq!(phase(&mut core, S, 22_000), Some(Phase::Idle));
}

#[test]
fn within_a_batch_the_longer_running_kind_wins() {
    // 묶음 안에서는 마지막 것이 아니라 shell > web > edit > read > other 순으로 앞선 것
    for (batch, kind) in [
        (&["Bash", "Read"][..], "shell"),
        (&["Read", "Bash"][..], "shell"),
        (&["Read", "Edit"][..], "edit"),
        (&["Edit", "Read"][..], "edit"),
        (&["Edit", "WebSearch", "Read"][..], "web"),
        (&["WebFetch", "PowerShell"][..], "shell"),
        (&["Agent", "Grep"][..], "read"),
        (&["Read", "Agent"][..], "read"),
    ] {
        let mut core = prompted();
        let mut now = 1_000;
        for name in batch {
            now += 20;
            core.on_event(now, &tool_ev("PreToolUse", name));
        }
        assert_eq!(shown(&mut core, now), some(kind), "{batch:?}");
    }
}

#[test]
fn a_new_batch_after_post_tool_batch_counts_afresh() {
    let mut core = prompted();
    core.on_event(1_000, &tool_ev("PreToolUse", "Bash"));
    core.on_event(2_000, &ev(S, "PostToolBatch"));
    assert_eq!(send(&mut core, 3_000, tool_ev("PreToolUse", "Read")), [some("read")]);
}

#[test]
fn with_two_working_actors_the_one_that_started_a_tool_last_wins() {
    let mut core = prompted();
    core.on_event(1_000, &agent_ev(S, "SubagentStart", "agent-1"));
    assert_eq!(send(&mut core, 2_000, tool_ev("PreToolUse", "Bash")), [some("shell")]);
    assert_eq!(send(&mut core, 2_000, agent_tool_ev("PreToolUse", "agent-1", "Read")), [some("read")], "같은 ms라도 늦게 온 쪽");
    // 주 에이전트가 같은 묶음에서 Read를 더 시작했다: 그 묶음의 갈래는 shell 그대로이고 가장 늦게 시작한 주체가 된다
    assert_eq!(send(&mut core, 2_500, tool_ev("PreToolUse", "Read")), [some("shell")]);
    // 주 에이전트가 생각으로 돌아가면 도구를 실행 중인 서브에이전트의 갈래
    assert_eq!(send(&mut core, 3_000, ev(S, "PostToolBatch")), [some("read")]);
    assert_eq!(send(&mut core, 3_500, agent_ev(S, "PostToolBatch", "agent-1")), [None]);
}

#[test]
fn the_kind_comes_back_when_a_permission_wait_ends() {
    // 상태 파일이 busy로 바뀜(승인)
    let mut core = prompted();
    core.on_event(1_000, &tool_ev("PreToolUse", "Bash"));
    core.on_event(1_050, &tool_ev("PermissionRequest", "Bash"));
    assert_eq!(shown(&mut core, 1_050), None);
    let after = core.on_status(5_000, S, "busy", 4_000);
    let tools: Vec<Option<String>> = after.iter().map(json).filter(|m| m["type"] == "session").map(|m| tool_of(&m)).collect();
    assert_eq!(tools, [some("shell")]);

    // 승인된 도구가 실패로 끝남(PostToolUseFailure)
    let mut core = prompted();
    core.on_event(1_000, &tool_ev("PreToolUse", "WebFetch"));
    core.on_event(1_050, &tool_ev("PermissionRequest", "WebFetch"));
    assert_eq!(send(&mut core, 3_000, tool_ev("PostToolUseFailure", "WebFetch")), [some("web")]);

    // 권한 대기 중에 브로커가 떠서 PreToolUse를 못 받았다: PermissionRequest의 이름으로 안다
    let mut core = Core::default();
    core.on_event(1_000, &tool_ev("PermissionRequest", "PowerShell"));
    assert_eq!(shown(&mut core, 1_000), None);
    core.on_status(5_000, S, "busy", 4_000);
    assert_eq!(shown(&mut core, 5_000), some("shell"));
}

#[test]
fn the_same_kind_again_sends_no_more_messages() {
    let mut core = prompted();
    // 방이 없는 세션이 2초 뒤 `stray`가 되는 메시지와 섞이지 않게 그 뒤에 시작한다
    assert_eq!(send(&mut core, 3_000, tool_ev("PreToolUse", "Bash")), [some("shell")]);
    // 소음이 우다다(30)에 닿지 않게 3초씩 띄운다(초당 5씩 줄어 15가 0이 됨)
    assert_eq!(send(&mut core, 6_000, tool_ev("PreToolUse", "PowerShell")), []);
    assert_eq!(send(&mut core, 9_000, tool_ev("PreToolUse", "Read")), [], "묶음의 갈래는 shell 그대로");
    assert_eq!(shown(&mut core, 9_000), some("shell"));
}

#[test]
fn an_actor_that_rested_starts_with_no_kind() {
    // Stop으로 쉰 주 에이전트: 다음 턴의 Read가 지난 턴의 Bash와 묶이지 않는다
    let mut core = prompted();
    core.on_event(1_000, &tool_ev("PreToolUse", "Bash"));
    core.on_event(2_000, &ev(S, "Stop"));
    core.on_event(3_000, &ev(S, "UserPromptSubmit"));
    assert_eq!(send(&mut core, 4_000, tool_ev("PreToolUse", "Read")), [some("read")]);

    // Esc 중단(Interrupt)
    let mut core = prompted();
    core.on_event(1_000, &tool_ev("PreToolUse", "Bash"));
    core.on_event(2_000, &ev(S, "Interrupt"));
    core.on_event(3_000, &ev(S, "UserPromptSubmit"));
    assert_eq!(send(&mut core, 4_000, tool_ev("PreToolUse", "Read")), [some("read")]);

    // SubagentStop으로 빠진 서브에이전트가 같은 id로 다시 깨어남
    let mut core = prompted();
    core.on_event(1_000, &agent_tool_ev("PreToolUse", "agent-1", "Bash"));
    core.on_event(2_000, &agent_ev(S, "SubagentStop", "agent-1"));
    assert_eq!(send(&mut core, 4_000, agent_tool_ev("PreToolUse", "agent-1", "Read")), [some("read")]);
}

/// 녹화를 수신 시각 그대로 재생하고, 세션(앞 8자)별로 `tool`이 바뀐 곳을 "원인:갈래"(없으면 `-`)로 모은다.
/// `statuses`는 그 시각에 보정 루프가 읽었을 상태 파일 값 (읽은 시각, status, statusUpdatedAt).
fn replayed(fixture: &str, statuses: &[(Ms, &str, Ms)]) -> BTreeMap<String, Vec<String>> {
    let mut core = Core::default();
    let mut timeline: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut last: BTreeMap<String, Option<String>> = BTreeMap::new();
    let mut record = |cause: &str, outputs: Vec<Output>| {
        for message in outputs.iter().map(json).filter(|m| m["type"] == "session") {
            let id = message["session_id"].as_str().unwrap()[..8].to_string();
            let tool = tool_of(&message);
            if last.insert(id.clone(), tool.clone()) != Some(tool.clone()) {
                timeline.entry(id).or_default().push(format!("{cause}:{}", tool.as_deref().unwrap_or("-")));
            }
        }
    };
    let mut pending = statuses.iter().peekable();
    for line in fixture.lines().filter(|l| !l.trim().is_empty()) {
        let value: Value = serde_json::from_str(line).expect("fixture line");
        let now = value["t"].as_u64().expect("t");
        let event: HookEvent = serde_json::from_value(value).expect("hook event");
        while let Some((at, status, updated_at)) = pending.next_if(|(at, ..)| *at <= now) {
            record("(상태 파일)", core.on_status(*at, &event.session_id, status, *updated_at));
        }
        record("(시간)", core.advance(now));
        let (_, outputs) = core.on_event(now, &event);
        record(&event.hook_event_name, outputs);
    }
    timeline
}

// 녹화(tests/fixtures, Claude Code 2.1.335·2.1.336)에 나온 도구 이름은 Read·Bash·PowerShell·Agent·SubagentHandback뿐이다.
#[test]
fn recorded_sessions_send_shell_read_and_other() {
    let timeline = replayed(include_str!("fixtures/subagent-failures-clear-kill.jsonl"), &[]);
    assert_eq!(
        timeline["a5a851a8"],
        [
            "SessionStart:-",
            // 주 세션이 서브에이전트를 띄움(Agent)
            "PreToolUse:other",
            "PostToolBatch:-",
            // 백그라운드 서브에이전트의 Bash, Read, SubagentHandback
            "PreToolUse:shell",
            "PostToolBatch:-",
            "PreToolUse:read",
            "PostToolBatch:-",
            "PreToolUse:other",
            "PostToolBatch:-",
            // 주 세션의 Bash 세 묶음
            "PreToolUse:shell",
            "PostToolBatch:-",
            "PreToolUse:shell",
            "PostToolBatch:-",
            "PreToolUse:shell",
            "PostToolBatch:-",
            // [Read, Bash] 한 묶음: read를 보이다가 Bash가 시작되면 묶음이 끝날 때까지 shell
            "PreToolUse:read",
            "PreToolUse:shell",
            "PostToolBatch:-",
        ]
    );
    // /clear 뒤 세션: 병렬 Bash 셋이 실패해도(PostToolUseFailure) shell 그대로다
    assert_eq!(timeline["69961c24"], ["SessionStart:-", "PreToolUse:shell", "PostToolBatch:-", "PreToolUse:shell"]);

    // 서브에이전트의 PowerShell(11.7초)과 SubagentHandback
    let timeline = replayed(include_str!("fixtures/background-subagent.jsonl"), &[]);
    assert_eq!(
        timeline["fec346f4"],
        ["SessionStart:-", "PreToolUse:other", "PostToolBatch:-", "PreToolUse:shell", "PostToolBatch:-", "PreToolUse:other", "PostToolBatch:-"]
    );
}

// 권한 대기 중에는 서브에이전트가 Read를 이어 가도 `tool`이 없다. 주 세션의 [Agent, Bash] 묶음은 shell이다.
#[test]
fn recorded_permission_waits_hide_the_kind_until_the_status_file_turns_busy() {
    let timeline = replayed(include_str!("fixtures/compact-in-subagent-during-permission.jsonl"), &[]);
    assert_eq!(timeline["e3059adb"], ["SessionStart:-", "PreToolUse:other", "PreToolUse:shell", "PermissionRequest:-"]);

    // recorded_sessions_replay.rs의 permission_wait_ends_when_the_status_file_turns_busy와 같은 상태 파일 값
    let timeline = replayed(include_str!("fixtures/permission-approve.jsonl"), &[(1796261863000, "busy", 1796261862084)]);
    assert_eq!(
        timeline["73dd5fac"],
        [
            "SessionStart:-",
            "PreToolUse:shell",
            "PermissionRequest:-",
            "PreToolUse:shell",
            "PermissionRequest:-",
            // 승인 뒤 명령이 도는 동안 승인 전의 갈래가 다시 보인다
            "(상태 파일):shell",
            "PostToolBatch:-",
        ]
    );
}
