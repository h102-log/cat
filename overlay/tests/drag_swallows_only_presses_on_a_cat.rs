// 스펙: specs/2026-12-05-cat-drag.md
// A8 훅 상태 기계는 칸 위 Down만 삼키고, 문턱을 넘으면 끌고, 뗄 때 놓거나(끌었으면) 클릭을 다시 보낸다(안 끌었으면).
//    삼킨 Up은 삼킨 Down이 있을 때뿐이다
// D1 전역 저수준 마우스 훅이 방 고양이의 칸 위에서 누른 왼쪽 단추만 가로채 끈다
// D3 끌기 문턱 안에서 뗀 클릭은 뗄 때 터미널로 다시 보낸다
// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// D5 클릭은 지금처럼 뗄 때 터미널에도 다시 보내고, 그때 누른 자리의 고양이를 쓰다듬었다고(`Signal::Pet`) 함께 알린다.
//    그래서 다시 보내는 클릭의 `signal`이 None에서 `Pet`으로 바뀌었다
use nyang_overlay::drag::{Drag, Event, Signal, Step};

// 이 고양이가 사는 WT 창
const WT: isize = 0x51_0a2e;
// 끌기 문턱(가로, 세로). Windows의 기본값이다
const SLOP: (i32, i32) = (4, 4);

fn drag() -> Drag {
    Drag::new(SLOP.0, SLOP.1)
}

const PASS: Step = Step { swallow: false, signal: None, replay: false };
const SWALLOW: Step = Step { swallow: true, signal: None, replay: false };

fn down_on_cat(x: i32, y: i32) -> Event {
    Event::Down { x, y, cat: Some(WT) }
}

fn down_elsewhere(x: i32, y: i32) -> Event {
    Event::Down { x, y, cat: None }
}

#[test]
fn nothing_outside_a_cat_is_swallowed() {
    let mut d = drag();
    assert_eq!(d.step(Event::Move { x: 5, y: 5 }), PASS);
    assert_eq!(d.step(down_elsewhere(5, 5)), PASS);
    assert_eq!(d.step(Event::Move { x: 300, y: 300 }), PASS);
    assert_eq!(d.step(Event::Up { x: 300, y: 300 }), PASS);
}

#[test]
fn a_press_on_a_cat_is_swallowed_and_the_click_is_sent_again_on_release() {
    let mut d = drag();
    assert_eq!(d.step(down_on_cat(100, 100)), SWALLOW);
    assert_eq!(d.step(Event::Up { x: 100, y: 100 }), Step { swallow: true, signal: Some(Signal::Pet { wt: WT, x: 100, y: 100 }), replay: true });
    // 다음 사건부터는 다시 아무것도 삼키지 않는다
    assert_eq!(d.step(Event::Up { x: 100, y: 100 }), PASS);
}

#[test]
fn moving_inside_the_threshold_is_still_a_click() {
    let mut d = drag();
    d.step(down_on_cat(100, 100));
    for (x, y) in [(104, 100), (96, 100), (100, 104), (100, 96), (104, 104)] {
        assert_eq!(d.step(Event::Move { x, y }), PASS, "({x}, {y})");
    }
    assert_eq!(d.step(Event::Up { x: 104, y: 104 }), Step { swallow: true, signal: Some(Signal::Pet { wt: WT, x: 100, y: 100 }), replay: true });
}

#[test]
fn moving_past_the_threshold_grabs_the_cat_at_the_point_it_was_pressed() {
    for (x, y) in [(105, 100), (95, 100), (100, 105), (100, 95)] {
        let mut d = drag();
        d.step(down_on_cat(100, 100));
        let grab = Signal::Grab { wt: WT, x: 100, y: 100 };
        assert_eq!(d.step(Event::Move { x, y }), Step { swallow: false, signal: Some(grab), replay: false }, "({x}, {y})");
    }
}

#[test]
fn a_dragged_cat_is_dropped_where_the_button_comes_up_and_no_click_is_sent() {
    let mut d = drag();
    d.step(down_on_cat(100, 100));
    d.step(Event::Move { x: 120, y: 100 });
    // 끄는 동안의 이동은 터미널이 그대로 받는다
    assert_eq!(d.step(Event::Move { x: 400, y: 250 }), PASS);
    let drop = Signal::Drop { x: 410, y: 260 };
    assert_eq!(d.step(Event::Up { x: 410, y: 260 }), Step { swallow: true, signal: Some(drop), replay: false });
    assert_eq!(d.step(Event::Move { x: 411, y: 260 }), PASS);
    assert_eq!(d.step(Event::Up { x: 411, y: 260 }), PASS);
}

#[test]
fn a_cat_dragged_back_inside_the_threshold_is_still_a_drop() {
    let mut d = drag();
    d.step(down_on_cat(100, 100));
    d.step(Event::Move { x: 120, y: 100 });
    d.step(Event::Move { x: 101, y: 100 });
    let step = d.step(Event::Up { x: 101, y: 100 });
    assert_eq!(step, Step { swallow: true, signal: Some(Signal::Drop { x: 101, y: 100 }), replay: false });
}

#[test]
fn a_release_is_swallowed_only_after_a_swallowed_press() {
    // 누름과 뗌을 번갈아 넣어, 삼킨 Up의 수가 삼킨 Down의 수를 넘지 않는지 본다
    let mut d = drag();
    let events = [
        Event::Up { x: 1, y: 1 },
        down_elsewhere(1, 1),
        Event::Up { x: 1, y: 1 },
        down_on_cat(100, 100),
        Event::Up { x: 100, y: 100 },
        Event::Up { x: 100, y: 100 },
        down_on_cat(100, 100),
        Event::Move { x: 200, y: 100 },
        Event::Up { x: 200, y: 100 },
        Event::Up { x: 200, y: 100 },
        down_elsewhere(1, 1),
        Event::Move { x: 200, y: 100 },
        Event::Up { x: 200, y: 100 },
    ];
    let (mut downs, mut ups) = (0, 0);
    for event in events {
        let step = d.step(event);
        match event {
            Event::Down { cat, .. } => {
                assert_eq!(step.swallow, cat.is_some());
                downs += i32::from(step.swallow);
            }
            Event::Up { .. } => {
                ups += i32::from(step.swallow);
                assert!(ups <= downs, "삼킨 Down 없이 Up을 삼켰다");
            }
            Event::Move { .. } => assert!(!step.swallow),
            // 오른쪽 단추는 tests/right_click_on_a_cat_asks_for_the_menu_and_elsewhere_reaches_the_terminal.rs가 본다
            Event::RightDown { .. } | Event::RightUp => unreachable!(),
        }
    }
    assert_eq!((downs, ups), (2, 2));
}

#[test]
fn a_new_press_after_a_missed_release_ends_the_drag_where_the_cursor_last_was() {
    // 잠금 화면처럼 Up을 받지 못한 채 끌기가 끝난 경우다
    let mut d = drag();
    d.step(down_on_cat(100, 100));
    d.step(Event::Move { x: 200, y: 150 });
    d.step(Event::Move { x: 300, y: 180 });
    let drop = Some(Signal::Drop { x: 300, y: 180 });
    assert_eq!(d.step(down_elsewhere(500, 500)), Step { swallow: false, signal: drop, replay: false });
    assert_eq!(d.step(Event::Up { x: 500, y: 500 }), PASS);

    let mut d = drag();
    d.step(down_on_cat(100, 100));
    d.step(Event::Move { x: 200, y: 150 });
    let drop = Some(Signal::Drop { x: 200, y: 150 });
    // 새로 누른 곳이 고양이 위면 그 누름은 새 끌기의 시작이다
    assert_eq!(d.step(down_on_cat(210, 160)), Step { swallow: true, signal: drop, replay: false });
    assert_eq!(d.step(Event::Up { x: 210, y: 160 }), Step { swallow: true, signal: Some(Signal::Pet { wt: WT, x: 210, y: 160 }), replay: true });
}

#[test]
fn a_new_press_after_a_missed_release_forgets_the_click_that_was_waiting() {
    let mut d = drag();
    d.step(down_on_cat(100, 100));
    assert_eq!(d.step(down_elsewhere(500, 500)), PASS);
    assert_eq!(d.step(Event::Up { x: 500, y: 500 }), PASS);
}
