// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A13 훅 상태 기계는 고양이 칸(방 고양이나 더한 것) 위에서 누른 오른쪽 단추와 그 뗌만 삼키고 뗄 때 메뉴를 알린다. 칸 밖의 오른쪽
//     단추는 삼키지 않아 터미널에 닿고, 끄는 중에는 메뉴를 알리지 않으며, 삼킨 뗌은 언제나 삼킨 누름의 짝이다
// D2 (답) 메뉴는 고양이(와 더한 것) 칸 위의 우클릭에서만 뜨고 그 우클릭은 삼킨다. 빈 터미널의 우클릭은 그대로다
//    (같은 날의 specs/2026-12-07-always-floor-no-gravity-menu.md D1 "고양이 칸 위의 우클릭을 가로채지 않는다"와 그 A3을 뒤집는다.
//    이 파일은 그 A3을 지키던 tests/right_clicks_on_a_cat_reach_the_terminal.rs를 대신한다)
//    훅이 실제로 삼키고 넘기는지는 실제 창에서 본다(스펙의 남은 것)
use std::cell::Cell;

use nyang_overlay::drag::{Drag, Event, LEFT_DOWN, LEFT_UP, MOVE, RIGHT_DOWN, RIGHT_UP, Signal, Step, event};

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

// 이 고양이 칸이 있는 WT 창
const WT: isize = 0x51_0a2e;
// 끌기 문턱(가로, 세로). Windows의 기본값이다
const SLOP: (i32, i32) = (4, 4);

fn drag() -> Drag {
    Drag::new(SLOP.0, SLOP.1)
}

const PASS: Step = Step { swallow: false, signal: None, replay: false };
const SWALLOW: Step = Step { swallow: true, signal: None, replay: false };

fn right_on_cat(x: i32, y: i32) -> Event {
    Event::RightDown { x, y, cat: Some(WT) }
}

fn right_elsewhere(x: i32, y: i32) -> Event {
    Event::RightDown { x, y, cat: None }
}

fn left_on_cat(x: i32, y: i32) -> Event {
    Event::Down { x, y, cat: Some(WT) }
}

fn menu(x: i32, y: i32) -> Step {
    Step { swallow: true, signal: Some(Signal::Menu { wt: WT, x, y }), replay: false }
}

#[test]
fn a_right_click_on_a_cat_is_swallowed_and_asks_for_the_menu_when_released() {
    let mut d = drag();
    assert_eq!(d.step(right_on_cat(100, 100)), SWALLOW);
    // 누른 채 움직인 것은 그대로 흘려보낸다
    assert_eq!(d.step(Event::Move { x: 130, y: 90 }), PASS);
    // 메뉴는 누른 곳의 고양이 것이다
    assert_eq!(d.step(Event::RightUp), menu(100, 100));
    // 다음 사건부터는 다시 아무것도 삼키지 않는다
    assert_eq!(d.step(Event::RightUp), PASS);
    assert_eq!(d.step(Event::Move { x: 131, y: 90 }), PASS);
}

#[test]
fn a_right_click_outside_a_cat_is_left_alone() {
    let mut d = drag();
    assert_eq!(d.step(right_elsewhere(5, 5)), PASS);
    assert_eq!(d.step(Event::RightUp), PASS);
    // 뗌만 따로 와도 삼키지 않는다
    assert_eq!(d.step(Event::RightUp), PASS);
}

#[test]
fn a_right_click_never_sends_a_click_again() {
    // 왼쪽 클릭과 달리 터미널로 다시 보내지 않는다. WT의 우클릭은 붙여넣기다
    let mut d = drag();
    assert!(!d.step(right_on_cat(100, 100)).replay);
    assert!(!d.step(Event::RightUp).replay);
}

#[test]
fn a_right_click_on_the_cat_while_dragging_is_swallowed_without_a_menu() {
    let mut d = drag();
    d.step(left_on_cat(100, 100));
    d.step(Event::Move { x: 150, y: 100 });
    assert_eq!(d.step(right_on_cat(150, 100)), SWALLOW);
    assert_eq!(d.step(Event::RightUp), SWALLOW);
    // 끌기는 그대로 이어져 뗀 곳에 놓인다
    assert_eq!(d.step(Event::Move { x: 200, y: 120 }), PASS);
    let drop = Signal::Drop { x: 200, y: 120 };
    assert_eq!(d.step(Event::Up { x: 200, y: 120 }), Step { swallow: true, signal: Some(drop), replay: false });
}

#[test]
fn a_right_click_while_the_left_button_holds_the_cat_asks_for_no_menu() {
    // 왼쪽 단추로 눌렀지만 아직 끌기 문턱을 넘지 않았다
    let mut d = drag();
    d.step(left_on_cat(100, 100));
    assert_eq!(d.step(right_on_cat(100, 100)), SWALLOW);
    assert_eq!(d.step(Event::RightUp), SWALLOW);
    // 기다리던 왼쪽 클릭은 뗄 때 그대로 다시 보낸다. 끌지 않은 클릭이라 쓰다듬은 것으로도 알린다(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D5)
    assert_eq!(d.step(Event::Up { x: 100, y: 100 }), Step { swallow: true, signal: Some(Signal::Pet { wt: WT, x: 100, y: 100 }), replay: true });
}

#[test]
fn a_right_press_that_ends_during_a_drag_asks_for_no_menu() {
    // 오른쪽 단추를 누른 채 왼쪽 단추로 끌기 시작했다
    let mut d = drag();
    assert_eq!(d.step(right_on_cat(100, 100)), SWALLOW);
    d.step(left_on_cat(100, 100));
    d.step(Event::Move { x: 150, y: 100 });
    assert_eq!(d.step(Event::RightUp), SWALLOW);
    assert_eq!(d.step(Event::Up { x: 150, y: 100 }), Step { swallow: true, signal: Some(Signal::Drop { x: 150, y: 100 }), replay: false });
}

#[test]
fn a_right_press_outside_a_cat_passes_even_while_dragging() {
    let mut d = drag();
    d.step(left_on_cat(100, 100));
    d.step(Event::Move { x: 150, y: 100 });
    assert_eq!(d.step(right_elsewhere(600, 400)), PASS);
    assert_eq!(d.step(Event::RightUp), PASS);
}

#[test]
fn the_left_button_works_as_before_while_a_right_press_waits() {
    let mut d = drag();
    assert_eq!(d.step(right_on_cat(100, 100)), SWALLOW);
    assert_eq!(d.step(Event::Down { x: 5, y: 5, cat: None }), PASS);
    assert_eq!(d.step(Event::Up { x: 5, y: 5 }), PASS);
    assert_eq!(d.step(Event::RightUp), menu(100, 100));
}

#[test]
fn a_right_release_is_swallowed_only_after_a_swallowed_right_press() {
    // 누름과 뗌을 섞어 넣어, 삼킨 뗌의 수가 삼킨 누름의 수를 넘지 않는지 본다
    let mut d = drag();
    let events = [
        Event::RightUp,
        right_elsewhere(1, 1),
        Event::RightUp,
        right_on_cat(100, 100),
        Event::RightUp,
        Event::RightUp,
        // 뗌을 놓친 채(잠금 화면 등) 다시 눌렸다
        right_on_cat(100, 100),
        right_on_cat(110, 100),
        Event::RightUp,
        Event::RightUp,
        // 칸 위에서 눌렀다가 뗌을 놓치고 칸 밖에서 다시 눌렸다
        right_on_cat(100, 100),
        right_elsewhere(1, 1),
        Event::RightUp,
        left_on_cat(100, 100),
        Event::Move { x: 200, y: 100 },
        right_on_cat(200, 100),
        Event::RightUp,
        Event::Up { x: 200, y: 100 },
        Event::RightUp,
    ];
    let (mut downs, mut ups, mut menus) = (0, 0, 0);
    for event in events {
        let step = d.step(event);
        match event {
            Event::RightDown { cat, .. } => {
                assert_eq!(step.swallow, cat.is_some());
                downs += i32::from(step.swallow);
            }
            Event::RightUp => {
                ups += i32::from(step.swallow);
                assert!(ups <= downs, "삼킨 누름 없이 뗌을 삼켰다");
                // 메뉴는 삼킨 뗌에서만 알린다
                assert!(step.swallow || step.signal.is_none());
                menus += i32::from(matches!(step.signal, Some(Signal::Menu { .. })));
            }
            Event::Down { .. } | Event::Up { .. } | Event::Move { .. } => assert!(!matches!(step.signal, Some(Signal::Menu { .. }))),
        }
    }
    // 삼킨 누름 다섯 가운데 둘은 뗌을 놓쳤다. 메뉴는 끌지 않을 때 뗀 두 번뿐이다
    assert_eq!((downs, ups, menus), (5, 3, 2));
}

#[test]
fn the_menu_belongs_to_the_last_cat_pressed_after_a_missed_release() {
    let mut d = drag();
    d.step(right_on_cat(100, 100));
    d.step(right_on_cat(300, 200));
    assert_eq!(d.step(Event::RightUp), menu(300, 200));
}

/// 훅이 하는 일: 메시지를 사건으로 바꿔 상태 기계에 넣고, 사건이 아니면 그대로 넘긴다(삼키지 않음, 알림 없음).
fn hook(drag: &mut Drag, message: u32, x: i32, y: i32, on_cat: bool) -> Step {
    event(message, x, y, || on_cat.then_some(WT)).map_or(Step::default(), |event| drag.step(event))
}

#[test]
fn the_message_numbers_are_the_windows_ones() {
    assert_eq!((MOVE, LEFT_DOWN, LEFT_UP), (WM_MOUSEMOVE, WM_LBUTTONDOWN, WM_LBUTTONUP));
    assert_eq!((RIGHT_DOWN, RIGHT_UP), (WM_RBUTTONDOWN, WM_RBUTTONUP));
}

#[test]
fn moves_and_the_left_and_right_buttons_become_events_and_nothing_else_does() {
    assert_eq!(event(WM_MOUSEMOVE, 3, 4, || Some(WT)), Some(Event::Move { x: 3, y: 4 }));
    assert_eq!(event(WM_LBUTTONDOWN, 3, 4, || Some(WT)), Some(Event::Down { x: 3, y: 4, cat: Some(WT) }));
    assert_eq!(event(WM_LBUTTONDOWN, 3, 4, || None), Some(Event::Down { x: 3, y: 4, cat: None }));
    assert_eq!(event(WM_LBUTTONUP, 3, 4, || Some(WT)), Some(Event::Up { x: 3, y: 4 }));
    assert_eq!(event(WM_RBUTTONDOWN, 3, 4, || Some(WT)), Some(Event::RightDown { x: 3, y: 4, cat: Some(WT) }));
    assert_eq!(event(WM_RBUTTONDOWN, 3, 4, || None), Some(Event::RightDown { x: 3, y: 4, cat: None }));
    assert_eq!(event(WM_RBUTTONUP, 3, 4, || Some(WT)), Some(Event::RightUp));
    // 가운데·옆 단추와 휠은 상태 기계에 들어가지 않아 삼켜지지 않는다
    for other in [WM_MBUTTONDOWN, WM_MBUTTONUP, WM_XBUTTONDOWN, WM_XBUTTONUP, WM_MOUSEWHEEL, WM_MOUSEHWHEEL, 0] {
        assert_eq!(event(other, 3, 4, || Some(WT)), None, "{other:#06x}");
    }
}

#[test]
fn the_cell_under_the_cursor_is_looked_up_only_for_a_press() {
    // 칸을 찾는 일은 목록 잠금과 `WindowFromPoint`를 거친다. 뗌과 이동에서는 하지 않는다
    for (message, looked) in [(WM_LBUTTONDOWN, true), (WM_RBUTTONDOWN, true), (WM_LBUTTONUP, false), (WM_RBUTTONUP, false), (WM_MOUSEMOVE, false), (WM_MBUTTONDOWN, false)] {
        let asked = Cell::new(false);
        event(message, 0, 0, || {
            asked.set(true);
            Some(WT)
        });
        assert_eq!(asked.get(), looked, "{message:#06x}");
    }
}

#[test]
fn through_the_hook_a_right_click_on_a_cell_is_swallowed_whole_and_one_elsewhere_reaches_the_terminal() {
    let mut drag = Drag::new(SLOP.0, SLOP.1);
    // 빈 터미널의 우클릭(WT의 붙여넣기)은 누름도 뗌도 그대로 넘어간다
    assert_eq!(hook(&mut drag, WM_RBUTTONDOWN, 600, 400, false), PASS);
    assert_eq!(hook(&mut drag, WM_RBUTTONUP, 600, 400, false), PASS);
    // 고양이 칸 위의 우클릭은 누름도 뗌도 삼키고, 뗄 때 메뉴를 알린다. 다시 보내지 않는다
    assert_eq!(hook(&mut drag, WM_RBUTTONDOWN, 100, 100, true), SWALLOW);
    assert_eq!(hook(&mut drag, WM_RBUTTONUP, 100, 100, true), menu(100, 100));
    // 그 뒤의 왼쪽 클릭은 전처럼 고양이의 클릭이다
    assert_eq!(hook(&mut drag, WM_LBUTTONDOWN, 100, 100, true), SWALLOW);
    assert_eq!(hook(&mut drag, WM_LBUTTONUP, 100, 100, true), Step { swallow: true, signal: Some(Signal::Pet { wt: WT, x: 100, y: 100 }), replay: true });
}
