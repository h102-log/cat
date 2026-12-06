// 스펙: specs/2026-12-06-work-rhythm.md
// A3 오버레이: 키 입력이 마우스 사건보다 늦고 WT 창이 전경일 때만 포커스를 읽고(전경이 바뀌거나 단추를 누를 때까지 다시 읽지 않음),
//    마지막 키 입력 뒤 1.5초 동안 그 방에 `typing`을 싣는다. 시각 계산은 순수 함수로 테스트한다
// D2 키 입력으로 보았고 그때 WT 창이 전경이면 그 창의 분할 창 요소에서 `HasKeyboardFocus`를 한 번 읽어 포커스가 든 방을 정한다.
//    그 방은 전경 창이 바뀌거나 마우스 단추를 누를 때까지 다시 읽지 않는다
// 이 파일이 지키는 것: 위 "다시 읽지 않는다"는 정한 방이 그 WT 창에 보이는 동안의 규칙이다. 분할 창을 닫거나(Ctrl+Shift+W, /exit)
// 탭을 바꿔(Ctrl+Tab) 정한 방이 그 창의 보이는 분할 창 목록에서 빠지면 잊고, 남은 분할 창에 친 다음 키 입력에서 한 번 다시 읽는다.
// 잊지 않으면 전경 창도 단추 누름 수도 그대로라 클릭할 때까지 어느 방에도 `typing`이 실리지 않는다
use nyang_overlay::rhythm::Focus;

const WT: isize = 7;
const OTHER: isize = 8;

/// 분할 창 room에 키를 쳐 그 방을 정해 둔 포커스.
fn settled(room: &str) -> Focus {
    let mut focus = Focus::new();
    assert!(focus.should_read(true, WT, true, 0));
    focus.found(WT, 0, Some(room.into()));
    assert_eq!(focus.room(), Some((WT, room)));
    focus
}

#[test]
fn a_closed_room_is_forgotten_and_a_key_in_the_pane_left_reads_again() {
    let mut focus = settled("a");
    // 분할 창 a를 닫았다. 전경 창과 단추 누름 수는 그대로다
    focus.visible(WT, &["b"]);
    assert_eq!(focus.room(), None);
    assert!(focus.should_read(true, WT, true, 0), "남은 분할 창 b에 친 키에서 다시 읽는다");
    focus.found(WT, 0, Some("b".into()));
    assert_eq!(focus.room(), Some((WT, "b")));
    // 정한 b가 보이는 동안은 다시 읽지 않는다
    focus.visible(WT, &["b"]);
    assert!(!focus.should_read(true, WT, true, 0));
}

#[test]
fn switching_tabs_hides_the_room_and_the_next_key_reads_again() {
    let mut focus = settled("a");
    // 탭을 바꿔 a가 든 탭이 가려졌다. 보이는 분할 창은 다른 탭의 c, d다
    focus.visible(WT, &["c", "d"]);
    assert_eq!(focus.room(), None);
    assert!(!focus.should_read(false, WT, true, 0), "키를 치기 전에는 읽지 않는다");
    assert!(focus.should_read(true, WT, true, 0));
}

#[test]
fn a_room_still_shown_is_kept_without_reading_again() {
    let mut focus = settled("a");
    for _ in 0..10 {
        focus.visible(WT, &["b", "a"]);
        assert!(!focus.should_read(true, WT, true, 0));
    }
    assert_eq!(focus.room(), Some((WT, "a")));
}

#[test]
fn a_window_showing_no_panes_forgets_the_room() {
    // 그 WT 창이 가려졌거나 사라져 보이는 분할 창이 없다
    let mut focus = settled("a");
    focus.visible(WT, &[]);
    assert_eq!(focus.room(), None);
}

#[test]
fn panes_of_another_window_leave_the_room_alone() {
    let mut focus = settled("a");
    focus.visible(OTHER, &["b"]);
    focus.visible(OTHER, &[]);
    assert_eq!(focus.room(), Some((WT, "a")));
}
