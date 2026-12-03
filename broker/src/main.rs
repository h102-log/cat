// Cat-Broker 2단계 실행 파일.
//   cat-broker run [--port N] [--log-dir DIR] [--settings FILE] [--raw]
//   cat-broker hook <port> <token>      (SessionStart command hook, Claude Code가 실행)
use std::path::PathBuf;

use cat_broker::{hook, server};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        Some("run") => run(&args[1..]),
        Some("hook") => hook::main(&args[1..]),
        _ => {
            eprintln!("usage: cat-broker run [--port N] [--log-dir DIR] [--settings FILE] [--raw]");
            std::process::exit(2);
        }
    }
}

fn run(args: &[String]) {
    let mut opts = server::Options { port: 0, log_dir: None, settings: None, raw: false };
    let mut it = args.iter();
    while let Some(a) = it.next() {
        match a.as_str() {
            "--port" => opts.port = it.next().and_then(|v| v.parse().ok()).expect("--port N"),
            "--log-dir" => opts.log_dir = Some(PathBuf::from(it.next().expect("--log-dir DIR"))),
            "--settings" => opts.settings = Some(PathBuf::from(it.next().expect("--settings FILE"))),
            "--raw" => opts.raw = true,
            other => panic!("unknown option: {other}"),
        }
    }
    tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .expect("tokio runtime")
        .block_on(server::run(opts));
}
