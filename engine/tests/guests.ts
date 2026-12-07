// 사용자가 더한 고양이·소품(손님) 테스트가 함께 쓰는 가짜 방과 재는 도구 (specs/2026-12-07-add-remove-objects-collision.md).
import { overlaps } from "../src/floor";
import type { Extra, ExtraKind, GuestState } from "../src/guest";
import { EXTRA_PROPS } from "../src/guest";
import { homeOf, type At, type Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas } from "./fixtures";

export const STEP = 1000 / SHARED_FPS;
// 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면)
export const SCREEN = 1000 / 144;
// 입주 연출(C1)이 끝난 뒤의 시각
export const AFTER_BOX = oneShotMs("C1", FRAME_MS);
/** 방 하나짜리 창의 방. 배율 1에서 너비 400도트다. */
export const RECT: Rect = { x: 10, y: 20, w: 400, h: 300 };
export const ROOM = "r";
/** 고양이 칸과 몸 사이의 틈(도트). 몸은 칸의 가로 가운데다 */
export const INSET = (atlas.cell - TUNING.bodyDots) / 2;

/** 종류 kind의 몸 너비(도트). */
export const widthOf = (kind: ExtraKind) => (kind === "cat" ? TUNING.bodyDots : atlas.props[EXTRA_PROPS[kind]][0].length);
/** 벽에서 띄우는 틈(도트). 고양이는 칸이 방 안에 있어야 한다 */
export const padOf = (kind: ExtraKind) => (kind === "cat" ? INSET : 0);

export function room(extras?: Extra[], more: Partial<Room> = {}): Room {
  return { runtime_id: ROOM, rect: RECT, ...(extras && { extras }), ...more };
}

/** 몸의 왼쪽 끝이 방의 왼쪽 벽에서 x 도트인 바닥에 놓이도록 한 손님(배율 scale, 방 rect). */
export function put(id: number, kind: ExtraKind, x: number, more: Partial<Extra> = {}, scale = 1, rect: Rect = RECT): Extra {
  const cell = x - Math.floor((atlas.cell - widthOf(kind)) / 2);
  // 반 픽셀을 더해 비율의 내림이 한 픽셀 모자라지 않게 한다
  return { id, kind, at: { x: (cell * scale + 0.5) / (rect.w - atlas.cell * scale), y: 1 }, ...more };
}

/** 방의 너비(도트). */
export const widthIn = (rect: Rect, scale: number) => Math.floor(rect.w / scale);

/** 자리 at에 놓인 칸의 왼쪽 끝(방의 왼쪽 벽에서 잰 도트). */
export const cellAt = (at: At, scale = 1, rect: Rect = RECT) => Math.floor((homeOf(rect, at, atlas.cell * scale).x - rect.x) / scale);

export const stateOf = (frame: Frame, id: number, at = 0): GuestState => frame.rooms[at].extras!.find((each) => each.id === id)!;

/** 방 고양이의 몸 왼쪽 끝(방의 왼쪽 벽에서 잰 도트). 제자리 at에서 떠난 만큼은 Frame.spots에서 읽는다. */
export function residentX(frame: Frame, at: At = { x: 0.5, y: 1 }, scale = 1, rect: Rect = RECT, id = ROOM): number {
  const away = frame.spots.find((spot) => spot.runtime_id === id && spot.extra === undefined)?.x ?? 0;
  return cellAt(at, scale, rect) + away + INSET;
}

/** 바닥에 있는 몸들: 손님들과(있으면) 방 고양이 resident(몸의 왼쪽 끝). */
export function floorOf(frame: Frame, resident?: number, at = 0): { key: string; x: number; w: number; kind: ExtraKind }[] {
  const bodies = (frame.rooms[at].extras ?? [])
    .filter((each) => each.x !== undefined)
    .map((each) => ({ key: String(each.id), x: each.x!, w: each.w, kind: each.kind }));
  if (resident !== undefined) bodies.push({ key: "resident", x: resident, w: TUNING.bodyDots, kind: "cat" });
  return bodies;
}

/** 겹친 몸의 짝. 맞닿기만 한 것은 겹친 것이 아니다. */
export function clashes(bodies: { key: string; x: number; w: number }[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      if (overlaps(bodies[i].x, bodies[i].w, bodies[j].x, bodies[j].w)) out.push(`${bodies[i].key}×${bodies[j].key}`);
    }
  }
  return out;
}

/** 방 밖으로 나간 몸. 고양이는 칸이 방 안에 있어야 한다. */
export function outside(bodies: { key: string; x: number; w: number; kind: ExtraKind }[], width: number): string[] {
  return bodies.filter((body) => body.x < padOf(body.kind) || body.x + body.w > width - padOf(body.kind)).map((body) => body.key);
}

/** from부터 ms 동안 step 간격으로 뜬 표본. */
export function play(w: World, from: number, ms: number, scale = 1, step = STEP): { t: number; frame: Frame }[] {
  const out: { t: number; frame: Frame }[] = [];
  for (let t = from; t < from + ms; t += step) out.push({ t, frame: w.frame(t, scale) });
  return out;
}

/** 떨어지거나 미끄러지는 것이 없을 때까지(길어야 limit ms) 돌리고 마지막 표본과 그 시각을 낸다. */
export function settle(w: World, from: number, scale = 1, limit = 10_000): { t: number; frame: Frame } {
  let t = from;
  let frame = w.frame(t, scale);
  while (frame.smooth) {
    t += STEP;
    if (t > from + limit) throw new Error("손님이 자리를 잡지 못한다");
    frame = w.frame(t, scale);
  }
  return { t, frame };
}

/** 손님 id의 그림들(그릴 목록에서 그 손님의 것). 손님 고양이는 품종이 방 고양이와 다를 때만 가릴 수 있어 이름으로 고른다. */
export const named = (frame: Frame, ...names: string[]) => frame.sprites.filter((sprite) => names.includes(sprite.name));
