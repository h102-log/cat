// 스펙: specs/2026-12-06-cursor-proximity.md
// A4 커서가 칸 위에서 1.2초 가만있으면 `loaf_blink` 1번과 `bubble_heart`를 앵커 자리에 1.5초 띄운다. 한 번 반응하는 동안
//    두 번 띄우지 않고, 움직이면 1.2초를 다시 센다
// D4 ♥는 '마우스 올려 두기'다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
const r1Cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;
const heartOf = (frame: Frame) => frame.sprites.find((sprite) => sprite.name === "bubble_heart");

function roomsWith(cursor: Dot | null): Room[] {
  return [{ runtime_id: "r1", rect: RECTS.r1, ...(cursor && { cursor }) }, { runtime_id: "r2", rect: RECTS.r2 }];
}

function rested(w: World): number {
  w.setRooms(roomsWith(null), 0);
  w.apply(session("a", "r1", "idle"));
  // [의도] r2에는 세션을 두지 않는다(잔다). 그래야 r1만 쉬는 고양이다
  // [이유] 전에는 생각 중인 세션을 두었는데, 좌우 옆방이 60초 넘게 쉬지 않으면 쉬는 r1이 그 벽까지 달려가 구경하게 되어
  //        이 테스트가 보는 제자리의 r1이 없어진다 (specs/2026-12-06-neighbor-cats.md D3)
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; r1(w.frame(t, 1)).act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

/** from부터 until 전까지 ♥가 보인 틱들. */
function hearts(w: World, from: number, until: number): { t: number; frame: Frame }[] {
  const out = [];
  for (let t = from; t < until; t += STEP) {
    const frame = w.frame(t, 1);
    if (heartOf(frame)) out.push({ t, frame });
  }
  return out;
}

it("칸 위에 가만둔 커서: 1.2초 뒤 눈을 감고 ♥를 앵커 자리에 1.5초 띄운다. 그동안 고양이는 제자리를 떠나지 않는다", () => {
  const w = world();
  const t0 = rested(w);
  w.setRooms(roomsWith({ x: 24, y: 24 }), t0);
  const ticks = [];
  for (let t = t0; t < t0 + 6000; t += STEP) ticks.push({ t, frame: w.frame(t, 1) });
  const shown = ticks.filter(({ frame }) => heartOf(frame));
  expect(shown.length).toBeGreaterThan(0);
  const first = shown[0].t;
  const last = shown[shown.length - 1].t;
  expect(first).toBe(t0 + Math.ceil(TUNING.heartHoverMs / STEP) * STEP);
  expect(last - first).toBeGreaterThanOrEqual(TUNING.heartShowMs - 2 * STEP);
  expect(last - first).toBeLessThan(TUNING.heartShowMs);
  const [ax, ay] = atlas.anchors.loaf_blink.bubble_heart[1];
  for (const { frame } of shown) {
    expect(r1Cat(frame)).toMatchObject({ name: "loaf_blink", frame: 1, x: HOME.x, y: HOME.y });
    expect(heartOf(frame)).toMatchObject({ x: HOME.x + ax, y: HOME.y + ay, flip: false });
    expect(r1(frame)).toMatchObject({ situation: "A2", near: "heart" });
  }
  // 칸 위의 커서에는 걷거나 앞발을 들지 않는다
  for (const { frame } of ticks) {
    const cat = r1Cat(frame);
    expect(cat.x).toBe(HOME.x);
    expect(["walk_amble", "paw_swat"]).not.toContain(cat.name);
  }
});

it("칸 위에서 움직이면 1.2초를 다시 센다", () => {
  const w = world();
  const t0 = rested(w);
  w.setRooms(roomsWith({ x: 24, y: 24 }), t0);
  expect(hearts(w, t0, t0 + 1000)).toEqual([]);
  w.setRooms(roomsWith({ x: 28, y: 24 }), t0 + 1000);
  const shown = hearts(w, t0 + 1000, t0 + 4000);
  expect(shown[0].t).toBe(t0 + 1000 + Math.ceil(TUNING.heartHoverMs / STEP) * STEP);
});

it("한 번 반응하는 동안에는 ♥를 한 번만 띄우고, 반응이 끝난 뒤 다시 움직여 올려 두면 또 띄운다", () => {
  const w = world();
  const t0 = rested(w);
  w.setRooms(roomsWith({ x: 24, y: 24 }), t0);
  expect(hearts(w, t0, t0 + 3000).length).toBeGreaterThan(0);
  // ♥가 끝난 뒤 같은 반응 안에서 칸 위로 조금 움직여 다시 가만둔다
  w.setRooms(roomsWith({ x: 20, y: 24 }), t0 + 3000);
  expect(hearts(w, t0 + 3000, t0 + 5500)).toEqual([]);
  // 싫증 내고 반응이 끝나면(마지막 움직임에서 3초) 놓아 둔 커서에는 다시 반응하지 않는다
  expect(hearts(w, t0 + 5500, t0 + 12_000)).toEqual([]);
  expect(r1(w.frame(t0 + 12_000, 1)).near).toBeUndefined();
  // 다시 움직이면 새 반응이다
  w.setRooms(roomsWith({ x: 24, y: 28 }), t0 + 12_000);
  expect(hearts(w, t0 + 12_000, t0 + 15_000).length).toBeGreaterThan(0);
});
