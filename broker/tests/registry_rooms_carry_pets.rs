// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// A10 브로커는 `pets`가 0이면 JSON에서 뺀다. 그 방의 `pets`를 1 올린 `rooms`가 나간다
// D5 클릭 횟수는 추적 스레드가 방마다 세어 `rooms` 메시지의 선택 필드 `pets`(0이면 뺌)로 싣는다. 방 목록은 상태라서
//    다시 받아도 엔진이 두 번 띄우지 않는다
mod common;
use cat_broker::server::App;
use cat_broker::state::{Core, Output, Rect, Room};
use common::*;
use serde_json::{Value, json};

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const WT: u64 = 7;
const RECT: Rect = Rect { x: 2, y: 61, w: 1730, h: 1144 };

fn room(id: &str) -> Room {
    Room::new(id, RECT)
}

fn petted(id: &str, pets: u32) -> Room {
    Room { pets, ..room(id) }
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

fn plain(id: &str) -> Value {
    json!({ "runtime_id": id, "rect": { "x": 2, "y": 61, "w": 1730, "h": 1144 } })
}

#[test]
fn a_room_never_clicked_looks_as_before() {
    assert_eq!(room("r1").pets, 0);
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![petted("r1", 0)], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message")), json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")] }));
}

#[test]
fn a_clicked_room_carries_its_count_in_the_message_and_the_snapshot() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![petted("r1", 3), room("r2")], Vec::new(), &[]);
    let message = parsed(&rx.try_recv().expect("rooms message"));
    let mut with = plain("r1");
    with["pets"] = json!(3);
    assert_eq!(message, json!({ "type": "rooms", "window": 7, "rooms": [with, plain("r2")] }));

    // 나중에 붙은 엔진도 같은 횟수를 받는다. 처음 보는 값이라 ♥를 띄우지 않는다
    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([message]));
}

#[test]
fn a_click_alone_publishes_one_rooms_message_and_the_same_count_none() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert!(rx.try_recv().is_ok());

    app.update_rooms(WT, vec![petted("r1", 1)]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0]["pets"], json!(1));
    assert!(rx.try_recv().is_err());
    // 그대로면 다시 나가지 않는다
    app.update_rooms(WT, vec![petted("r1", 1)]);
    assert!(rx.try_recv().is_err());
    app.update_rooms(WT, vec![petted("r1", 2)]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0]["pets"], json!(2));
    assert!(rx.try_recv().is_err());
}

// 클릭은 방(고양이)의 것이다. 클릭해도 그 방의 세션 메시지는 나가지 않는다.
#[test]
fn a_click_sends_no_session_message() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(0, "nyang:aaaaaaaa", "r1");
    for pets in 1..4 {
        let out = core.set_rooms(10 + pets as u64, WT, vec![petted("r1", pets)]);
        assert!(matches!(&out[..], [Output::Rooms { .. }]), "{out:?}");
    }
}

#[test]
fn a_room_read_without_the_field_was_never_clicked() {
    let read: Room = serde_json::from_value(plain("r1")).expect("room");
    assert_eq!(read, room("r1"));
    let mut with = plain("r1");
    with["pets"] = json!(4);
    let read: Room = serde_json::from_value(with).expect("room");
    assert_eq!(read, petted("r1", 4));
}
