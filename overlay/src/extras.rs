//! 사용자가 우클릭 메뉴로 방에 더한 고양이·소품: 방마다의 목록, 더할 자리가 남았는지, 메뉴의 줄, 마우스로 잡히는 칸.
//! Win32를 부르지 않는다 (specs/2026-12-07-add-remove-objects-collision.md D1–D4·D11).
use std::collections::HashMap;

use cat_broker::state::{At, Extra, ExtraKind, Rect, Spot};

use crate::place::{self, CELL, FLOOR};

// 아래 네 값은 엔진·아틀라스와 같아야 한다. 테스트(tests/added_things_match_the_engine_sizes.rs)가 그 파일들을 읽어 묶는다
/// 방 하나에 더할 수 있는 것의 상한. `engine/src/tuning.ts`의 `extrasMax`와 같다.
pub const MAX: usize = 8;
/// 바닥에서 자리를 차지하는 고양이 몸의 너비(도트). `engine/src/tuning.ts`의 `bodyDots`와 같다.
pub const BODY_DOTS: i32 = 40;
/// 칸 안에서 바닥이 있는 줄(도트). `sprites/actions/atlas.json`의 `floor`와 같다.
pub const FLOOR_ROW: i32 = 43;
/// 소품의 잡히는 칸의 가장 작은 한 변(도트). 컵(9×10)처럼 작은 것도 누를 수 있게 넓힌다. 플레이그라운드의 `GRIP_DOTS`와 같다.
pub const GRIP_DOTS: i32 = 16;

/// 소품 그림의 (너비, 높이) 도트. 아틀라스의 `box_closed`·`cup`·`toy_mouse`와 같다. 고양이는 None이다.
pub fn art(kind: ExtraKind) -> Option<(i32, i32)> {
    match kind {
        ExtraKind::Cat => None,
        ExtraKind::Box => Some((32, 17)),
        ExtraKind::Cup => Some((9, 10)),
        ExtraKind::ToyMouse => Some((14, 8)),
    }
}

/// 종류 kind가 바닥에서 차지하는 몸 너비(도트). 고양이는 `BODY_DOTS`, 소품은 그림의 너비다.
pub fn body(kind: ExtraKind) -> i32 {
    art(kind).map_or(BODY_DOTS, |(wide, _)| wide)
}

// [의도] 더할 수 있는지는 수(방마다 MAX)와 너비로 정한다: 방 고양이의 몸과 더한 것들의 몸, 새로 더할 몸, 양쪽 벽의 틈(칸 − 몸)을
//        합친 것이 방의 너비(도트)를 넘지 않아야 한다
// [이유] 다 들어가지 않는 방에서는 엔진이 겹친 채 둔다. 사용자가 "중첩이 안 되게"를 청했으므로 들어갈 만큼만 더하게 한다
//        (스펙 D2·D5). 플레이그라운드의 `fits`(engine/playground/extras.ts)와 같은 식이다
/// 한 변이 `CELL * scale` px인 칸을 그리는 방 rect에, things가 이미 있을 때 종류 kind를 하나 더 둘 수 있는지.
/// 테스트: tests/added_things_are_listed_per_room_and_fit_the_floor.rs
pub fn fits(things: &[Extra], kind: ExtraKind, rect: Rect, scale: i32) -> bool {
    if things.len() >= MAX || scale <= 0 {
        return false;
    }
    let used: i32 = things.iter().map(|thing| body(thing.kind)).sum::<i32>() + CELL;
    used + body(kind) <= rect.w.div_euclid(scale)
}

/// 메뉴에서 고를 수 있는 일.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Item {
    Add(ExtraKind),
    Remove,
    Clear,
}

/// 메뉴의 항목 하나.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Entry {
    pub item: Item,
    pub label: &'static str,
    /// 고를 수 있는지. 거짓이면 흐리게 보이고 눌러도 고르지 못한다.
    pub enabled: bool,
}

// 메뉴의 문구와 순서. 플레이그라운드의 `MENU`와 같다(같은 테스트가 묶는다)
const LABELS: [(Item, &str); 6] = [
    (Item::Add(ExtraKind::Cat), "고양이 추가"),
    (Item::Add(ExtraKind::Box), "상자 추가"),
    (Item::Add(ExtraKind::Cup), "컵 추가"),
    (Item::Add(ExtraKind::ToyMouse), "장난감 쥐 추가"),
    (Item::Remove, "삭제"),
    (Item::Clear, "전체삭제"),
];

// [의도] "… 추가"는 자리가 남을 때만, "삭제"는 더한 것 위에서 우클릭했을 때만, "전체삭제"는 그 방에 더한 것이 있을 때만 켠다.
//        방 고양이(세션 고양이)는 지울 수 없다
// [이유] 사용자가 고른 것이다: 추가·삭제·전체삭제, 세션 고양이는 삭제 안 됨, 전체삭제는 우클릭한 분할 창만 (스펙 D1·D3)
/// 방 rect(배율 scale)에 things가 있을 때, target(더한 것의 번호. 방 고양이면 None)을 우클릭해 뜨는 메뉴의 줄.
/// None은 구분선이다. 줄의 번호(0부터)가 `Wake::Picked`의 `line`이다.
/// 테스트: tests/added_things_menu_offers_add_remove_and_clear.rs
pub fn menu(things: &[Extra], target: Option<u32>, rect: Rect, scale: i32) -> Vec<Option<Entry>> {
    let mut lines = Vec::with_capacity(LABELS.len() + 1);
    for (item, label) in LABELS {
        let enabled = match item {
            Item::Add(kind) => fits(things, kind, rect, scale),
            Item::Remove => target.is_some_and(|id| things.iter().any(|thing| thing.id == id)),
            Item::Clear => !things.is_empty(),
        };
        if item == Item::Remove {
            lines.push(None);
        }
        lines.push(Some(Entry { item, label, enabled }));
    }
    lines
}

/// 그 방의 번호 id인 것이 놓인 자리에서 밀려나 그려진 가로 px: 웹뷰가 알린 spots 가운데 번호가 같은 것의 도트에 배율을 곱한다.
/// 없으면 0(놓인 자리 그대로)이다.
pub fn moved(spots: &[Spot], runtime_id: &str, id: u32, scale: i32) -> i32 {
    spots.iter().find(|spot| spot.runtime_id == runtime_id && spot.extra == Some(id)).map_or(0, |spot| spot.x.saturating_mul(scale))
}

// [의도] 더한 것의 잡히는 칸: 고양이는 칸 전체, 소품은 그림의 너비·높이(작으면 GRIP_DOTS)만 한 상자를 칸의 가로 가운데에 두고
//        칸 아랫변까지 늘인다. 칸은 놓인 자리(at)의 칸을 엔진이 알린 만큼(shift px) 가로로 옮긴 것이다
// [이유] 겹침 풀기·밀기·충돌은 엔진이 하고 그려진 자리를 spots로 돌려준다(스펙 D11). 방 고양이의 잡히는 칸과 같은 방식이다
//        (specs/2026-12-06-cursor-follow.md D4). 플레이그라운드의 `gripOf`와 같은 식이다
/// 방 rect에서 at에 놓인 종류 kind의 잡히는 사각형. 방 안으로 자르지 않는다. size는 고양이 칸 한 변의 px다.
/// 테스트: tests/added_things_are_grabbed_where_they_are_drawn.rs
pub fn grip(kind: ExtraKind, rect: Rect, at: At, size: i32, shift: i32) -> Rect {
    let cell = place::cell(rect, at, size);
    let x = cell.x.saturating_add(shift);
    let Some((wide, tall)) = art(kind) else { return Rect { x, ..cell } };
    let scale = size / CELL;
    let (wide, tall) = (wide.max(GRIP_DOTS), tall.max(GRIP_DOTS));
    Rect { x: x.saturating_add((CELL - wide).div_euclid(2) * scale), y: cell.y + (FLOOR_ROW - tall) * scale, w: wide * scale, h: (CELL - FLOOR_ROW + tall) * scale }
}

/// 잡히는 사각형 가운데 방 안에 든 부분. 방 밖으로 다 나갔으면 None이다. 벽까지 밀린 소품은 잡히는 칸이 방 밖으로 조금 나간다.
pub fn hit(kind: ExtraKind, rect: Rect, at: At, size: i32, shift: i32) -> Option<Rect> {
    let grip = grip(kind, rect, at, size, shift);
    let (left, top) = (grip.x.max(rect.x), grip.y.max(rect.y));
    let (right, bottom) = (grip.x.saturating_add(grip.w).min(rect.x + rect.w), grip.y.saturating_add(grip.h).min(rect.y + rect.h));
    (left < right && top < bottom).then_some(Rect { x: left, y: top, w: right - left, h: bottom - top })
}

// [의도] 누른 것은 point가 든 칸 가운데 가로 가운데가 가장 가까운 것이다. 방 고양이의 칸(cat)도 함께 견주고, 어느 칸에도 들지
//        않았으면 방 고양이로 친다
// [이유] 나란히 선 고양이의 칸(48도트)은 몸(40도트)보다 넓어 이웃끼리 8도트 겹친다. 겹친 곳에서는 가까운 쪽이 사용자가 가리킨
//        것이다. 훅이 누름을 본 뒤 spots가 바뀌어 point가 어느 칸에도 들지 않을 수 있는데, 그때 아무것도 찾지 못하면 훅은 이미
//        누름을 삼킨 채 끌기도 클릭도 없이 사라진다(specs/2026-12-06-cursor-follow.md D4의 `grip`과 같은 까닭)
/// 방 rect의 point(px)에서 누른 것: 더한 것이면 그 번호, 방 고양이면 None. cat은 방 고양이의 지금 그려진 칸이고,
/// 쥐고 있는 것(`held`)은 건너뛴다.
/// 테스트: tests/added_things_are_grabbed_where_they_are_drawn.rs
pub fn under(things: &[Extra], spots: &[Spot], runtime_id: &str, rect: Rect, size: i32, cat: Rect, point: (i32, i32)) -> Option<u32> {
    // 가운데까지의 거리를 반 px 없이 견주려고 두 배로 잰다
    let far = |cell: Rect| (i64::from(point.0) * 2 - (i64::from(cell.x) * 2 + i64::from(cell.w))).abs();
    let mut best = place::contains(cat, point.0, point.1).then(|| (far(cat), None));
    for thing in things.iter().filter(|thing| !thing.held) {
        let cell = grip(thing.kind, rect, thing.at, size, moved(spots, runtime_id, thing.id, size / CELL));
        if place::contains(cell, point.0, point.1) && best.is_none_or(|(nearest, _)| far(cell) < nearest) {
            best = Some((far(cell), Some(thing.id)));
        }
    }
    best.and_then(|(_, id)| id)
}

/// 방 하나의 목록.
#[derive(Default)]
struct Listed {
    /// 그 방이 있는 WT 창.
    wt: isize,
    /// 마지막으로 쓴 번호. 지운 번호를 다시 쓰지 않으려고 따로 센다.
    last: u32,
    things: Vec<Extra>,
}

// [의도] 더한 것의 주인은 추적 스레드다. 방(분할 창 RuntimeId)마다 목록을 메모리에만 두고 `rooms` 메시지에 싣는다. 분할 창이
//        보이지 않게 돼도 지우지 않고, 그 WT 창이 사라질 때만 잊는다. 번호는 방마다 늘기만 한다
// [이유] 고양이 자리(`place::Places`)와 같은 나눔이다(스펙 D4). 탭을 바꾸면 분할 창이 사라졌다가 같은 RuntimeId로 돌아오므로
//        (CLAUDE.md "실험으로 확인된 구현 제약") 보이지 않는다고 지우면 탭을 바꿀 때마다 더한 것이 사라진다. 지운 번호를 곧바로
//        다시 쓰면 웹뷰가 앞의 것에 대해 알린 spots가 새것에 잠깐 실린다
/// 방마다 사용자가 더한 것의 목록.
/// 테스트: tests/added_things_are_listed_per_room_and_fit_the_floor.rs
#[derive(Default)]
pub struct Extras {
    rooms: HashMap<String, Listed>,
}

impl Extras {
    pub fn new() -> Extras {
        Extras::default()
    }

    /// 그 방에 더한 것들. 더한 순서다.
    pub fn of(&self, runtime_id: &str) -> &[Extra] {
        self.rooms.get(runtime_id).map_or(&[], |listed| listed.things.as_slice())
    }

    // [의도] 새것은 우클릭한 가로 자리에 칸의 가운데가 오게, 세로는 바닥에 놓는다. 겹치면 엔진이 옆으로 밀어 세운다
    // [이유] 사용자가 가리킨 곳에 생겨야 한다. 놓은 px를 비율로 바꾸는 식은 끌어 놓을 때와 같다(`place::drag_to`)
    /// WT 창 wt의 방 rect에 종류 kind를 하나 더한다. px는 우클릭한 가로 자리(rect와 같은 좌표), size는 칸 한 변의 px다.
    /// 자리가 없으면(`fits`) 더하지 않고 None, 더했으면 새 번호다.
    pub fn add(&mut self, wt: isize, runtime_id: &str, kind: ExtraKind, rect: Rect, size: i32, px: i32) -> Option<u32> {
        if !fits(self.of(runtime_id), kind, rect, size / CELL) {
            return None;
        }
        let listed = self.rooms.entry(runtime_id.to_string()).or_default();
        listed.wt = wt;
        listed.last = listed.last.checked_add(1)?;
        let at = place::drag_to(rect, size, (px.saturating_sub(size / 2), rect.y + rect.h - size), At::HOME);
        listed.things.push(Extra::new(listed.last, kind, At { y: FLOOR, ..at }));
        Some(listed.last)
    }

    /// 그 방의 번호 id인 것을 지운다. 있었으면 참이다.
    pub fn remove(&mut self, runtime_id: &str, id: u32) -> bool {
        let Some(listed) = self.rooms.get_mut(runtime_id) else { return false };
        let before = listed.things.len();
        listed.things.retain(|thing| thing.id != id);
        listed.things.len() != before
    }

    /// 그 방에 더한 것을 모두 지운다. 지운 것이 있으면 참이다. 다른 방의 것은 그대로다.
    pub fn clear(&mut self, runtime_id: &str) -> bool {
        self.rooms.get_mut(runtime_id).is_some_and(|listed| !std::mem::take(&mut listed.things).is_empty())
    }

    /// 그 방의 번호 id인 것이 놓인 자리. 없으면 None이다.
    pub fn at(&self, runtime_id: &str, id: u32) -> Option<At> {
        self.of(runtime_id).iter().find(|thing| thing.id == id).map(|thing| thing.at)
    }

    fn thing(&mut self, runtime_id: &str, id: u32) -> Option<&mut Extra> {
        self.rooms.get_mut(runtime_id)?.things.iter_mut().find(|thing| thing.id == id)
    }

    /// 끄는 동안: 그것의 자리만 바꾼다. 쥔 것은 가로·세로 모두 끄는 대로 간다.
    pub fn moved(&mut self, runtime_id: &str, id: u32, at: At) {
        if let Some(thing) = self.thing(runtime_id, id) {
            thing.at = at;
        }
    }

    // [이유] 놓인 것은 방 고양이처럼 언제나 그 가로 자리의 바닥으로 떨어진다(specs/2026-12-07-always-floor-no-gravity-menu.md D2).
    //        더한 것을 놓은 자리는 새 방의 기본 자리(`Places::dropped`)로 삼지 않는다. 그 자리는 세션 고양이의 것이다
    /// 놓았다: 놓은 곳 아래의 바닥에 둔다.
    pub fn dropped(&mut self, runtime_id: &str, id: u32, at: At) {
        self.moved(runtime_id, id, At { y: FLOOR, ..at });
    }

    /// 그것을 클릭했다: 횟수를 하나 올린다. 있었으면 참이다.
    pub fn petted(&mut self, runtime_id: &str, id: u32) -> bool {
        self.thing(runtime_id, id).map(|thing| thing.pets = thing.pets.wrapping_add(1)).is_some()
    }

    /// WT 창 wt가 사라졌다: 그 창의 방에 더한 것을 모두 잊는다.
    pub fn forget(&mut self, wt: isize) {
        self.rooms.retain(|_, listed| listed.wt != wt);
    }
}
