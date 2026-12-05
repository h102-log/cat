// 스펙: specs/2026-12-05-overlay-install-tray.md
// A1 사용자 hook이 있는 설정에 병합하면 사용자의 키·hook·순서는 그대로이고, 이벤트 13개마다 냥터미널 묶음이 그 이벤트의 사용자 묶음 뒤에 하나씩 더해진다
// A2 다시 병합하면(포트·토큰·실행 파일 경로가 바뀌어도) 냥터미널 hook은 한 벌만 남는다
// A3 병합한 뒤 제거하면 설정은 병합 전과 글자까지 같다. 냥터미널 hook이 없는 설정에서 제거하면 아무것도 바뀌지 않는다
// A4 사용자 hook과 같은 묶음에 든 냥터미널 hook은 그것만 지워지고 묶음은 남는다
// A5 설정이 JSON이 아니거나 `hooks`의 모양이 다르면(객체가 아님, 이벤트 값이 배열이 아님) 설치는 오류를 내고 파일을 바꾸지 않는다
//    (여기서는 모양이 다른 경우를 본다. JSON이 아닌 파일은 install_rewrites_settings_file_keeping_its_shape.rs)
// 계획서 v2(01의 4.5): "기존 훅을 보존한 채 냥터미널 항목만 병합하고, 제거 메뉴에서 그 항목만 지웁니다."
use cat_broker::install::{merge, remove};
use cat_broker::server::hook_settings;
use serde_json::{Value, json};

const TOKEN: &str = "0123456789abcdef0123456789abcdef";
const EVENTS: [&str; 13] = [
    "SessionStart",
    "UserPromptSubmit",
    "PreToolUse",
    "PostToolUseFailure",
    "PostToolBatch",
    "PermissionRequest",
    "Notification",
    "Stop",
    "StopFailure",
    "Interrupt",
    "SubagentStart",
    "SubagentStop",
    "SessionEnd",
];

/// 사용자가 이미 쓰고 있는 설정. 키 순서가 알파벳순이 아니고, 냥터미널과 같은 이벤트에 자기 hook이 있다.
fn user_settings() -> Value {
    serde_json::from_str(
        r#"{
  "permissions": { "allow": ["Bash(ls:*)"] },
  "model": "opus",
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "node prompt.js" }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "node stop.js" }] }],
    "SessionStart": [{ "matcher": "startup", "hooks": [{ "type": "command", "command": "node start.js", "args": ["hook"] }] }]
  },
  "statusLine": { "type": "command", "command": "node status.js" },
  "theme": "dark"
}"#,
    )
    .unwrap()
}

fn ours() -> Value {
    hook_settings(r"C:\nyang\nyang-overlay.exe", 23456, TOKEN)
}

fn keys(value: &Value) -> Vec<&str> {
    value.as_object().unwrap().keys().map(String::as_str).collect()
}

fn text(value: &Value) -> String {
    serde_json::to_string_pretty(value).unwrap()
}

#[test]
fn merging_keeps_the_users_keys_hooks_and_order_and_appends_one_group_per_event() {
    let before = user_settings();
    let mut settings = before.clone();
    merge(&mut settings, &ours()).unwrap();

    assert_eq!(keys(&settings), ["permissions", "model", "hooks", "statusLine", "theme"]);
    for key in ["permissions", "model", "statusLine", "theme"] {
        assert_eq!(settings[key], before[key], "{key}");
    }
    // 사용자가 쓰던 이벤트는 제자리에 있고, 새 이벤트는 그 뒤에 붙는다.
    assert_eq!(keys(&settings["hooks"])[..3], ["UserPromptSubmit", "Stop", "SessionStart"]);
    assert_eq!(settings["hooks"].as_object().unwrap().len(), 13);

    for event in EVENTS {
        let groups = settings["hooks"][event].as_array().unwrap();
        let mine = &ours()["hooks"][event][0];
        match before["hooks"].get(event) {
            Some(users) => assert_eq!(groups, &[users[0].clone(), mine.clone()], "{event}"),
            None => assert_eq!(groups, &[mine.clone()], "{event}"),
        }
    }
}

#[test]
fn merging_again_leaves_one_set_even_when_the_address_or_the_executable_changed() {
    let mut once = user_settings();
    merge(&mut once, &ours()).unwrap();

    let mut twice = once.clone();
    merge(&mut twice, &ours()).unwrap();
    assert_eq!(text(&twice), text(&once));

    let moved = hook_settings(r"D:\elsewhere\renamed.exe", 34567, "fedcba9876543210fedcba9876543210");
    let mut expected = user_settings();
    merge(&mut expected, &moved).unwrap();
    merge(&mut twice, &moved).unwrap();
    assert_eq!(text(&twice), text(&expected));
    assert!(!text(&twice).contains("23456"));
}

#[test]
fn removing_after_merging_gives_back_the_same_text() {
    let before = user_settings();
    let mut settings = before.clone();
    merge(&mut settings, &ours()).unwrap();
    remove(&mut settings);
    assert_eq!(text(&settings), text(&before));

    // 설정에 `hooks`가 없던 사용자는 제거한 뒤에도 `hooks`가 없다.
    let plain = json!({ "model": "opus", "theme": "dark" });
    let mut settings = plain.clone();
    merge(&mut settings, &ours()).unwrap();
    assert_eq!(settings["hooks"].as_object().unwrap().len(), 13);
    remove(&mut settings);
    assert_eq!(text(&settings), text(&plain));
}

#[test]
fn removing_from_settings_without_nyang_hooks_changes_nothing() {
    // 사용자가 비워 둔 묶음·이벤트·`hooks`는 냥터미널이 비운 것이 아니므로 지우지 않는다.
    for before in [
        user_settings(),
        json!({ "hooks": {} }),
        json!({ "hooks": { "Stop": [] } }),
        json!({ "hooks": { "Stop": [{ "hooks": [] }] } }),
        json!({ "theme": "dark" }),
        // 인자가 `hook`으로 시작해도 포트와 토큰 모양이 아니면 사용자의 것이다.
        json!({ "hooks": { "SessionStart": [{ "hooks": [{ "type": "command", "command": "tool.exe", "args": ["hook", "start", "now"] }] }] } }),
        // 다른 주소로 보내는 사용자의 http hook.
        json!({ "hooks": { "Stop": [{ "hooks": [{ "type": "http", "url": "http://127.0.0.1:9000/hook", "headers": { "X-Other": "1" } }] }] } }),
    ] {
        let mut settings = before.clone();
        remove(&mut settings);
        assert_eq!(text(&settings), text(&before));
    }
}

#[test]
fn a_nyang_hook_sharing_a_group_with_a_users_hook_is_removed_alone() {
    let users = json!({ "type": "command", "command": "node stop.js" });
    let http = ours()["hooks"]["Stop"][0]["hooks"][0].clone();
    let command = ours()["hooks"]["SessionStart"][0]["hooks"][0].clone();
    let mut settings = json!({ "hooks": {
        "Stop": [{ "hooks": [users.clone(), http] }],
        "SessionStart": [{ "hooks": [command, users.clone()] }],
    } });
    remove(&mut settings);
    assert_eq!(settings, json!({ "hooks": { "Stop": [{ "hooks": [users.clone()] }], "SessionStart": [{ "hooks": [users] }] } }));
}

#[test]
fn settings_of_another_shape_are_refused_and_left_as_they_were() {
    for before in [json!([]), json!("text"), json!({ "hooks": [] }), json!({ "hooks": { "Stop": {} } }), json!({ "hooks": { "Stop": "node stop.js" } })] {
        let mut settings = before.clone();
        assert!(merge(&mut settings, &ours()).is_err(), "{before}");
        assert_eq!(settings, before);
    }
}
