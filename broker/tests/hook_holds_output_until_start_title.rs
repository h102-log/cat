// 스펙: specs/2026-12-04-wt-overlay-skeleton.md
// A8 "실제 세션 1개가 이 실행 파일의 hook으로 등록되고 그 분할 창과 짝지어진다"
// 지키는 요구: `SessionStart` hook은 Claude Code가 자기 시작 제목을 쓸 때까지 출력을 미룬다.
//   Claude Code 2.1.336은 hook이 그보다 먼저 끝나면 `terminalSequence`(handshake 표식)를 터미널에 쓰지 않아,
//   세션이 분할 창과 짝지어지지 않는다(overlay/README.md "handshake 표식과 hook이 끝나는 시점").
use std::cell::RefCell;
use std::time::Duration;

use cat_broker::hook::{holds_output, wait_for_title_change};

const LIMIT: Duration = Duration::from_millis(200);

/// 읽을 때마다 `titles`를 앞에서부터 하나씩 내고, 다 쓰면 마지막 값을 계속 낸다.
fn run(titles: &[Option<&str>], limit: Duration) -> Vec<Duration> {
    let pauses = RefCell::new(Vec::new());
    let mut reads = 0;
    wait_for_title_change(
        || {
            let title = titles[reads.min(titles.len() - 1)];
            reads += 1;
            title.map(String::from)
        },
        |d| pauses.borrow_mut().push(d),
        limit,
    );
    pauses.into_inner()
}

#[test]
fn returns_as_soon_as_the_title_changes() {
    let pauses = run(&[Some("claude"), Some("claude"), Some("claude"), Some("Claude Code")], LIMIT);
    assert_eq!(pauses.len(), 3);
}

#[test]
fn gives_up_at_the_limit_when_the_title_never_changes() {
    let pauses = run(&[Some("claude")], LIMIT);
    let total: Duration = pauses.iter().sum();
    let last = *pauses.last().expect("한 번은 기다린다");
    assert!(total >= LIMIT && total - last < LIMIT, "기다린 시간 {total:?}");
}

#[test]
fn does_not_wait_when_the_title_cannot_be_read() {
    assert_eq!(run(&[None], LIMIT), Vec::new());
}

#[test]
fn stops_waiting_when_the_title_stops_being_readable() {
    assert_eq!(run(&[Some("claude"), None], LIMIT).len(), 1);
}

// Claude Code 프로세스가 막 뜬 때에만 미룬다. `/clear`·압축은 제목이 이미 써진 뒤라 바뀌지 않으므로 기다리지 않는다.
#[test]
fn holds_output_only_when_the_process_is_starting() {
    assert!(holds_output(Some("startup")));
    assert!(holds_output(Some("resume")));
    assert!(!holds_output(Some("clear")));
    assert!(!holds_output(Some("compact")));
    assert!(!holds_output(None));
}
