// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A16 (미검증) 실제 WT 창에서 고양이 칸을 우클릭하면 메뉴가 뜨고, 뜬 동안과 고른 뒤에 전경 창과 포커스를 가진 분할 창이 그대로이며
//     그 우클릭은 터미널에 닿지 않는다. 메뉴 밖을 누르면 메뉴가 닫히고 그 누름은 터미널이 받는다
// D2 (답) 메뉴는 고양이 칸 위의 우클릭에서만 뜬다. 띄우는 방식(전경 창을 바꾸지 않는 Win32 팝업)은 2026-12-05의 메뉴
//    (specs/2026-12-05-cat-gravity.md D6)에서 그대로 가져왔다
//
// A16은 실제 창에서 본다. 여기는 2026-12-05에 실제 창에서 드러난 결함 하나를 지킨다: 메뉴가 떠 있는 동안 전경 창이 다른 창으로 바뀌면
// 메뉴를 닫는데, 전경 창이 없는 순간(`GetForegroundWindow`가 0)까지 바뀐 것으로 쳐서 항목을 누르는 사이에 메뉴가 닫혔다.
use nyang_overlay::menu::moved_away;

const TERMINAL: isize = 0x50_0a16;
const BROWSER: isize = 0x1b_0040;

#[test]
fn the_menu_stays_while_the_same_window_is_in_front() {
    assert!(!moved_away(TERMINAL, TERMINAL));
}

#[test]
fn the_menu_closes_when_another_window_comes_to_the_front() {
    assert!(moved_away(TERMINAL, BROWSER));
}

// 메뉴 항목을 누르고 있는 동안이 이랬다
#[test]
fn the_menu_stays_while_no_window_is_in_front() {
    assert!(!moved_away(TERMINAL, 0));
}

// 띄울 때 전경 창이 없었으면 무엇에서 바뀌었는지 알 수 없다
#[test]
fn a_menu_opened_with_no_window_in_front_does_not_close_on_the_first_window_seen() {
    assert!(!moved_away(0, TERMINAL));
    assert!(!moved_away(0, 0));
}
