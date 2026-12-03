// 스펙: specs/2026-12-04-wt-overlay-skeleton.md
// A8 `hook` 인자로 실행하면 실행 파일은 창을 만들지 않고 hook만 돌고 끝난다
//    (뒷부분 "실제 세션 1개가 이 실행 파일의 hook으로 등록되고 그 분할 창과 짝지어진다"는 실제 창에서 확인한다)
// D4 실행 파일 하나가 브로커를 내장하고 `SessionStart` hook 하위 명령도 겸한다
use std::io::Write;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

// 오버레이로 뜨면 창이 없어도 끝나지 않으므로(브로커 유지), 제때 끝났다는 것이 hook만 돌았다는 뜻이다.
#[test]
fn hook_argument_exits_without_starting_the_overlay() {
    // 듣는 쪽이 없는 포트. hook은 브로커에 닿지 못해도 아무것도 쓰지 않고 0으로 끝난다(계획서 v2).
    let mut child = Command::new(env!("CARGO_BIN_EXE_nyang-overlay"))
        .args(["hook", "1", "test-token"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .expect("spawn");
    child.stdin.take().unwrap().write_all(br#"{"session_id":"s","hook_event_name":"SessionStart","source":"startup"}"#).unwrap();

    let started = Instant::now();
    let status = loop {
        if let Some(status) = child.try_wait().expect("wait") {
            break status;
        }
        if started.elapsed() > Duration::from_secs(10) {
            child.kill().ok();
            panic!("hook 인자로 실행한 프로세스가 끝나지 않았다");
        }
        std::thread::sleep(Duration::from_millis(20));
    };
    assert!(status.success());
    let mut out = String::new();
    std::io::Read::read_to_string(&mut child.stdout.take().unwrap(), &mut out).unwrap();
    assert_eq!(out, "");
}
