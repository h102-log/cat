//! 냥터미널 WT 오버레이. Cat-Broker를 같은 프로세스에 넣고, WT 창마다 투명 웹뷰 창을 하나씩 띄운다.
//! 웹뷰 페이지는 `engine/overlay.html`(빌드하면 `engine/dist`)이고 브로커의 ws만으로 그릴 것을 받는다.
pub mod geometry;
pub mod track;
mod tracker;
mod uia;
mod win;

use cat_broker::server;
use tauri::RunEvent;

pub fn run(opts: server::Options) {
    win::dpi_aware();
    // 브로커는 Tauri의 tokio 런타임에서 돈다. 포트와 토큰이 정해진 뒤에 창을 만들어야 주소에 실어 줄 수 있다.
    let bound = tauri::async_runtime::block_on(server::bind(opts));
    println!("{{\"port\":{},\"token\":\"{}\"}}", bound.port, bound.token);
    let (app, port, token) = (bound.app.clone(), bound.port, bound.token.clone());
    tauri::async_runtime::spawn(bound.serve());

    tauri::Builder::default()
        .setup(move |tauri_app| {
            tracker::spawn(tauri_app.handle().clone(), app, port, token);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("tauri app")
        .run(|_, event| {
            // WT 창이 없어 오버레이 창이 하나도 없어도 끝내지 않는다. 브로커가 세션을 계속 받아야 한다.
            if let RunEvent::ExitRequested { code: None, api, .. } = event {
                api.prevent_exit();
            }
        });
}
