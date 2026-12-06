// 스펙: specs/2026-12-06-work-rhythm.md
// A2 브로커: `rooms` 메시지의 방 `typing`과 창 단위 `away`·`nudges`를 오버레이가 준 대로 내보낸다
// D2 마지막 키 입력 뒤 1.5초 동안 `rooms` 메시지의 그 방에 선택 필드 `typing`(거짓이면 뺌)을 싣는다
// D4 오버레이는 PC 전체의 값을 `rooms` 메시지의 창 단위 선택 필드 `away`(거짓이면 뺌)로 모든 창에 싣는다
// D5 `nudges`는 `away`와 같이 창 단위 선택 필드(0이면 뺌)다
mod common;
use cat_broker::server::App;
use cat_broker::state::{Core, Output, Presence, Rect, Room};
use common::*;
use serde_json::{Value, json};

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const WT: u64 = 7;
const OTHER: u64 = 8;
const RECT: Rect = Rect { x: 2, y: 61, w: 1730, h: 1144 };

fn room(id: &str) -> Room {
    Room::new(id, RECT)
}

fn typed(id: &str) -> Room {
    Room { typing: true, ..room(id) }
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

fn plain(id: &str) -> Value {
    json!({ "runtime_id": id, "rect": { "x": 2, "y": 61, "w": 1730, "h": 1144 } })
}

fn drain(rx: &mut tokio::sync::broadcast::Receiver<String>) -> Vec<Value> {
    std::iter::from_fn(|| rx.try_recv().ok()).map(|text| parsed(&text)).collect()
}

#[test]
fn rooms_without_typing_away_or_nudges_look_as_before() {
    assert!(!room("r1").typing);
    assert_eq!(Presence::default(), Presence { away: false, nudges: 0 });
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert_eq!(drain(&mut rx), [json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")] })]);
}

#[test]
fn a_typed_room_carries_typing_in_the_message_and_the_snapshot() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![typed("r1"), room("r2")], Vec::new(), &[]);
    let mut with = plain("r1");
    with["typing"] = json!(true);
    let message = json!({ "type": "rooms", "window": 7, "rooms": [with, plain("r2")] });
    assert_eq!(drain(&mut rx), [message.clone()]);

    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([message]));
}

#[test]
fn typing_alone_publishes_one_rooms_message_and_the_same_value_none() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    drain(&mut rx);

    app.update_rooms(WT, vec![typed("r1")]);
    let out = drain(&mut rx);
    assert_eq!(out.len(), 1, "{out:?}");
    assert_eq!(out[0]["rooms"][0]["typing"], json!(true));
    app.update_rooms(WT, vec![typed("r1")]);
    assert_eq!(drain(&mut rx), Vec::<Value>::new());
    // 1.5초가 지나 빠지면 예전 모양으로 한 번
    app.update_rooms(WT, vec![room("r1")]);
    assert_eq!(drain(&mut rx), [json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")] })]);
}

#[test]
fn away_and_nudges_ride_the_rooms_message_of_every_window_and_the_snapshot() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    app.update_window(OTHER, vec![room("r2")], Vec::new(), &[]);
    drain(&mut rx);

    app.update_presence(Presence { away: true, nudges: 2 });
    let out = drain(&mut rx);
    assert_eq!(
        out,
        [
            json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")], "away": true, "nudges": 2 }),
            json!({ "type": "rooms", "window": 8, "rooms": [plain("r2")], "away": true, "nudges": 2 }),
        ]
    );
    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!(out));

    // 방이 바뀌어 나가는 메시지에도 그대로 실린다
    app.update_rooms(WT, vec![typed("r1")]);
    let out = drain(&mut rx);
    assert_eq!((out.len(), &out[0]["away"], &out[0]["nudges"]), (1, &json!(true), &json!(2)));
}

#[test]
fn presence_alone_publishes_rooms_once_per_window_and_the_same_value_none() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    app.update_window(OTHER, vec![room("r2")], Vec::new(), &[]);
    drain(&mut rx);

    app.update_presence(Presence::default());
    assert_eq!(drain(&mut rx), Vec::<Value>::new());
    app.update_presence(Presence { away: false, nudges: 1 });
    assert_eq!(drain(&mut rx).iter().map(|m| (m["window"].clone(), m["nudges"].clone())).collect::<Vec<_>>(), [(json!(7), json!(1)), (json!(8), json!(1))]);
    app.update_presence(Presence { away: false, nudges: 1 });
    assert_eq!(drain(&mut rx), Vec::<Value>::new());
    // 입력이 돌아와 자리 비움이 풀리면 `away`가 빠진다. `nudges`는 늘기만 하는 값이라 그대로 실린다
    app.update_presence(Presence { away: true, nudges: 1 });
    drain(&mut rx);
    app.update_presence(Presence { away: false, nudges: 1 });
    assert_eq!(drain(&mut rx)[0], json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")], "nudges": 1 }));
}

#[test]
fn a_window_seen_later_gets_the_presence_set_before() {
    let mut core = Core::default();
    assert_eq!(core.set_presence(Presence { away: true, nudges: 0 }), []);
    let out = core.set_rooms(10, WT, vec![room("r1")]);
    assert_eq!(serde_json::to_value(&out[0]).unwrap(), json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")], "away": true }));
}

// 타자·자리 비움·조르기는 방과 창의 일이다. 그 값만 바뀌면 세션 메시지는 나가지 않는다(엔진은 새 세션 메시지를
// 그 세션에 무언가 일어난 것으로 보고 1분 멈춤 시계를 다시 센다).
#[test]
fn typing_away_and_nudges_send_no_session_message() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(0, "nyang:aaaaaaaa", "r1");
    let out = core.set_rooms(10, WT, vec![typed("r1")]);
    assert!(matches!(&out[..], [Output::Rooms { .. }]), "{out:?}");
    let out = core.set_rooms(20, WT, vec![room("r1")]);
    assert!(matches!(&out[..], [Output::Rooms { .. }]), "{out:?}");
    for presence in [Presence { away: true, nudges: 0 }, Presence { away: false, nudges: 0 }, Presence { away: false, nudges: 1 }] {
        let out = core.set_presence(presence);
        assert!(matches!(&out[..], [Output::Rooms { .. }]), "{out:?}");
    }
}

#[test]
fn a_room_read_without_the_field_is_not_typed() {
    let read: Room = serde_json::from_value(plain("r1")).expect("room");
    assert_eq!(read, room("r1"));
    let mut with = plain("r1");
    with["typing"] = json!(true);
    let read: Room = serde_json::from_value(with).expect("room");
    assert_eq!(read, typed("r1"));
}
