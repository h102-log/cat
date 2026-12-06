//! 커서 근접(05의 5.2.1)의 훅 쪽 걸러 내기. 마우스 훅(`mouse.rs`)이 사건마다 넣으면, 추적 스레드를 깨워 커서를 읽게 할지
//! 지우게 할지를 낸다. Win32를 부르지 않는다 (specs/2026-12-06-cursor-proximity.md D8).
use std::time::{Duration, Instant};

/// 구역 안에서 움직이는 동안 추적 스레드를 깨우는 가장 짧은 간격. 마우스는 초당 수백 번 움직인다. 문서에 근거가 없는 시작값이다.
pub const NEAR_EVERY: Duration = Duration::from_millis(50);

/// 훅이 본 사건.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Input {
    /// 커서가 움직였다. inside는 그 자리가 어느 고양이의 구역 안인지다.
    Move { inside: bool },
    /// 단추를 눌렀다·뗐다. 0 왼쪽, 1 오른쪽, 2 가운데, 3 옆 단추다.
    Down(u8),
    Up(u8),
    /// 휠을 굴렸다.
    Wheel,
}

// [의도] 단추를 누르지 않은 채 구역 안에서 움직일 때만 커서를 읽게 하고, 나가거나 단추를 누르거나 휠을 굴리면 한 번 지우게 한다
// [이유] 커서를 움직여야만 반응한다(스펙 D8). 터미널 글자를 고르거나 스크롤바를 끌거나 굴려 읽는 사용자에게, 그리고 고양이를
//        쥐려고 누른 순간에 반응하지 않게 한다. 깨우기는 NEAR_EVERY에 한 번이고 멈춘 뒤의 마지막 자리는 추적 스레드가 한 번 더 읽는다
/// 테스트: tests/cursor_wakes_skip_presses_wheels_and_far_moves.rs
#[derive(Debug, Default)]
pub struct Filter {
    /// 눌려 있는 단추들(비트).
    buttons: u8,
    /// 추적 스레드에 커서를 읽으라고 알린 뒤 아직 지우라고 하지 않았는지.
    live: bool,
    sent: Option<Instant>,
}

impl Filter {
    pub fn new() -> Filter {
        Filter::default()
    }

    /// 사건 하나를 넣는다. Some(true)는 커서를 읽으라고, Some(false)는 지우라고 추적 스레드를 깨우라는 뜻이다.
    pub fn step(&mut self, input: Input, now: Instant) -> Option<bool> {
        match input {
            Input::Down(button) => {
                self.buttons |= 1 << button.min(7);
                self.off()
            }
            Input::Up(button) => {
                self.buttons &= !(1 << button.min(7));
                None
            }
            Input::Wheel => self.off(),
            Input::Move { inside } if !inside || self.buttons != 0 => self.off(),
            Input::Move { .. } => {
                if self.live && self.sent.is_some_and(|at| now.duration_since(at) < NEAR_EVERY) {
                    return None;
                }
                self.live = true;
                self.sent = Some(now);
                Some(true)
            }
        }
    }

    fn off(&mut self) -> Option<bool> {
        std::mem::take(&mut self.live).then_some(false)
    }
}
