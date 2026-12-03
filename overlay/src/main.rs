// 냥터미널 오버레이 실행 파일.
//   nyang-overlay [--port N] [--log-dir DIR] [--settings FILE] [--raw]
//   nyang-overlay hook <port> <token>      (SessionStart command hook, Claude Code가 실행)
// release 빌드는 콘솔 창을 띄우지 않는다. debug 빌드는 추적 로그를 보려고 콘솔을 남긴다.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use cat_broker::{hook, server};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    // hook으로 불리면 창도 브로커도 띄우지 않고 hook만 돌고 끝난다(스펙 D4). Claude Code가 세션을 시작할 때마다 기다리는 경로다.
    if args.first().map(String::as_str) == Some("hook") {
        hook::main(&args[1..]);
        return;
    }
    nyang_overlay::run(server::Options::parse(&args));
}
