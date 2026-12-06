// 스펙: specs/2026-12-06-cursor-follow.md
// D3 놀고 난 고양이가 제자리에서 4도트 넘게 떨어져 있으면 반은 그 자리에 눌러앉는다. 세션 상태가 바뀌거나 `!`·옆방 구경이 되면
//    달려 돌아오고, 그 창의 다음 유휴 동작 차례에는 걸어서 제자리로 돌아간다
// A4 1–3칸의 움직이는 커서에는 따라 걷기(벽 안)를 한다
// 방이 좁아지면(분할선 이동, 분할) 커서에 반응하던·눌러앉은·걸어 돌아가던 고양이의 자리가 벽 밖이 될 수 있다. 그때도 방 밖에
// 그리지 않고, 벽으로 순간이동하지 않고 벽 안에서 달려 돌아온다 (순간이동 없애기: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1)
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { HOME_AT, homeOf, type Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const CELL = atlas.cell;
// 넓은 r1과 그 오른쪽 r2. r1은 분할선을 옮겨 300px로 줄이거나, 새 방 r5가 생기며 반으로 줄인다
const WIDE: Rect = { x: 0, y: 0, w: 800, h: 300 };
const R2: Rect = { x: 806, y: 0, w: 800, h: 300 };
const NARROW: Rect = { x: 0, y: 0, w: 300, h: 300 };
const HALF: Rect = { x: 0, y: 0, w: 397, h: 300 };
const R5: Rect = { x: 403, y: 0, w: 397, h: 300 };
const SAMPLE = 10;

const r1Cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < R2.x)!;
const r1 = (frame: Frame) => frame.rooms.find((each) => each.runtime_id === "r1")!;

function stage(rect: Rect, cursor: Dot | null, split = false): Room[] {
  return [
    { runtime_id: "r1", rect, ...(cursor && { cursor }) },
    { runtime_id: "r2", rect: R2 },
    ...(split ? [{ runtime_id: "r5", rect: R5 }] : []),
  ];
}

function rolling(): { w: World; roll: { value: number } } {
  const roll = { value: 0 };
  return { w: world(() => 0, () => roll.value), roll };
}

/** r1에 쉬는 세션을 두고(r2는 잔다) r1이 1분 쉬어 멈춘 뒤 유휴 동작을 하지 않는 첫 틱. */
function rested(w: World): number {
  w.setRooms(stage(WIDE, null), 0);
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

/**
 * 첫 굴림이 value인 고양이를 커서로 천천히(초당 1칸쯤) 왼쪽으로 끌고 가, 제자리에서 200도트 넘게 떠난 표본의 시각을 낸다.
 * 0.55는 따라오기이고 반응이 끝나면 눌러앉고, 0.3은 따라오기이고 걸어서 돌아간다. 커서는 그 자리에 둔다
 */
function lured(w: World, roll: { value: number }, value: number): number {
  let t = rested(w);
  const home = homeOf(WIDE, HOME_AT, CELL).x;
  roll.value = value;
  for (let x = -30; ; x -= 4) {
    w.setRooms(stage(WIDE, { x, y: 24 }), t);
    for (const end = t + 100; t < end; t += SAMPLE) {
      if (r1Cat(w.frame(t, 1)).x - home < -200) return t;
      roll.value = 0;
    }
    if (x < -600) throw new Error("고양이가 따라오지 않는다");
  }
}

/** 방을 바꾼 뒤 3초 동안 SAMPLE마다 뜬 표본. 오버레이는 방이 바뀌면 커서를 지운다 */
function narrowed(w: World, t: number, rect: Rect, split = false): Frame[] {
  w.setRooms(stage(rect, null, split), t);
  const out = [];
  for (let at = t; at < t + 3000; at += SAMPLE) out.push(w.frame(at, 1));
  return out;
}

/** 모든 표본에서 고양이 칸이 방 안이고, 표본 사이의 가로 이동이 달려 돌아오는 빠르기를 넘지 않으며, 끝에는 제자리에 있다. */
function staysInside(frames: Frame[], rect: Rect, label: string): void {
  const home = homeOf(rect, HOME_AT, CELL).x;
  // 달려 돌아오는 빠르기는 우다다와 같고, 그 빠르기로 TUNING.dashMaxMs를 넘길 거리면 그 시간에 맞춰 더 빨리 달린다
  const farthest = Math.max(home - rect.x, rect.x + rect.w - home - CELL);
  const dash = Math.max(TUNING.zoomiesDotsPerSec, (farthest * 1000) / TUNING.dashMaxMs);
  const most = Math.ceil((dash * SAMPLE) / 1000) + 1;
  frames.forEach((frame, i) => {
    const x = r1Cat(frame).x;
    expect(x, `${label} ${i * SAMPLE}ms`).toBeGreaterThanOrEqual(rect.x);
    expect(x + CELL, `${label} ${i * SAMPLE}ms`).toBeLessThanOrEqual(rect.x + rect.w);
    if (i > 0) expect(Math.abs(x - r1Cat(frames[i - 1]).x), `${label} ${i * SAMPLE}ms`).toBeLessThanOrEqual(most);
  });
  const last = frames[frames.length - 1];
  expect(r1Cat(last).x, label).toBe(home);
  expect(r1(last).dash, label).toBeUndefined();
}

it("커서에 반응해 떠나 있던 고양이는 방이 좁아져 벽 밖이 되면 반응을 그만두고 벽 안에서 달려 돌아온다", () => {
  for (const value of [0.55, 0.3]) {
    for (const [label, rect, split] of [["분할선 이동", NARROW, false], ["분할", HALF, true]] as const) {
      const { w, roll } = rolling();
      const t = lured(w, roll, value);
      expect(r1(w.frame(t, 1)).near).toBeDefined();
      const frames = narrowed(w, t, rect, split);
      expect(r1(frames[0]).near, `${label} ${value}`).toBeUndefined();
      expect(r1(frames[0]).dash, `${label} ${value}`).toBe(true);
      staysInside(frames, rect, `${label} ${value}`);
    }
  }
});

it("놀고 난 자리에 눌러앉은 고양이는 방이 좁아져 벽 밖이 되면 벽 안에서 달려 돌아온다", () => {
  for (const [label, rect, split] of [["분할선 이동", NARROW, false], ["분할", HALF, true]] as const) {
    const { w, roll } = rolling();
    let t = lured(w, roll, 0.55);
    // 커서를 둔 채 싫증 내 그 자리에 눌러앉는다
    for (; r1(w.frame(t, 1)).near !== undefined; t += STEP) if (t > 600_000) throw new Error("반응이 끝나지 않는다");
    expect(r1(w.frame(t, 1)).stay).toBe(true);
    const frames = narrowed(w, t, rect, split);
    expect(r1(frames[0]).stay, label).toBeUndefined();
    expect(r1(frames[0]).dash, label).toBe(true);
    staysInside(frames, rect, label);
  }
});

it("눌러앉았다 걸어 돌아가던 고양이는 방이 좁아져 벽 밖이 되면 벽 안에서 달려 돌아온다", () => {
  const { w, roll } = rolling();
  let t = lured(w, roll, 0.55);
  for (; r1(w.frame(t, 1)).near !== undefined; t += STEP) if (t > 600_000) throw new Error("반응이 끝나지 않는다");
  for (; !r1(w.frame(t, 1)).homing; t += STEP) if (t > 800_000) throw new Error("다음 유휴 동작 차례가 오지 않는다");
  const frames = narrowed(w, t + STEP, NARROW);
  expect(r1(frames[0]).homing).toBeUndefined();
  expect(r1(frames[0]).dash).toBe(true);
  staysInside(frames, NARROW, "걸어 돌아가던");
});

it("방이 좁아져도 벽 안에 있는 고양이는 하던 반응과 눌러앉기를 잇는다", () => {
  const { w, roll } = rolling();
  let t = lured(w, roll, 0.55);
  for (; r1(w.frame(t, 1)).near !== undefined; t += STEP) if (t > 600_000) throw new Error("반응이 끝나지 않는다");
  const before = r1Cat(w.frame(t, 1)).x - homeOf(WIDE, HOME_AT, CELL).x;
  // 오른쪽 벽만 당겨 r1이 좁아진다. 왼쪽 벽까지는 그대로 남는다
  const rect = { ...WIDE, w: 760 };
  const frames = narrowed(w, t, rect);
  const home = homeOf(rect, HOME_AT, CELL).x;
  expect(before).toBeGreaterThanOrEqual(-(home - rect.x));
  for (const frame of frames) {
    expect(r1(frame).stay).toBe(true);
    expect(r1Cat(frame).x - home).toBe(before);
  }
});
