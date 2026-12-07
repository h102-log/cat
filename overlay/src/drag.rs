//! 고양이 끌기·클릭·우클릭 메뉴의 상태 기계. 마우스 훅(`mouse.rs`)이 단추와 이동 사건을 넣으면, 그 사건을 삼킬지와
//! 추적 스레드에 알릴 것을 낸다. Win32를 부르지 않는다 (specs/2026-12-05-cat-drag.md D1·D3,
//! specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D3·D5, specs/2026-12-07-add-remove-objects-collision.md D2).
//! "고양이 칸"은 방 고양이의 칸과 사용자가 그 방에 더한 고양이·소품의 잡히는 칸을 함께 이른다.

/// 훅이 본 사건. 좌표는 화면 기준 물리 px다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Event {
    /// 왼쪽 단추를 눌렀다. cat은 누른 곳이 방 고양이의 칸이면 그 고양이가 사는 WT 창이다.
    Down { x: i32, y: i32, cat: Option<isize> },
    Move { x: i32, y: i32 },
    /// 왼쪽 단추를 뗐다.
    Up { x: i32, y: i32 },
    /// 오른쪽 단추를 눌렀다. cat은 `Down`과 같다.
    RightDown { x: i32, y: i32, cat: Option<isize> },
    /// 오른쪽 단추를 뗐다.
    RightUp,
}

/// Windows 마우스 메시지 번호(`WM_MOUSEMOVE`, `WM_LBUTTONDOWN`, `WM_LBUTTONUP`, `WM_RBUTTONDOWN`, `WM_RBUTTONUP`).
/// windows 크레이트의 값과 같은지는 `mouse.rs`가 컴파일할 때 본다.
pub const MOVE: u32 = 0x0200;
pub const LEFT_DOWN: u32 = 0x0201;
pub const LEFT_UP: u32 = 0x0202;
pub const RIGHT_DOWN: u32 = 0x0204;
pub const RIGHT_UP: u32 = 0x0205;

// [의도] 훅이 본 메시지 가운데 이동과 왼쪽·오른쪽 단추만 상태 기계에 넣는다. 가운데·옆 단추와 휠은 사건이 아니라서
//        삼켜지지 않고, 그 자리가 고양이 칸인지도 찾지 않는다
// [이유] 사용자가 고양이 칸 위의 우클릭으로 "추가·삭제·전체삭제" 메뉴를 띄우기로 했다(같은 날 메뉴를 없앤
//        specs/2026-12-07-always-floor-no-gravity-menu.md D1을 뒤집음. specs/2026-12-07-add-remove-objects-collision.md D2).
//        칸 밖의 우클릭은 상태 기계가 삼키지 않아 여느 때처럼 터미널에 닿는다(WT의 우클릭은 붙여넣기다).
//        변환을 훅 밖의 순수 함수로 두어 Windows 없이 테스트한다
/// 훅이 본 마우스 메시지를 상태 기계의 사건으로 바꾼다. 상태 기계가 보지 않는 메시지는 None이고, 훅은 그것을 그대로 넘긴다.
/// cat은 그 자리가 고양이 칸이면 그 칸이 있는 WT 창을 내는 함수이고, 왼쪽이나 오른쪽 단추를 눌렀을 때만 부른다.
/// 테스트: tests/right_click_on_a_cat_asks_for_the_menu_and_elsewhere_reaches_the_terminal.rs
pub fn event(message: u32, x: i32, y: i32, cat: impl FnOnce() -> Option<isize>) -> Option<Event> {
    match message {
        MOVE => Some(Event::Move { x, y }),
        LEFT_UP => Some(Event::Up { x, y }),
        LEFT_DOWN => Some(Event::Down { x, y, cat: cat() }),
        RIGHT_UP => Some(Event::RightUp),
        RIGHT_DOWN => Some(Event::RightDown { x, y, cat: cat() }),
        _ => None,
    }
}

/// 추적 스레드에 알릴 것.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Signal {
    /// 끌기 시작. 좌표는 처음 누른 곳이다. 칸 안의 어디를 쥐었는지를 여기서 잰다.
    Grab { wt: isize, x: i32, y: i32 },
    /// 놓았다. 좌표는 단추를 뗀 곳이다.
    Drop { x: i32, y: i32 },
    /// 고양이 칸을 우클릭했다. 좌표는 오른쪽 단추를 누른 곳이고, 메뉴가 무엇의 것인지를 여기서 찾는다.
    Menu { wt: isize, x: i32, y: i32 },
    /// 고양이를 끌지 않고 클릭했다(쓰다듬음). 좌표는 왼쪽 단추를 누른 곳이고, 어느 고양이인지를 여기서 찾는다.
    Pet { wt: isize, x: i32, y: i32 },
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
// [의도] 끌지 않고 뗀 클릭은 터미널로 다시 보내면서 그 고양이를 쓰다듬은 것으로도 알린다. 고양이는 누른 자리로 찾는다
// [이유] 사용자가 "클릭하면 하트"를 청했다. 클릭을 삼키기만 하면 고양이 밑의 터미널을 클릭할 수 없게 되므로 다시 보내기는
//        그대로 둔다(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D3·D5). 문턱 안에서 조금 움직여 칸 밖에서 떼도
//        누른 고양이의 클릭이다
// [의도] 고양이 칸 위에서 누른 오른쪽 단추는 누름과 뗌을 모두 삼키고 다시 보내지 않는다. 뗄 때 메뉴를 알린다
// [이유] WT의 우클릭은 붙여넣기라 메뉴를 띄우는 우클릭이 터미널에 닿으면 안 된다. 사용자가 "고양이 칸 위에서만 메뉴, 그 우클릭은
//        삼킴, 빈 터미널의 우클릭은 그대로"를 골랐다(specs/2026-12-07-add-remove-objects-collision.md D2). 왼쪽 단추로 쥐었거나
//        끄는 중에 뗀 것은 삼키기만 한다. 쥔 고양이 위에 메뉴가 뜨면 끌기와 메뉴가 같은 고양이를 두고 다툰다.
//        삼킨 뗌은 언제나 삼킨 누름의 짝이어야 한다
/// 테스트: tests/drag_swallows_only_presses_on_a_cat.rs, tests/clicks_on_a_cat_pet_it_and_still_reach_the_terminal.rs,
///         tests/right_click_on_a_cat_asks_for_the_menu_and_elsewhere_reaches_the_terminal.rs
pub struct Drag {
    state: State,
    /// 끌기 문턱(가로, 세로 px). 누른 곳에서 이보다 멀어져야 끌기다.
    slop: (i32, i32),
    /// 삼킨 오른쪽 누름: 그 칸이 있는 WT 창과 누른 곳. 뗌을 기다린다.
    right: Option<(isize, i32, i32)>,
}

impl Drag {
    pub fn new(slop_x: i32, slop_y: i32) -> Drag {
        Drag { state: State::Idle, slop: (slop_x, slop_y), right: None }
    }

    /// 문턱을 넘어 끄는 중인지.
    pub fn dragging(&self) -> bool {
        matches!(self.state, State::Dragging { .. })
    }

    pub fn step(&mut self, event: Event) -> Step {
        match (self.state, event) {
            // 오른쪽 단추는 왼쪽 단추의 상태를 바꾸지 않는다. 칸 밖에서 다시 눌렸으면 기다리던 뗌은 놓친 것이다
            (_, Event::RightDown { x, y, cat }) => {
                self.right = cat.map(|wt| (wt, x, y));
                Step { swallow: cat.is_some(), ..Step::default() }
            }
            (state, Event::RightUp) => {
                let Some((wt, x, y)) = self.right.take() else { return Step::default() };
                let signal = matches!(state, State::Idle).then_some(Signal::Menu { wt, x, y });
                Step { swallow: true, signal, replay: false }
            }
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
            (State::Pressed { wt, x, y }, Event::Up { .. }) => {
                self.state = State::Idle;
                Step { swallow: true, signal: Some(Signal::Pet { wt, x, y }), replay: true }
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
