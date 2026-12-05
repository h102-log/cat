// 스펙: specs/2026-12-05-cat-gravity.md
// A11 브로커의 `rooms` 메시지는 방의 `gravity`가 참일 때만 그 필드를 싣는다
// D9 `rooms` 메시지의 방에 선택 필드 `gravity`(거짓이면 뺌)를 더한다
mod common;
use cat_broker::server::App;
use cat_broker::state::{At, Core, Output, Rect, Room};
use common::*;
use serde_json::{Value, json};

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const WT: u64 = 7;
const RECT: Rect = Rect { x: 2, y: 61, w: 1730, h: 1144 };

fn room(id: &str) -> Room {
    Room::new(id, RECT)
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

fn plain(id: &str) -> Value {
    json!({ "runtime_id": id, "rect": { "x": 2, "y": 61, "w": 1730, "h": 1144 } })
}

#[test]
fn a_room_without_gravity_looks_as_before() {
    assert!(!room("r1").gravity);
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message")), json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")] }));
}

#[test]
fn a_room_with_gravity_says_so_in_the_message_and_the_snapshot() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![Room { gravity: true, ..room("r1") }, room("r2")], Vec::new(), &[]);
    let message = parsed(&rx.try_recv().expect("rooms message"));
    let mut falls = plain("r1");
    falls["gravity"] = json!(true);
    assert_eq!(message, json!({ "type": "rooms", "window": 7, "rooms": [falls, plain("r2")] }));

    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([message]));
}

#[test]
fn turning_gravity_on_or_off_alone_publishes_one_rooms_message() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert!(rx.try_recv().is_ok());

    app.update_rooms(WT, vec![Room { gravity: true, ..room("r1") }]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0]["gravity"], json!(true));
    assert!(rx.try_recv().is_err());
    // 그대로면 다시 나가지 않는다
    app.update_rooms(WT, vec![Room { gravity: true, ..room("r1") }]);
    assert!(rx.try_recv().is_err());
    app.update_rooms(WT, vec![room("r1")]);
    assert!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0].get("gravity").is_none());
    assert!(rx.try_recv().is_err());
}

// 중력은 방(고양이)의 것이다. 켜면서 바닥으로 자리가 바뀌어도 그 방의 세션 메시지는 나가지 않는다.
#[test]
fn turning_gravity_on_sends_no_session_message() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![Room { at: At { x: 0.3, y: 0.2 }, ..room("r1") }]);
    core.bind_tag(0, "nyang:aaaaaaaa", "r1");
    let out = core.set_rooms(10, WT, vec![Room { at: At { x: 0.3, y: At::HOME.y }, gravity: true, ..room("r1") }]);
    assert!(matches!(&out[..], [Output::Rooms { .. }]), "{out:?}");
}

#[test]
fn a_room_read_without_the_field_has_no_gravity() {
    let read: Room = serde_json::from_value(plain("r1")).expect("room");
    assert_eq!(read, room("r1"));
    let mut falls = plain("r1");
    falls["gravity"] = json!(true);
    let read: Room = serde_json::from_value(falls).expect("room");
    assert_eq!(read, Room { gravity: true, ..room("r1") });
}
