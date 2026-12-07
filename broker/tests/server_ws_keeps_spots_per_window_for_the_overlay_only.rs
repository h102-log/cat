// 스펙: specs/2026-12-06-cursor-follow.md
// A3 브로커: ws로 받은 `spots`를 창마다 저장해 오버레이가 읽게 하고 다른 클라이언트에 내보내지 않으며, 형식이 틀린 메시지는
//    버리되 연결을 끊지 않는다
// D4 웹뷰 호스트가 제자리를 떠난 방 고양이의 가로 자리(도트)를 ws로 브로커에 보내고
//    (`{"type":"spots","window":…,"rooms":[{"runtime_id","x"}]}`, 창마다 목록 통째로), 추적 스레드가 히트 박스의 칸을 그만큼 옮긴다
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use cat_broker::server::{App, router};
use cat_broker::state::{Rect, Room, Spot};
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use tokio_tungstenite::tungstenite::Message;

const TOKEN: &str = "test-token";
const RECT: Rect = Rect { x: 2, y: 61, w: 1730, h: 1144 };

fn app() -> Arc<App> {
    App::new(TOKEN.into(), None, None)
}

/// 웹뷰 호스트가 보내는 `spots` 메시지.
fn spots(window: u64, rooms: &[(&str, i32)]) -> String {
    let rooms: Vec<Value> = rooms.iter().map(|(id, x)| json!({ "runtime_id": id, "x": x })).collect();
    json!({ "type": "spots", "window": window, "rooms": rooms }).to_string()
}

fn spot(id: &str, x: i32) -> Spot {
    Spot::new(id, x, 0)
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

#[test]
fn spots_are_kept_per_window_and_each_list_replaces_the_last_one_whole() {
    let app = app();
    assert!(app.spots(7).is_empty());
    app.hear(1, &spots(7, &[("r1", -20), ("r2", 12)]));
    app.hear(1, &spots(8, &[("r9", 4)]));
    assert_eq!(app.spots(7), [spot("r1", -20), spot("r2", 12)]);
    assert_eq!(app.spots(8), [spot("r9", 4)]);
    // 목록은 통째로 바뀐다: 빠진 r2는 제자리로 돌아온 것이다. 다른 창은 그대로다
    app.hear(1, &spots(7, &[("r1", -16)]));
    assert_eq!(app.spots(7), [spot("r1", -16)]);
    assert_eq!(app.spots(8), [spot("r9", 4)]);
}

// 스펙: specs/2026-12-07-text-cat-tower.md
// A11 `spots`의 방마다 선택 필드 `y`(제자리 바닥에서 위로 잰 도트)를 받는다. 없으면 0이고, 0이면 다시 실을 때 뺀다
// D8 글자 줄 위에 올라 있거나 뛰는 고양이는 세로 자리도 알려, 잡히는 칸이 그려진 몸을 세로로도 따라간다
#[test]
fn a_spot_carries_how_high_the_cat_is_and_leaves_it_out_on_the_floor() {
    let app = app();
    app.hear(1, &json!({ "type": "spots", "window": 7, "rooms": [{ "runtime_id": "r1", "x": -20, "y": 55 }, { "runtime_id": "r2", "x": 12 }] }).to_string());
    assert_eq!(app.spots(7), [Spot::new("r1", -20, 55), spot("r2", 12)]);
    assert_eq!(serde_json::to_value(app.spots(7)).unwrap(), json!([{ "runtime_id": "r1", "x": -20, "y": 55 }, { "runtime_id": "r2", "x": 12 }]));
    // 높이만 바뀌어도 바뀐 것이다
    let told = Arc::new(AtomicUsize::new(0));
    let counter = told.clone();
    app.on_spots(move || {
        counter.fetch_add(1, Ordering::SeqCst);
    });
    app.hear(1, &json!({ "type": "spots", "window": 7, "rooms": [{ "runtime_id": "r1", "x": -20, "y": 40 }, { "runtime_id": "r2", "x": 12 }] }).to_string());
    assert_eq!(told.load(Ordering::SeqCst), 1);
    // 수가 아닌 높이는 메시지째 버린다
    app.hear(1, r#"{"type":"spots","window":7,"rooms":[{"runtime_id":"r1","x":0,"y":"high"}]}"#);
    app.hear(1, r#"{"type":"spots","window":7,"rooms":[{"runtime_id":"r1","x":0,"y":1.5}]}"#);
    assert_eq!(app.spots(7)[0].y, 40);
}

// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A12 `spots`의 방마다 선택 필드 `extra`(더한 것의 번호)를 받는다. 없으면 방 고양이의 자리이고, 없는 것은 다시 실을 때 뺀다
// D11 엔진은 더한 것이 놓인 자리에서 밀려난 만큼을 `spots`에 번호와 함께 실어 보내고, 추적 스레드가 그것의 잡히는 칸을 옮긴다
#[test]
fn a_spot_says_which_added_thing_it_is_and_the_room_cat_has_none() {
    let app = app();
    let rooms = json!([{ "runtime_id": "r1", "x": -20 }, { "runtime_id": "r1", "x": 12, "extra": 3 }, { "runtime_id": "r1", "x": 0, "extra": 4 }]);
    app.hear(1, &json!({ "type": "spots", "window": 7, "rooms": rooms }).to_string());
    let third = Spot { extra: Some(4), ..spot("r1", 0) };
    assert_eq!(app.spots(7), [spot("r1", -20), Spot { extra: Some(3), ..spot("r1", 12) }, third]);
    assert_eq!(serde_json::to_value(app.spots(7)).unwrap(), rooms);
    // 번호만 바뀌어도 바뀐 것이다
    let told = Arc::new(AtomicUsize::new(0));
    let counter = told.clone();
    app.on_spots(move || {
        counter.fetch_add(1, Ordering::SeqCst);
    });
    app.hear(1, &json!({ "type": "spots", "window": 7, "rooms": [{ "runtime_id": "r1", "x": -20 }, { "runtime_id": "r1", "x": 12, "extra": 5 }] }).to_string());
    assert_eq!(told.load(Ordering::SeqCst), 1);
    // 수가 아니거나 음수인 번호는 메시지째 버린다
    app.hear(1, r#"{"type":"spots","window":7,"rooms":[{"runtime_id":"r1","x":0,"extra":"cup"}]}"#);
    app.hear(1, r#"{"type":"spots","window":7,"rooms":[{"runtime_id":"r1","x":0,"extra":-1}]}"#);
    assert_eq!(app.spots(7)[1].extra, Some(5));
}

#[test]
fn an_empty_list_puts_every_cat_of_that_window_back_home() {
    let app = app();
    app.hear(1, &spots(7, &[("r1", -20)]));
    app.hear(1, &spots(8, &[("r9", 4)]));
    app.hear(1, &spots(7, &[]));
    assert!(app.spots(7).is_empty());
    assert_eq!(app.spots(8), [spot("r9", 4)]);
}

#[test]
fn spots_go_out_to_no_ws_subscriber_and_stay_out_of_the_snapshot() {
    let app = app();
    let (_, mut rx) = app.subscribe();
    app.hear(1, &spots(7, &[("r1", -20)]));
    assert!(rx.try_recv().is_err());
    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello), json!({ "type": "snapshot", "sessions": [], "rooms": [] }));
}

#[test]
fn malformed_messages_and_unknown_types_are_dropped_quietly() {
    let app = app();
    let (_, mut rx) = app.subscribe();
    app.hear(1, &spots(7, &[("r1", -20)]));
    let bad = [
        "",
        "not json",
        "{}",
        "[]",
        "null",
        r#"{"type":"spots"}"#,
        r#"{"type":"spots","window":7}"#,
        r#"{"type":"spots","window":"7","rooms":[]}"#,
        r#"{"type":"spots","window":-1,"rooms":[]}"#,
        r#"{"type":"spots","window":7,"rooms":{}}"#,
        r#"{"type":"spots","window":7,"rooms":[{"runtime_id":"r1"}]}"#,
        r#"{"type":"spots","window":7,"rooms":[{"x":4}]}"#,
        r#"{"type":"spots","window":7,"rooms":[{"runtime_id":"r1","x":1.5}]}"#,
        r#"{"type":"spots","window":7,"rooms":[{"runtime_id":"r1","x":4294967296}]}"#,
        r#"{"type":"SPOTS","window":7,"rooms":[]}"#,
        r#"{"type":"rooms","window":7,"rooms":[]}"#,
        r#"{"type":"hello"}"#,
        r#"{"window":7,"rooms":[]}"#,
    ];
    for text in bad {
        app.hear(1, text);
        assert_eq!(app.spots(7), [spot("r1", -20)], "{text}");
    }
    assert!(rx.try_recv().is_err());
}

#[test]
fn hanging_up_forgets_only_the_windows_that_client_sent_last() {
    let app = app();
    app.hear(1, &spots(7, &[("r1", -20)]));
    app.hear(1, &spots(8, &[("r9", 4)]));
    // 다시 붙은 웹뷰가 앞 연결이 끊기기 전에 같은 창을 보냈다
    app.hear(2, &spots(8, &[("r9", 8)]));
    app.hang_up(1);
    assert!(app.spots(7).is_empty());
    assert_eq!(app.spots(8), [spot("r9", 8)]);
    app.hang_up(2);
    assert!(app.spots(8).is_empty());
}

#[test]
fn the_overlay_is_told_only_when_the_spots_change() {
    let app = app();
    let told = Arc::new(AtomicUsize::new(0));
    let counter = told.clone();
    app.on_spots(move || {
        counter.fetch_add(1, Ordering::SeqCst);
    });
    let count = || told.load(Ordering::SeqCst);
    app.hear(1, &spots(7, &[("r1", -20)]));
    assert_eq!(count(), 1);
    app.hear(1, &spots(7, &[("r1", -20)]));
    assert_eq!(count(), 1, "같은 목록");
    app.hear(1, &spots(7, &[("r1", -16)]));
    assert_eq!(count(), 2);
    app.hear(1, "not json");
    assert_eq!(count(), 2, "틀린 메시지");
    app.hear(1, &spots(8, &[]));
    assert_eq!(count(), 2, "비어 있던 창의 빈 목록");
    app.hang_up(2);
    assert_eq!(count(), 2, "보낸 것이 없는 연결");
    app.hang_up(1);
    assert_eq!(count(), 3);
    assert!(app.spots(7).is_empty());
}

async fn connect(port: u16) -> tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>> {
    let (socket, _) = tokio_tungstenite::connect_async(format!("ws://127.0.0.1:{port}/ws?token={TOKEN}")).await.expect("ws 연결");
    socket
}

/// 다음 글 메시지. 2초 안에 오지 않으면 실패한다.
async fn next_text<S>(socket: &mut S) -> String
where
    S: futures_util::Stream<Item = Result<Message, tokio_tungstenite::tungstenite::Error>> + Unpin,
{
    loop {
        let message = tokio::time::timeout(Duration::from_secs(2), socket.next()).await.expect("2초 안에 메시지").expect("열린 연결").expect("메시지");
        if let Message::Text(text) = message {
            return text.to_string();
        }
    }
}

async fn wait_until(what: &str, mut done: impl FnMut() -> bool) {
    for _ in 0..200 {
        if done() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("2초 안에 {what}");
}

#[tokio::test]
async fn over_the_socket_bad_messages_keep_the_connection_and_spots_last_until_it_closes() {
    let app = app();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let served = router(app.clone());
    tokio::spawn(async move { axum::serve(listener, served).await.unwrap() });

    let (mut engine, mut other) = (connect(port).await, connect(port).await);
    assert_eq!(parsed(&next_text(&mut engine).await)["type"], "snapshot");
    assert_eq!(parsed(&next_text(&mut other).await)["type"], "snapshot");

    engine.send(Message::text("not json")).await.unwrap();
    engine.send(Message::text(r#"{"type":"nope","window":7}"#)).await.unwrap();
    engine.send(Message::binary(vec![1u8, 2, 3])).await.unwrap();
    engine.send(Message::text(spots(7, &[("r1", -20)]))).await.unwrap();
    wait_until("spots를 받음", || app.spots(7) == [spot("r1", -20)]).await;

    // 틀린 메시지 뒤에도 연결은 살아 있고, 받은 spots는 어느 클라이언트에도 나가지 않는다: 다음 메시지는 방 목록이다
    app.update_window(7, vec![Room::new("r1", RECT)], Vec::new(), &[]);
    assert_eq!(parsed(&next_text(&mut engine).await)["type"], "rooms");
    assert_eq!(parsed(&next_text(&mut other).await)["type"], "rooms");

    // 보내지 않은 쪽이 끊겨도 그대로다. 보낸 쪽이 끊기면 그 창의 spots를 지운다
    other.close(None).await.unwrap();
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert_eq!(app.spots(7), [spot("r1", -20)]);
    engine.close(None).await.unwrap();
    wait_until("끊긴 연결의 spots를 지움", || app.spots(7).is_empty()).await;
}
