// 스펙: specs/2026-12-04-wt-overlay-degradation.md
// A6 브로커는 방이나 `tabs`가 바뀌면 `rooms` 메시지를 한 번 내고 스냅숏에도 싣는다. `tabs`가 비면 메시지는 지금과 같다
// D9 `rooms`의 `tabs`는 비활성 탭의 id·사각형·방 목록이고 비면 뺀다
use cat_broker::server::App;
use cat_broker::state::{Pane, Rect, Tab};
use serde_json::{Value, json};

const WT: u64 = 7;

fn room(id: &str) -> Pane {
    Pane { runtime_id: id.into(), rect: Rect { x: 2, y: 61, w: 1730, h: 1144 } }
}

/// 탭 머리 하나. 사각형은 150% 모니터에서 잰 선택되지 않은 탭의 것이다 (experiments/09-tab-heads/README.md).
fn tab(id: &str, x: i32, panes: &[&str]) -> Tab {
    Tab { runtime_id: id.into(), rect: Rect { x, y: 13, w: 360, h: 48 }, panes: panes.iter().map(|p| p.to_string()).collect() }
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

#[test]
fn tabs_ride_the_rooms_message_and_the_snapshot() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("42.1.4.71")], vec![tab("42.1.4.6", 16, &["42.1.4.27", "42.1.4.36"])], &[]);
    let message = parsed(&rx.try_recv().expect("rooms message"));
    assert_eq!(
        message,
        json!({
            "type": "rooms",
            "window": 7,
            "rooms": [{ "runtime_id": "42.1.4.71", "rect": { "x": 2, "y": 61, "w": 1730, "h": 1144 } }],
            "tabs": [{ "runtime_id": "42.1.4.6", "rect": { "x": 16, "y": 13, "w": 360, "h": 48 }, "panes": ["42.1.4.27", "42.1.4.36"] }],
        })
    );
    assert!(rx.try_recv().is_err(), "한 번만 낸다");

    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([message]));
}

#[test]
fn a_changed_tab_list_alone_publishes_one_rooms_message() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r9")], vec![tab("t1", 16, &["r1"])], &[]);
    assert!(rx.try_recv().is_ok());
    // 같은 목록
    app.update_window(WT, vec![room("r9")], vec![tab("t1", 16, &["r1"])], &[]);
    assert!(rx.try_recv().is_err());
    // 탭 순서를 바꿔 탭 머리가 옮겨졌다. 방은 그대로다
    app.update_window(WT, vec![room("r9")], vec![tab("t1", 376, &["r1"])], &[]);
    let moved = parsed(&rx.try_recv().expect("rooms message"));
    assert_eq!(moved["tabs"][0]["rect"]["x"], json!(376));
    assert_eq!(moved["rooms"][0]["runtime_id"], json!("r9"));
    assert!(rx.try_recv().is_err());
}

#[test]
fn a_rooms_message_without_tabs_has_no_tabs_field() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    let plain = json!({ "type": "rooms", "window": 7, "rooms": [{ "runtime_id": "r1", "rect": { "x": 2, "y": 61, "w": 1730, "h": 1144 } }] });
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message")), plain);

    // 숨은 탭이 생겼다가 다시 없어지면 처음과 같은 메시지로 돌아온다
    app.update_window(WT, vec![room("r1")], vec![tab("t2", 376, &["r5"])], &[]);
    assert!(parsed(&rx.try_recv().expect("rooms message")).get("tabs").is_some());
    app.update_window(WT, vec![room("r1")], Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message")), plain);
    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([plain]));
}

// WT 창이 사라지거나 숨으면 방도 탭도 비워서 넘긴다. 그러면 스냅숏에서 빠진다.
#[test]
fn an_emptied_window_leaves_the_snapshot() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, vec![room("r1")], vec![tab("t2", 376, &["r5"])], &[]);
    assert!(rx.try_recv().is_ok());
    app.update_window(WT, Vec::new(), Vec::new(), &[]);
    assert_eq!(parsed(&rx.try_recv().expect("rooms message")), json!({ "type": "rooms", "window": 7, "rooms": [] }));
    let (hello, _) = app.subscribe();
    assert_eq!(parsed(&hello)["rooms"], json!([]));
}
