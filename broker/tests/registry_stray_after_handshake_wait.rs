// 스펙: specs/2026-12-04-wt-overlay-degradation.md
// A1 `pane`이 없는 세션은 생긴 지 2초가 지나면 브로커가 `stray`로 내보내고, 그 전과 짝지어진 뒤에는 그러지 않는다.
//    `stray`가 아닌 세션의 메시지는 지금과 같다
// D5 "매핑 실패"는 브로커가 정한다. `pane` 없이 2초(시작값)가 지난 세션을 `stray`로 내보낸다
mod common;
use cat_broker::state::{Core, HookEvent, Output, Pane, Rect, Registration, Room};
use common::*;
use serde_json::json;

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const B: &str = "bbbbbbbb-0000-0000-0000-000000000002";
const WT: u64 = 7;
const WAIT: u64 = 2_000;

fn room(id: &str) -> Room {
    Room::new(id, Rect { x: 0, y: 0, w: 400, h: 240 })
}

/// 그 방에 짝지어진 세션의 `pane`.
fn pane(id: &str) -> Pane {
    Pane { runtime_id: id.into(), rect: Rect { x: 0, y: 0, w: 400, h: 240 } }
}

fn stray(core: &mut Core, session: &str, now: u64) -> bool {
    view(core, session, now).expect("session exists").stray
}

/// 내보낸 것 가운데 그 세션의 `stray` 값들.
fn announced(outputs: &[Output], session: &str) -> Vec<bool> {
    outputs
        .iter()
        .filter_map(|o| match o {
            Output::Session { view, .. } if view.session_id == session => Some(view.stray),
            _ => None,
        })
        .collect()
}

#[test]
fn a_session_without_a_pane_is_announced_stray_once_the_wait_has_passed() {
    let mut core = Core::default();
    let (_, started) = core.on_event(1_000, &start(A, "startup", Some(1)));
    assert_eq!(announced(&started, A), [false]);
    // 시간만 흘러 바뀌는 값이라 보정 주기(`advance`)가 내보낸다
    assert_eq!(core.advance(1_000 + WAIT - 1), []);
    assert_eq!(announced(&core.advance(1_000 + WAIT), A), [true]);
    assert!(stray(&mut core, A, 1_000 + WAIT));
    // 한 번만 내보낸다
    assert_eq!(core.advance(1_000 + WAIT + 1_000), []);
}

#[test]
fn a_session_paired_within_the_wait_is_never_stray() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(400, "nyang:aaaaaaaa", "r1");
    assert_eq!(core.advance(60_000), []);
    assert!(!stray(&mut core, A, 60_000));
}

#[test]
fn a_stray_session_stops_being_stray_when_it_is_paired() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.advance(WAIT);
    assert!(stray(&mut core, A, WAIT));
    core.set_rooms(WAIT, WT, vec![room("r1")]);
    let out = core.bind_tag(WAIT + 500, "nyang:aaaaaaaa", "r1");
    assert_eq!(announced(&out, A), [false]);
    assert!(matches!(&out[..], [Output::Session { view, .. }] if view.pane == Some(pane("r1"))));
}

// 같은 방에 다른 세션의 표식이 뜨면 먼저 있던 세션은 방을 잃는다. 그때부터 다시 2초를 센다.
#[test]
fn a_session_that_loses_its_room_waits_again_before_it_is_stray() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(100, "nyang:aaaaaaaa", "r1");
    core.on_event(10_000, &start(B, "startup", Some(2)));
    core.bind_tag(10_000, "nyang:bbbbbbbb", "r1");
    assert!(!stray(&mut core, A, 10_000 + WAIT - 1));
    assert!(stray(&mut core, A, 10_000 + WAIT));
    assert!(!stray(&mut core, B, 10_000 + WAIT));
}

// 같은 프로세스에서 /clear로 세션이 바뀌면 앞 세션이 기다린 시간을 물려받는다. 창 하단의 고양이가 2초 동안 사라지지 않는다.
#[test]
fn a_cleared_session_inherits_the_wait() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.advance(WAIT);
    let (_, out) = core.on_event(WAIT + 100, &start(B, "clear", Some(1)));
    assert_eq!(announced(&out, B), [true]);
}

// A3 `wt_session`이 없는 세션도 같다 (05의 4.3.6): 기본 터미널 경로로 열린 창에는 `WT_SESSION`이 없다.
// 짝짓기는 표식만 보므로 그런 세션도 방과 짝지어지고, 짝짓지 못하면 2초 뒤 `stray`가 된다.
#[test]
fn a_session_without_wt_session_is_paired_by_its_tag_or_goes_stray() {
    let bare = |session: &str, pid: u32| HookEvent {
        nyang: Some(Registration { pid: Some(pid), wt_session: None, hwnd: Some(100), status_file: None }),
        ..start(session, "startup", None)
    };
    let mut core = Core::default();
    let (reply, _) = core.on_event(0, &bare(A, 1));
    assert_eq!(reply.terminal_sequence.as_deref(), Some("\u{1b}]2;nyang:aaaaaaaa\u{7}"));
    core.on_event(0, &bare(B, 2));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(400, "nyang:aaaaaaaa", "r1");
    assert_eq!(view(&mut core, A, WAIT).unwrap().pane, Some(pane("r1")));
    assert!(!stray(&mut core, A, WAIT));
    assert!(stray(&mut core, B, WAIT));
}

#[test]
fn only_a_stray_session_carries_the_stray_field() {
    let mut core = Core::default();
    let (_, started) = core.on_event(0, &start(A, "startup", Some(1)));
    let fresh = serde_json::to_value(&started[0]).unwrap();
    assert_eq!(fresh.get("stray"), None);
    let late = serde_json::to_value(&core.advance(WAIT)[0]).unwrap();
    assert_eq!(late["stray"], json!(true));
    // 그 밖의 필드는 그대로다
    let mut without = late.clone();
    without.as_object_mut().unwrap().remove("stray");
    assert_eq!(without, fresh);
}
