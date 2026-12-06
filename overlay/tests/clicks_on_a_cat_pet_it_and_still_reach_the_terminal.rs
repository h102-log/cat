// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// A10 방 고양이의 칸 위에서 끌지 않고 뗀 왼쪽 클릭은 터미널로 다시 보내지면서 그 방의 `pets`를 1 올린 `rooms`가 나간다.
//     끌어 놓기·우클릭·칸 밖 클릭은 올리지 않는다
// D3 방 고양이의 칸을 끌지 않고 클릭하면 ♥다
// D5 클릭은 지금처럼 뗄 때 터미널에도 다시 보낸다(끌기 스펙 D3 그대로). 클릭 횟수는 추적 스레드가 방마다 센다
use cat_broker::state::At;
use nyang_overlay::drag::{Drag, Event, Signal, Step};
use nyang_overlay::place::Places;

// 이 고양이가 사는 WT 창
const WT: isize = 0x51_0a2e;
// 끌기 문턱(가로, 세로). Windows의 기본값이다
const SLOP: (i32, i32) = (4, 4);

fn drag() -> Drag {
    Drag::new(SLOP.0, SLOP.1)
}

const PASS: Step = Step { swallow: false, signal: None, replay: false };

fn down_on_cat(x: i32, y: i32) -> Event {
    Event::Down { x, y, cat: Some(WT) }
}

/// 삼킨 클릭을 뗄 때: 터미널로 다시 보내면서(replay) 누른 자리의 고양이를 쓰다듬었다고 알린다.
fn petted(x: i32, y: i32) -> Step {
    Step { swallow: true, signal: Some(Signal::Pet { wt: WT, x, y }), replay: true }
}

#[test]
fn a_click_on_a_cat_pets_it_and_is_sent_again_to_the_terminal() {
    let mut d = drag();
    assert_eq!(d.step(down_on_cat(100, 100)), Step { swallow: true, signal: None, replay: false });
    assert_eq!(d.step(Event::Up { x: 100, y: 100 }), petted(100, 100));
    // 다음 사건부터는 다시 아무것도 삼키지 않는다
    assert_eq!(d.step(Event::Up { x: 100, y: 100 }), PASS);
}

#[test]
fn a_click_that_moved_inside_the_threshold_pets_the_cat_it_was_pressed_on() {
    let mut d = drag();
    d.step(down_on_cat(100, 100));
    assert_eq!(d.step(Event::Move { x: 103, y: 104 }), PASS);
    // 고양이는 뗀 자리가 아니라 누른 자리로 찾는다. 칸의 가장자리에서 눌러 문턱 안에서 칸 밖으로 나가도 그 고양이다
    assert_eq!(d.step(Event::Up { x: 103, y: 104 }), petted(100, 100));
}

#[test]
fn every_click_pets_once() {
    let mut d = drag();
    for _ in 0..3 {
        d.step(down_on_cat(100, 100));
        assert_eq!(d.step(Event::Up { x: 100, y: 100 }), petted(100, 100));
    }
}

#[test]
fn dragging_and_dropping_does_not_pet() {
    let mut d = drag();
    d.step(down_on_cat(100, 100));
    let grab = d.step(Event::Move { x: 140, y: 100 });
    assert_eq!(grab.signal, Some(Signal::Grab { wt: WT, x: 100, y: 100 }));
    assert_eq!(d.step(Event::Move { x: 180, y: 120 }), PASS);
    assert_eq!(d.step(Event::Up { x: 180, y: 120 }), Step { swallow: true, signal: Some(Signal::Drop { x: 180, y: 120 }), replay: false });
}

#[test]
fn a_right_click_asks_for_the_menu_and_does_not_pet() {
    let mut d = drag();
    assert_eq!(d.step(Event::RightDown { x: 100, y: 100, cat: Some(WT) }), Step { swallow: true, signal: None, replay: false });
    // 메뉴는 뗄 때 알린다. 터미널로 다시 보내지도, 쓰다듬은 것으로 치지도 않는다
    assert_eq!(d.step(Event::RightUp), Step { swallow: true, signal: Some(Signal::Menu { wt: WT, x: 100, y: 100 }), replay: false });
}

#[test]
fn a_click_outside_a_cat_does_not_pet() {
    let mut d = drag();
    assert_eq!(d.step(Event::Down { x: 5, y: 5, cat: None }), PASS);
    assert_eq!(d.step(Event::Up { x: 5, y: 5 }), PASS);
}

#[test]
fn pets_are_counted_per_room_and_touch_neither_the_place_nor_the_default() {
    let mut places = Places::new(At { x: 0.25, y: 0.5 });
    assert_eq!(places.pets("r1"), 0);
    assert_eq!(places.petted("r1"), 1);
    assert_eq!(places.petted("r1"), 2);
    assert_eq!(places.petted("r2"), 1);
    assert_eq!((places.pets("r1"), places.pets("r2"), places.pets("r3")), (2, 1, 0));
    // 자리와 중력, 새 방이 받을 기본값은 그대로다
    assert_eq!(places.of("r1"), At { x: 0.25, y: 0.5 });
    assert!(!places.gravity("r1"));
    assert_eq!(places.default_place(), At { x: 0.25, y: 0.5 });
    // 끌어 놓아도 센 횟수는 남는다
    places.dropped("r1", At { x: 0.75, y: 0.5 });
    assert_eq!(places.pets("r1"), 2);
}
