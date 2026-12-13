// 스펙: specs/2026-12-05-overlay-install-tray.md
// A7 포트를 새로 정할 때는 20000–39999에서 고른다. `--settings`나 `--port`를 준 실행은 저장한 주소를 쓰지 않는다
//    (저장한 주소로 실제로 뜨는지는 A10에서 실행해 본다)
// A9 첫 실행 질문은 저장한 주소로 뜨는 실행에서, 답한 적이 없을 때만 뜬다
// D3 포트와 토큰은 한 번 정해 `%LOCALAPPDATA%\nyang-terminal\install.json`에 저장한다
// D10 설정 폴더는 Claude Code와 같이 `CLAUDE_CONFIG_DIR`을 따르고, 데이터 폴더는 개발용 `NYANG_DATA_DIR`로 바꿀 수 있다
// 스펙: specs/2026-12-13-hooks-while-running-and-login-question.md
// A3 `hooks`·`asked_login`이 없는 이전 형식의 `install.json`은 없음·거짓으로 읽히고, 두 필드는 저장·읽기를 거쳐도 그대로다
// A4 `wants_hooks`는 저장한 선택을 따르고 없으면 설정 파일을 보며, 첫 실행에는 거짓이다. `asks_login`은 hook을 쓰기로 했고
//    물은 적이 없고 자동 시작이 꺼져 있을 때만 참이다
use std::ffi::OsString;
use std::fs;
use std::path::PathBuf;

use cat_broker::install::{Saved, asks, asks_login, data_dir_from, load, save, settings_path_from, uses_saved, wants_hooks};
use cat_broker::server::candidate_port;

fn saved(asked: bool) -> Saved {
    Saved { port: 23456, token: "0123456789abcdef0123456789abcdef".into(), asked, ..Default::default() }
}

fn os(text: &str) -> Option<OsString> {
    Some(OsString::from(text))
}

#[test]
fn only_a_run_without_the_settings_and_port_arguments_uses_the_saved_address() {
    assert!(uses_saved(false, 0));
    assert!(!uses_saved(true, 0));
    assert!(!uses_saved(false, 5000));
    assert!(!uses_saved(true, 5000));
}

#[test]
fn chosen_ports_stay_between_20000_and_39999() {
    for random in [0u16, 1, 19_999, 20_000, 39_999, 40_000, u16::MAX] {
        assert!((20_000..40_000).contains(&candidate_port(random)), "{random}");
    }
    // 한 포트에 몰리지 않는다.
    assert_ne!(candidate_port(1), candidate_port(2));
}

#[test]
fn the_first_run_question_shows_only_when_unanswered_in_a_run_that_uses_the_saved_address() {
    assert!(asks(None, true));
    assert!(asks(Some(&saved(false)), true));
    assert!(!asks(Some(&saved(true)), true));
    // `--settings`나 `--port`를 준 실행에서는 답한 적이 없어도 묻지 않는다.
    assert!(!asks(None, false));
    assert!(!asks(Some(&saved(false)), false));
}

#[test]
fn the_saved_address_survives_a_write_and_a_read() {
    let dir = std::env::temp_dir().join(format!("nyang-install-saved-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);

    // 폴더가 없으면 저장한 것이 없는 것이다. 저장할 때 폴더를 만든다.
    assert_eq!(load(&dir), None);
    save(&dir, &saved(false)).unwrap();
    assert_eq!(load(&dir), Some(saved(false)));
    save(&dir, &saved(true)).unwrap();
    assert_eq!(load(&dir), Some(saved(true)));

    // 읽을 수 없는 내용은 저장한 것이 없는 것으로 본다.
    fs::write(dir.join("install.json"), "not json").unwrap();
    assert_eq!(load(&dir), None);
    fs::write(dir.join("install.json"), r#"{"port":"23456","token":1}"#).unwrap();
    assert_eq!(load(&dir), None);

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn the_settings_file_follows_the_claude_config_dir_before_the_user_profile() {
    assert_eq!(settings_path_from(os(r"D:\copy"), os(r"C:\Users\me")), Some(PathBuf::from(r"D:\copy\settings.json")));
    assert_eq!(settings_path_from(None, os(r"C:\Users\me")), Some(PathBuf::from(r"C:\Users\me\.claude\settings.json")));
    assert_eq!(settings_path_from(None, None), None);
    // 빈 값은 없는 것으로 본다. 현재 폴더의 `settings.json`을 가리키면 안 된다.
    assert_eq!(settings_path_from(os(""), os(r"C:\Users\me")), Some(PathBuf::from(r"C:\Users\me\.claude\settings.json")));
    assert_eq!(settings_path_from(os(""), os("")), None);
}

#[test]
fn the_data_dir_follows_the_development_override_before_local_app_data() {
    assert_eq!(data_dir_from(os(r"D:\scratch"), os(r"C:\Users\me\AppData\Local")), Some(PathBuf::from(r"D:\scratch")));
    assert_eq!(data_dir_from(None, os(r"C:\Users\me\AppData\Local")), Some(PathBuf::from(r"C:\Users\me\AppData\Local\nyang-terminal")));
    assert_eq!(data_dir_from(None, None), None);
}

#[test]
fn an_install_json_from_before_the_hooks_and_login_fields_reads_them_as_unset() {
    let dir = std::env::temp_dir().join(format!("nyang-install-old-format-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();

    // 2026-12-12까지의 오버레이가 쓴 모양이다.
    fs::write(dir.join("install.json"), r#"{"port":23456,"token":"0123456789abcdef0123456789abcdef","asked":true}"#).unwrap();
    let old = load(&dir).unwrap();
    assert_eq!((old.asked, old.hooks, old.asked_login), (true, None, false));

    // 새 필드는 저장했다 읽어도 그대로다.
    let new = Saved { hooks: Some(false), asked_login: true, ..saved(true) };
    save(&dir, &new).unwrap();
    assert_eq!(load(&dir), Some(new));

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn hooks_are_wanted_as_saved_or_as_found_in_the_settings_file_but_not_on_a_first_run() {
    let with = |hooks: Option<bool>| Saved { hooks, ..saved(true) };
    // 저장한 선택이 있으면 설정 파일은 보지 않는다.
    assert!(wants_hooks(Some(&with(Some(true))), || panic!("설정 파일을 읽었다")));
    assert!(!wants_hooks(Some(&with(Some(false))), || panic!("설정 파일을 읽었다")));
    // 이전 형식은 설정 파일에 냥터미널 hook이 있는지로 정한다.
    assert!(wants_hooks(Some(&with(None)), || true));
    assert!(!wants_hooks(Some(&with(None)), || false));
    // 저장한 것이 없는 첫 실행은 첫 실행 질문이 정한다.
    assert!(!wants_hooks(None, || true));
}

#[test]
fn the_login_question_shows_once_only_while_hooks_are_wanted_and_autostart_is_off() {
    let asked = |asked_login: bool| Saved { asked_login, ..saved(true) };
    assert!(asks_login(Some(&asked(false)), true, false));
    assert!(asks_login(None, true, false));
    // 한 번 물었으면 다시 묻지 않는다.
    assert!(!asks_login(Some(&asked(true)), true, false));
    // hook을 쓰지 않거나 이미 켜져 있으면 묻지 않는다.
    assert!(!asks_login(Some(&asked(false)), false, false));
    assert!(!asks_login(Some(&asked(false)), true, true));
}
