// 지키는 요구: docs/03 4.4 세션-창 레지스트리 — "`session_id → WT_SESSION → (창, 표시 문자열, RuntimeId, 사각형)`을 공유 코어에 추가",
// 그리고 4.1 handshake의 표식 `nyang:<short_id>`(1단계 실험 항목 4에서 쓴 session_id 앞 8자).
mod common;
use cat_broker::state::{Core, Output, Pane, Rect, Registration};
use common::*;

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const B: &str = "bbbbbbbb-0000-0000-0000-000000000002";
const C: &str = "cccccccc-0000-0000-0000-000000000003";

fn pane(id: &str) -> Pane {
    Pane { runtime_id: id.into(), rect: Rect { x: 10, y: 20, w: 300, h: 200 } }
}

#[test]
fn session_start_registers_pid_wt_session_and_window() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(4242)));
    let v = view(&mut core, A, 0).unwrap();
    assert_eq!(v.reg, Registration { pid: Some(4242), wt_session: Some(format!("wt-{A}")), hwnd: Some(100), status_file: None });
    assert_eq!(v.tag, "nyang:aaaaaaaa");
    assert_eq!(v.pane, None);
}

// 창과 짝지어지지 않은 세션의 SessionStart 응답에 OSC 2 제목 표식을 실어 보낸다. 짝지어진 뒤에는 보내지 않는다.
#[test]
fn handshake_title_is_requested_until_the_pane_is_bound() {
    let mut core = Core::default();
    let (reply, _) = core.on_event(0, &start(A, "startup", Some(1)));
    assert_eq!(reply.terminal_sequence.as_deref(), Some("\x1b]2;nyang:aaaaaaaa\x07"));
    core.bind_pane(10, A, Some(pane("42.1.4.52")));
    let (reply, _) = core.on_event(20, &start(A, "compact", Some(1)));
    assert_eq!(reply.terminal_sequence, None);
}

#[test]
fn tag_read_from_help_text_finds_the_session() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.on_event(0, &start(B, "startup", Some(2)));
    assert_eq!(core.session_by_tag("nyang:bbbbbbbb"), Some(B));
    assert_eq!(core.session_by_tag("nyang:zzzzzzzz"), None);
}

#[test]
fn binding_a_pane_is_published() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    let out = core.bind_pane(10, A, Some(pane("42.1.4.52")));
    assert!(matches!(&out[..], [Output::Session { view, .. }] if view.pane == Some(pane("42.1.4.52"))));
}

// 실측: /clear는 같은 프로세스에서 SessionEnd(clear) → SessionStart(clear, 새 session_id)를 보낸다.
// 같은 PID로 새 세션이 등록되면 이전 세션을 지우고, 같은 분할 창이므로 창과 이웃 관계를 물려준다.
#[test]
fn new_session_in_the_same_process_inherits_the_pane() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(7)));
    core.on_event(0, &start(C, "startup", Some(8)));
    core.bind_pane(10, A, Some(pane("42.1.4.52")));
    core.set_neighbors(A, vec![C.into()]);
    core.set_neighbors(C, vec![A.into()]);

    core.on_event(100, &ev(A, "SessionEnd"));
    let (reply, out) = core.on_event(150, &start(B, "clear", Some(7)));
    assert!(out.contains(&Output::Removed { session_id: A.into() }));
    assert_eq!(view(&mut core, A, 150), None);
    assert_eq!(view(&mut core, B, 150).unwrap().pane, Some(pane("42.1.4.52")));
    // 이미 창을 아는 세션이므로 handshake를 다시 요청하지 않는다.
    assert_eq!(reply.terminal_sequence, None);

    // 이웃 관계도 양쪽 모두 새 세션으로 이어진다: C의 도구 호출 2회(상승분 30)의 70%가 B에게 들린다.
    core.on_event(200, &ev(C, "PreToolUse"));
    core.on_event(200, &ev(C, "PreToolUse"));
    assert_eq!(levels(&mut core, B, 200).1, 21);
    core.on_event(200, &ev(B, "PreToolUse"));
    core.on_event(200, &ev(B, "PreToolUse"));
    assert_eq!(levels(&mut core, C, 200).1, 21);
}
