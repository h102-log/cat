// 냥터미널 오버레이 실행 파일.
//   nyang-overlay [--port N] [--log-dir DIR] [--settings FILE] [--raw]
//   nyang-overlay hook <port> <token>      (SessionStart command hook, Claude Code가 실행)
//   nyang-overlay install | uninstall      (hook을 Claude Code 사용자 설정에 병합하거나 지움)
//   nyang-overlay late <pid> <표식>        (늦은 handshake의 도우미, 내장 브로커가 실행)
// release 빌드는 콘솔 창을 띄우지 않는다. debug 빌드는 추적 로그를 보려고 콘솔을 남긴다.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use cat_broker::{hook, late, server};
use nyang_overlay::setup;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        // hook으로 불리면 창도 브로커도 띄우지 않고 hook만 돌고 끝난다(스펙 D4). Claude Code가 세션을 시작할 때마다 기다리는 경로다.
        Some("hook") => hook::main(&args[1..]),
        // 떠 있는 세션의 콘솔에 붙어 창을 알아내고 표식을 잠깐 쓴다. hook처럼 창도 브로커도 띄우지 않는다.
        Some("late") => late::main(&args[1..]),
        Some("install") => std::process::exit(setup::cli_install()),
        Some("uninstall") => std::process::exit(setup::cli_uninstall()),
        _ => nyang_overlay::run(server::Options::parse(&args)),
    }
}
