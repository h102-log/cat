//! 같이 일하는 리듬의 오버레이 쪽 판단: 키 입력, 타자를 치는 방, 자리 비움, 쉬지 않고 이어진 입력. 입력 시각만 보고 키 내용은
//! 읽지 않는다. Win32와 UIA를 부르지 않는다 (specs/2026-12-06-work-rhythm.md D2·D4·D5).
//!
//! 시각은 둘이다. `now`는 오버레이 시계(ms, 추적 스레드가 띄운 때부터 잼)이고, 입력(`GetLastInputInfo`)과 훅이 본 마우스 사건은
//! `GetTickCount` 시계(ms, u32, 49.7일마다 한 바퀴)다. 새 입력은 추적 스레드가 그것을 본 때(`now`)로 적는다. 추적 스레드는
//! 1초 안에 한 번은 깨어나므로(`track::SLOW_POLL_MS`) 그만큼 늦게 적힐 수 있다.

/// 마지막 입력이 훅이 본 마지막 마우스 사건보다 이만큼 넘게 늦어야 키 입력으로 본다. 같은 사건이 두 시계에 몇 ms 어긋나
/// 적힐 수 있어 둔 여유다. 커서 근접의 키보드 판단(`win::typed_after`, specs/2026-12-06-cursor-proximity.md D9)과 같은 시작값이다.
pub const KEY_SLACK_MS: u32 = 50;
/// 마지막 키 입력 뒤 그 방에 `typing`을 싣는 시간. 시작값이다(스펙 D2, 가정).
pub const TYPING_MS: u64 = 1_500;
/// 입력이 이만큼 없으면 자리 비움(`away`)이고, 입력 틈이 이만큼이면 쉬지 않고 이어진 입력 구간이 끊긴다. 시작값이다(스펙 D4·D5, 가정).
pub const AWAY_MS: u64 = 5 * 60 * 1000;
/// 쉬지 않고 이어진 입력 구간이 이만큼 넘을 때마다 조르기(`nudges`)를 1 올린다. 시작값이다(스펙 D5, 가정).
pub const NUDGE_MS: u64 = 50 * 60 * 1000;

/// 마지막 입력 시각 input이 훅이 본 마지막 마우스 사건의 시각 mouse보다 늦은지. 그 사이에 마우스가 아닌 입력, 곧 키보드를
/// 쳤다는 뜻이다. 두 시각은 같은 `GetTickCount` 시계다.
/// 테스트: tests/input_clock_marks_typing_away_and_nudges.rs
pub fn keyed(input: u32, mouse: u32) -> bool {
    (input.wrapping_sub(mouse) as i32) > KEY_SLACK_MS as i32
}

/// PC 전체의 입력 리듬. 추적 스레드가 깨어날 때마다 마지막 입력 시각을 넣는다.
/// 테스트: tests/input_clock_marks_typing_away_and_nudges.rs
#[derive(Debug)]
pub struct Rhythm {
    /// 마지막으로 읽은 입력 시각(`GetTickCount` ms). 바뀌면 새 입력이다.
    seen: Option<u32>,
    /// 마지막 입력을 본 때. 처음에는 오버레이를 띄운 때다.
    input_at: u64,
    /// 마지막 키 입력을 본 때.
    key_at: Option<u64>,
    /// 입력 틈이 AWAY_MS 미만인 채 이어진 구간이 시작된 때와, 그 구간에서 센 조르기 수.
    run_from: u64,
    run_nudges: u32,
    nudges: u32,
}

impl Rhythm {
    // [의도] 오버레이를 띄운 순간을 첫 입력 구간의 시작이자 마지막 입력으로 본다
    // [이유] 띄우기 전의 입력은 알 수 없다. 로그인할 때 시작하면 그 직전이 사용자의 입력이다(specs/2026-12-06-work-rhythm.md D5)
    pub fn new(now: u64) -> Rhythm {
        Rhythm { seen: None, input_at: now, key_at: None, run_from: now, run_nudges: 0, nudges: 0 }
    }

    // [의도] 처음 읽은 값은 띄우기 전의 입력이라 세지 않는다. 그 뒤로 값이 바뀌면 새 입력으로 보고, 틈이 AWAY_MS 이상이면 새 구간을
    //        시작하며, 구간이 NUDGE_MS의 배수를 넘긴 뒤의 첫 입력에서 조르기를 올린다
    // [이유] "입력이 50분 이어질 때마다"는 입력으로 잰다. 49분에 손을 떼고 자리를 비운 사용자는 조르지 않는다(스펙 D5)
    /// 이번에 읽은 마지막 입력 시각 input과 훅이 본 마지막 마우스 사건의 시각 mouse를 넣는다. 새 키 입력이면 참이다.
    pub fn step(&mut self, now: u64, input: u32, mouse: u32) -> bool {
        let fresh = self.seen.is_some_and(|seen| seen != input);
        self.seen = Some(input);
        if !fresh {
            return false;
        }
        if now.saturating_sub(self.input_at) >= AWAY_MS {
            self.run_from = now;
            self.run_nudges = 0;
        }
        self.input_at = now;
        let due = (now.saturating_sub(self.run_from) / NUDGE_MS) as u32;
        if due > self.run_nudges {
            self.nudges += due - self.run_nudges;
            self.run_nudges = due;
        }
        let key = keyed(input, mouse);
        if key {
            self.key_at = Some(now);
        }
        key
    }

    /// 마지막 키 입력 뒤 TYPING_MS가 지나지 않았는지.
    pub fn typing(&self, now: u64) -> bool {
        self.key_at.is_some_and(|at| now.saturating_sub(at) < TYPING_MS)
    }

    /// 마지막 입력 뒤 AWAY_MS가 지났는지(자리 비움).
    pub fn away(&self, now: u64) -> bool {
        now.saturating_sub(self.input_at) >= AWAY_MS
    }

    /// 오버레이를 띄운 뒤 센 조르기 수. 늘기만 한다.
    pub fn nudges(&self) -> u32 {
        self.nudges
    }
}

/// 포커스가 든 방을 정해 둔 것: 그때의 전경 창(WT), 그때까지 본 마우스 단추 누름 수, 방(분할 창 RuntimeId).
#[derive(Debug)]
struct Known {
    wt: isize,
    presses: u32,
    room: String,
}

// [의도] 포커스는 키 입력이 보였고 전경 창이 붙은 WT일 때만 읽고, 정한 방은 그 창에 보이는 동안 전경 창이 바뀌거나 마우스
//        단추를 누를 때까지 다시 읽지 않는다. 정한 방이 보이지 않게 되거나 포커스가 든 분할 창이 없었으면 정하지 않은 채로 두어
//        다음 키 입력에서 다시 읽는다
// [이유] 분할 창마다 WT로 건너가는 UIA 호출이 하나씩이라 폴링마다 읽지 않는다. 포커스는 키보드 입력·창 전환·클릭으로만
//        옮겨지는데, WT 안에서 키보드로 보이는 다른 분할 창에 포커스를 옮기는 것은 이 규칙이 놓친다
//        (specs/2026-12-06-work-rhythm.md D2)
/// 타자를 치는 방을 정할 포커스 읽기.
/// 테스트: tests/focus_is_read_on_a_key_until_the_foreground_or_a_press_changes.rs,
/// tests/focus_forgets_a_closed_or_hidden_room_and_reads_on_the_next_key.rs
#[derive(Debug, Default)]
pub struct Focus {
    known: Option<Known>,
}

impl Focus {
    pub fn new() -> Focus {
        Focus::default()
    }

    /// 깨어날 때마다 부른다. 전경 창 foreground(붙은 WT 창이면 tracked)나 훅이 본 단추 누름 수 presses가 정한 때와 다르면 정한
    /// 방을 잊는다. 그 뒤 새 키 입력(keyed)이 보였고 tracked이며 정한 방이 없으면 참이다: 지금 그 창의 분할 창에서 포커스를 읽는다.
    pub fn should_read(&mut self, keyed: bool, foreground: isize, tracked: bool, presses: u32) -> bool {
        if self.known.as_ref().is_some_and(|known| known.wt != foreground || known.presses != presses) {
            self.known = None;
        }
        keyed && tracked && self.known.is_none()
    }

    // [의도] 정해 둔 방이 그 WT 창의 보이는 분할 창 목록에서 빠지면(분할 창을 닫음, 탭을 바꿈, 창이 가려짐) 잊는다
    // [이유] 닫기(Ctrl+Shift+W, /exit)와 탭 바꾸기(Ctrl+Tab)는 전경 창도 단추 누름 수도 바꾸지 않는다. 잊지 않으면 남은 분할
    //        창에 친 타자가 클릭할 때까지 어느 방에도 실리지 않는다. 목록은 추적 스레드가 이미 가진 것이라 UIA를 더 부르지 않는다
    /// WT 창 wt에 지금 보이는 분할 창(방 RuntimeId)이 rooms다. 정해 둔 방이 그 창의 것인데 rooms에 없으면 잊어, 다음 새 키
    /// 입력에서 다시 읽게 한다. should_read 전에 부른다.
    pub fn visible(&mut self, wt: isize, rooms: &[&str]) {
        if self.known.as_ref().is_some_and(|known| known.wt == wt && !rooms.contains(&known.room.as_str())) {
            self.known = None;
        }
    }

    /// 읽은 결과. room이 None이면(포커스가 든 분할 창이 없음) 정하지 않는다.
    pub fn found(&mut self, foreground: isize, presses: u32, room: Option<String>) {
        self.known = room.map(|room| Known { wt: foreground, presses, room });
    }

    /// 정해 둔 (WT 창, 방).
    pub fn room(&self) -> Option<(isize, &str)> {
        self.known.as_ref().map(|known| (known.wt, known.room.as_str()))
    }
}
