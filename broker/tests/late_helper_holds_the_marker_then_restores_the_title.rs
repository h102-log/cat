// 스펙: specs/2026-12-05-late-handshake.md
// A8 "도우미는 표식을 쓰고, 제목이 덮어써지면 그 제목을 기억한 뒤 표식을 다시 쓰고, 끝날 때 제목이 아직 표식이면
//     마지막으로 기억한 제목으로 되돌린다. 멈추라는 신호가 없어도 상한이 지나면 스스로 끝낸다"
// 지키는 요구: 늦은 handshake는 떠 있는 세션의 콘솔 제목을 잠깐 빌려 쓴다. 표식이 탭 제목에 남거나,
//   그사이 Claude Code가 새로 쓴 제목을 옛 제목으로 덮으면 안 된다(experiments/10-late-handshake).
use std::cell::{Cell, RefCell};
use std::time::Duration;

use cat_broker::late::hold;

const MARKER: &str = "nyang:aaaaaaaa";
const LIMIT: Duration = Duration::from_millis(200);

/// 콘솔 하나를 흉내 낸다. `writes`는 (몇 번째 쉬는 동안, 세션이 쓴 제목)이고, `stop_after`번 쉰 뒤에 멈추라는 신호가 온다.
struct Console<'a> {
    title: RefCell<String>,
    /// 도우미가 쓴 제목들.
    sets: RefCell<Vec<String>>,
    pauses: Cell<usize>,
    paused: Cell<Duration>,
    writes: &'a [(usize, &'a str)],
    stop_after: Option<usize>,
}

impl<'a> Console<'a> {
    fn new(title: &str, writes: &'a [(usize, &'a str)], stop_after: Option<usize>) -> Console<'a> {
        Console { title: RefCell::new(title.into()), sets: RefCell::default(), pauses: Cell::new(0), paused: Cell::default(), writes, stop_after }
    }

    fn run(&self, limit: Duration) {
        hold(
            // 빈 제목은 읽지 못한 것과 같다(`GetConsoleTitleW`가 0을 돌려준다).
            || Some(self.title.borrow().clone()).filter(|t| !t.is_empty()),
            |title| {
                *self.title.borrow_mut() = title.to_string();
                self.sets.borrow_mut().push(title.to_string());
            },
            |d| {
                self.pauses.set(self.pauses.get() + 1);
                self.paused.set(self.paused.get() + d);
                for (at, title) in self.writes {
                    if *at == self.pauses.get() {
                        *self.title.borrow_mut() = title.to_string();
                    }
                }
            },
            || self.stop_after.is_some_and(|n| self.pauses.get() >= n),
            MARKER,
            limit,
        );
    }
}

#[test]
fn writes_the_marker_and_puts_the_title_back_at_the_limit() {
    let console = Console::new("✳ Claude Code", &[], None);
    console.run(LIMIT);
    assert_eq!(*console.sets.borrow(), [MARKER, "✳ Claude Code"]);
    assert_eq!(*console.title.borrow(), "✳ Claude Code");
    // 멈추라는 신호가 없어도 상한에서 끝난다.
    assert!(console.paused.get() >= LIMIT && console.paused.get() < LIMIT * 2, "쉰 시간 {:?}", console.paused.get());
}

#[test]
fn puts_the_title_back_as_soon_as_it_is_told_to_stop() {
    let console = Console::new("✳ Claude Code", &[], Some(3));
    console.run(LIMIT);
    assert_eq!(console.pauses.get(), 3);
    assert_eq!(*console.title.borrow(), "✳ Claude Code");
}

// 일하는 중인 Claude Code는 약 1초마다 제목을 다시 쓴다. 표식을 다시 쓰고, 되돌릴 때는 새 제목을 쓴다.
#[test]
fn rewrites_the_marker_over_a_new_title_and_restores_that_new_title() {
    let console = Console::new("◐ 숫자 목록", &[(2, "◑ 숫자 목록"), (5, "✳ 숫자 목록")], Some(8));
    console.run(LIMIT);
    assert_eq!(*console.sets.borrow(), [MARKER, MARKER, MARKER, "✳ 숫자 목록"]);
    assert_eq!(*console.title.borrow(), "✳ 숫자 목록");
}

// 끝내는 순간에 세션이 제목을 새로 썼으면 건드리지 않는다.
#[test]
fn leaves_a_title_the_session_wrote_at_the_very_end() {
    let console = Console::new("◐ 숫자 목록", &[], None);
    let stops = Cell::new(0);
    hold(
        || Some(console.title.borrow().clone()),
        |title| {
            *console.title.borrow_mut() = title.to_string();
            console.sets.borrow_mut().push(title.to_string());
        },
        |_| {},
        || {
            stops.set(stops.get() + 1);
            if stops.get() == 3 {
                *console.title.borrow_mut() = "✳ 숫자 목록".into();
            }
            stops.get() >= 3
        },
        MARKER,
        LIMIT,
    );
    assert_eq!(*console.sets.borrow(), [MARKER]);
    assert_eq!(*console.title.borrow(), "✳ 숫자 목록");
}

// 제목이 비어 있던 콘솔은 빈 제목으로 되돌린다. 표식을 남기지 않는다.
#[test]
fn restores_an_empty_title() {
    let console = Console::new("", &[], Some(2));
    console.run(LIMIT);
    assert_eq!(*console.sets.borrow(), [MARKER, ""]);
    assert_eq!(*console.title.borrow(), "");
}

// 제목을 한 번 읽지 못한 것을 세션이 제목을 지운 것으로 여기지 않는다.
#[test]
fn a_failed_read_is_not_taken_for_a_new_title() {
    let console = Console::new("✳ Claude Code", &[], Some(4));
    let reads = Cell::new(0);
    hold(
        || {
            reads.set(reads.get() + 1);
            if reads.get() == 3 { None } else { Some(console.title.borrow().clone()) }
        },
        |title| {
            *console.title.borrow_mut() = title.to_string();
            console.sets.borrow_mut().push(title.to_string());
        },
        |_| console.pauses.set(console.pauses.get() + 1),
        || console.pauses.get() >= 4,
        MARKER,
        LIMIT,
    );
    assert_eq!(*console.sets.borrow(), [MARKER, "✳ Claude Code"]);
}
