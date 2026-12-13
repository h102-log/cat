// 스펙: specs/2026-12-05-overlay-install-tray.md
// A8 `nyang-overlay install`은 `CLAUDE_CONFIG_DIR`의 `settings.json`에만 병합한다(command hook의 실행 파일은 자기 자신이고
//    포트·토큰은 `install.json`과 같다). `nyang-overlay uninstall`은 그 파일을 설치 전 바이트로 되돌린다
// D10 명령줄 `nyang-overlay install`·`uninstall`은 대화상자 없이 같은 병합·제거를 하고 종료 코드로 알린다
// 스펙: specs/2026-12-13-hooks-while-running-and-login-question.md
// A5 `install`은 `install.json`에 hook을 쓰기로 했다는 것(`hooks: true`)을, `uninstall`은 쓰지 않는다는 것(`hooks: false`)을
//    저장하고, 둘 다 로그인할 때 시작을 물었는지(`asked_login`)는 바꾸지 않는다
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use serde_json::Value;

/// 2칸 들여쓰기, LF, 끝 줄바꿈 없음. 사용자의 hook이 냥터미널과 같은 이벤트에 있다.
const USER: &str = r#"{
  "model": "opus",
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node start.js"
          }
        ]
      }
    ]
  },
  "theme": "dark"
}"#;

struct Dirs {
    root: PathBuf,
}

impl Dirs {
    fn new(name: &str) -> Dirs {
        let root = std::env::temp_dir().join(format!("nyang-overlay-install-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("claude")).unwrap();
        Dirs { root }
    }
    fn settings(&self) -> PathBuf {
        self.root.join("claude").join("settings.json")
    }
    fn data(&self) -> PathBuf {
        self.root.join("data")
    }
    /// 하위 명령을 돌린다. 설정 폴더와 데이터 폴더를 가리키는 환경 변수를 모두 이 폴더 안으로 돌려,
    /// 무엇이 잘못돼도 사용자의 진짜 설정과 데이터 폴더에는 닿지 않게 한다.
    fn run(&self, command: &str) -> Output {
        Command::new(env!("CARGO_BIN_EXE_nyang-overlay"))
            .arg(command)
            .env("CLAUDE_CONFIG_DIR", self.root.join("claude"))
            .env("NYANG_DATA_DIR", self.data())
            .env("USERPROFILE", self.root.join("profile"))
            .env("LOCALAPPDATA", self.root.join("local"))
            .output()
            .expect("spawn")
    }
}

impl Drop for Dirs {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

fn json(path: &Path) -> Value {
    serde_json::from_str(&fs::read_to_string(path).unwrap()).unwrap()
}

#[test]
fn install_merges_into_the_given_config_dir_and_uninstall_restores_it() {
    let dirs = Dirs::new("round-trip");
    fs::write(dirs.settings(), USER).unwrap();

    let out = dirs.run("install");
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));

    let saved = json(&dirs.data().join("install.json"));
    let port = saved["port"].as_u64().unwrap();
    let token = saved["token"].as_str().unwrap();
    assert!((20_000..40_000).contains(&port), "{port}");
    assert!(token.len() == 32 && token.bytes().all(|b| b.is_ascii_hexdigit()), "{token}");
    assert_eq!(saved["asked"], true);

    let settings = json(&dirs.settings());
    assert_eq!(settings["model"], "opus");
    // 사용자의 SessionStart hook 뒤에 이 실행 파일을 부르는 command hook이 붙는다.
    let start = settings["hooks"]["SessionStart"].as_array().unwrap();
    assert_eq!(start.len(), 2);
    assert_eq!(start[0]["hooks"][0]["command"], "node start.js");
    let hook = &start[1]["hooks"][0];
    assert_eq!(hook["type"], "command");
    assert_eq!(hook["args"], serde_json::json!(["hook", port.to_string(), token]));
    let command = Path::new(hook["command"].as_str().unwrap()).canonicalize().unwrap();
    assert_eq!(command, Path::new(env!("CARGO_BIN_EXE_nyang-overlay")).canonicalize().unwrap());
    // 나머지 이벤트는 저장한 주소로 보내는 http hook이다.
    let stop = &settings["hooks"]["Stop"][0]["hooks"][0];
    assert_eq!(stop["url"], format!("http://127.0.0.1:{port}/hook"));
    assert_eq!(stop["headers"]["X-Nyang-Token"], token);
    assert_eq!(settings["hooks"].as_object().unwrap().len(), 13);

    // 다시 설치해도 주소가 그대로이고 한 벌만 남는다.
    assert!(dirs.run("install").status.success());
    assert_eq!(json(&dirs.data().join("install.json")), saved);
    assert_eq!(json(&dirs.settings()), settings);

    let out = dirs.run("uninstall");
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
    assert_eq!(fs::read(dirs.settings()).unwrap(), USER.as_bytes());
    // 환경 변수가 가리킨 곳 밖에는 아무것도 만들지 않았다.
    assert!(!dirs.root.join("profile").exists());
    assert!(!dirs.root.join("local").exists());
}

#[test]
fn install_fails_without_touching_a_settings_file_it_cannot_read() {
    let dirs = Dirs::new("unreadable");
    let original = "{ \"model\": \"opus\", // 주석\n}";
    fs::write(dirs.settings(), original).unwrap();

    let out = dirs.run("install");
    assert!(!out.status.success());
    assert_eq!(fs::read(dirs.settings()).unwrap(), original.as_bytes());
}

#[test]
fn install_and_uninstall_save_the_hooks_choice_and_keep_the_login_answer() {
    let dirs = Dirs::new("choice");
    fs::write(dirs.settings(), USER).unwrap();

    assert!(dirs.run("install").status.success());
    let saved = json(&dirs.data().join("install.json"));
    assert_eq!(saved["hooks"], true);
    assert_eq!(saved["asked_login"], false);

    // 로그인할 때 시작을 이미 물었던 PC(이전 형식에서 넘어온 값도 같다)에서 다시 설치하고 제거해도 그 답은 그대로다.
    let mut answered = saved.clone();
    answered["asked_login"] = true.into();
    fs::write(dirs.data().join("install.json"), answered.to_string()).unwrap();

    assert!(dirs.run("install").status.success());
    let saved = json(&dirs.data().join("install.json"));
    assert_eq!((saved["hooks"].clone(), saved["asked_login"].clone()), (true.into(), true.into()));

    assert!(dirs.run("uninstall").status.success());
    let saved = json(&dirs.data().join("install.json"));
    assert_eq!((saved["hooks"].clone(), saved["asked_login"].clone(), saved["asked"].clone()), (false.into(), true.into(), true.into()));
    assert_eq!(fs::read(dirs.settings()).unwrap(), USER.as_bytes());
}
