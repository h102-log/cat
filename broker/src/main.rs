// Cat-Broker 2단계 실행 파일.
//   cat-broker run [--port N] [--log-dir DIR] [--settings FILE] [--raw]
//   cat-broker hook <port> <token>      (SessionStart command hook, Claude Code가 실행)
//   cat-broker late <pid> <표식>        (늦은 handshake의 도우미, 브로커가 실행)
use cat_broker::{hook, late, server};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        Some("run") => run(&args[1..]),
        Some("hook") => hook::main(&args[1..]),
        Some("late") => late::main(&args[1..]),
        _ => {
            eprintln!("usage: cat-broker run [--port N] [--log-dir DIR] [--settings FILE] [--raw]");
            std::process::exit(2);
        }
    }
}

fn run(args: &[String]) {
    let opts = server::Options::parse(args);
    tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .expect("tokio runtime")
        .block_on(server::run(opts));
}
