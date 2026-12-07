// 스펙: specs/2026-12-07-always-floor-no-gravity-menu.md
// A3 고양이 칸 위에서 누르고 뗀 오른쪽 단추는 상태 기계에 들어가지 않는다: 삼켜지지 않고, 알리는 것도 없고, 하던 끌기도
//    그대로다. 이동과 왼쪽 단추만 사건이 된다
// D1 우클릭 메뉴 "놓으면 떨어지기"를 없앤다. 고양이 칸 위의 우클릭을 가로채지 않아 여느 때처럼 터미널에 닿는다
//    (훅이 실제로 넘기는지는 실제 창에서 본다, 스펙의 남은 것)
use std::cell::Cell;

use nyang_overlay::drag::{Drag, Event, LEFT_DOWN, LEFT_UP, MOVE, Signal, Step, event};

// Windows의 마우스 메시지 번호(WinUser.h)
const WM_MOUSEMOVE: u32 = 0x0200;
const WM_LBUTTONDOWN: u32 = 0x0201;
const WM_LBUTTONUP: u32 = 0x0202;
const WM_RBUTTONDOWN: u32 = 0x0204;
const WM_RBUTTONUP: u32 = 0x0205;
const WM_MBUTTONDOWN: u32 = 0x0207;
const WM_MBUTTONUP: u32 = 0x0208;
const WM_MOUSEWHEEL: u32 = 0x020A;
const WM_XBUTTONDOWN: u32 = 0x020B;
const WM_XBUTTONUP: u32 = 0x020C;
const WM_MOUSEHWHEEL: u32 = 0x020E;

// 이 고양이가 사는 WT 창
const WT: isize = 0x51_0a2e;

/// 훅이 하는 일: 메시지를 사건으로 바꿔 상태 기계에 넣고, 사건이 아니면 그대로 넘긴다(삼키지 않음, 알림 없음).
fn hook(drag: &mut Drag, message: u32, x: i32, y: i32, on_cat: bool) -> Step {
    event(message, x, y, || on_cat.then_some(WT)).map_or(Step::default(), |event| drag.step(event))
}

const PASS: Step = Step { swallow: false, signal: None, replay: false };

#[test]
fn the_message_numbers_are_the_windows_ones() {
    assert_eq!((MOVE, LEFT_DOWN, LEFT_UP), (WM_MOUSEMOVE, WM_LBUTTONDOWN, WM_LBUTTONUP));
}

#[test]
fn only_moves_and_the_left_button_become_events() {
    assert_eq!(event(WM_MOUSEMOVE, 3, 4, || Some(WT)), Some(Event::Move { x: 3, y: 4 }));
    assert_eq!(event(WM_LBUTTONDOWN, 3, 4, || Some(WT)), Some(Event::Down { x: 3, y: 4, cat: Some(WT) }));
    assert_eq!(event(WM_LBUTTONDOWN, 3, 4, || None), Some(Event::Down { x: 3, y: 4, cat: None }));
    assert_eq!(event(WM_LBUTTONUP, 3, 4, || Some(WT)), Some(Event::Up { x: 3, y: 4 }));
    for other in [WM_RBUTTONDOWN, WM_RBUTTONUP, WM_MBUTTONDOWN, WM_MBUTTONUP, WM_XBUTTONDOWN, WM_XBUTTONUP, WM_MOUSEWHEEL, WM_MOUSEHWHEEL, 0] {
        assert_eq!(event(other, 3, 4, || Some(WT)), None, "{other:#06x}");
    }
}

#[test]
fn the_cat_under_the_cursor_is_looked_up_only_for_a_left_press() {
    // 칸을 찾는 일은 목록 잠금과 `WindowFromPoint`를 거친다. 오른쪽 단추와 이동에서는 하지 않는다
    for (message, looked) in [(WM_LBUTTONDOWN, true), (WM_LBUTTONUP, false), (WM_MOUSEMOVE, false), (WM_RBUTTONDOWN, false), (WM_RBUTTONUP, false)] {
        let asked = Cell::new(false);
        event(message, 0, 0, || {
            asked.set(true);
            Some(WT)
        });
        assert_eq!(asked.get(), looked, "{message:#06x}");
    }
}

#[test]
fn a_right_click_on_a_cat_is_passed_on_and_tells_nothing() {
    let mut drag = Drag::new(4, 4);
    assert_eq!(hook(&mut drag, WM_RBUTTONDOWN, 100, 100, true), PASS);
    assert_eq!(hook(&mut drag, WM_RBUTTONUP, 100, 100, true), PASS);
    // 그 뒤의 왼쪽 클릭은 전처럼 고양이의 클릭이다
    assert_eq!(hook(&mut drag, WM_LBUTTONDOWN, 100, 100, true), Step { swallow: true, signal: None, replay: false });
    assert_eq!(hook(&mut drag, WM_LBUTTONUP, 100, 100, true), Step { swallow: true, signal: Some(Signal::Pet { wt: WT, x: 100, y: 100 }), replay: true });
}

#[test]
fn a_right_click_while_dragging_is_passed_on_and_the_drag_goes_on() {
    let mut drag = Drag::new(4, 4);
    hook(&mut drag, WM_LBUTTONDOWN, 100, 100, true);
    assert_eq!(hook(&mut drag, WM_MOUSEMOVE, 140, 100, true).signal, Some(Signal::Grab { wt: WT, x: 100, y: 100 }));
    assert_eq!(hook(&mut drag, WM_RBUTTONDOWN, 150, 100, true), PASS);
    assert_eq!(hook(&mut drag, WM_RBUTTONUP, 150, 100, true), PASS);
    assert!(drag.dragging());
    assert_eq!(hook(&mut drag, WM_MOUSEMOVE, 180, 120, true), PASS);
    assert_eq!(hook(&mut drag, WM_LBUTTONUP, 180, 120, true), Step { swallow: true, signal: Some(Signal::Drop { x: 180, y: 120 }), replay: false });
}

#[test]
fn a_right_click_between_a_left_press_and_its_release_keeps_the_click() {
    let mut drag = Drag::new(4, 4);
    hook(&mut drag, WM_LBUTTONDOWN, 100, 100, true);
    assert_eq!(hook(&mut drag, WM_RBUTTONDOWN, 100, 100, true), PASS);
    assert_eq!(hook(&mut drag, WM_RBUTTONUP, 100, 100, true), PASS);
    assert_eq!(hook(&mut drag, WM_LBUTTONUP, 100, 100, true), Step { swallow: true, signal: Some(Signal::Pet { wt: WT, x: 100, y: 100 }), replay: true });
}
