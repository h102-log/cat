// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A11 브로커는 `rooms`의 방마다 선택 필드 `extras`(비면 뺌)를 그대로 싣는다. 더한 것만 바뀌면 `rooms`만 나가고 `session`은
//     나가지 않으며, 그대로면 다시 나가지 않는다
// D4 추적 스레드가 방마다 더한 것의 목록 `[{id, kind, at, held, pets}]`를 메모리에 두고 `rooms` 메시지에 싣는다
mod common;
use cat_broker::server::App;
use cat_broker::state::{At, Core, Extra, ExtraKind, Output, Rect, Room};
use common::*;
use serde_json::{Value, json};

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const WT: u64 = 7;
const RECT: Rect = Rect { x: 2, y: 61, w: 1730, h: 1144 };
const FLOOR: At = At { x: 0.25, y: 1.0 };

fn room(id: &str) -> Room {
    Room::new(id, RECT)
}

fn with(id: &str, extras: Vec<Extra>) -> Room {
    Room { extras, ..room(id) }
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

fn plain(id: &str) -> Value {
    json!({ "runtime_id": id, "rect": { "x": 2, "y": 61, "w": 1730, "h": 1144 } })
}

#[test]
fn a_room_with_nothing_added_looks_as_before() {
    assert!(room("r1").extras.is_empty());
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![with("r1", Vec::new())], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message")), json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")] }));
}

#[test]
fn added_things_ride_their_room_in_the_message_and_the_snapshot() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    let extras = vec![
        Extra::new(1, ExtraKind::Cat, FLOOR),
        Extra { held: true, ..Extra::new(2, ExtraKind::Box, At { x: 0.75, y: 0.5 }) },
        Extra { pets: 3, ..Extra::new(4, ExtraKind::Cup, At::HOME) },
        Extra::new(5, ExtraKind::ToyMouse, At { x: 0.0, y: 1.0 }),
    ];
    app.update_window(WT, vec![with("r1", extras), room("r2")], Vec::new(), &[]);
    let message = parsed(&rx.try_recv().expect("rooms message"));
    let mut first = plain("r1");
    // 놓인 자리는 제자리여도 늘 싣고, 쥠과 클릭 횟수는 기본값이면 뺀다
    first["extras"] = json!([
        { "id": 1, "kind": "cat", "at": { "x": 0.25, "y": 1.0 } },
        { "id": 2, "kind": "box", "at": { "x": 0.75, "y": 0.5 }, "held": true },
        { "id": 4, "kind": "cup", "at": { "x": 0.5, "y": 1.0 }, "pets": 3 },
        { "id": 5, "kind": "toy_mouse", "at": { "x": 0.0, "y": 1.0 } },
    ]);
    assert_eq!(message, json!({ "type": "rooms", "window": 7, "rooms": [first, plain("r2")] }));

    // 나중에 붙은 엔진도 같은 목록을 받는다
    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([message]));
}

#[test]
fn adding_moving_and_removing_each_publish_one_rooms_message_and_the_same_list_none() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert!(rx.try_recv().is_ok());

    let cat = Extra::new(1, ExtraKind::Cat, FLOOR);
    app.update_rooms(WT, vec![with("r1", vec![cat.clone()])]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0]["extras"][0]["id"], json!(1));
    assert!(rx.try_recv().is_err());
    // 그대로면 다시 나가지 않는다
    app.update_rooms(WT, vec![with("r1", vec![cat.clone()])]);
    assert!(rx.try_recv().is_err());

    // 쥠, 자리, 클릭 횟수, 하나 더, 하나 지움, 전부 지움이 각각 한 번씩 나간다
    let steps = [
        vec![Extra { held: true, ..cat.clone() }],
        vec![Extra { at: At { x: 0.5, y: 1.0 }, ..cat.clone() }],
        vec![Extra { pets: 1, ..cat.clone() }],
        vec![cat.clone(), Extra::new(2, ExtraKind::Cup, FLOOR)],
        vec![Extra::new(2, ExtraKind::Cup, FLOOR)],
        Vec::new(),
    ];
    for extras in steps {
        app.update_rooms(WT, vec![with("r1", extras.clone())]);
        let message = parsed(&rx.try_recv().expect("rooms message"));
        assert_eq!(message["rooms"][0].get("extras").is_some(), !extras.is_empty(), "{message}");
        assert!(rx.try_recv().is_err(), "{extras:?}");
    }
}

// 더한 것은 방의 것이다. 더하고 지워도 그 방의 세션 메시지는 나가지 않는다.
#[test]
fn added_things_send_no_session_message() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(0, "nyang:aaaaaaaa", "r1");
    let lists = [vec![Extra::new(1, ExtraKind::Cat, FLOOR)], vec![Extra { held: true, ..Extra::new(1, ExtraKind::Cat, FLOOR) }], Vec::new()];
    for (step, extras) in lists.into_iter().enumerate() {
        let out = core.set_rooms(10 + step as u64, WT, vec![with("r1", extras)]);
        assert!(matches!(&out[..], [Output::Rooms { .. }]), "{out:?}");
    }
}

#[test]
fn a_room_read_without_the_field_has_nothing_added_and_an_unknown_kind_is_refused() {
    let read: Room = serde_json::from_value(plain("r1")).expect("room");
    assert_eq!(read, room("r1"));
    let mut value = plain("r1");
    value["extras"] = json!([{ "id": 7, "kind": "toy_mouse", "at": { "x": 0.25, "y": 1.0 } }]);
    let read: Room = serde_json::from_value(value).expect("room");
    assert_eq!(read, with("r1", vec![Extra::new(7, ExtraKind::ToyMouse, FLOOR)]));
    let mut value = plain("r1");
    value["extras"] = json!([{ "id": 7, "kind": "dog", "at": { "x": 0.25, "y": 1.0 } }]);
    assert!(serde_json::from_value::<Room>(value).is_err());
}
