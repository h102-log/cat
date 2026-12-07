// 지키는 요구: docs/01 8.2 2단계 완료 기준 "실제 Claude Code 세션 2개의 상태 변화가 로그로 맞게 찍히고".
// tests/fixtures/*.jsonl은 2026-12-03에 Claude Code 2.1.335 대화형 세션(WT 분할 창)에서 녹화한 hook 순서다(compact-*와 permission-deny는 아래에 따로 적었다).
// 프롬프트·도구 입출력·경로는 빼고 브로커가 읽는 필드와 수신 시각(t)만 남겼다. 녹화 방법은 experiments/07-hook-latency/README.md.
mod common;
use std::collections::BTreeMap;

use cat_broker::state::{Core, HookEvent, Ms, Output, Phase};

/// 녹화를 수신 시각 그대로 재생하고, 세션(앞 8자)별로 "원인:상태" 변화를 모은다.
/// `statuses`는 그 시각에 보정 루프가 읽었을 상태 파일 값 (읽은 시각, status, statusUpdatedAt).
fn replay(fixture: &str, statuses: &[(Ms, &str, Ms)]) -> (Core, BTreeMap<String, Vec<String>>, Ms) {
    let mut core = Core::default();
    let mut timeline: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut last: BTreeMap<String, Phase> = BTreeMap::new();
    let mut record = |cause: &str, outputs: Vec<Output>| {
        for output in outputs {
            match output {
                Output::Session { view, .. } => {
                    if last.insert(view.session_id.clone(), view.phase) != Some(view.phase) {
                        let name = serde_json::to_value(view.phase).unwrap().as_str().unwrap().to_string();
                        timeline.entry(view.session_id[..8].to_string()).or_default().push(format!("{cause}:{name}"));
                    }
                }
                Output::Removed { session_id } => {
                    last.remove(&session_id);
                    timeline.entry(session_id[..8].to_string()).or_default().push(format!("{cause}:removed"));
                }
                // 녹화에는 오버레이가 없어 방 목록이 나오지 않는다.
                Output::Rooms { .. } | Output::Ledges { .. } => {}
            }
        }
    };
    let mut pending = statuses.iter().peekable();
    let mut now = 0;
    for line in fixture.lines().filter(|l| !l.trim().is_empty()) {
        let value: serde_json::Value = serde_json::from_str(line).expect("fixture line");
        now = value["t"].as_u64().expect("t");
        let event: HookEvent = serde_json::from_value(value).expect("hook event");
        while let Some((at, status, updated_at)) = pending.next_if(|(at, ..)| *at <= now) {
            record("(상태 파일)", core.on_status(*at, &event.session_id, status, *updated_at));
        }
        record("(시간)", core.advance(now));
        let (_, outputs) = core.on_event(now, &event);
        record(&event.hook_event_name, outputs);
    }
    (core, timeline, now)
}

// Esc로 도구 실행을 끊으면 Stop 없이 Interrupt만 온다. 그때 Idle로 돌아간다.
#[test]
fn esc_interrupt_returns_to_idle() {
    let (_, timeline, _) = replay(include_str!("fixtures/esc-interrupt.jsonl"), &[]);
    assert_eq!(
        timeline["69d2d3c7"],
        [
            "SessionStart:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "Stop:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "Interrupt:idle",
        ]
    );
}

// 권한 요청 → 승인 → 8초짜리 명령. hook만 보면 승인 뒤에도 도구가 끝날 때까지 권한 대기로 남는다.
// 첫 요청은 16초 뒤에 승인해서 지연(15초)까지 갔고, 둘째 요청은 4초 뒤에 승인했다.
#[test]
fn permission_wait_with_hooks_only_lasts_until_the_tool_finishes() {
    let (_, timeline, _) = replay(include_str!("fixtures/permission-approve.jsonl"), &[]);
    assert_eq!(
        timeline["73dd5fac"],
        [
            "SessionStart:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PermissionRequest:permission_wait",
            "(시간):permission_late",
            "PostToolBatch:thinking",
            "Stop:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PermissionRequest:permission_wait",
            "PostToolBatch:thinking",
            "Stop:idle",
        ]
    );
}

// 같은 녹화에 그때 관찰한 상태 파일 값을 넣는다: 둘째 요청(…857610)을 …861716에 승인했고,
// 파일은 statusUpdatedAt=…862084에 busy가 됐다. 그 값을 읽으면 명령이 도는 동안 Working으로 보인다.
#[test]
fn permission_wait_ends_when_the_status_file_turns_busy() {
    let (_, timeline, _) = replay(include_str!("fixtures/permission-approve.jsonl"), &[(1796261863000, "busy", 1796261862084)]);
    assert_eq!(
        timeline["73dd5fac"][7..],
        ["UserPromptSubmit:thinking", "PreToolUse:working", "PermissionRequest:permission_wait", "(상태 파일):working", "PostToolBatch:thinking", "Stop:idle"]
    );
}

// 서브에이전트는 백그라운드로 돈다: 주 세션의 Stop(…143930)이 먼저 오고 서브에이전트의 도구 호출이 이어진다.
// 서브에이전트가 끝나고 주 세션이 결과를 받아 마무리할 때(둘째 Stop)까지 Idle로 보이면 안 된다.
#[test]
fn background_subagent_keeps_the_session_busy_after_main_stop() {
    let (_, timeline, _) = replay(include_str!("fixtures/background-subagent.jsonl"), &[]);
    assert_eq!(
        timeline["fec346f4"],
        [
            "SessionStart:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "Stop:idle",
        ]
    );
}

// 한 프로세스에서: 서브에이전트 → 도구 3회 → 병렬 도구 → /clear(세션 교체) → 실패 3회 → 도구 실행 중 강제 종료.
#[test]
fn clear_replaces_the_session_and_a_killed_process_leaves_no_event() {
    let (mut core, timeline, end) = replay(include_str!("fixtures/subagent-failures-clear-kill.jsonl"), &[]);
    // /clear: 이전 세션은 새 세션의 SessionStart에서 지워진다.
    assert_eq!(timeline["a5a851a8"].last().unwrap(), "SessionStart:removed");
    assert_eq!(timeline["a5a851a8"].iter().filter(|s| s.ends_with(":idle")).count(), 4);
    assert_eq!(
        timeline["69961c24"],
        ["SessionStart:idle", "UserPromptSubmit:thinking", "PreToolUse:working", "PostToolBatch:thinking", "Stop:idle", "UserPromptSubmit:thinking", "PreToolUse:working"]
    );

    // 강제 종료 뒤에는 SessionEnd도 Stop도 오지 않아 Working으로 남는다. 보정 루프가 PID 소멸을 보고 지워야 한다.
    let session = "69961c24-cd86-4f88-a6e0-43057007ca25";
    let stuck = core.snapshot(end + 4_000).into_iter().find_map(|o| match o {
        Output::Session { view, .. } if view.session_id == session => Some(view),
        _ => None,
    });
    assert_eq!(stuck.map(|v| v.phase), Some(Phase::Working));
    assert_eq!(core.remove(session), vec![Output::Removed { session_id: session.into() }]);
}

// `false`를 한 묶음으로 3번 실행한 녹화: PostToolUseFailure 3회가 60초 안에 와서 Error 루프가 켜진다.
#[test]
fn three_recorded_failures_turn_on_the_error_loop() {
    let fixture = include_str!("fixtures/subagent-failures-clear-kill.jsonl");
    let upto_failures: String = fixture.lines().take_while(|l| !l.contains("\"t\":1796262029179")).map(|l| format!("{l}\n")).collect();
    let (mut core, _, end) = replay(&upto_failures, &[]);
    let view = core.snapshot(end).into_iter().find_map(|o| match o {
        Output::Session { view, .. } => Some(view),
        _ => None,
    });
    assert!(view.unwrap().error_loop);
}

// 아래 두 녹화는 2026-12-04에 Claude Code 2.1.336 대화형 세션(WT 밖의 숨김 콘솔)에서 받았다.
// 녹화할 때만 `PreCompact`·`PostCompact`를 hook 설정에 더했다. 방법은 experiments/07-hook-latency/README.md.

/// 녹화를 `until`(수신 시각)까지만 재생한 뒤의 상태.
fn phase_after(fixture: &str, until: Ms) -> Option<Phase> {
    let received = |line: &str| serde_json::from_str::<serde_json::Value>(line).expect("fixture line")["t"].as_u64().expect("t");
    let upto: String = fixture.lines().filter(|l| !l.trim().is_empty() && received(l) <= until).map(|l| format!("{l}\n")).collect();
    let (mut core, _, end) = replay(&upto, &[]);
    assert_eq!(end, until);
    core.snapshot(until).into_iter().find_map(|o| match o {
        Output::Session { view, .. } => Some(view.phase),
        _ => None,
    })
}

// 스펙: specs/2026-12-04-stage1-3-leftovers.md
// A6 실제 세션에서 녹화한 대기 중 수동 `/compact`를 재생하면 압축 뒤 세션은 `idle`이다
// `/compact`는 `UserPromptSubmit` 없이 PreCompact → SubagentStop → SessionStart(compact) → PostCompact만 낸다(9.9초).
// 그동안 상태 파일은 busy였다가 idle로 돌아왔다. 그 값을 읽어도 쉬는 세션은 깨어나지 않는다.
#[test]
fn manual_compact_while_idle_leaves_the_session_idle() {
    let fixture = include_str!("fixtures/compact-manual.jsonl");
    let statuses = [(1796342542004, "busy", 1796342541918), (1796342551956, "idle", 1796342551928)];
    let (_, timeline, _) = replay(fixture, &statuses);
    assert_eq!(
        timeline["6b1e76de"],
        [
            "SessionStart:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "Stop:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "Stop:idle",
            "UserPromptSubmit:thinking",
            "Stop:idle",
            // 여기서 /compact. 상태가 바뀌지 않아 아무것도 찍히지 않는다. 14초 뒤의 다음 프롬프트도 같은 세션으로 온다.
            "UserPromptSubmit:thinking",
            "Stop:idle",
        ]
    );
    // PreCompact, SessionStart(compact), PostCompact를 받은 직후
    for t in [1796342541937, 1796342551785, 1796342551884] {
        assert_eq!(phase_after(fixture, t), Some(Phase::Idle), "{t}");
    }
}

// A7 실제 세션에서 녹화한 턴 중 압축을 재생하면 압축 동안과 직후(다음 `PreToolUse`·`Stop` 전) 세션은 `thinking`이다
// 한 턴에 자동 압축이 3번 났다: 도구 묶음이 끝난 직후(PostToolBatch 25–34ms 뒤)에 시작해 11–19초 걸렸고,
// 앞의 둘은 도구 호출로, 마지막은 Stop으로 이어졌다. 그동안 상태 파일은 계속 busy였다.
#[test]
fn auto_compact_mid_turn_keeps_the_session_thinking() {
    let fixture = include_str!("fixtures/compact-auto-mid-turn.jsonl");
    let statuses = [(1796342746358, "busy", 1796342746316), (1796342801485, "idle", 1796342801376)];
    let (_, timeline, _) = replay(fixture, &statuses);
    assert_eq!(
        timeline["3bfba07b"],
        [
            "SessionStart:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            // 압축 1
            "PreToolUse:working",
            "PostToolBatch:thinking",
            // 압축 2
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            // 압축 3
            "Stop:idle",
        ]
    );
    // 압축마다 PreCompact, SubagentStop, SessionStart(compact), PostCompact를 받은 직후
    for t in [
        1796342750339, 1796342761093, 1796342761464, 1796342761561, // 1
        1796342764054, 1796342782212, 1796342782545, 1796342782643, // 2
        1796342786322, 1796342799375, 1796342799701, 1796342799802, // 3
    ] {
        assert_eq!(phase_after(fixture, t), Some(Phase::Thinking), "{t}");
    }
}

// 스펙: specs/2026-12-04-stage1-3-leftovers.md
// A1 `PostToolUseFailure`마다 세션 메시지의 `failures`가 1 는다.
// 같은 녹화의 실패 3건은 32ms 안에 왔지만 hook마다 메시지가 따로 나가야 엔진이 늘어난 것을 본다.
#[test]
fn recorded_failures_raise_the_count_one_message_at_a_time() {
    let mut core = Core::default();
    let mut counts = Vec::new();
    for line in include_str!("fixtures/subagent-failures-clear-kill.jsonl").lines().filter(|l| !l.trim().is_empty()) {
        let value: serde_json::Value = serde_json::from_str(line).expect("fixture line");
        let now = value["t"].as_u64().expect("t");
        let event: HookEvent = serde_json::from_value(value).expect("hook event");
        let (_, outputs) = core.on_event(now, &event);
        if event.hook_event_name == "PostToolUseFailure" {
            counts.push(outputs.iter().map(|o| serde_json::to_value(o).unwrap()["failures"].as_u64()).collect::<Vec<_>>());
        }
    }
    assert_eq!(counts, [[Some(1)], [Some(2)], [Some(3)]]);
}

// 스펙: specs/2026-12-04-stage1-3-leftover-checks.md
// 아래 녹화는 2026-12-04에 Claude Code 2.1.336 대화형 세션(WT 밖의 숨김 콘솔, haiku)에서 받았다.
// 방법은 experiments/07-hook-latency/README.md.

// A2 실제 세션에서 녹화한 권한 거부(대화상자의 No, Esc)를 재생하면 거부로는 `failures`가 늘지 않고, 턴이 끝난 뒤 세션은 `idle`이다
// `--permission-mode default`로 띄워 권한 대화상자를 세 가지로 거부했다: No(요청 19.7초 뒤), Esc(23.7초 뒤),
// 의견을 붙인 No(24.6초 뒤). 앞의 둘은 Stop 없이 Interrupt(reason: permission_denied)만 오고, 의견을 붙이면 턴이 이어져
// PostToolBatch → Stop이 온다. 셋 다 PostToolUseFailure는 오지 않았다.
#[test]
fn a_denied_permission_is_not_a_failure_and_the_session_rests() {
    let fixture = include_str!("fixtures/permission-deny.jsonl");
    let (_, timeline, _) = replay(fixture, &[]);
    assert_eq!(
        timeline["0571371d"],
        [
            "SessionStart:idle",
            // No
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PermissionRequest:permission_wait",
            "(시간):permission_late",
            "Interrupt:idle",
            // Esc
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PermissionRequest:permission_wait",
            "(시간):permission_late",
            "Interrupt:idle",
            // 의견을 붙인 No
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PermissionRequest:permission_wait",
            "(시간):permission_late",
            "PostToolBatch:thinking",
            "Stop:idle",
        ]
    );
    assert_eq!(failure_counts(fixture).into_iter().max(), Some(0));
}

// A3 `/compact`가 도는 중에 넣은 프롬프트의 녹화를 재생하면 압축 동안은 `idle`, `UserPromptSubmit` 뒤는 `thinking`, `Stop` 뒤는 `idle`이다
// 대기 중에 `/compact`를 보내고 9.2초짜리 압축이 도는 동안 프롬프트를 넣었다. 그 프롬프트의 UserPromptSubmit은
// PostCompact 60ms 뒤에 왔다. 상태 파일은 압축이 시작될 때 busy가 되어 그 턴이 끝날 때까지 busy였다.
#[test]
fn a_prompt_queued_during_manual_compact_starts_after_it() {
    let fixture = include_str!("fixtures/compact-then-prompt.jsonl");
    let statuses = [(1796346251027, "busy", 1796346250934), (1796346260200, "busy", 1796346260160), (1796346261831, "idle", 1796346261738)];
    let (_, timeline, _) = replay(fixture, &statuses);
    assert_eq!(
        timeline["cf4a702a"],
        [
            "SessionStart:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "Stop:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "Stop:idle",
            // 여기서 /compact. 압축이 끝나자마자 기다리던 프롬프트가 들어온다.
            "UserPromptSubmit:thinking",
            "Stop:idle",
        ]
    );
    // PreCompact, SubagentStop, SessionStart(compact), PostCompact를 받은 직후
    for t in [1796346250940, 1796346259663, 1796346260010, 1796346260114] {
        assert_eq!(phase_after(fixture, t), Some(Phase::Idle), "{t}");
    }
    assert_eq!(phase_after(fixture, 1796346260174), Some(Phase::Thinking));
    assert_eq!(phase_after(fixture, 1796346261602), Some(Phase::Idle));
}

// A4 백그라운드 서브에이전트가 도는 중의 수동 `/compact` 녹화를 재생하면, 그 서브에이전트의 `SubagentStop` 전에는 세션이 `idle`이 되지 않는다
// 서브에이전트(…b77f1)가 75초짜리 명령을 도는 동안 주 세션에서 `/compact`를 했다(8.7초). 압축은 자기 agent_id(…0cd6)로
// SubagentStop을 내는데, 그것이 돌고 있는 서브에이전트를 지우면 안 된다.
#[test]
fn manual_compact_does_not_end_a_running_background_subagent() {
    let fixture = include_str!("fixtures/compact-during-subagent.jsonl");
    let statuses = [(1796346366342, "busy", 1796346366276), (1796346450288, "idle", 1796346450257)];
    let (_, timeline, _) = replay(fixture, &statuses);
    assert_eq!(
        timeline["253cdf4c"],
        [
            "SessionStart:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            // 주 세션의 Stop 뒤에도 서브에이전트가 남아 있다. 서브에이전트의 명령이 시작된다.
            "PreToolUse:working",
            // 여기서 /compact. 상태가 바뀌지 않는다.
            "PostToolBatch:thinking",
            "PreToolUse:working",
            "PostToolBatch:thinking",
            "Stop:idle",
        ]
    );
    // PreCompact, 압축의 SubagentStop, SessionStart(compact), PostCompact를 받은 직후
    for t in [1796346386291, 1796346394545, 1796346394870, 1796346394972] {
        assert_eq!(phase_after(fixture, t), Some(Phase::Working), "{t}");
    }
}

// A5 권한 대기 중 압축의 변형(D4)이 재현되면 재생에서 압축 동안 권한 대기(`permission_wait`·`permission_late`)가 유지되고, 재현되지 않으면 시도한 내용이 남은 것에 적혀 있다
// 재현됐다. `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=8`, `--permission-mode default`. 주 세션이 권한 대화상자를 90.6초 열어 둔 동안
// 백그라운드 서브에이전트(…a596d)의 문맥이 두 번 자동 압축됐다(28.4초, 23.4초). 서브에이전트의 압축은
// PreCompact·SessionStart(compact)·PostCompact에 그 agent_id를 달고 온다. 대화상자는 Esc로 거부했다.
#[test]
fn subagent_auto_compact_keeps_the_permission_wait() {
    let fixture = include_str!("fixtures/compact-in-subagent-during-permission.jsonl");
    let statuses = [
        (1796346590710, "busy", 1796346590575),
        (1796346594850, "waiting", 1796346594786),
        (1796346685395, "idle", 1796346685349),
        (1796346685493, "busy", 1796346685366),
        (1796346688983, "idle", 1796346688898),
    ];
    let (_, timeline, _) = replay(fixture, &statuses);
    assert_eq!(
        timeline["e3059adb"],
        [
            "SessionStart:idle",
            "UserPromptSubmit:thinking",
            "PreToolUse:working",
            "PermissionRequest:permission_wait",
            // 서브에이전트의 도구 호출과 압축 두 번이 이 사이에 있다
            "(시간):permission_late",
            "Interrupt:idle",
            // 프롬프트를 넣지 않았는데 Interrupt와 같은 ms에 UserPromptSubmit이 왔다(서브에이전트는 22.8초 전에 끝나 있었다)
            "UserPromptSubmit:thinking",
            "Stop:idle",
        ]
    );
    // 첫 압축: PreCompact는 권한 요청 6.8초 뒤, 나머지는 15초를 넘긴 뒤다
    assert_eq!(phase_after(fixture, 1796346601551), Some(Phase::PermissionWait));
    // 첫 압축의 SubagentStop·SessionStart(compact)·PostCompact, 둘째 압축의 네 이벤트를 받은 직후
    for t in [1796346629539, 1796346629863, 1796346629955, 1796346634887, 1796346657924, 1796346658218, 1796346658312] {
        assert_eq!(phase_after(fixture, t), Some(Phase::PermissionLate), "{t}");
    }
    assert_eq!(failure_counts(fixture).into_iter().max(), Some(0));
}

/// 녹화를 재생하며 나간 세션 메시지마다의 실패 누적 횟수.
fn failure_counts(fixture: &str) -> Vec<u64> {
    let mut core = Core::default();
    let mut counts = Vec::new();
    for line in fixture.lines().filter(|l| !l.trim().is_empty()) {
        let value: serde_json::Value = serde_json::from_str(line).expect("fixture line");
        let now = value["t"].as_u64().expect("t");
        let event: HookEvent = serde_json::from_value(value).expect("hook event");
        let (_, outputs) = core.on_event(now, &event);
        counts.extend(outputs.iter().filter_map(|o| serde_json::to_value(o).unwrap()["failures"].as_u64()));
    }
    counts
}
