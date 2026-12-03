// 지키는 요구: docs/01 8.2 2단계 완료 기준 "실제 Claude Code 세션 2개의 상태 변화가 로그로 맞게 찍히고".
// tests/fixtures/*.jsonl은 2026-12-03에 Claude Code 2.1.335 대화형 세션(WT 분할 창)에서 녹화한 hook 순서다.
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
                Output::Rooms { .. } => {}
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
