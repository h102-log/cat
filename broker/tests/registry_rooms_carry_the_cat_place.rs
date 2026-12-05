// 스펙: specs/2026-12-05-cat-drag.md
// A5 `rooms` 메시지와 스냅숏은 `at`·`held`를 싣고 기본값이면 지금과 같은 JSON이다. 자리만 바뀌면 `rooms`만 나가고 `session`은 나가지 않는다
//    (이 파일은 앞 문장, registry_dragging_a_cat_sends_no_session_message.rs가 뒤 문장)
// D5 `rooms` 메시지의 방마다 선택 필드 `at`(기본값이면 뺌)과 `held`(끄는 동안)를 싣는다
use cat_broker::server::App;
use cat_broker::state::{At, Rect, Room, Tab};
use serde_json::{Value, json};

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
fn a_room_at_the_first_home_and_not_held_looks_as_before() {
    assert_eq!(room("r1").at, At::HOME);
    assert_eq!(At::HOME, At { x: 0.5, y: 1.0 });
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message")), json!({ "type": "rooms", "window": 7, "rooms": [plain("r1")] }));
}

#[test]
fn a_moved_room_carries_its_place_and_a_held_one_says_so() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    let moved = Room { at: At { x: 0.25, y: 0.5 }, held: true, ..room("r1") };
    app.update_window(WT, vec![moved, room("r2")], Vec::new(), &[]);
    let message = parsed(&rx.try_recv().expect("rooms message"));
    let mut held = plain("r1");
    held["at"] = json!({ "x": 0.25, "y": 0.5 });
    held["held"] = json!(true);
    assert_eq!(message, json!({ "type": "rooms", "window": 7, "rooms": [held, plain("r2")] }));

    // 새 구독자의 스냅숏에도 같은 모습으로 실린다
    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([message]));
}

#[test]
fn a_changed_place_alone_publishes_one_rooms_message() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert!(rx.try_recv().is_ok());

    let at = At { x: 1.0, y: 0.0 };
    app.update_window(WT, vec![Room { at, ..room("r1") }], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0]["at"], json!({ "x": 1.0, "y": 0.0 }));
    // 같은 자리
    app.update_window(WT, vec![Room { at, ..room("r1") }], Vec::new(), &[]);
    assert!(rx.try_recv().is_err());
    // 쥐었다 놓는 것도 변화다
    app.update_window(WT, vec![Room { at, held: true, ..room("r1") }], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0]["held"], json!(true));
    app.update_window(WT, vec![Room { at, ..room("r1") }], Vec::new(), &[]);
    assert!(parsed(&rx.try_recv().expect("rooms message"))["rooms"][0].get("held").is_none());
}

// 끄는 동안에는 분할 창을 다시 읽지 않고 방만 다시 알린다. 가려진 탭은 그대로 남아야 한다.
#[test]
fn update_rooms_keeps_the_hidden_tabs() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    let tab = Tab { runtime_id: "t2".into(), rect: Rect { x: 376, y: 13, w: 360, h: 48 }, panes: vec!["r5".into()] };
    app.update_window(WT, vec![room("r1")], vec![tab], &[]);
    let before = parsed(&rx.try_recv().expect("rooms message"));

    app.update_rooms(WT, vec![Room { at: At { x: 0.0, y: 1.0 }, held: true, ..room("r1") }]);
    let after = parsed(&rx.try_recv().expect("rooms message"));
    assert_eq!(after["tabs"], before["tabs"]);
    assert_eq!(after["rooms"][0]["at"], json!({ "x": 0.0, "y": 1.0 }));
    assert!(rx.try_recv().is_err());
}
