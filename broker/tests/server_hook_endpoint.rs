// 지키는 요구:
//  · 계획서 v2 리스크 6 "로컬 WebSocket 노출"의 대안 "127.0.0.1 바인딩 + 실행별 토큰" — hook 수신 주소에도 같은 토큰을 요구한다(03 문서 4.5 비고).
//  · 03 문서 4.5 Hook 전송 — "대부분 http hook으로. `SessionStart`만 command hook으로 … PowerShell 금지".
use axum::body::Body;
use axum::http::{Request, StatusCode};
use cat_broker::server::{App, hook_settings, router};
use http_body_util::BodyExt;
use tower::ServiceExt;

const TOKEN: &str = "test-token";
const SESSION: &str = "11111111-aaaa-bbbb-cccc-000000000001";

async fn post(token: Option<&str>, body: &str) -> (StatusCode, String) {
    post_to(router(App::new(TOKEN.into(), None, None)), token, body).await
}

async fn post_to(app: axum::Router, token: Option<&str>, body: &str) -> (StatusCode, String) {
    let mut request = Request::post("/hook").header("content-type", "application/json");
    if let Some(token) = token {
        request = request.header("X-Nyang-Token", token);
    }
    let response = app.oneshot(request.body(Body::from(body.to_string())).unwrap()).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    (status, String::from_utf8(bytes.to_vec()).unwrap())
}

#[tokio::test]
async fn hook_without_the_run_token_is_rejected() {
    let body = format!(r#"{{"session_id":"{SESSION}","hook_event_name":"UserPromptSubmit"}}"#);
    assert_eq!(post(None, &body).await.0, StatusCode::UNAUTHORIZED);
    assert_eq!(post(Some("wrong"), &body).await.0, StatusCode::UNAUTHORIZED);
    assert_eq!(post(Some(TOKEN), &body).await.0, StatusCode::OK);
}

// 응답은 hook JSON 출력 형식이다. 할 말이 없으면 빈 객체(성공, 출력 없음).
#[tokio::test]
async fn ordinary_event_gets_an_empty_json_object() {
    // 브로커가 읽지 않는 필드(프롬프트 등)가 있어도 받는다.
    let body = format!(r#"{{"session_id":"{SESSION}","hook_event_name":"UserPromptSubmit","prompt":"hello","permission_mode":"default"}}"#);
    assert_eq!(post(Some(TOKEN), &body).await, (StatusCode::OK, "{}".to_string()));
}

// SessionStart에는 handshake용 OSC 2 제목(`terminalSequence`)을 돌려준다(03 문서 4.1).
#[tokio::test]
async fn session_start_gets_the_handshake_title() {
    let body = format!(r#"{{"session_id":"{SESSION}","hook_event_name":"SessionStart","source":"startup","nyang":{{"pid":1,"wt_session":"w","hwnd":2}}}}"#);
    let (status, text) = post(Some(TOKEN), &body).await;
    assert_eq!(status, StatusCode::OK);
    let json: serde_json::Value = serde_json::from_str(&text).unwrap();
    assert_eq!(json, serde_json::json!({ "terminalSequence": "\u{1b}]2;nyang:11111111\u{7}" }));
}

#[tokio::test]
async fn malformed_body_is_a_client_error() {
    assert_eq!(post(Some(TOKEN), "not json").await.0, StatusCode::BAD_REQUEST);
    assert_eq!(post(Some(TOKEN), r#"{"hook_event_name":"Stop"}"#).await.0, StatusCode::BAD_REQUEST);
}

#[test]
fn settings_use_one_command_hook_and_http_for_the_rest() {
    let settings = hook_settings(r"C:\nyang\cat-broker.exe", 4321, "tok");
    let hooks = settings["hooks"].as_object().unwrap();

    // SessionStart: 셸을 거치지 않는 exec form(command + args). PowerShell을 띄우지 않는다.
    let start = &hooks["SessionStart"][0]["hooks"][0];
    assert_eq!(start["type"], "command");
    assert_eq!(start["command"], r"C:\nyang\cat-broker.exe");
    assert_eq!(start["args"], serde_json::json!(["hook", "4321", "tok"]));
    assert!(!settings.to_string().to_lowercase().contains("powershell"));

    for (event, groups) in hooks.iter().filter(|(event, _)| *event != "SessionStart") {
        let hook = &groups[0]["hooks"][0];
        assert_eq!(hook["type"], "http", "{event}");
        assert_eq!(hook["url"], "http://127.0.0.1:4321/hook", "{event}");
        assert_eq!(hook["headers"]["X-Nyang-Token"], "tok", "{event}");
    }
    // 상태 판별에 쓰는 이벤트가 모두 등록된다.
    for event in ["UserPromptSubmit", "PreToolUse", "PostToolBatch", "PostToolUseFailure", "PermissionRequest", "Notification", "Stop", "StopFailure", "Interrupt", "SubagentStart", "SubagentStop", "SessionEnd"] {
        assert!(hooks.contains_key(event), "{event}");
    }
    // 권한 대기로 보지 않는 알림(idle_prompt 등)은 보내지 않게 matcher로 거른다.
    assert_eq!(hooks["Notification"][0]["matcher"], "permission_prompt|elicitation_dialog");
}
