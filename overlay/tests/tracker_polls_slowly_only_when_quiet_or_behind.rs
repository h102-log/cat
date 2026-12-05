// 스펙: specs/2026-12-04-overlay-idle-cpu.md
// A3 WT가 전경이고 마지막 변화 뒤 5초가 지나지 않았으면 추적 스레드는 250ms마다 분할 창을 읽는다
// D4 WT 창이 전경이 아니거나 그 창에서 마지막 변화 뒤 5초가 지나면 주기를 1초로 늦추고, 변화가 보이면 곧바로 250ms로 돌아간다.
// D6 방과 짝짓지 못한 세션이 짝짓기 유예(2초) 안에 있는 동안은 D4와 상관없이 250ms로 읽는다. 유예가 지나 창 하단으로 간 뒤에는 D4를 따른다
//    (유예 판단은 브로커의 `Core::awaits_handshake`, broker/tests/registry_hurries_polling_only_during_the_handshake_grace.rs)
use nyang_overlay::track::{FAST_POLL_MS, QUIET_MS, SLOW_POLL_MS, poll_ms};

#[test]
fn the_values_are_the_ones_the_spec_names() {
    assert_eq!(FAST_POLL_MS, 250);
    assert_eq!(SLOW_POLL_MS, 1000);
    assert_eq!(QUIET_MS, 5000);
}

#[test]
fn a_foreground_terminal_that_changed_recently_is_read_every_250ms() {
    assert_eq!(poll_ms(true, 0, false), 250);
    assert_eq!(poll_ms(true, QUIET_MS - 1, false), 250);
}

#[test]
fn a_foreground_terminal_quiet_for_5_seconds_is_read_every_second() {
    assert_eq!(poll_ms(true, QUIET_MS, false), 1000);
    assert_eq!(poll_ms(true, 60 * 60 * 1000, false), 1000);
}

#[test]
fn a_terminal_behind_other_windows_is_read_every_second() {
    assert_eq!(poll_ms(false, 0, false), 1000);
    assert_eq!(poll_ms(false, QUIET_MS, false), 1000);
}

#[test]
fn a_session_in_the_handshake_grace_keeps_the_250ms_reads() {
    assert_eq!(poll_ms(false, QUIET_MS, true), 250);
    assert_eq!(poll_ms(true, QUIET_MS, true), 250);
}
