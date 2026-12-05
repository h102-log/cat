//! 고양이 끌기의 상태 기계. 마우스 훅(`mouse.rs`)이 왼쪽 단추와 이동 사건을 넣으면, 그 사건을 삼킬지와
//! 추적 스레드에 알릴 것을 낸다. Win32를 부르지 않는다 (specs/2026-12-05-cat-drag.md D1·D3).

/// 훅이 본 사건. 좌표는 화면 기준 물리 px다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Event {
    /// 왼쪽 단추를 눌렀다. cat은 누른 곳이 방 고양이의 칸이면 그 고양이가 사는 WT 창이다.
    Down { x: i32, y: i32, cat: Option<isize> },
    Move { x: i32, y: i32 },
    /// 왼쪽 단추를 뗐다.
    Up { x: i32, y: i32 },
}

/// 추적 스레드에 알릴 것.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Signal {
    /// 끌기 시작. 좌표는 처음 누른 곳이다. 칸 안의 어디를 쥐었는지를 여기서 잰다.
    Grab { wt: isize, x: i32, y: i32 },
    /// 놓았다. 좌표는 단추를 뗀 곳이다.
    Drop { x: i32, y: i32 },
}

/// 사건 하나의 결과.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Step {
    /// 이 사건을 다른 프로그램에 넘기지 않을지.
    pub swallow: bool,
    pub signal: Option<Signal>,
    /// 삼켜 둔 클릭(누름과 뗌)을 지금 커서 자리에 다시 보낼지.
    pub replay: bool,
}

#[derive(Debug, Clone, Copy)]
enum State {
    Idle,
    /// 칸 위에서 눌렀고 아직 문턱을 넘지 않았다.
    Pressed { wt: isize, x: i32, y: i32 },
    /// 끄는 중. 좌표는 마지막으로 본 커서 자리다.
    Dragging { x: i32, y: i32 },
}

// [의도] 고양이 칸 위에서 누른 왼쪽 단추만 삼키고, 끌지 않고 떼면 그 클릭을 뗄 때 다시 보낸다
// [이유] 누르는 순간에는 클릭인지 끌기인지 알 수 없다. 곧바로 넘기면 끄는 동안 터미널이 글자를 선택하고 포커스가 옮겨 간다.
//        사용자가 "바로 잡아 끌기, 끌지 않은 클릭은 터미널로 다시 보냄"을 골랐다(스펙 D1·D3).
//        삼킨 Up은 언제나 삼킨 Down의 짝이어야 한다. 짝 없는 Up을 삼키면 다른 프로그램이 단추가 눌린 채로 남는다
/// 테스트: tests/drag_swallows_only_presses_on_a_cat.rs
pub struct Drag {
    state: State,
    /// 끌기 문턱(가로, 세로 px). 누른 곳에서 이보다 멀어져야 끌기다.
    slop: (i32, i32),
}

impl Drag {
    pub fn new(slop_x: i32, slop_y: i32) -> Drag {
        Drag { state: State::Idle, slop: (slop_x, slop_y) }
    }

    /// 문턱을 넘어 끄는 중인지.
    pub fn dragging(&self) -> bool {
        matches!(self.state, State::Dragging { .. })
    }

    pub fn step(&mut self, event: Event) -> Step {
        match (self.state, event) {
            (State::Idle, Event::Down { x, y, cat: Some(wt) }) => {
                self.state = State::Pressed { wt, x, y };
                Step { swallow: true, ..Step::default() }
            }
            (State::Idle, _) => Step::default(),
            // 뗌을 놓친 채(잠금 화면 등) 다시 눌렸다. 하던 것을 접고 새 누름으로 다시 본다. 기다리던 클릭은 버린다
            (State::Pressed { .. }, Event::Down { .. }) => {
                self.state = State::Idle;
                self.step(event)
            }
            (State::Dragging { x, y }, Event::Down { .. }) => {
                self.state = State::Idle;
                Step { signal: Some(Signal::Drop { x, y }), ..self.step(event) }
            }
            (State::Pressed { wt, x, y }, Event::Move { x: now_x, y: now_y }) => {
                if (now_x - x).abs() <= self.slop.0 && (now_y - y).abs() <= self.slop.1 {
                    return Step::default();
                }
                self.state = State::Dragging { x: now_x, y: now_y };
                Step { signal: Some(Signal::Grab { wt, x, y }), ..Step::default() }
            }
            (State::Pressed { .. }, Event::Up { .. }) => {
                self.state = State::Idle;
                Step { swallow: true, signal: None, replay: true }
            }
            (State::Dragging { .. }, Event::Move { x, y }) => {
                self.state = State::Dragging { x, y };
                Step::default()
            }
            (State::Dragging { .. }, Event::Up { x, y }) => {
                self.state = State::Idle;
                Step { swallow: true, signal: Some(Signal::Drop { x, y }), replay: false }
            }
        }
    }
}
