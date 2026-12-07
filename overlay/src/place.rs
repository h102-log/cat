//! 방 안의 고양이 자리: 칸 사각형, 끌어 놓은 px와 비율 사이의 변환, 방마다의 자리, 저장한 기본 자리, 마우스로 잡히는 칸과
//! 커서 구역. Win32를 부르지 않는다 (specs/2026-12-05-cat-drag.md D2·D4·D5, specs/2026-12-05-cat-gravity.md D4,
//! specs/2026-12-07-always-floor-no-gravity-menu.md D2·D4, specs/2026-12-06-cursor-follow.md D1·D4,
//! specs/2026-12-07-text-cat-tower.md D8).
use std::collections::HashMap;
use std::path::Path;

use cat_broker::state::{At, Dot, Rect, Spot};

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
    hit_moved(rect, at, size, (0, 0))
}

// [의도] 마우스로 잡히는 칸은 그려진 몸을 따라간다. 제자리 칸을 웹뷰가 알린 만큼 가로·세로로 옮기고 방 안으로 자른다
// [이유] 따라오기·어슬렁·우다다·달려 돌아오기로 제자리를 떠난 고양이도 그려진 자리에서 끌고 클릭 ♥를 받아야 한다
//        (specs/2026-12-06-cursor-follow.md D4). 글자 줄 위에 올라앉은 고양이는 세로로도 떠나 있다
//        (specs/2026-12-07-text-cat-tower.md D8). shift는 ws로 들어온 값이라 넘치지 않게 더한다
/// 제자리 칸을 shift(가로, 세로 px. 세로는 아래가 양수)만큼 옮긴 칸 가운데 방 안에 든 부분. 방 밖으로 다 나갔으면 None이다.
/// 테스트: tests/grab_cell_follows_the_drawn_cat_and_keeps_the_cursor.rs
pub fn hit_moved(rect: Rect, at: At, size: i32, shift: (i32, i32)) -> Option<Rect> {
    let home = cell(rect, at, size);
    let cell = Rect { x: home.x.saturating_add(shift.0), y: home.y.saturating_add(shift.1), ..home };
    let (left, top) = (cell.x.max(rect.x), cell.y.max(rect.y));
    let (right, bottom) = (cell.x.saturating_add(cell.w).min(rect.x + rect.w), cell.y.saturating_add(cell.h).min(rect.y + rect.h));
    (left < right && top < bottom).then_some(Rect { x: left, y: top, w: right - left, h: bottom - top })
}

// [의도] 방 고양이의 자리는 번호(`extra`)가 없는 spots만 본다
// [이유] 같은 방의 spots에는 그 방에 더한 것의 자리도 번호를 달고 섞여 온다(specs/2026-12-07-add-remove-objects-collision.md
//        D11). 그것을 방 고양이의 것으로 읽으면 잡히는 칸이 엉뚱한 데로 간다(플레이그라운드에서 같은 결함을 봤다). 더한 것의
//        자리는 `extras::moved`가 읽는다
/// 그 방 고양이가 제자리에서 옮겨 그려진 px(가로, 세로): 웹뷰가 알린 spots의 도트에 배율을 곱한다. spots의 y는 위가 양수라
/// 화면 세로(아래가 양수)로는 부호를 뒤집는다. 그 방이 없으면 (0, 0)(제자리)이다.
pub fn shift(spots: &[Spot], runtime_id: &str, scale: i32) -> (i32, i32) {
    let own = |spot: &&Spot| spot.runtime_id == runtime_id && spot.extra.is_none();
    spots.iter().find(own).map_or((0, 0), |spot| (spot.x.saturating_mul(scale), spot.y.saturating_mul(scale).saturating_neg()))
}

// [의도] 쥘 때는 누른 곳이 든 방을 고르고, 쥔 곳은 지금 옮겨진 칸의 왼쪽 위에서 재어 칸 안(0..size-1)으로 자른다
// [이유] 훅은 누를 때 이미 고양이 칸 위인지 보았다. 끌기 문턱을 넘기 전에 spots가 바뀌면(우다다·따라 걷기 중, 100ms마다)
//        누른 곳이 옮겨진 칸 밖일 수 있고, 그 칸으로 다시 찾으면 훅은 이미 누름을 삼킨 채 끌기도 터미널 클릭도 없이 사라진다.
//        칸 안으로 잘라야 쥔 고양이가 커서 밑에 온다. 클릭 ♥도 이 길로 고양이를 찾는다
//        (specs/2026-12-06-cursor-follow.md D4)
/// 방 rect의 고양이를 point(px)에서 쥐었을 때, 지금 그려진 칸(제자리 칸을 shift px만큼 옮긴 칸)의 왼쪽 위에서 잰
/// 쥔 곳(px). 칸 안으로 자른다. point가 그 방 밖이면 None이다.
/// 테스트: tests/grab_cell_follows_the_drawn_cat_and_keeps_the_cursor.rs
pub fn grip(rect: Rect, at: At, size: i32, shift: (i32, i32), point: (i32, i32)) -> Option<(i32, i32)> {
    zone(rect).filter(|zone| contains(*zone, point.0, point.1))?;
    let cell = cell(rect, at, size);
    let inside = |px: i32| px.clamp(0, size - 1);
    Some((inside(point.0.saturating_sub(cell.x.saturating_add(shift.0))), inside(point.1.saturating_sub(cell.y.saturating_add(shift.1)))))
}

// [의도] 커서에 반응하는 구역은 그 방 사각형 전체다. 커서와 고양이 사이의 거리는 엔진이 도트로 재어 행동을 나눈다
// [이유] 사용자가 거리에 따라 따라오다 멈추는 반응을 골라 구역을 칸 둘레 한 칸에서 방 전체로 넓혔다
//        (specs/2026-12-06-cursor-follow.md D1, 커서 근접 스펙 D2의 "칸 한 개 폭"을 바꿈). 방끼리는 겹치지 않으므로
//        한 창에서 커서가 드는 방은 하나다
/// 커서에 반응하는 구역. 넓이가 없는 방이면 None이다.
/// 테스트: tests/cursor_zone_and_dots_match_the_engine_cell.rs
pub fn zone(rect: Rect) -> Option<Rect> {
    (rect.w > 0 && rect.h > 0).then_some(rect)
}

/// 마우스 훅에 넘기는 고양이 하나의 칸과 구역. 사각형은 화면 기준 물리 px다. 방 고양이마다 하나, 그 방에 더한 고양이·소품마다
/// 하나다(specs/2026-12-07-add-remove-objects-collision.md D11).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct HitBox {
    /// 그 고양이가 사는 WT 창.
    pub wt: isize,
    /// 마우스로 잡히는 칸(`hit_moved`, 더한 것은 `extras::hit`). 그려진 고양이를 따라 옮겨진다.
    pub cell: Rect,
    /// 그 고양이의 제자리 칸(`cell`). 커서 도트를 재는 기준이고, 칸만 옮겨졌는지 가르는 데 쓴다. 더한 것은 놓인 자리의 잡히는
    /// 칸(엔진이 밀어 옮기기 전)이다.
    pub home: Rect,
    /// 그 고양이가 커서에 반응하는 구역(`zone`). 더한 것은 그 방 고양이의 구역과 같다(커서에 반응하는 것은 방 고양이다).
    pub zone: Rect,
}

// [의도] 히트 박스가 바뀌었을 때 커서를 지울지: 방(구역)이나 자리(제자리 칸)가 바뀌었거나 방이 생기고 사라졌으면 지우고,
//        잡히는 칸만 옮겨졌으면 그대로 둔다
// [이유] 구역이 가만있는 커서 밑으로 옮겨 와도 커서를 움직이기 전에는 반응하지 않는다(커서 근접 스펙 D8). 칸만 옮겨질 때는 구역이
//        그대로이고, 따라오는 고양이의 칸은 커서가 움직이는 내내 옮겨지므로 지우면 따라오기가 끊긴다(cursor-follow D4)
/// 마우스 훅에 넘길 칸 목록이 before에서 after로 바뀔 때 커서를 지울지.
/// 테스트: tests/grab_cell_follows_the_drawn_cat_and_keeps_the_cursor.rs
pub fn clears_cursor(before: &[HitBox], after: &[HitBox]) -> bool {
    let places = |boxes: &[HitBox]| boxes.iter().map(|hit| (hit.wt, hit.home, hit.zone)).collect::<Vec<_>>();
    places(before) != places(after)
}

/// 칸 cell의 왼쪽 위에서 잰 point(px)의 도트. 도트 하나가 scale px이고, 4도트 단위로 내린다(음수 쪽으로도 내린다).
/// 엔진은 이 값을 제자리 칸 기준 도트로 읽는다.
pub fn dots(cell: Rect, scale: i32, point: (i32, i32)) -> Dot {
    let along = |px: i32| px.div_euclid(scale).div_euclid(4) * 4;
    Dot { x: along(point.0 - cell.x), y: along(point.1 - cell.y) }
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

// [이유] 사용자가 바닥을 방 아랫변으로 골랐고, 입력줄과 겹치는 문제(docs/06의 Q2)로 처음 기본 자리의 높이가 바뀌면
//        바닥도 함께 옮기기로 했다(specs/2026-12-05-cat-gravity.md D4). 그래서 값을 따로 적지 않고 `At::HOME`에서 가져온다
/// 놓인 고양이가 내려앉는 세로 자리.
pub const FLOOR: f64 = At::HOME.y;

// [의도] 방마다 자리를 따로 기억하고, 처음 보는 방은 그때의 기본 자리(마지막으로 놓은 고양이의 자리)로 굳힌다.
//        사라진 방도 지우지 않는다. 놓인 자리의 세로는 언제나 바닥이고, 쥔 동안에만 바닥을 떠난다
// [이유] 사용자가 "옮긴 고양이만 움직이고, 마지막에 놓은 자리가 새 방의 기본 자리"를 골랐다(끌기 스펙 D2). 그 뒤 "놓으면
//        떨어지기"를 고르는 메뉴를 없애고 "항상 바닥에 위치함. 드래그앤드랍은 그대로"를 골라, 끄는 동안은 커서를 따라가고
//        놓으면 그 가로 자리의 바닥에 놓인다(specs/2026-12-07-always-floor-no-gravity-menu.md D1·D2·D3). 탭을 바꾸면
//        분할 창이 사라졌다가 같은 RuntimeId로 돌아오므로(CLAUDE.md "실험으로 확인된 구현 제약") 지우면 돌아온 고양이가
//        기본 자리로 튄다
/// 방(분할 창 RuntimeId)마다의 고양이 자리와, 새 방이 받을 기본 자리.
/// 테스트: tests/new_rooms_take_the_last_dropped_place.rs,
///         tests/dropped_cats_land_on_the_floor_and_new_rooms_take_that_place.rs
pub struct Places {
    default: At,
    rooms: HashMap<String, At>,
    /// 방마다 사용자가 그 고양이를 클릭한 횟수. 오버레이를 띄운 뒤부터 세고 저장하지 않는다.
    pets: HashMap<String, u32>,
}

impl Places {
    pub fn new(default: At) -> Places {
        Places { default, rooms: HashMap::new(), pets: HashMap::new() }
    }

    /// 새 방이 받을 자리. `home.json`에 저장하는 값이다.
    pub fn default_place(&self) -> At {
        self.default
    }

    /// 그 방의 자리. 처음 보는 방은 지금의 기본 자리를 받는다.
    pub fn of(&mut self, runtime_id: &str) -> At {
        *self.rooms.entry(runtime_id.to_string()).or_insert(self.default)
    }

    /// 끄는 동안: 그 방의 자리만 바꾼다. 쥔 고양이는 가로·세로 모두 끄는 대로 간다.
    pub fn moved(&mut self, runtime_id: &str, at: At) {
        self.rooms.insert(runtime_id.to_string(), at);
    }

    /// 놓았다: 그 방의 고양이를 놓은 곳 아래의 바닥에 두고, 그 자리를 기본 자리로 삼아 낸다.
    pub fn dropped(&mut self, runtime_id: &str, at: At) -> At {
        let landed = At { y: FLOOR, ..at };
        self.rooms.insert(runtime_id.to_string(), landed);
        self.default = landed;
        landed
    }

    /// 그 방의 고양이를 클릭한 횟수. 클릭한 적이 없으면 0이다.
    pub fn pets(&self, runtime_id: &str) -> u32 {
        self.pets.get(runtime_id).copied().unwrap_or(0)
    }

    // [의도] 클릭은 횟수로 세어 방 목록에 싣는다. 자리와 달리 새 방의 기본값이 되지 않고 파일에도 남기지 않는다
    // [이유] 엔진은 이 값이 늘어난 방 목록을 받았을 때만 ♥를 띄운다. 방 목록은 상태라서 같은 목록이 다시 가도 두 번 뜨지 않고,
    //        한 번뿐인 사건을 따로 보내는 길을 만들지 않아도 된다 (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D5)
    /// 그 방의 고양이를 클릭했다: 횟수를 하나 올리고 새 값을 낸다.
    /// 테스트: tests/clicks_on_a_cat_pet_it_and_still_reach_the_terminal.rs
    pub fn petted(&mut self, runtime_id: &str) -> u32 {
        let pets = self.pets.entry(runtime_id.to_string()).or_insert(0);
        *pets = pets.wrapping_add(1);
        *pets
    }
}

// [이유] 포트·토큰을 둔 `install.json`은 여러 곳에서 통째로 다시 쓴다(`cat_broker::install::save`). 같은 파일에 실으면
//        그때마다 자리를 함께 넘겨야 해서 파일을 따로 둔다
const HOME: &str = "home.json";

// [의도] 저장한 자리의 세로와 `gravity`는 읽지 않는다. 가로만 받아 바닥에 둔다
// [이유] 예전 빌드는 공중에 놓은 자리(y < 1)와 "놓으면 떨어지기"(`gravity`)를 이 파일에 적었다. 메뉴를 없애고 고양이를 늘
//        바닥에 두기로 했으므로(specs/2026-12-07-always-floor-no-gravity-menu.md D4) 옛 파일을 그대로 읽으면 새 방의
//        고양이가 공중에 뜬다. 파일의 모양(`x`·`y`가 0–1인 수)은 전처럼 따져, 깨진 파일은 처음 기본 자리로 읽는다
/// 저장한 기본 자리. 파일이 없거나, 읽을 수 없거나, 0–1을 벗어난 자리면 처음 기본 자리(`At::HOME`)다.
/// 세로는 파일에 무엇이 적혀 있든 바닥(`FLOOR`)으로 읽고, 다른 필드(예전의 `gravity`)는 보지 않는다.
/// 테스트: tests/saved_home_is_read_back_and_bad_files_fall_back.rs,
///         tests/dropped_cats_land_on_the_floor_and_new_rooms_take_that_place.rs
pub fn load(dir: &Path) -> At {
    let within = |ratio: f64| (0.0..=1.0).contains(&ratio);
    let read = || {
        let at: At = serde_json::from_str(&std::fs::read_to_string(dir.join(HOME)).ok()?).ok()?;
        (within(at.x) && within(at.y)).then_some(At { y: FLOOR, ..at })
    };
    read().unwrap_or(At::HOME)
}

/// 자리의 `x`·`y`만 쓴다. 끌기만 있던 때의 파일과 같은 글자다.
pub fn save(dir: &Path, at: At) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    std::fs::write(dir.join(HOME), serde_json::to_string(&at)?)
}
