//! hook 설치·제거와 그것을 부르는 곳: 첫 실행 질문, 재시작 안내, 트레이 메뉴, 명령줄 하위 명령.
//! 설정 파일을 고치는 일은 `cat_broker::install`이 하고, 결정은 specs/2026-12-05-overlay-install-tray.md에 있다.
use std::path::PathBuf;

use cat_broker::install::{self, Saved};
use cat_broker::server;
use tauri::AppHandle;
use tauri::menu::{CheckMenuItemBuilder, MenuBuilder};
use tauri::tray::TrayIconBuilder;

use crate::{autostart, win};

pub const TITLE: &str = "냥터미널";
// 03 문서 4.16: 설정은 세션을 시작할 때만 읽히므로, 설치 전부터 떠 있던 세션의 고양이는 계속 잠만 잔다.
const INSTALLED: &str = "Claude Code hook을 설치했습니다.\n\n이미 떠 있는 Claude Code 세션은 다시 시작해야 고양이가 깨어납니다.";
// 떠 있는 세션이 바뀐 설정을 언제 다시 읽는지는 확인하지 않았다. 다시 시작하면 확실히 반영된다.
const REMOVED: &str = "Claude Code hook을 제거했습니다.\n\n이미 떠 있는 Claude Code 세션에는 다시 시작한 뒤에 반영될 수 있습니다.";

fn settings_path() -> Result<PathBuf, String> {
    install::settings_path().ok_or_else(|| "Claude Code 설정 폴더를 찾지 못했습니다".to_string())
}

fn data_dir() -> Result<PathBuf, String> {
    install::data_dir().ok_or_else(|| "냥터미널 데이터 폴더를 찾지 못했습니다".to_string())
}

/// 이 주소로 보내는 hook을 사용자 설정에 병합한다. 주소와 "답했음"을 먼저 저장해, 설치한 hook의 주소가 다음 실행에도 쓰이게 한다.
fn install_at(port: u16, token: &str) -> Result<(), String> {
    let (settings, dir) = (settings_path()?, data_dir()?);
    let exe = std::env::current_exe().map_err(|error| format!("실행 파일 경로를 알 수 없습니다: {error}"))?;
    install::save(&dir, &Saved { port, token: token.into(), asked: true })
        .map_err(|error| format!("{} 폴더에 주소를 저장하지 못했습니다: {error}", dir.display()))?;
    install::install(&settings, &dir.join("settings.before-install.json"), &server::hook_settings(&exe.to_string_lossy(), port, token))
}

fn uninstall() -> Result<(), String> {
    install::uninstall(&settings_path()?)?;
    // 제거를 고른 사용자에게 다음 실행 때 설치할지 다시 묻지 않는다.
    if let Some(dir) = install::data_dir() {
        if let Some(saved) = install::load(&dir) {
            let _ = install::save(&dir, &Saved { asked: true, ..saved });
        }
    }
    Ok(())
}

fn exit_code(result: Result<(), String>) -> i32 {
    match result {
        Ok(()) => 0,
        Err(error) => {
            eprintln!("{error}");
            1
        }
    }
}

/// `nyang-overlay install`. 대화상자 없이 설치하고 종료 코드를 돌려준다(스펙 D10). 저장한 주소가 없으면 여기서 정한다.
/// 테스트: tests/install_subcommands_touch_only_the_given_config_dir.rs
pub fn cli_install() -> i32 {
    let run = || {
        let (port, token) = match install::load(&data_dir()?) {
            Some(saved) => (saved.port, saved.token),
            None => {
                let chosen = server::listen(0).and_then(|listener| listener.local_addr());
                (chosen.map_err(|error| format!("포트를 정하지 못했습니다: {error}"))?.port(), server::new_token())
            }
        };
        install_at(port, &token)
    };
    exit_code(run())
}

/// `nyang-overlay uninstall`.
pub fn cli_uninstall() -> i32 {
    exit_code(uninstall())
}

fn report(result: Result<(), String>, done: &str) {
    match result {
        Ok(()) => win::tell(TITLE, done, false),
        Err(error) => win::tell(TITLE, &error, true),
    }
}

/// 첫 실행 질문(스펙 D1). '예'면 설치하고 재시작 안내를 보이고(D2), '아니오'면 답했다는 것만 저장해 다시 묻지 않는다.
/// 메시지 상자는 닫힐 때까지 부른 스레드를 멈추므로 따로 스레드를 둔다.
pub fn ask_first_run(port: u16, token: String) {
    std::thread::spawn(move || {
        let path = install::settings_path().map(|path| path.display().to_string()).unwrap_or_default();
        let question = format!(
            "Claude Code 세션을 고양이와 잇는 hook을 설치할까요?\n\n{path}의 기존 hook은 그대로 두고 냥터미널 항목만 더합니다.\n나중에 트레이 메뉴에서 설치하거나 제거할 수 있습니다."
        );
        if win::ask(TITLE, &question) {
            report(install_at(port, &token), INSTALLED);
        } else if let Ok(dir) = data_dir() {
            let _ = install::save(&dir, &Saved { port, token, asked: true });
        }
    });
}

/// 이 실행 파일이 로그인할 때 뜨게 돼 있는지(specs/2026-12-06-portable-zip-autostart.md D6).
fn starts_at_login(exe: Option<&std::path::Path>) -> bool {
    exe.is_some_and(|exe| autostart::is_on(autostart::RUN_KEY, exe))
}

/// 트레이 아이콘과 메뉴(스펙 D11, 로그인할 때 시작은 specs/2026-12-06-portable-zip-autostart.md D2). 설치는 지금 떠 있는 브로커의 주소로 한다.
pub fn tray(app: &AppHandle, port: u16, token: String) -> tauri::Result<()> {
    let exe = std::env::current_exe().ok();
    let login = CheckMenuItemBuilder::with_id("login", "로그인할 때 시작").checked(starts_at_login(exe.as_deref())).build(app)?;
    let menu = MenuBuilder::new(app)
        .text("install", "Claude Code hook 설치")
        .text("uninstall", "Claude Code hook 제거")
        .separator()
        .item(&login)
        .separator()
        .text("quit", "종료")
        .build()?;
    let mut tray = TrayIconBuilder::new().tooltip(TITLE).menu(&menu).on_menu_event(move |app, event| match event.id().as_ref() {
        // 메시지 상자가 이벤트 루프를 멈추지 않게 설치와 제거는 따로 스레드에서 한다.
        "install" => {
            let token = token.clone();
            std::thread::spawn(move || report(install_at(port, &token), INSTALLED));
        }
        "uninstall" => {
            std::thread::spawn(|| report(uninstall(), REMOVED));
        }
        // 체크 표시는 누르면 저절로 바뀌므로, 레지스트리를 고친 뒤 다시 읽은 값으로 맞춘다. 옮긴 실행 파일에서는 꺼진 것으로 보여 고르면 켠다.
        "login" => {
            let result = match &exe {
                Some(exe) => autostart::set(autostart::RUN_KEY, exe, !autostart::is_on(autostart::RUN_KEY, exe)),
                None => Err("실행 파일 경로를 알 수 없습니다".to_string()),
            };
            let _ = login.set_checked(starts_at_login(exe.as_deref()));
            if let Err(error) = result {
                std::thread::spawn(move || win::tell(TITLE, &error, true));
            }
        }
        // hook은 지우지 않는다. 브로커가 꺼져 있으면 hook은 곧바로 실패하고 세션은 그대로 진행된다(broker/README.md).
        "quit" => app.exit(0),
        _ => {}
    });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// 저장한 포트를 잡지 못해 시작하지 못했다고 알린다(스펙 D6).
pub fn cannot_start(port: u16, error: &std::io::Error) {
    win::tell(
        TITLE,
        &format!("포트 {port}을(를) 쓸 수 없어 시작하지 못했습니다.\n\n냥터미널이 이미 떠 있거나 다른 프로그램이 이 포트를 쓰고 있습니다.\n({error})"),
        true,
    );
}
