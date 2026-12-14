//! 냥터미널 WT 오버레이. Cat-Broker를 같은 프로세스에 넣고, WT 창마다 투명 웹뷰 창을 하나씩 띄운다.
//! 웹뷰 페이지는 `engine/overlay.html`(빌드하면 `engine/dist`)이고 브로커의 ws만으로 그릴 것을 받는다.
pub mod autostart;
pub mod drag;
mod endsession;
pub mod extras;
pub mod geometry;
pub mod menu;
mod mouse;
pub mod near;
pub mod place;
pub mod rhythm;
pub mod setup;
pub mod track;
mod tracker;
mod uia;
mod win;

use cat_broker::install::{self, Saved};
use cat_broker::server;
use tauri::RunEvent;

pub fn run(mut opts: server::Options) {
    win::dpi_aware();
    // 저장한 주소로 뜨는 평소 실행인지. `--settings`나 `--port`를 준 실행은 전처럼 실행마다 새 주소로 뜬다(설치 스펙 D7).
    let own = install::uses_saved(opts.settings.is_some(), opts.port);
    let dir = if own { install::data_dir() } else { None };
    let saved = dir.as_deref().and_then(install::load);
    if let Some(saved) = &saved {
        opts.port = saved.port;
        opts.token = Some(saved.token.clone());
    }
    let wanted = opts.port;
    // 브로커는 Tauri의 tokio 런타임에서 돈다. 포트와 토큰이 정해진 뒤에 창을 만들어야 주소에 실어 줄 수 있다.
    let bound = match tauri::async_runtime::block_on(server::bind(opts)) {
        Ok(bound) => bound,
        Err(error) => {
            eprintln!("127.0.0.1:{wanted}을(를) 잡지 못했습니다: {error}");
            // 저장한 포트는 hook에 적혀 있어 다른 포트로 옮기지 않는다(설치 스펙 D6). 개발용 실행은 전처럼 알림 없이 끝난다.
            if own {
                setup::cannot_start(wanted, &error);
            }
            std::process::exit(1);
        }
    };
    println!("{{\"port\":{},\"token\":\"{}\"}}", bound.port, bound.token);
    let (app, port, token) = (bound.app.clone(), bound.port, bound.token.clone());
    // 처음 정한 주소는 곧바로 저장한다. hook을 나중에 설치해도 떠 있는 브로커의 주소와 같아야 한다(설치 스펙 D5).
    if let (Some(dir), None) = (&dir, &saved) {
        let _ = install::save(dir, &Saved { port, token: token.clone(), ..Default::default() });
    }
    let asks = install::asks(saved.as_ref(), own);
    // hook은 냥터미널이 떠 있는 동안만 둔다. 쓰기로 했으면 포트를 잡은 지금 넣고, 트레이의 "종료"와 Windows 종료 때 뺀다
    // (specs/2026-12-13-hooks-while-running-and-login-question.md D1·D2). 첫 실행이면 첫 실행 질문이 정한다.
    let wants = own && install::wants_hooks(saved.as_ref(), || install::settings_path().is_some_and(|path| install::installed(&path)));
    if wants {
        setup::attach(port, &token);
    }
    if own {
        endsession::start();
    }
    tauri::async_runtime::spawn(bound.serve());

    tauri::Builder::default()
        .setup(move |tauri_app| {
            tracker::spawn(tauri_app.handle().clone(), app, port, token.clone(), dir);
            let login = setup::tray(tauri_app.handle(), port, token.clone(), own)?;
            if asks {
                setup::ask_first_run(port, token, login);
            } else if wants {
                // 이미 hook을 쓰고 있는 PC에서 아직 묻지 않았으면 로그인할 때 시작을 한 번 묻는다(위 스펙 D6).
                setup::ask_login_once(login);
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("tauri app")
        .run(|_, event| {
            // WT 창이 없어 오버레이 창이 하나도 없어도 끝내지 않는다. 브로커가 세션을 계속 받아야 한다.
            // 트레이의 "종료"는 종료 코드를 주므로(`AppHandle::exit`) 여기서 막지 않는다.
            if let RunEvent::ExitRequested { code: None, api, .. } = event {
                api.prevent_exit();
            }
        });
}
