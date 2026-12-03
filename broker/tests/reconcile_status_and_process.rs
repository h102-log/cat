// 지키는 요구: docs/03 4.3 보정 루프 — hook으로 오지 않는 사건을 메운다.
//  · "PID 생존 확인(강제 종료, `Stop`·`SessionEnd` 누락)": 프로세스가 사라지면 세션을 지운다(수면 확정).
//  · 결정 8.4(선택지 C): Claude Code 상태 파일의 status로 권한 승인을 알아챈다.
//  · Stop 누락: 상태 파일이 idle인데 브로커가 진행 중으로 알고 있으면 Idle로 되돌린다.
mod common;
use cat_broker::reconcile::{Reconciler, parse_status};
use cat_broker::state::{Core, HookEvent, Output, Phase, Registration};
use common::*;

#[test]
fn status_file_is_read_only_for_the_matching_session() {
    // 2.1.335가 쓰는 파일의 모양(쓰는 필드만 남김).
    let text = format!(r#"{{"pid":17276,"sessionId":"{S}","cwd":"C:\\x","kind":"interactive","status":"waiting","waitingFor":"permission prompt","updatedAt":5,"statusUpdatedAt":1796261857619}}"#);
    assert_eq!(parse_status(&text, S), Some(("waiting".to_string(), 1796261857619)));
    assert_eq!(parse_status(&text, "another-session"), None);
}

// 문서화되지 않은 내부 파일이므로 모양이 달라지면 조용히 무시한다.
#[test]
fn unexpected_status_file_is_ignored() {
    assert_eq!(parse_status("", S), None);
    assert_eq!(parse_status("not json", S), None);
    assert_eq!(parse_status(&format!(r#"{{"sessionId":"{S}","status":"busy"}}"#), S), None);
    assert_eq!(parse_status(&format!(r#"{{"sessionId":"{S}","state":"busy","statusUpdatedAt":1}}"#), S), None);
}

fn waiting_for_permission(core: &mut Core) -> u64 {
    feed(core, 1_000, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), ev(S, "PreToolUse"), ev(S, "PermissionRequest")])
}

#[test]
fn busy_after_the_permission_request_means_the_user_answered() {
    let mut core = Core::default();
    let t = waiting_for_permission(&mut core);
    core.on_status(t + 500, S, "busy", t + 400);
    assert_eq!(phase(&mut core, S, t + 500), Some(Phase::Working));
    // 풀린 뒤에는 15초가 지나도 지연으로 가지 않는다.
    assert_eq!(phase(&mut core, S, t + 20_000), Some(Phase::Working));
}

// 권한 요청 전에 적힌 busy(턴 시작 때의 값)는 승인이 아니다.
#[test]
fn busy_from_before_the_permission_request_is_ignored() {
    let mut core = Core::default();
    let t = waiting_for_permission(&mut core);
    core.on_status(t + 500, S, "busy", t - 200);
    assert_eq!(phase(&mut core, S, t + 500), Some(Phase::PermissionWait));
    core.on_status(t + 500, S, "waiting", t + 10);
    assert_eq!(phase(&mut core, S, t + 500), Some(Phase::PermissionWait));
}

#[test]
fn idle_after_the_last_activity_recovers_a_missed_stop() {
    let mut core = Core::default();
    let t = feed(&mut core, 1_000, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit"), agent_ev(S, "SubagentStart", "a1"), ev(S, "PreToolUse")]);
    core.on_status(t + 2_000, S, "idle", t + 1_500);
    let v = view(&mut core, S, t + 2_000).unwrap();
    assert_eq!((v.phase, v.subagents), (Phase::Idle, 0));
}

// 새 프롬프트를 낸 직후에는 파일이 아직 이전 턴의 idle일 수 있다. 그 값으로 되돌리지 않는다.
#[test]
fn idle_from_before_the_last_activity_is_ignored() {
    let mut core = Core::default();
    let t = feed(&mut core, 1_000, &[start(S, "startup", Some(1)), ev(S, "UserPromptSubmit")]);
    core.on_status(t + 300, S, "idle", t - 500);
    assert_eq!(phase(&mut core, S, t + 300), Some(Phase::Thinking));
}

fn registered(pid: u32, status_file: Option<String>) -> HookEvent {
    HookEvent { nyang: Some(Registration { pid: Some(pid), wt_session: None, hwnd: None, status_file }), ..start(S, "startup", None) }
}

#[test]
fn session_of_a_dead_process_is_removed() {
    // 끝난 자식 프로세스. Child를 쥐고 있는 동안에는 PID가 재사용되지 않는다.
    let mut child = std::process::Command::new("cmd").args(["/c", "exit"]).spawn().expect("spawn cmd");
    child.wait().expect("wait");

    let mut core = Core::default();
    core.on_event(0, &registered(child.id(), None));
    let out = Reconciler::default().run(&mut core, 1_000);
    assert_eq!(out, vec![Output::Removed { session_id: S.into() }]);
}

#[test]
fn session_of_a_live_process_stays() {
    let mut core = Core::default();
    core.on_event(0, &registered(std::process::id(), None));
    let mut reconciler = Reconciler::default();
    assert!(reconciler.run(&mut core, 1_000).is_empty());
    assert!(reconciler.run(&mut core, 2_000).is_empty());
    assert_eq!(phase(&mut core, S, 2_000), Some(Phase::Idle));
}

// 보정 루프가 등록된 상태 파일을 실제로 읽어 반영한다.
#[test]
fn reconciler_applies_the_status_file() {
    let path = std::env::temp_dir().join(format!("cat-broker-test-status-{}.json", std::process::id()));
    std::fs::write(&path, format!(r#"{{"sessionId":"{S}","status":"idle","statusUpdatedAt":5000}}"#)).expect("write status file");

    let mut core = Core::default();
    core.on_event(0, &registered(std::process::id(), Some(path.to_string_lossy().into_owned())));
    core.on_event(1_000, &ev(S, "UserPromptSubmit"));
    Reconciler::default().run(&mut core, 6_000);
    let after = phase(&mut core, S, 6_000);
    std::fs::remove_file(&path).ok();
    assert_eq!(after, Some(Phase::Idle));
}
