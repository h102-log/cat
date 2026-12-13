//! hook 설치·제거와 그것을 부르는 곳: 첫 실행 질문, 로그인할 때 시작 질문, 재시작 안내, 트레이 메뉴, 명령줄 하위 명령,
//! 뜰 때 넣고 끝날 때 빼기. 설정 파일을 고치는 일은 `cat_broker::install`이 한다. 결정은 specs/2026-12-05-overlay-install-tray.md와,
//! hook을 냥터미널이 떠 있는 동안만 두고 로그인할 때 시작을 묻게 고친 specs/2026-12-13-hooks-while-running-and-login-question.md에 있다.
use std::path::{Path, PathBuf};

use cat_broker::install::{self, Saved};
use cat_broker::server;
use serde_json::Value;
use tauri::menu::{CheckMenuItem, CheckMenuItemBuilder, MenuBuilder};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Wry};

use crate::{autostart, win};

pub const TITLE: &str = "냥터미널";
// 03 문서 4.16: 설정은 세션을 시작할 때만 읽히므로, 설치 전부터 떠 있던 세션의 고양이는 계속 잠만 잔다.
const INSTALLED: &str = "Claude Code hook을 설치했습니다.\n\n이미 떠 있는 Claude Code 세션은 다시 시작해야 고양이가 깨어납니다.";
// 떠 있는 세션이 바뀐 설정을 언제 다시 읽는지는 확인하지 않았다. 다시 시작하면 확실히 반영된다.
const REMOVED: &str = "Claude Code hook을 제거했습니다.\n\n이미 떠 있는 Claude Code 세션에는 다시 시작한 뒤에 반영될 수 있습니다.";
const ASK_LOGIN: &str = "Windows에 로그인할 때 냥터미널을 자동으로 시작할까요?\n\n냥터미널이 꺼져 있는 동안에는 고양이가 없습니다.\n나중에 트레이 메뉴의 \"로그인할 때 시작\"으로 바꿀 수 있습니다.";
// 설치 안내 끝에 붙인다. 로그인할 때 시작 질문에 '예'를 골랐을 때만.
const LOGIN_ON: &str = "\n\nWindows에 로그인할 때 냥터미널이 자동으로 시작합니다.";

fn settings_path() -> Result<PathBuf, String> {
    install::settings_path().ok_or_else(|| "Claude Code 설정 폴더를 찾지 못했습니다".to_string())
}

fn data_dir() -> Result<PathBuf, String> {
    install::data_dir().ok_or_else(|| "냥터미널 데이터 폴더를 찾지 못했습니다".to_string())
}

/// 저장한 값을 읽어 이 주소로 맞추고 `change`로 고친 뒤 다시 저장한다. 저장한 것이 없으면 이 주소로 새로 만든다.
fn remember(port: u16, token: &str, change: impl FnOnce(&mut Saved)) -> Result<(), String> {
    let dir = data_dir()?;
    let mut saved = install::load(&dir).unwrap_or_default();
    saved.port = port;
    saved.token = token.into();
    change(&mut saved);
    install::save(&dir, &saved).map_err(|error| format!("{} 폴더에 주소를 저장하지 못했습니다: {error}", dir.display()))
}

/// 이미 저장한 것이 있을 때만 `change`로 고친다. 주소를 모르는 곳(제거, 로그인할 때 시작 질문)에서 쓴다.
fn amend(change: impl FnOnce(&mut Saved)) {
    if let Some(dir) = install::data_dir() {
        if let Some(mut saved) = install::load(&dir) {
            change(&mut saved);
            let _ = install::save(&dir, &saved);
        }
    }
}

/// 이 주소로 보내는 냥터미널 hook. command hook은 지금 실행 파일을 부른다.
fn ours(port: u16, token: &str) -> Result<Value, String> {
    let exe = std::env::current_exe().map_err(|error| format!("실행 파일 경로를 알 수 없습니다: {error}"))?;
    Ok(server::hook_settings(&exe.to_string_lossy(), port, token))
}

/// 이 주소로 보내는 hook을 사용자 설정에 병합한다(첫 실행 질문, 트레이, 명령줄). 주소와 "답했음"·"hook을 씀"을 먼저 저장해,
/// 설치한 hook의 주소가 다음 실행에도 쓰이고 다음에 뜰 때 hook을 다시 넣게 한다.
fn install_at(port: u16, token: &str) -> Result<(), String> {
    let (settings, dir, ours) = (settings_path()?, data_dir()?, ours(port, token)?);
    remember(port, token, |saved| {
        saved.asked = true;
        saved.hooks = Some(true);
    })?;
    install::install(&settings, &dir.join("settings.before-install.json"), &ours)
}

/// 트레이의 "Claude Code hook 제거"와 `uninstall`. hook을 지우고, 다음 실행 때 설치할지 다시 묻지도 다시 넣지도 않게 저장한다.
fn uninstall() -> Result<(), String> {
    install::uninstall(&settings_path()?)?;
    amend(|saved| {
        saved.asked = true;
        saved.hooks = Some(false);
    });
    Ok(())
}

/// 뜰 때 hook을 다시 넣는다(새 스펙 D1). 저장한 주소와 지금 실행 파일 경로로 병합하고, 이미 같으면 파일을 다시 쓰지 않는다.
/// 백업은 남기지 않는다. 이전 형식의 `install.json`이면 hook을 쓰기로 한 것을 함께 저장한다(D3). 실패하면 메시지 상자로 알린다.
pub fn attach(port: u16, token: &str) {
    let result = settings_path().and_then(|settings| install::refresh(&settings, &ours(port, token)?));
    let _ = remember(port, token, |saved| saved.hooks = Some(true));
    if let Err(error) = result {
        // 메시지 상자가 시작을 멈추지 않게 따로 스레드에서 알린다.
        std::thread::spawn(move || {
            win::tell(TITLE, &format!("Claude Code hook을 넣지 못했습니다. 고양이가 세션을 따라가지 않습니다.\n\n{error}"), true)
        });
    }
}

/// 끝날 때(트레이의 "종료", Windows 로그오프·종료) 냥터미널 hook을 뺀다(새 스펙 D1·D2). 꺼져 있는 동안 http hook이 실패해
/// Claude Code에 hook 오류가 뜨지 않게 하려는 것이다. hook을 쓰기로 한 선택(`hooks`)은 그대로 두어 다음에 뜰 때 다시 넣는다.
pub fn detach() -> Result<(), String> {
    install::uninstall(&settings_path()?)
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

/// 이 실행 파일이 로그인할 때 뜨게 돼 있는지(specs/2026-12-06-portable-zip-autostart.md D6).
fn starts_at_login(exe: Option<&Path>) -> bool {
    exe.is_some_and(|exe| autostart::is_on(autostart::RUN_KEY, exe))
}

/// 물을 때가 됐으면 "로그인할 때 시작"을 묻는다(새 스펙 D5·D6). hook을 쓰기로 한 직후에만 부른다.
/// '예'면 Run 값을 쓰고 트레이 체크를 맞추며, 어느 답이든 물었다는 것을 저장한다. 메시지 상자가 닫힐 때까지 부른 스레드가 멈춘다.
/// 자동 시작을 켰으면 참이다.
fn ask_login(login: &CheckMenuItem<Wry>) -> bool {
    let exe = std::env::current_exe().ok();
    let saved = install::data_dir().and_then(|dir| install::load(&dir));
    if !install::asks_login(saved.as_ref(), true, starts_at_login(exe.as_deref())) {
        return false;
    }
    let yes = win::ask(TITLE, ASK_LOGIN);
    let result = match (&exe, yes) {
        (_, false) => Ok(()),
        (Some(exe), true) => autostart::set(autostart::RUN_KEY, exe, true),
        (None, true) => Err("실행 파일 경로를 알 수 없어 로그인할 때 시작을 켜지 못했습니다".to_string()),
    };
    amend(|saved| saved.asked_login = true);
    let on = starts_at_login(exe.as_deref());
    let _ = login.set_checked(on);
    if let Err(error) = result {
        win::tell(TITLE, &error, true);
    }
    yes && on
}

/// 설치하고, 됐으면 로그인할 때 시작을 물은 뒤 결과를 한 번에 알린다(첫 실행 질문의 '예'와 트레이의 설치).
/// `asks_login`이 거짓이면(`--settings`·`--port` 실행) 묻지 않는다.
fn install_and_ask(port: u16, token: &str, login: Option<&CheckMenuItem<Wry>>) {
    match install_at(port, token) {
        Ok(()) => {
            let on = login.is_some_and(ask_login);
            win::tell(TITLE, &format!("{INSTALLED}{}", if on { LOGIN_ON } else { "" }), false);
        }
        Err(error) => win::tell(TITLE, &error, true),
    }
}

/// 첫 실행 질문(스펙 D1). '예'면 설치하고 로그인할 때 시작을 물은 뒤 재시작 안내를 보인다(D2, 새 스펙 D6).
/// '아니오'면 답했다는 것과 hook을 쓰지 않는다는 것을 저장해 다시 묻지 않는다. 지운 데이터 폴더의 것처럼 예전에 넣은 냥터미널
/// hook이 남아 있으면 함께 뺀다(남은 hook은 옛 주소로 보내 실패만 한다). 메시지 상자는 닫힐 때까지 부른 스레드를 멈추므로 따로 스레드를 둔다.
pub fn ask_first_run(port: u16, token: String, login: CheckMenuItem<Wry>) {
    std::thread::spawn(move || {
        let path = install::settings_path().map(|path| path.display().to_string()).unwrap_or_default();
        let question = format!(
            "Claude Code 세션을 고양이와 잇는 hook을 설치할까요?\n\n{path}의 기존 hook은 그대로 두고 냥터미널 항목만 더합니다.\n냥터미널이 떠 있는 동안만 hook을 두고, 트레이의 \"종료\"로 끝내면 뺍니다.\n나중에 트레이 메뉴에서 설치하거나 제거할 수 있습니다."
        );
        if win::ask(TITLE, &question) {
            install_and_ask(port, &token, Some(&login));
        } else {
            let _ = remember(port, &token, |saved| {
                saved.asked = true;
                saved.hooks = Some(false);
            });
            let _ = detach();
        }
    });
}

/// 이미 hook을 쓰고 있는 PC에서, 아직 묻지 않았으면 로그인할 때 시작을 묻는다(새 스펙 D6의 셋째). 2026-12-12까지의 버전으로
/// 설치한 PC가 새 버전을 처음 띄울 때다. 메시지 상자 때문에 따로 스레드를 둔다.
pub fn ask_login_once(login: CheckMenuItem<Wry>) {
    std::thread::spawn(move || {
        ask_login(&login);
    });
}

/// 트레이 아이콘과 메뉴(스펙 D11, 로그인할 때 시작은 specs/2026-12-06-portable-zip-autostart.md D2). 설치는 지금 떠 있는 브로커의 주소로 한다.
/// `own`은 저장한 주소로 뜨는 실행인지다. 그때만 "종료"가 hook을 빼고 설치 뒤에 로그인할 때 시작을 묻는다(새 스펙 D1·D7).
/// 로그인할 때 시작 질문이 체크를 맞출 수 있게 그 항목을 돌려준다.
pub fn tray(app: &AppHandle, port: u16, token: String, own: bool) -> tauri::Result<CheckMenuItem<Wry>> {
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
    let item = login.clone();
    let mut tray = TrayIconBuilder::new().tooltip(TITLE).menu(&menu).on_menu_event(move |app, event| match event.id().as_ref() {
        // 메시지 상자가 이벤트 루프를 멈추지 않게 설치와 제거는 따로 스레드에서 한다.
        "install" => {
            let (token, login) = (token.clone(), own.then(|| login.clone()));
            std::thread::spawn(move || install_and_ask(port, &token, login.as_ref()));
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
        // hook을 빼고 끝낸다(새 스펙 D1). 설치 스펙 D11(가정)의 "종료해도 hook은 지우지 않는다"를 2026-12-13에 사용자 답으로 뒤집었다.
        // 이벤트 루프는 곧 끝나므로 실패 알림은 여기서 기다려 보인다.
        "quit" => {
            if own {
                if let Err(error) = detach() {
                    win::tell(
                        TITLE,
                        &format!("Claude Code hook을 빼지 못했습니다. 냥터미널이 꺼져 있는 동안 Claude Code에 hook 오류가 뜰 수 있습니다.\n\n{error}"),
                        true,
                    );
                }
            }
            app.exit(0)
        }
        _ => {}
    });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(item)
}

/// 저장한 포트를 잡지 못해 시작하지 못했다고 알린다(스펙 D6).
pub fn cannot_start(port: u16, error: &std::io::Error) {
    win::tell(
        TITLE,
        &format!("포트 {port}을(를) 쓸 수 없어 시작하지 못했습니다.\n\n냥터미널이 이미 떠 있거나 다른 프로그램이 이 포트를 쓰고 있습니다.\n({error})"),
        true,
    );
}
