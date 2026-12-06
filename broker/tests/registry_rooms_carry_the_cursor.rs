// 스펙: specs/2026-12-06-cursor-proximity.md
// A8 브로커의 `rooms` 메시지는 방의 `cursor`가 있을 때만 그 필드를 싣고, 커서만 바뀌면 `rooms` 메시지 하나만 나가며 세션 메시지는 나가지 않는다
// D7 구역 안의 커서는 `rooms` 메시지의 방에 선택 필드 `cursor`(제자리 칸 기준 도트)로 싣는다
mod common;
use cat_broker::server::App;
use cat_broker::state::{Core, Dot, Output, Rect, Room};
use common::*;
use serde_json::{Value, json};

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const WT: u64 = 7;
const RECT: Rect = Rect { x: 2, y: 61, w: 1730, h: 1144 };

fn room(id: &str) -> Room {
    Room::new(id, RECT)
}

fn near(id: &str, x: i32, y: i32) -> Room {
    Room { cursor: Some(Dot { x, y }), ..room(id) }
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

fn plain(id: &str) -> Value {
    json!({ "runtime_id": id, "rect": { "x": 2, "y": 61, "w": 1730, "h": 1144 } })
}

#[test]
fn a_room_without_a_cursor_looks_as_before() {
    assert_eq!(room("r1").cursor, None);
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message")), json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")] }));
}

#[test]
fn a_room_with_a_cursor_carries_its_dots_in_the_message_and_the_snapshot() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![near("r1", -20, 24), room("r2")], Vec::new(), &[]);
    let message = parsed(&rx.try_recv().expect("rooms message"));
    let mut with = plain("r1");
    with["cursor"] = json!({ "x": -20, "y": 24 });
    assert_eq!(message, json!({ "type": "rooms", "window": 7, "rooms": [with, plain("r2")] }));

    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([message]));
}

#[test]
fn moving_or_clearing_the_cursor_alone_publishes_one_rooms_message() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert!(rx.try_recv().is_ok());

    app.update_rooms(WT, vec![near("r1", 4, 8)]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0]["cursor"], json!({ "x": 4, "y": 8 }));
    assert!(rx.try_recv().is_err());
    // 그대로면 다시 나가지 않는다
    app.update_rooms(WT, vec![near("r1", 4, 8)]);
    assert!(rx.try_recv().is_err());
    app.update_rooms(WT, vec![near("r1", 8, 8)]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0]["cursor"], json!({ "x": 8, "y": 8 }));
    app.update_rooms(WT, vec![room("r1")]);
    assert!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0].get("cursor").is_none());
    assert!(rx.try_recv().is_err());
}

// 커서는 방(고양이)의 것이다. 커서가 움직여도 그 방의 세션 메시지는 나가지 않는다.
#[test]
fn a_moving_cursor_sends_no_session_message() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(0, "nyang:aaaaaaaa", "r1");
    for (n, x) in [-20, -16, 24, 48].into_iter().enumerate() {
        let out = core.set_rooms(10 + n as u64, WT, vec![near("r1", x, 24)]);
        assert!(matches!(&out[..], [Output::Rooms { .. }]), "{out:?}");
    }
    let out = core.set_rooms(20, WT, vec![room("r1")]);
    assert!(matches!(&out[..], [Output::Rooms { .. }]), "{out:?}");
}

#[test]
fn a_room_read_without_the_field_has_no_cursor() {
    let read: Room = serde_json::from_value(plain("r1")).expect("room");
    assert_eq!(read, room("r1"));
    let mut with = plain("r1");
    with["cursor"] = json!({ "x": -4, "y": 0 });
    let read: Room = serde_json::from_value(with).expect("room");
    assert_eq!(read, near("r1", -4, 0));
}
