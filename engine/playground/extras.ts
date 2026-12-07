// 무대의 우클릭 메뉴(추가·삭제·전체삭제)가 쓰는 순수 로직. 실제 오버레이에서는 추적 스레드(`overlay/src/extras.rs`, `menu.rs`)가
// 맡는 일을 플레이그라운드가 흉내 낸다: 방마다 더한 것의 목록을 쥐고, 메뉴 항목을 켜고 끄고, 우클릭한 자리에 무엇이 있는지 찾는다
// (specs/2026-12-07-add-remove-objects-collision.md A15).
import type { SceneAtlas } from "../src/atlas";
import { EXTRA_PROPS, type Extra, type ExtraKind } from "../src/guest";
import { homeOf, type Rect } from "../src/rooms";
import { TUNING } from "../src/tuning";
import type { Spot } from "../src/world";

/** 메뉴 항목의 이름. 오버레이의 메뉴와 같은 순서·같은 문구다. */
export type MenuId = `add:${ExtraKind}` | "remove" | "clear";
export interface MenuItem {
  id: MenuId;
  label: string;
  enabled: boolean;
}

export const MENU: { id: MenuId; label: string }[] = [
  { id: "add:cat", label: "고양이 추가" },
  { id: "add:box", label: "상자 추가" },
  { id: "add:cup", label: "컵 추가" },
  { id: "add:toy_mouse", label: "장난감 쥐 추가" },
  { id: "remove", label: "삭제" },
  { id: "clear", label: "전체삭제" },
];

/** 종류 kind의 몸 너비(도트). 고양이는 TUNING.bodyDots, 소품은 그림의 너비다. */
export const bodyOf = (atlas: SceneAtlas, kind: ExtraKind) => (kind === "cat" ? TUNING.bodyDots : atlas.props[EXTRA_PROPS[kind]][0].length);

// [의도] 더할 수 있는지는 수(방마다 TUNING.extrasMax)와 너비로 정한다: 방 고양이의 몸과 더한 것들의 몸, 새로 더할 몸, 양쪽 벽의 틈을
//        합친 것이 방의 너비(도트)를 넘지 않아야 한다
// [이유] 다 들어가지 않는 방에서는 엔진이 겹친 채 둔다. 겹치지 않게 서려면 들어갈 만큼만 더해야 한다
//        (specs/2026-12-07-add-remove-objects-collision.md D2·D5). 오버레이의 `extras::fits`가 같은 식이다
/** 방 rect(배율 scale)에 종류 kind를 하나 더 둘 수 있는지. */
export function fits(atlas: SceneAtlas, extras: Extra[], kind: ExtraKind, rect: Rect, scale: number): boolean {
  if (extras.length >= TUNING.extrasMax) return false;
  const inset = (atlas.cell - TUNING.bodyDots) / 2;
  const used = extras.reduce((sum, extra) => sum + bodyOf(atlas, extra.kind), TUNING.bodyDots + 2 * inset);
  return used + bodyOf(atlas, kind) <= Math.floor(rect.w / scale);
}

// [의도] 메뉴는 방 고양이나 더한 것의 칸 위에서만 뜬다. "… 추가"는 자리가 남을 때만, "삭제"는 더한 것 위에서만, "전체삭제"는 그 방에
//        더한 것이 있을 때만 켠다. 방 고양이(세션 고양이)는 지울 수 없다
// [이유] 사용자가 고른 것이다 (specs/2026-12-07-add-remove-objects-collision.md D1·D2·D3)
/** 우클릭한 것(target: 더한 것의 번호, 방 고양이면 null)과 그 방의 목록으로 메뉴 항목을 낸다. */
export function menuItems(atlas: SceneAtlas, extras: Extra[], target: number | null, rect: Rect, scale: number): MenuItem[] {
  return MENU.map(({ id, label }) => ({
    id,
    label,
    enabled:
      id === "remove" ? target !== null : id === "clear" ? extras.length > 0 : fits(atlas, extras, id.slice(4) as ExtraKind, rect, scale),
  }));
}

/** 방 rect의 캔버스 가로 픽셀 px 자리에 칸의 가운데가 오게 종류 kind를 더한 목록. 번호는 쓰던 것보다 큰 수다. */
export function added(atlas: SceneAtlas, extras: Extra[], kind: ExtraKind, px: number, rect: Rect, scale: number): Extra[] {
  const size = atlas.cell * scale;
  const spare = rect.w - size;
  const x = spare > 0 ? Math.max(0, Math.min(1, (px - size / 2 - rect.x) / spare)) : 0.5;
  const id = extras.reduce((max, extra) => Math.max(max, extra.id), 0) + 1;
  return [...extras, { id, kind, at: { x, y: 1 } }];
}

/** 고른 메뉴 항목을 목록에 반영한다. px는 우클릭한 캔버스 가로 픽셀, target은 우클릭한 것이다. */
export function chosen(atlas: SceneAtlas, extras: Extra[], id: MenuId, target: number | null, px: number, rect: Rect, scale: number): Extra[] {
  if (id === "clear") return [];
  if (id === "remove") return extras.filter((extra) => extra.id !== target);
  const kind = id.slice(4) as ExtraKind;
  return fits(atlas, extras, kind, rect, scale) ? added(atlas, extras, kind, px, rect, scale) : extras;
}

// 소품의 잡히는 칸의 가장 작은 한 변(도트). 컵(9×10)처럼 작은 것도 누를 수 있게 넓힌다. 오버레이의 `extras::GRIP_DOTS`와 같다
export const GRIP_DOTS = 16;

// [의도] 더한 것의 잡히는 칸: 고양이는 칸 전체, 소품은 그림의 너비·높이(작으면 GRIP_DOTS)만 한 상자를 칸의 가로 가운데 바닥에 둔다.
//        칸은 놓인 자리(at)의 칸을 마지막 표본의 `spots`(번호가 같은 것)만큼 가로로 옮긴 것이다
// [이유] 오버레이가 마우스로 잡는 칸과 같아야 한다 (specs/2026-12-07-add-remove-objects-collision.md D11)
/** 더한 것 extra의 잡히는 사각형(캔버스 픽셀). */
export function gripOf(atlas: SceneAtlas, extra: Extra, runtime_id: string, spots: Spot[], rect: Rect, scale: number): Rect {
  const size = atlas.cell * scale;
  const cell = homeOf(rect, extra.at, size);
  const moved = spots.find((spot) => spot.runtime_id === runtime_id && spot.extra === extra.id)?.x ?? 0;
  const x = cell.x + moved * scale;
  if (extra.kind === "cat") return { x, y: cell.y, w: size, h: size };
  const art = atlas.props[EXTRA_PROPS[extra.kind]];
  const w = Math.max(GRIP_DOTS, art[0].length);
  const h = Math.max(GRIP_DOTS, art.length);
  return { x: x + Math.floor((atlas.cell - w) / 2) * scale, y: cell.y + (atlas.floor - h) * scale, w: w * scale, h: (atlas.cell - atlas.floor + h) * scale };
}

/** 캔버스 픽셀 (px, py)에 있는 더한 것의 번호. 겹치면 가운데가 가장 가까운 것이고, 없으면 null이다. */
export function extraAt(atlas: SceneAtlas, extras: Extra[], runtime_id: string, spots: Spot[], rect: Rect, scale: number, px: number, py: number): number | null {
  let best: { id: number; far: number } | null = null;
  for (const extra of extras) {
    if (extra.held) continue;
    const grip = gripOf(atlas, extra, runtime_id, spots, rect, scale);
    if (px < grip.x || px >= grip.x + grip.w || py < grip.y || py >= grip.y + grip.h) continue;
    const far = Math.abs(px - (grip.x + grip.w / 2));
    if (!best || far < best.far) best = { id: extra.id, far };
  }
  return best?.id ?? null;
}
