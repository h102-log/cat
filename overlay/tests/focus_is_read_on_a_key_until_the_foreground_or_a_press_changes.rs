// 스펙: specs/2026-12-06-work-rhythm.md
// A3 오버레이: 키 입력이 마우스 사건보다 늦고 WT 창이 전경일 때만 포커스를 읽고(전경이 바뀌거나 단추를 누를 때까지 다시 읽지 않음),
//    마지막 키 입력 뒤 1.5초 동안 그 방에 `typing`을 싣는다. 시각 계산은 순수 함수로 테스트한다
// D2 키 입력으로 보았고 그때 WT 창이 전경이면 그 창의 분할 창 요소에서 `HasKeyboardFocus`를 한 번 읽어 포커스가 든 방을 정한다.
//    그 방은 전경 창이 바뀌거나 마우스 단추를 누를 때까지 다시 읽지 않는다
use nyang_overlay::rhythm::Focus;

const WT: isize = 7;
const OTHER: isize = 8;

#[test]
fn focus_is_read_only_on_a_new_key_in_a_tracked_foreground_terminal() {
    let mut focus = Focus::new();
    assert!(!focus.should_read(false, WT, true, 0), "키 입력이 아니다");
    assert!(!focus.should_read(true, OTHER, false, 0), "전경 창이 추적 중인 WT가 아니다");
    assert!(focus.should_read(true, WT, true, 0));
    assert_eq!(focus.room(), None);
}

#[test]
fn a_found_room_is_not_read_again_until_the_foreground_changes() {
    let mut focus = Focus::new();
    assert!(focus.should_read(true, WT, true, 0));
    focus.found(WT, 0, Some("r1".into()));
    assert_eq!(focus.room(), Some((WT, "r1")));
    for _ in 0..10 {
        assert!(!focus.should_read(true, WT, true, 0));
    }
    assert_eq!(focus.room(), Some((WT, "r1")));
    // 다른 창이 앞으로 나오면 잊는다. 그 창이 WT가 아니면 읽지도 않는다
    assert!(!focus.should_read(true, 0, false, 0));
    assert_eq!(focus.room(), None);
    assert!(focus.should_read(true, WT, true, 0));
}

#[test]
fn a_mouse_press_forgets_the_room_and_the_next_key_reads_again() {
    let mut focus = Focus::new();
    focus.should_read(true, WT, true, 0);
    focus.found(WT, 0, Some("r1".into()));
    // 단추를 눌렀다(누른 수가 1이 됨). 키를 치기 전에는 읽지 않지만 정한 방은 잊는다
    assert!(!focus.should_read(false, WT, true, 1));
    assert_eq!(focus.room(), None);
    assert!(focus.should_read(true, WT, true, 1));
    focus.found(WT, 1, Some("r2".into()));
    assert_eq!(focus.room(), Some((WT, "r2")));
    assert!(!focus.should_read(true, WT, true, 1));
}

#[test]
fn no_focused_pane_leaves_no_room_and_the_next_key_reads_again() {
    let mut focus = Focus::new();
    focus.should_read(true, WT, true, 0);
    focus.found(WT, 0, None);
    assert_eq!(focus.room(), None);
    assert!(focus.should_read(true, WT, true, 0));
}
