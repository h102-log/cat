// 스펙: specs/2026-12-06-cursor-proximity.md
// A9 훅의 걸러 내기: 구역 밖 이동은 깨우지 않고, 안에서는 50ms에 많아야 한 번 깨우며, 나가거나 단추를 누르거나 휠을 굴리면
//    한 번 지우라고 알리고, 단추를 누른 채 움직이면 깨우지 않는다
// D8 커서를 움직여야만 반응한다. 단추를 누르거나 휠을 굴리거나 구역을 나가면 커서를 지운다
use std::time::{Duration, Instant};

use nyang_overlay::near::{Filter, Input, NEAR_EVERY};

const INSIDE: Input = Input::Move { inside: true };
const OUTSIDE: Input = Input::Move { inside: false };

fn ms(start: Instant, n: u64) -> Instant {
    start + Duration::from_millis(n)
}

#[test]
fn moves_outside_every_zone_never_wake_the_tracker() {
    let (mut filter, start) = (Filter::new(), Instant::now());
    for n in 0..1000 {
        assert_eq!(filter.step(OUTSIDE, ms(start, n)), None);
    }
}

#[test]
fn moves_inside_a_zone_wake_at_most_once_every_50_ms() {
    let (mut filter, start) = (Filter::new(), Instant::now());
    let woke: Vec<u64> = (0..1000).filter(|n| filter.step(INSIDE, ms(start, *n)) == Some(true)).collect();
    assert_eq!(NEAR_EVERY, Duration::from_millis(50));
    assert_eq!(woke.len(), 20);
    assert!(woke.windows(2).all(|pair| pair[1] - pair[0] >= 50), "{woke:?}");
    assert_eq!(woke[0], 0);
}

#[test]
fn leaving_pressing_or_wheeling_clears_once() {
    for stop in [OUTSIDE, Input::Down(0), Input::Down(1), Input::Down(2), Input::Down(3), Input::Wheel] {
        let (mut filter, start) = (Filter::new(), Instant::now());
        assert_eq!(filter.step(INSIDE, start), Some(true));
        assert_eq!(filter.step(stop, ms(start, 5)), Some(false), "{stop:?}");
        assert_eq!(filter.step(stop, ms(start, 10)), None, "{stop:?}");
    }
    // 읽으라고 한 적이 없으면 지우라고도 하지 않는다
    let (mut filter, start) = (Filter::new(), Instant::now());
    assert_eq!(filter.step(Input::Wheel, start), None);
    assert_eq!(filter.step(Input::Down(0), start), None);
}

#[test]
fn moving_with_a_button_down_does_not_wake_until_it_is_released_and_moved_again() {
    let (mut filter, start) = (Filter::new(), Instant::now());
    // 구역 밖에서 눌러 글자를 고르며 구역을 지나간다
    assert_eq!(filter.step(Input::Down(0), start), None);
    for n in 1..300 {
        assert_eq!(filter.step(INSIDE, ms(start, n)), None);
    }
    assert_eq!(filter.step(Input::Up(0), ms(start, 300)), None);
    // 뗀 뒤 움직이면 깨운다
    assert_eq!(filter.step(INSIDE, ms(start, 301)), Some(true));
    // 두 단추를 누르면 둘 다 떼야 한다
    assert_eq!(filter.step(Input::Down(0), ms(start, 400)), Some(false));
    assert_eq!(filter.step(Input::Down(1), ms(start, 401)), None);
    assert_eq!(filter.step(Input::Up(0), ms(start, 402)), None);
    assert_eq!(filter.step(INSIDE, ms(start, 500)), None);
    assert_eq!(filter.step(Input::Up(1), ms(start, 501)), None);
    assert_eq!(filter.step(INSIDE, ms(start, 502)), Some(true));
}

#[test]
fn a_wheel_needs_a_new_move_before_waking_again() {
    let (mut filter, start) = (Filter::new(), Instant::now());
    assert_eq!(filter.step(INSIDE, start), Some(true));
    assert_eq!(filter.step(Input::Wheel, ms(start, 10)), Some(false));
    // 휠 다음의 이동은 50ms 안이어도 곧바로 깨운다(지운 뒤의 첫 이동)
    assert_eq!(filter.step(INSIDE, ms(start, 20)), Some(true));
}
