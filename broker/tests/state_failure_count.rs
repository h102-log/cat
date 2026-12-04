// 스펙: specs/2026-12-04-stage1-3-leftovers.md
// A1 `PostToolUseFailure`(`is_interrupt` 제외)·`StopFailure`마다 브로커 세션 메시지의 `failures`가 1 늘고,
//    오류 창이 지나도 줄지 않는다
//    (D5: 엔진은 이 값이 늘어난 메시지를 받았을 때만 단발 오류 말풍선을 띄운다)
mod common;
use cat_broker::state::{Core, HookEvent, Ms, Output, Phase};
use common::*;

/// ws로 나가는 JSON에서 읽은 실패 누적 횟수. 엔진이 읽는 것이 이 키다.
fn failures(output: &Output) -> Option<u64> {
    serde_json::to_value(output).unwrap()["failures"].as_u64()
}

fn shown(core: &mut Core, now: Ms) -> Option<u64> {
    core.snapshot(now).iter().find_map(failures)
}

fn failure(interrupted: bool) -> HookEvent {
    HookEvent { is_interrupt: Some(interrupted), ..ev(S, "PostToolUseFailure") }
}

#[test]
fn a_tool_failure_sends_one_session_message_with_the_count_raised() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "PreToolUse")]);
    assert_eq!(shown(&mut core, t), Some(0));

    let (_, outputs) = core.on_event(t + 100, &failure(false));
    assert_eq!(outputs.iter().map(failures).collect::<Vec<_>>(), [Some(1)]);
    // 단발 오류는 하던 상태를 바꾸지 않는다.
    let view = view(&mut core, S, t + 100).unwrap();
    assert_eq!((view.phase, view.error_loop), (Phase::Working, false));
}

#[test]
fn an_interrupted_tool_is_not_a_failure() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "PreToolUse")]);
    let (_, outputs) = core.on_event(t + 100, &failure(true));
    assert_eq!(outputs, []);
    assert_eq!(shown(&mut core, t + 100), Some(0));
}

#[test]
fn stop_failure_counts_and_the_session_rests() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "StopFailure")]);
    assert_eq!(shown(&mut core, t), Some(1));
    assert_eq!(phase(&mut core, S, t), Some(Phase::Idle));
}

#[test]
fn the_count_stays_when_the_error_window_has_passed() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "PreToolUse"), failure(false), failure(false), failure(false)]);
    assert!(view(&mut core, S, t).unwrap().error_loop);
    assert_eq!(shown(&mut core, t), Some(3));

    let later = t + 61_000;
    core.advance(later);
    assert!(!view(&mut core, S, later).unwrap().error_loop);
    assert_eq!(shown(&mut core, later), Some(3));
}
