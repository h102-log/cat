// 스펙: specs/2026-12-07-text-cat-tower.md
// A2 브로커: `POST /ledges`는 `/hook`과 같은 토큰을 요구하고(401), 본문 64KiB까지(413), 수로 된 칸 사각형만 받으며(400),
//    256개에서 자른다. 모르는 세션이면 404로 답하고 버린다. 받은 줄은 ws `ledges` 메시지와 스냅숏의 선택 필드 `ledges`로 나간다
// D1 글자 내용은 받지도 내보내지도 않는다. 받는 것은 칸 단위 사각형뿐이다
use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use cat_broker::server::{App, router};
use serde_json::{Value, json};
use tower::ServiceExt;

const TOKEN: &str = "test-token";
const SESSION: &str = "11111111-aaaa-bbbb-cccc-000000000001";

async fn post(app: &Arc<App>, path: &str, token: Option<&str>, body: String) -> StatusCode {
    let mut request = Request::post(path).header("content-type", "application/json");
    if let Some(token) = token {
        request = request.header("x-nyang-token", token);
    }
    router(app.clone()).oneshot(request.body(Body::from(body)).unwrap()).await.unwrap().status()
}

/// 플러그인이 보내는 본문.
fn shapes(session: &str, lines: Value) -> String {
    json!({ "session_id": session, "columns": 120, "rows": 30, "lines": lines }).to_string()
}

/// 브로커가 아는 쉬는 세션 하나가 있는 `App`.
async fn known() -> Arc<App> {
    let app = App::new(TOKEN.into(), None, None);
    let start = json!({ "session_id": SESSION, "hook_event_name": "SessionStart", "source": "startup", "nyang": { "pid": 1, "wt_session": "w", "hwnd": 2 } });
    assert_eq!(post(&app, "/hook", Some(TOKEN), start.to_string()).await, StatusCode::OK);
    app
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

/// 수신기에 쌓인 메시지 가운데 `ledges`만.
fn heard(rx: &mut tokio::sync::broadcast::Receiver<String>) -> Vec<Value> {
    let mut out = Vec::new();
    while let Ok(text) = rx.try_recv() {
        let value = parsed(&text);
        if value["type"] == "ledges" {
            out.push(value);
        }
    }
    out
}

#[tokio::test]
async fn lines_without_the_token_are_rejected() {
    let app = known().await;
    let (_, mut rx) = app.subscribe();
    let body = shapes(SESSION, json!([[80, 20, 12, 1]]));
    assert_eq!(post(&app, "/ledges", None, body.clone()).await, StatusCode::UNAUTHORIZED);
    assert_eq!(post(&app, "/ledges", Some("wrong"), body.clone()).await, StatusCode::UNAUTHORIZED);
    assert!(heard(&mut rx).is_empty());
    assert_eq!(post(&app, "/ledges", Some(TOKEN), body).await, StatusCode::OK);
}

#[tokio::test]
async fn accepted_lines_go_out_on_the_socket_and_ride_the_next_snapshot() {
    let app = known().await;
    let (hello, mut rx) = app.subscribe();
    assert!(parsed(&hello).get("ledges").is_none(), "줄이 없으면 스냅숏에 필드가 없다");

    assert_eq!(post(&app, "/ledges", Some(TOKEN), shapes(SESSION, json!([[80, 20, 12, 1], [80, 21, 30, 1]]))).await, StatusCode::OK);
    let message = json!({ "type": "ledges", "session_id": SESSION, "ledges": { "columns": 120, "rows": 30, "lines": [[80, 20, 12, 1], [80, 21, 30, 1]] } });
    assert_eq!(heard(&mut rx), [message.clone()]);
    // 나중에 붙은 구독자(다시 띄운 웹뷰)는 스냅숏으로 받는다
    assert_eq!(parsed(&app.subscribe().0)["ledges"], json!([message]));

    // 같은 값은 200으로 받되 다시 내보내지 않는다
    assert_eq!(post(&app, "/ledges", Some(TOKEN), shapes(SESSION, json!([[80, 20, 12, 1], [80, 21, 30, 1]]))).await, StatusCode::OK);
    assert!(heard(&mut rx).is_empty());

    // 빈 목록은 지운다
    assert_eq!(post(&app, "/ledges", Some(TOKEN), shapes(SESSION, json!([]))).await, StatusCode::OK);
    assert_eq!(heard(&mut rx), [json!({ "type": "ledges", "session_id": SESSION, "ledges": null })]);
    assert!(parsed(&app.subscribe().0).get("ledges").is_none());
}

#[tokio::test]
async fn a_session_the_broker_does_not_know_gets_404_and_nothing_goes_out() {
    let app = known().await;
    let (_, mut rx) = app.subscribe();
    let other = "22222222-aaaa-bbbb-cccc-000000000002";
    assert_eq!(post(&app, "/ledges", Some(TOKEN), shapes(other, json!([[80, 20, 12, 1]]))).await, StatusCode::NOT_FOUND);
    assert!(heard(&mut rx).is_empty());
    assert!(parsed(&app.subscribe().0).get("ledges").is_none());
}

#[tokio::test]
async fn only_numbers_in_the_given_shape_are_accepted() {
    let app = known().await;
    let (_, mut rx) = app.subscribe();
    let bad = [
        "not json".to_string(),
        "{}".to_string(),
        "[]".to_string(),
        json!({ "columns": 120, "rows": 30, "lines": [] }).to_string(),
        json!({ "session_id": SESSION, "rows": 30, "lines": [] }).to_string(),
        json!({ "session_id": SESSION, "columns": 120, "lines": [] }).to_string(),
        json!({ "session_id": SESSION, "columns": 120, "rows": 30 }).to_string(),
        json!({ "session_id": 7, "columns": 120, "rows": 30, "lines": [] }).to_string(),
        json!({ "session_id": SESSION, "columns": "120", "rows": 30, "lines": [] }).to_string(),
        json!({ "session_id": SESSION, "columns": -1, "rows": 30, "lines": [] }).to_string(),
        json!({ "session_id": SESSION, "columns": 70000, "rows": 30, "lines": [] }).to_string(),
        shapes(SESSION, json!({})),
        shapes(SESSION, json!([[80, 20, 12]])),
        shapes(SESSION, json!([[80, 20, 12, 1, 0]])),
        shapes(SESSION, json!([[80, 20, 12.5, 1]])),
        shapes(SESSION, json!([[80, -20, 12, 1]])),
        shapes(SESSION, json!([[80, 20, 12, "1"]])),
        shapes(SESSION, json!([{ "x": 80, "y": 20, "w": 12, "h": 1 }])),
        shapes(SESSION, json!(["hello world"])),
    ];
    for body in bad {
        assert_eq!(post(&app, "/ledges", Some(TOKEN), body.clone()).await, StatusCode::BAD_REQUEST, "{body}");
    }
    assert!(heard(&mut rx).is_empty());
}

// 플러그인이 보내지 않는 필드가 섞여 와도 읽지 않고, 어디에도 내보내지 않는다.
#[tokio::test]
async fn fields_the_broker_does_not_read_never_leave_it() {
    let app = known().await;
    let (_, mut rx) = app.subscribe();
    let body = json!({ "session_id": SESSION, "columns": 120, "rows": 30, "lines": [[80, 20, 12, 1]], "text": "secret words", "cursor": [3, 4] }).to_string();
    assert_eq!(post(&app, "/ledges", Some(TOKEN), body).await, StatusCode::OK);
    let out = heard(&mut rx);
    assert_eq!(out, [json!({ "type": "ledges", "session_id": SESSION, "ledges": { "columns": 120, "rows": 30, "lines": [[80, 20, 12, 1]] } })]);
    assert!(!app.subscribe().0.contains("secret"));
}

#[tokio::test]
async fn more_than_256_rectangles_are_cut_at_256() {
    let app = known().await;
    let (_, mut rx) = app.subscribe();
    let many: Vec<Value> = (0..300).map(|i| json!([0, i, 4, 1])).collect();
    assert_eq!(post(&app, "/ledges", Some(TOKEN), shapes(SESSION, json!(many))).await, StatusCode::OK);
    let out = heard(&mut rx);
    let kept = out[0]["ledges"]["lines"].as_array().unwrap();
    assert_eq!(kept.len(), 256);
    assert_eq!(kept[255], json!([0, 255, 4, 1]));
}

#[tokio::test]
async fn a_body_over_64_kib_is_refused() {
    let app = known().await;
    let (_, mut rx) = app.subscribe();
    // 사각형 하나가 약 20바이트: 5000개면 64KiB를 넘는다
    let many: Vec<Value> = (0..5000).map(|i| json!([10000, 10000 + i, 10000, 10000])).collect();
    let body = shapes(SESSION, json!(many));
    assert!(body.len() > 64 * 1024);
    assert_eq!(post(&app, "/ledges", Some(TOKEN), body).await, StatusCode::PAYLOAD_TOO_LARGE);
    assert!(heard(&mut rx).is_empty());
}

// 일하는 세션의 줄은 받아 두기만 하고(200), 쉬게 되면 내보낸다.
#[tokio::test]
async fn lines_of_a_busy_session_are_held_until_it_rests() {
    let app = known().await;
    let (_, mut rx) = app.subscribe();
    let event = |name: &str| json!({ "session_id": SESSION, "hook_event_name": name }).to_string();
    assert_eq!(post(&app, "/hook", Some(TOKEN), event("UserPromptSubmit")).await, StatusCode::OK);
    assert_eq!(post(&app, "/ledges", Some(TOKEN), shapes(SESSION, json!([[80, 20, 12, 1]]))).await, StatusCode::OK);
    assert!(heard(&mut rx).is_empty());
    assert_eq!(post(&app, "/hook", Some(TOKEN), event("Stop")).await, StatusCode::OK);
    assert_eq!(heard(&mut rx).len(), 1);
}
