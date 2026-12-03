// 지키는 요구: docs/03 5.1 "상태별 감지 규칙 표"의 "반영 후 규칙 (제안)" 열 — hook 이벤트로 세션의 상태를 판별한다.
// 문서와 다르게 둔 곳(PostToolBatch로 Thinking 진입, Interrupt hook으로 Esc 복귀)은 broker/README.md에 근거가 있다.
mod common;
use cat_broker::state::{Core, HookEvent, Output, Phase};
use common::*;

// 5.1 Idle 행: "`SessionStart`(startup/resume/clear) 또는 주 세션의 `Stop`으로 Idle."
#[test]
fn session_start_and_stop_make_idle() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1))]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Idle));
    let t = feed(&mut core, t, &[ev(S, "UserPromptSubmit"), ev(S, "Stop")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Idle));
}

// 5.1 Idle 행은 startup/resume/clear만 적는다. compact는 턴 중에 오므로 진행 중인 상태를 지우지 않는다.
#[test]
fn session_start_compact_keeps_the_running_turn() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), start(S, "compact", Some(1))]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Thinking));
}

// 5.1 Thinking 행: 진입은 "`UserPromptSubmit` 직후", 종료는 "`PreToolUse`, `Stop`".
// 도구 호출 사이의 생각 구간은 PostToolBatch(도구 묶음이 끝나고 다음 모델 요청 직전)로 잡는다.
#[test]
fn thinking_between_prompt_and_tools() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Thinking));
    let t = feed(&mut core, t, &[ev(S, "PreToolUse")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Working));
    let t = feed(&mut core, t, &[ev(S, "PostToolBatch")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Thinking));
    let t = feed(&mut core, t, &[ev(S, "PreToolUse")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Working));
}

// 5.1 Permission 대기 행: "진입: `PermissionRequest` 또는 `Notification`(`permission_prompt`, `elicitation_dialog`).
// 해제: 다음 `PreToolUse`. `idle_prompt`는 제외"
#[test]
fn permission_wait_enters_and_leaves() {
    for entering in [ev(S, "PermissionRequest"), notification(S, "permission_prompt"), notification(S, "elicitation_dialog")] {
        let mut core = Core::default();
        let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "PreToolUse"), entering]);
        assert_eq!(phase(&mut core, S, t), Some(Phase::PermissionWait));
        let t = feed(&mut core, t, &[ev(S, "PreToolUse")]);
        assert_eq!(phase(&mut core, S, t), Some(Phase::Working));
    }
}

#[test]
fn idle_prompt_notification_is_not_permission() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), notification(S, "idle_prompt")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Idle));
}

// 5.1 Permission 지연 행: "15초 타이머 유지" (계획서 v2 3.5 "대기 진입 후 15초 경과").
#[test]
fn permission_becomes_late_after_15_seconds() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "PreToolUse"), ev(S, "PermissionRequest")]);
    assert_eq!(phase(&mut core, S, t + 14_999), Some(Phase::PermissionWait));
    // 권한 요청 6초 뒤에 오는 permission_prompt 알림은 타이머를 다시 시작하지 않는다.
    core.on_event(t + 6_000, &notification(S, "permission_prompt"));
    // 시간이 흘러 바뀐 것도 변화로 내보낸다.
    let late = core.advance(t + 15_000);
    assert!(matches!(&late[..], [Output::Session { view, .. }] if view.phase == Phase::PermissionLate));
}

// 결정 8.4: 승인된 도구가 끝나면(다음 PreToolUse를 기다리지 않고) 권한 대기를 푼다.
#[test]
fn permission_ends_when_the_approved_tool_finishes() {
    for finishing in [ev(S, "PostToolBatch"), ev(S, "PostToolUseFailure"), ev(S, "Stop"), ev(S, "Interrupt")] {
        let mut core = Core::default();
        let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "PreToolUse"), ev(S, "PermissionRequest")]);
        let t = feed(&mut core, t + 20_000, &[finishing]);
        let after = phase(&mut core, S, t).unwrap();
        assert!(!matches!(after, Phase::PermissionWait | Phase::PermissionLate), "{after:?}");
    }
}

// 5.1 Error 루프 행: "카운트 근거를 `PostToolUseFailure`·`StopFailure`로 교체, 60초 안에 3회 이상이면 Error 루프."
#[test]
fn error_loop_needs_three_failures_within_60_seconds() {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    core.on_event(1_000, &ev(S, "PostToolUseFailure"));
    core.on_event(2_000, &ev(S, "PostToolUseFailure"));
    assert!(!view(&mut core, S, 2_000).unwrap().error_loop);
    core.on_event(30_000, &ev(S, "StopFailure"));
    assert!(view(&mut core, S, 30_000).unwrap().error_loop);
    // 첫 실패가 60초 창을 벗어나면 풀린다.
    assert!(view(&mut core, S, 60_999).unwrap().error_loop);
    assert!(!view(&mut core, S, 61_000).unwrap().error_loop);
}

// 사용자가 끊어서 난 실패(is_interrupt)는 오류로 세지 않는다.
#[test]
fn interrupted_tool_is_not_an_error() {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    for t in [1_000, 2_000, 3_000] {
        core.on_event(t, &HookEvent { is_interrupt: Some(true), ..ev(S, "PostToolUseFailure") });
    }
    assert!(!view(&mut core, S, 3_000).unwrap().error_loop);
}

// StopFailure는 턴이 API 오류로 끝난 것이므로 Stop처럼 주 세션을 쉬게 한다.
#[test]
fn stop_failure_ends_the_turn() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "StopFailure")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Idle));
}

// 5.1 서브에이전트 행: "`SubagentStop`을 `Stop`과 구분해 Idle로 바꾸지 않음."
#[test]
fn subagent_stop_does_not_make_idle() {
    let mut core = Core::default();
    let t = feed(
        &mut core,
        0,
        &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), agent_ev(S, "SubagentStart", "a1"), agent_ev(S, "PreToolUse", "a1"), agent_ev(S, "SubagentStop", "a1")],
    );
    assert_eq!(phase(&mut core, S, t), Some(Phase::Thinking));
    assert_eq!(view(&mut core, S, t).unwrap().subagents, 0);
}

// 실측(Claude Code 2.1.335): 서브에이전트는 백그라운드로 돌아 주 세션의 Stop이 먼저 온다. 서브에이전트가 남아 있으면 Idle이 아니다.
#[test]
fn main_stop_with_running_subagent_is_not_idle() {
    let mut core = Core::default();
    let t = feed(
        &mut core,
        0,
        &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), agent_ev(S, "SubagentStart", "a1"), ev(S, "Stop"), agent_ev(S, "PreToolUse", "a1")],
    );
    assert_eq!(phase(&mut core, S, t), Some(Phase::Working));
    assert_eq!(view(&mut core, S, t).unwrap().subagents, 1);
    let t = feed(&mut core, t, &[agent_ev(S, "SubagentStop", "a1")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Idle));
}

// 실측: 턴이 끝난 뒤 SubagentStart 없이 SubagentStop만 오는 내부 에이전트가 있다. 상태를 바꾸지 않는다.
#[test]
fn unknown_subagent_stop_is_ignored() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), agent_ev(S, "SubagentStop", "internal")]);
    assert_eq!(phase(&mut core, S, t), Some(Phase::Thinking));
}

// 03 문서 4.3: "중단 후 대기로 복귀하는 것은 필수." Esc 중단은 Interrupt hook으로 받는다.
#[test]
fn interrupt_returns_to_idle() {
    let mut core = Core::default();
    let t = feed(
        &mut core,
        0,
        &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), agent_ev(S, "SubagentStart", "a1"), ev(S, "PreToolUse"), ev(S, "PermissionRequest"), ev(S, "Interrupt")],
    );
    assert_eq!(phase(&mut core, S, t), Some(Phase::Idle));
}

// 5.1 수면/종료 행: "`SessionEnd` 수신 후 보정 루프가 PID 소멸을 확인하면 수면 확정."
#[test]
fn session_end_waits_for_the_process_to_go() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit")]);
    let (_, out) = core.on_event(t + 100, &ev(S, "SessionEnd"));
    assert!(!out.iter().any(|o| matches!(o, Output::Removed { .. })));
    assert_eq!(phase(&mut core, S, t + 100), Some(Phase::Idle));
    assert_eq!(core.remove(S), vec![Output::Removed { session_id: S.into() }]);
    assert_eq!(phase(&mut core, S, t + 200), None);
}

// PID를 등록하지 못한 세션은 종료를 따로 확인할 수 없으므로 SessionEnd에서 바로 지운다.
#[test]
fn session_end_without_pid_removes_at_once() {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[ev(S, "UserPromptSubmit")]);
    let (_, out) = core.on_event(t + 100, &ev(S, "SessionEnd"));
    assert!(out.contains(&Output::Removed { session_id: S.into() }));
}

// 끝을 알리는 이벤트만으로는 모르는 세션을 만들지 않는다(지운 세션의 뒤늦은 이벤트로 되살아나지 않게).
#[test]
fn ending_events_do_not_create_sessions() {
    let mut core = Core::default();
    for name in ["Stop", "SubagentStop", "SessionEnd", "Interrupt", "Notification", "PostToolUseFailure", "StopFailure"] {
        core.on_event(100, &ev(S, name));
        assert_eq!(phase(&mut core, S, 100), None, "{name}");
    }
}

// 상태가 바뀔 때만 내보낸다.
#[test]
fn emits_only_on_change() {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    let (_, first) = core.on_event(100, &ev(S, "UserPromptSubmit"));
    assert_eq!(first.len(), 1);
    assert!(core.advance(200).is_empty());
}
