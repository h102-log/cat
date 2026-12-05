//! 방 안의 고양이 자리: 칸 사각형, 끌어 놓은 px와 비율 사이의 변환, 방마다의 자리, 저장한 기본 자리.
//! Win32를 부르지 않는다 (specs/2026-12-05-cat-drag.md D2·D4·D5).
use std::collections::HashMap;
use std::path::Path;

use cat_broker::state::{At, Rect};

/// 고양이 칸 한 변의 도트 수. `sprites/actions/atlas.json`의 `cell`과 같다.
/// 테스트: tests/cat_cell_matches_the_engine_home.rs
pub const CELL: i32 = 48;

// [의도] 마우스가 잡을 칸을 엔진이 그리는 칸과 같은 픽셀로 낸다. 배율과 제자리의 식을 엔진과 한 벌로 맞춘다
// [이유] 웹뷰는 브로커 ws만 쓰고(specs/2026-12-04-wt-overlay-skeleton.md D5) 그린 자리를 되돌려 알리지 않는다.
//        그래서 오버레이가 같은 식으로 계산하고, 두 곳이 같은 사례 표(engine/tests/home-cases.json)를 읽어 어긋남을 막는다
/// 도트 하나의 장치 px 수. 엔진 호스트의 `scaleFor(devicePixelRatio)`(= max(1, round(dpi / 96)))와 같다.
pub fn scale(dpi: u32) -> i32 {
    ((dpi + 48) / 96).max(1) as i32
}

/// 방 rect 안에서 한 변이 size px인 칸의 왼쪽 위. `engine/src/rooms.ts`의 `homeOf`와 같은 식이고, 방 안으로 가두지 않는다.
pub fn home(rect: Rect, at: At, size: i32) -> (i32, i32) {
    let along = |start: i32, room: i32, ratio: f64| start + (f64::from(room - size) * ratio).floor() as i32;
    (along(rect.x, rect.w, at.x), along(rect.y, rect.h, at.y))
}

/// 고양이 칸의 사각형.
pub fn cell(rect: Rect, at: At, size: i32) -> Rect {
    let (x, y) = home(rect, at, size);
    Rect { x, y, w: size, h: size }
}

/// 마우스로 잡을 수 있는 곳: 칸 가운데 방 안에 든 부분. 칸보다 좁은 방에서 옆방으로 넘친 곳은 잡히지 않는다.
pub fn hit(rect: Rect, at: At, size: i32) -> Option<Rect> {
    let cell = cell(rect, at, size);
    let (left, top) = (cell.x.max(rect.x), cell.y.max(rect.y));
    let (right, bottom) = ((cell.x + cell.w).min(rect.x + rect.w), (cell.y + cell.h).min(rect.y + rect.h));
    (left < right && top < bottom).then_some(Rect { x: left, y: top, w: right - left, h: bottom - top })
}

pub fn contains(rect: Rect, x: i32, y: i32) -> bool {
    rect.x <= x && x < rect.x + rect.w && rect.y <= y && y < rect.y + rect.h
}

// [의도] 놓은 px를 `home`으로 되돌렸을 때 꼭 같은 px가 나오는 비율로 바꾼다. 벽에 닿은 자리는 0과 1로 둔다
// [이유] px ÷ 여유를 그대로 쓰면 곱했다 내릴 때 1px 모자랄 수 있어 놓는 순간 고양이가 튄다. px의 가운데(+0.5)를 비율로 삼으면
//        내림이 언제나 그 px다. 벽에 붙인 고양이는 0·1이어야 방 크기가 바뀌어도 벽에서 떨어지지 않는다
/// 칸의 왼쪽 위를 want(px)에 두려 할 때의 자리. 방 밖으로는 나가지 않고, 여유가 없는 축(칸보다 좁은 방)은 keep의 값을 그대로 둔다.
/// 테스트: tests/dropped_place_survives_the_ratio_round_trip.rs
pub fn drag_to(rect: Rect, size: i32, want: (i32, i32), keep: At) -> At {
    let along = |start: i32, room: i32, want: i32, keep: f64| {
        let free = room - size;
        if free <= 0 {
            return keep;
        }
        match (want - start).clamp(0, free) {
            0 => 0.0,
            px if px == free => 1.0,
            px => (f64::from(px) + 0.5) / f64::from(free),
        }
    };
    At { x: along(rect.x, rect.w, want.0, keep.x), y: along(rect.y, rect.h, want.1, keep.y) }
}

// [의도] 방마다 자리를 따로 기억하고, 처음 보는 방은 그때의 기본 자리(마지막에 놓은 자리)로 굳힌다. 사라진 방도 지우지 않는다
// [이유] 사용자가 "옮긴 고양이만 움직이고, 마지막에 놓은 자리가 새 방의 기본 자리"를 골랐다(스펙 D2). 탭을 바꾸면 분할 창이
//        사라졌다가 같은 RuntimeId로 돌아오므로(CLAUDE.md "실험으로 확인된 구현 제약") 지우면 돌아온 고양이가 기본 자리로 튄다
/// 방(분할 창 RuntimeId)마다의 고양이 자리와, 새 방이 받을 기본 자리.
/// 테스트: tests/new_rooms_take_the_last_dropped_place.rs
pub struct Places {
    default: At,
    rooms: HashMap<String, At>,
}

impl Places {
    pub fn new(default: At) -> Places {
        Places { default, rooms: HashMap::new() }
    }

    pub fn default_place(&self) -> At {
        self.default
    }

    /// 그 방의 자리. 처음 보는 방은 지금의 기본 자리를 받는다.
    pub fn of(&mut self, runtime_id: &str) -> At {
        if let Some(at) = self.rooms.get(runtime_id) {
            return *at;
        }
        self.rooms.insert(runtime_id.to_string(), self.default);
        self.default
    }

    /// 끄는 동안: 그 방의 자리만 바꾼다.
    pub fn moved(&mut self, runtime_id: &str, at: At) {
        self.rooms.insert(runtime_id.to_string(), at);
    }

    /// 놓았다: 그 방의 자리와 기본 자리를 바꾼다.
    pub fn dropped(&mut self, runtime_id: &str, at: At) {
        self.moved(runtime_id, at);
        self.default = at;
    }
}

// [이유] 포트·토큰을 둔 `install.json`은 여러 곳에서 통째로 다시 쓴다(`cat_broker::install::save`). 같은 파일에 실으면
//        그때마다 자리를 함께 넘겨야 해서 파일을 따로 둔다
const HOME: &str = "home.json";

/// 저장한 기본 자리. 파일이 없거나, 읽을 수 없거나, 0–1을 벗어난 값이면 처음 기본 자리(`At::HOME`)다.
/// 테스트: tests/saved_home_is_read_back_and_bad_files_fall_back.rs
pub fn load(dir: &Path) -> At {
    let within = |ratio: f64| (0.0..=1.0).contains(&ratio);
    std::fs::read_to_string(dir.join(HOME))
        .ok()
        .and_then(|text| serde_json::from_str::<At>(&text).ok())
        .filter(|at| within(at.x) && within(at.y))
        .unwrap_or(At::HOME)
}

pub fn save(dir: &Path, at: At) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    std::fs::write(dir.join(HOME), serde_json::to_string(&at)?)
}
