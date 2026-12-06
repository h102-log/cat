// 스펙: specs/2026-12-06-work-rhythm.md
// A3 오버레이: 키 입력이 마우스 사건보다 늦을 때 키 입력으로 보고, 마지막 키 입력 뒤 1.5초 동안 그 방에 `typing`을 싣는다.
//    입력이 5분 없으면 `away`, 틈이 5분 미만인 입력이 50분 이어질 때마다 `nudges`를 1 올린다. 시각 계산은 순수 함수로 테스트한다
// D2 마지막 입력(`GetLastInputInfo`)이 훅이 본 마지막 마우스 사건보다 늦으면(`win::typed_after`) 키 입력으로 본다.
//    마지막 키 입력 뒤 1.5초 동안 `typing`을 싣는다
// D4 PC 입력이 5분 없으면 `away`를 싣는다
// D5 입력 틈이 5분 미만인 채 입력이 50분 이어질 때마다 `nudges`(늘기만 함)가 1 는다
//
// 시각: `now`는 오버레이 시계(ms, 0이 오버레이를 띄운 때)이고, 입력과 마우스 사건은 `GetTickCount` 시계(ms, u32)다.
use nyang_overlay::rhythm::{AWAY_MS, KEY_SLACK_MS, NUDGE_MS, Rhythm, TYPING_MS, keyed};

const MIN: u64 = 60_000;

/// 오버레이를 0에 띄우고, 그때 읽은 마지막 입력이 tick 0이었던 리듬.
fn started() -> Rhythm {
    let mut rhythm = Rhythm::new(0);
    assert!(!rhythm.step(0, 0, 0));
    rhythm
}

/// now에 새 입력이 보였다. 입력 시각(tick)은 now와 같게 둔다. key면 마지막 마우스 사건보다 1초 늦은 입력이다.
fn input(rhythm: &mut Rhythm, now: u64, key: bool) -> bool {
    let tick = now as u32;
    rhythm.step(now, tick, if key { tick.wrapping_sub(1000) } else { tick })
}

#[test]
fn the_values_are_the_ones_the_spec_names() {
    assert_eq!(TYPING_MS, 1_500);
    assert_eq!(AWAY_MS, 5 * MIN);
    assert_eq!(NUDGE_MS, 50 * MIN);
    // 커서 근접의 키보드 판단(D9)과 같은 여유
    assert_eq!(KEY_SLACK_MS, 50);
}

#[test]
fn an_input_later_than_the_last_mouse_event_is_a_key() {
    assert!(keyed(1_051, 1_000));
    assert!(!keyed(1_050, 1_000), "같은 사건이 두 시계에 몇 ms 어긋나 적힐 수 있다");
    assert!(!keyed(1_000, 1_000));
    assert!(!keyed(990, 1_000), "마지막 입력이 마우스 사건이다");
    // GetTickCount는 49.7일마다 한 바퀴 돈다
    assert!(keyed(10, u32::MAX - 100));
    assert!(!keyed(u32::MAX - 100, 10));
}

#[test]
fn the_reading_at_start_is_not_an_input() {
    let mut rhythm = Rhythm::new(0);
    // 오버레이를 띄우기 전에 친 키
    assert!(!rhythm.step(100, 5_000, 0));
    assert!(!rhythm.typing(100));
    assert!(!rhythm.step(200, 5_000, 0), "같은 입력은 다시 세지 않는다");
    assert!(rhythm.step(300, 5_200, 0));
    assert!(rhythm.typing(300));
}

#[test]
fn typing_lasts_one_and_a_half_seconds_after_the_last_key() {
    let mut rhythm = started();
    assert!(input(&mut rhythm, 10_000, true));
    assert!(rhythm.typing(10_000));
    assert!(rhythm.typing(10_000 + TYPING_MS - 1));
    assert!(!rhythm.typing(10_000 + TYPING_MS));
    // 이어 치면 마지막 키부터 다시 잰다
    assert!(input(&mut rhythm, 11_000, true));
    assert!(rhythm.typing(12_000));
    assert!(!rhythm.typing(11_000 + TYPING_MS));
}

#[test]
fn mouse_input_is_not_typing_and_does_not_cut_it_short() {
    let mut rhythm = started();
    assert!(!input(&mut rhythm, 10_000, false));
    assert!(!rhythm.typing(10_000));
    assert!(input(&mut rhythm, 20_000, true));
    assert!(!input(&mut rhythm, 20_500, false));
    assert!(rhythm.typing(21_000));
}

#[test]
fn away_comes_five_minutes_after_the_last_input_and_leaves_with_the_next() {
    let mut rhythm = started();
    // 띄운 뒤 아무 입력이 없으면 띄운 때부터 잰다
    assert!(!rhythm.away(AWAY_MS - 1));
    assert!(rhythm.away(AWAY_MS));
    input(&mut rhythm, 8 * MIN, false);
    assert!(!rhythm.away(8 * MIN));
    assert!(!rhythm.away(8 * MIN + AWAY_MS - 1));
    assert!(rhythm.away(8 * MIN + AWAY_MS));
    // 키보드 입력도 자리 비움을 푼다
    input(&mut rhythm, 20 * MIN, true);
    assert!(!rhythm.away(20 * MIN));
}

#[test]
fn nudges_rise_every_fifty_minutes_of_input_from_the_overlay_start() {
    let mut rhythm = started();
    let mut seen = Vec::new();
    for minute in 1..=100 {
        input(&mut rhythm, minute * MIN, minute % 2 == 0);
        seen.push((minute, rhythm.nudges()));
    }
    assert_eq!(seen[48], (49, 0));
    assert_eq!(seen[49], (50, 1));
    assert_eq!(seen[98], (99, 1));
    assert_eq!(seen[99], (100, 2));
}

#[test]
fn a_gap_just_under_five_minutes_keeps_the_run() {
    let mut rhythm = started();
    for minute in 1..=30 {
        input(&mut rhythm, minute * MIN, false);
    }
    // 30분에서 5분이 1ms 모자라게 쉬고 돌아왔다
    input(&mut rhythm, 30 * MIN + AWAY_MS - 1, false);
    for minute in 36..=49 {
        input(&mut rhythm, minute * MIN, false);
    }
    assert_eq!(rhythm.nudges(), 0);
    input(&mut rhythm, 50 * MIN, false);
    assert_eq!(rhythm.nudges(), 1);
}

#[test]
fn a_gap_of_five_minutes_starts_a_new_run() {
    let mut rhythm = started();
    for minute in 1..=45 {
        input(&mut rhythm, minute * MIN, false);
    }
    // 45분에서 5분 쉬고 50분에 돌아왔다. 새 구간은 50분부터다
    for minute in 50..=99 {
        input(&mut rhythm, minute * MIN, false);
    }
    assert_eq!(rhythm.nudges(), 0);
    input(&mut rhythm, 100 * MIN, false);
    assert_eq!(rhythm.nudges(), 1);
}

#[test]
fn a_run_is_counted_by_its_inputs_not_by_the_clock() {
    let mut rhythm = started();
    for minute in 1..=49 {
        input(&mut rhythm, minute * MIN, false);
    }
    // 49분에 손을 뗐다. 50분이 지나도 입력이 없으면 조르지 않고, 5분 넘게 쉬고 돌아오면 새 구간이다
    assert_eq!(rhythm.nudges(), 0);
    input(&mut rhythm, 55 * MIN, false);
    assert_eq!(rhythm.nudges(), 0);
}

#[test]
fn a_first_input_more_than_five_minutes_after_the_start_starts_the_run_there() {
    let mut rhythm = started();
    input(&mut rhythm, 6 * MIN, false);
    for minute in 7..=55 {
        input(&mut rhythm, minute * MIN, false);
    }
    assert_eq!(rhythm.nudges(), 0);
    input(&mut rhythm, 56 * MIN, false);
    assert_eq!(rhythm.nudges(), 1);
}
