// 스펙: specs/2026-12-05-overlay-install-tray.md
// A5 설정이 JSON이 아니거나 `hooks`의 모양이 다르면(객체가 아님, 이벤트 값이 배열이 아님) 설치는 오류를 내고 파일을 바꾸지 않는다
// A6 파일에 설치·제거하면 CRLF·끝 줄바꿈·BOM이 유지되고, 파일이 없으면 새로 만들며, 고치기 전 내용이 백업 파일에 남는다
// D9 설정 파일은 키 순서·줄 끝(CRLF)·끝 줄바꿈·BOM을 지키고 2칸 들여쓰기로 다시 쓴다
use std::fs;
use std::path::PathBuf;

use cat_broker::install::{install, uninstall};
use cat_broker::server::hook_settings;
use serde_json::Value;

const TOKEN: &str = "0123456789abcdef0123456789abcdef";

/// 테스트마다 따로 쓰는 빈 폴더. 끝나면 지운다.
struct Dir(PathBuf);

impl Dir {
    fn new(name: &str) -> Dir {
        let path = std::env::temp_dir().join(format!("nyang-install-file-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&path);
        fs::create_dir_all(&path).unwrap();
        Dir(path)
    }
    fn settings(&self) -> PathBuf {
        self.0.join("claude").join("settings.json")
    }
    fn backup(&self) -> PathBuf {
        self.0.join("data").join("settings.before-install.json")
    }
    fn write(&self, bytes: &[u8]) {
        fs::create_dir_all(self.settings().parent().unwrap()).unwrap();
        fs::write(self.settings(), bytes).unwrap();
    }
}

impl Drop for Dir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn ours() -> Value {
    hook_settings(r"C:\nyang\nyang-overlay.exe", 23456, TOKEN)
}

/// 2칸 들여쓰기, LF, 끝 줄바꿈 없음. Claude Code가 쓰는 모양이다.
const USER: &str = r#"{
  "permissions": {
    "allow": [
      "Bash(ls:*)"
    ]
  },
  "model": "opus",
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node stop.js"
          }
        ]
      }
    ]
  },
  "theme": "한글 테마"
}"#;

#[test]
fn installing_then_uninstalling_restores_the_same_bytes() {
    let dir = Dir::new("round-trip");
    dir.write(USER.as_bytes());

    install(&dir.settings(), &dir.backup(), &ours()).unwrap();
    let installed = fs::read_to_string(dir.settings()).unwrap();
    assert!(installed.contains("http://127.0.0.1:23456/hook"));
    assert!(installed.contains("node stop.js"));
    assert!(installed.contains("한글 테마"));
    assert!(!installed.contains('\r'));
    assert!(!installed.ends_with('\n'));
    // 고치기 전 내용이 백업에 남는다.
    assert_eq!(fs::read(dir.backup()).unwrap(), USER.as_bytes());

    uninstall(&dir.settings()).unwrap();
    assert_eq!(fs::read(dir.settings()).unwrap(), USER.as_bytes());
}

#[test]
fn crlf_the_final_newline_and_the_bom_survive() {
    let dir = Dir::new("crlf-bom");
    let original = format!("\u{feff}{}\r\n", USER.replace('\n', "\r\n"));
    dir.write(original.as_bytes());

    install(&dir.settings(), &dir.backup(), &ours()).unwrap();
    let installed = fs::read_to_string(dir.settings()).unwrap();
    assert!(installed.starts_with('\u{feff}'));
    assert!(installed.ends_with("}\r\n"));
    assert!(!installed.replace("\r\n", "").contains('\n'), "줄 끝이 섞였다");
    assert!(installed.contains("X-Nyang-Token"));

    uninstall(&dir.settings()).unwrap();
    assert_eq!(fs::read(dir.settings()).unwrap(), original.as_bytes());
}

#[test]
fn a_missing_settings_file_is_created_with_only_the_nyang_hooks() {
    let dir = Dir::new("missing");
    install(&dir.settings(), &dir.backup(), &ours()).unwrap();
    let created: Value = serde_json::from_str(&fs::read_to_string(dir.settings()).unwrap()).unwrap();
    assert_eq!(created, ours());
    // 고치기 전 파일이 없었으니 백업도 없다.
    assert!(!dir.backup().exists());
}

#[test]
fn a_file_that_is_not_json_or_has_other_hooks_shape_is_left_untouched() {
    for (name, original) in [("not-json", "{ \"model\": \"opus\", // 주석\n}"), ("hooks-array", "{\"hooks\": []}"), ("empty", "")] {
        let dir = Dir::new(name);
        dir.write(original.as_bytes());
        assert!(install(&dir.settings(), &dir.backup(), &ours()).is_err(), "{name}");
        assert_eq!(fs::read(dir.settings()).unwrap(), original.as_bytes(), "{name}");
        // 제거도 읽지 못한 파일은 건드리지 않는다.
        let _ = uninstall(&dir.settings());
        assert_eq!(fs::read(dir.settings()).unwrap(), original.as_bytes(), "{name}");
    }
}

#[test]
fn uninstalling_without_a_settings_file_does_nothing() {
    let dir = Dir::new("nothing");
    uninstall(&dir.settings()).unwrap();
    assert!(!dir.settings().exists());
}

#[test]
fn uninstalling_a_file_without_nyang_hooks_does_not_rewrite_it() {
    // 들여쓰기가 다른 파일도 냥터미널 hook이 없으면 그대로 둔다.
    let dir = Dir::new("no-rewrite");
    let original = "{\n\t\"model\": \"opus\"\n}\n";
    dir.write(original.as_bytes());
    uninstall(&dir.settings()).unwrap();
    assert_eq!(fs::read(dir.settings()).unwrap(), original.as_bytes());
}
