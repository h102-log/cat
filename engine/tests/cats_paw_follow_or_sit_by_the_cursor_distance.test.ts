// 스펙: specs/2026-12-06-cursor-follow.md
// A4 엔진: 한 칸 안의 커서에는 앞발을, 1–3칸의 움직이는 커서에는 따라 걷기(벽 안, 커서가 움직이면 다시 겨눔)를 한다. 3칸을 넘으면
//    16도트 안에서 멈춰 커서 쪽을 보고 앉고, 커서가 다시 3칸 안에서 움직이면 따라온다. 빠른 커서에는 걷지 않고 고개만 돌린다
// D1 반응 구역은 방 전체이고, 커서와 지금 그려진 고양이 칸 사이의 거리(가로·세로 가운데 큰 쪽, 칸 단위)로 행동을 나눈다.
//    커서 근접 스펙 D10의 "많아야 24도트"를 바꾼다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { HOME_AT, homeOf, type At, type Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하고 1분이 지나 멈춘 뒤
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const CELL = atlas.cell;
// 넓은 방 하나. 제자리에서 양쪽 벽까지 476도트다
const WIDE: Rect = { x: 0, y: 0, w: 1000, h: 240 };
// 3칸(도트)
const FAR = TUNING.nearFollowCells * CELL;

const catOf = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat")!;
const roomOf = (frame: Frame) => frame.rooms[0];

function stage(cursor: Dot | null, at?: At): Room[] {
  return [{ runtime_id: "r1", rect: WIDE, ...(at && { at }), ...(cursor && { cursor }) }];
}

/** 제자리에서 잰 고양이의 가로 자리(도트, 배율 1). 왼쪽이 음수다. */
function awayOf(frame: Frame, at: At = HOME_AT): number {
  return catOf(frame).x - homeOf(WIDE, at, CELL).x;
}

/** 방이 1분 쉬어 멈추고 유휴 동작도 하지 않는 첫 틱. */
function rested(w: World, at?: At): number {
  w.setRooms(stage(null, at), 0);
  w.apply(session("a", "r1", "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; roomOf(w.frame(t, 1)).act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

function run(w: World, from: number, until: number): { t: number; frame: Frame }[] {
  const out = [];
  for (let t = from; t < until; t += STEP) out.push({ t, frame: w.frame(t, 1) });
  return out;
}

it("한 칸 안의 커서에는 앞발이 커서에 닿는 자리까지 다가가 휘두른다. 다가가는 거리는 24도트로 묶이지 않는다", () => {
  const w = world();
  const t0 = rested(w);
  // 칸 왼쪽 40도트: 한 칸 안이다. 쳐든 앞발 끝은 칸 앞쪽 변에서 nearReachDots 안쪽에 온다
  w.setRooms(stage({ x: -40, y: 24 }), t0);
  const ticks = run(w, t0, t0 + 4000);
  const to = -40 - TUNING.nearReachDots;
  const firstPaw = ticks.findIndex(({ frame }) => catOf(frame).name === "paw_swat");
  expect(firstPaw).toBeGreaterThan(0);
  expect(awayOf(ticks[firstPaw].frame)).toBe(to);
  expect(Math.abs(to)).toBeGreaterThan(24);
  for (const { frame } of ticks.slice(0, firstPaw)) {
    expect(awayOf(frame)).toBeLessThanOrEqual(0);
    expect(awayOf(frame)).toBeGreaterThanOrEqual(to);
  }
  const names = ticks.slice(0, firstPaw + 1).map(({ frame }) => catOf(frame).name).filter((name, i, all) => name !== all[i - 1]);
  expect(names).toEqual(["idle_loaf", "loaf_gaze", "walk_amble", "paw_swat"]);
});

it("1–3칸의 커서에는 따라 걷고, 걷는 동안 커서가 움직이면 다시 겨눠 그쪽으로 이어 걷는다", () => {
  const w = world();
  const t0 = rested(w);
  // 칸 왼쪽 100도트: 1–3칸 사이다
  w.setRooms(stage({ x: -100, y: 24 }), t0);
  const first = run(w, t0, t0 + 1500);
  expect(first.some(({ frame }) => catOf(frame).name === "walk_amble" && roomOf(frame).near === "walk")).toBe(true);
  // 걷는 동안 커서를 천천히(틱마다 4도트) 더 왼쪽으로 옮긴다
  const moving = [];
  for (let n = 1, t = t0 + 1500; n <= 8; n++, t += STEP) {
    w.setRooms(stage({ x: -100 - 4 * n, y: 24 }), t);
    moving.push({ t, frame: w.frame(t, 1) });
  }
  const second = run(w, t0 + 1500 + 8 * STEP, t0 + 7000);
  const ticks = [...first, ...moving, ...second];
  const to = -132 - TUNING.nearReachDots;
  const firstPaw = ticks.findIndex(({ frame }) => catOf(frame).name === "paw_swat");
  expect(firstPaw).toBeGreaterThan(0);
  expect(awayOf(ticks[firstPaw].frame)).toBe(to);
  // 앞발까지는 왼쪽으로만, 멈추지 않고 걷는다(다시 겨눠도 제자리로 돌아가거나 되돌아오지 않는다)
  let x = 0;
  for (const { frame } of ticks.slice(0, firstPaw)) {
    expect(awayOf(frame)).toBeLessThanOrEqual(x);
    expect(awayOf(frame)).toBeGreaterThanOrEqual(to);
    x = awayOf(frame);
  }
  for (const { frame } of ticks.slice(0, firstPaw)) {
    if (catOf(frame).name === "walk_amble") expect(catOf(frame).flip).toBe(false);
  }
});

it("따라 걷는 고양이는 벽을 넘지 않고, 닿지 못한 커서 쪽을 보고 앉는다", () => {
  const w = world();
  // 칸 왼쪽에서 벽까지 20도트가 남는 자리
  const free = WIDE.w - CELL;
  const at = { x: (20 + 0.5) / free, y: 1 };
  const t0 = rested(w, at);
  expect(homeOf(WIDE, at, CELL).x - WIDE.x).toBe(20);
  w.setRooms(stage({ x: -80, y: 24 }, at), t0);
  const ticks = run(w, t0, t0 + 2500);
  for (const { frame } of ticks) expect(awayOf(frame, at)).toBeGreaterThanOrEqual(-20);
  expect(ticks.some(({ frame }) => catOf(frame).name === "walk_amble")).toBe(true);
  const last = ticks[ticks.length - 1].frame;
  // sit_look 1번은 오른쪽을 본다. 왼쪽의 커서를 보려고 뒤집는다
  expect(catOf(last)).toMatchObject({ name: "sit_look", frame: 1, flip: true });
  expect(awayOf(last, at)).toBe(-20);
  expect(roomOf(last).near).toBe("sit");
});

it("커서가 3칸 넘게 멀어지면 16도트 안에서 멈춰 커서 쪽을 보고 앉고, 다시 3칸 안에서 움직이면 따라온다", () => {
  const w = world();
  const t0 = rested(w);
  let cursor: Dot = { x: -100, y: 24 };
  w.setRooms(stage(cursor), t0);
  let t = t0;
  for (; t < t0 + 1500; t += STEP) w.frame(t, 1);
  // 걷는 고양이보다 빠르게(초당 96도트, 2칸) 왼쪽으로 멀어지는 커서
  let stopFrom: number | undefined;
  for (; stopFrom === undefined; t += STEP) {
    if (t > t0 + 10_000) throw new Error("커서가 3칸 넘게 멀어지지 않는다");
    cursor = { x: cursor.x - 12, y: 24 };
    w.setRooms(stage(cursor), t);
    const frame = w.frame(t, 1);
    expect(catOf(frame).name).toBe("walk_amble");
    // 칸의 왼쪽 변에서 커서까지
    if (awayOf(frame) - cursor.x > FAR) stopFrom = awayOf(frame);
  }
  // 커서는 그 자리에 둔다. 많아야 16도트 더 가서 멈추고 커서 쪽(왼쪽)을 보고 앉는다
  const after = run(w, t, t + 2000);
  for (const { frame } of after) expect(awayOf(frame)).toBeGreaterThanOrEqual(stopFrom! - TUNING.nearStopDots);
  const sat = after[after.length - 1].frame;
  expect(catOf(sat)).toMatchObject({ name: "sit_look", frame: 1, flip: true });
  expect(roomOf(sat).near).toBe("sit");
  const sitAt = awayOf(sat);
  t += 2000;

  // 커서가 천천히 다가와 3칸 안에서 움직이면 다시 따라온다
  let walked = false;
  for (const end = t + 3000; t < end && !walked; t += STEP) {
    cursor = { x: Math.min(cursor.x + 12, sitAt - 60), y: 24 };
    w.setRooms(stage(cursor), t);
    const frame = w.frame(t, 1);
    walked = catOf(frame).name === "walk_amble";
  }
  expect(walked).toBe(true);
  const later = run(w, t, t + 1000);
  expect(Math.min(...later.map(({ frame }) => awayOf(frame)))).toBeLessThan(sitAt);
});

it("초당 6칸보다 빠른 커서에는 걷지 않고 고개만 돌린다", () => {
  const w = world();
  const t0 = rested(w);
  // 50ms마다 칸 왼쪽 100도트와 오른쪽 100도트(둘 다 1–3칸)를 오가는 커서
  const gazes = new Set<number>();
  for (let t = t0; t < t0 + 3000; t += 25) {
    if ((t - t0) % 50 === 0) w.setRooms(stage({ x: (t - t0) % 100 === 0 ? -100 : 100 + CELL, y: 24 }), t);
    const frame = w.frame(t, 1);
    const cat = catOf(frame);
    expect(["walk_amble", "paw_swat", "pounce"]).not.toContain(cat.name);
    expect(awayOf(frame)).toBe(0);
    if (cat.name === "loaf_gaze") gazes.add(cat.frame);
  }
  expect([...gazes].sort()).toEqual([0, 1]);
});

it("따라 걷다 커서가 빠르게 움직이면 그동안은 그 자리에서 멈춰 고개만 돌리고, 커서가 멈춘 뒤에는 거리대로 다시 반응한다", () => {
  const w = world();
  const t0 = rested(w);
  w.setRooms(stage({ x: -100, y: 24 }), t0);
  const walking = run(w, t0, t0 + 1500);
  expect(catOf(walking[walking.length - 1].frame).name).toBe("walk_amble");
  // 1초 동안 50ms마다 칸 오른쪽의 두 자리(100, 140)를 오가는 커서(초당 16칸쯤)
  const fast: Frame[] = [];
  let t = t0 + 1500;
  for (let n = 0; t < t0 + 2500; t += 25) {
    if ((t - t0 - 1500) % 50 === 0) w.setRooms(stage({ x: n++ % 2 === 0 ? 100 : 140, y: 24 }), t);
    fast.push(w.frame(t, 1));
  }
  const x = awayOf(fast[0]);
  expect(x).toBeLessThan(0);
  for (const frame of fast) {
    expect(awayOf(frame)).toBe(x);
    // loaf_gaze 1번은 오른쪽을 본다
    expect(catOf(frame)).toMatchObject({ name: "loaf_gaze", frame: 1 });
  }
  // 칸 오른쪽 1–3칸(120)에 멈춘다. 멈춘 커서는 빠르지 않으니 그쪽으로 따라 걸어가 앞발을 휘두른다
  w.setRooms(stage({ x: 120, y: 24 }), t);
  const gap = 120 - (x + CELL) + 1;
  expect(gap).toBeGreaterThan(CELL);
  expect(gap).toBeLessThanOrEqual(FAR);
  const after = run(w, t, t + 6000);
  const firstWalk = after.findIndex(({ frame }) => catOf(frame).name === "walk_amble");
  expect(firstWalk).toBeGreaterThanOrEqual(0);
  // 걷기는 커서가 멈추고 TUNING.nearSpeedMs[1] 뒤 첫 표본에 시작한다
  expect(after[firstWalk].t - t).toBeLessThanOrEqual(TUNING.nearSpeedMs[1] + STEP);
  // walk_amble은 머리가 왼쪽이라 오른쪽으로 걸을 때 뒤집는다
  expect(catOf(after[firstWalk].frame).flip).toBe(true);
  const paw = after.find(({ frame }) => catOf(frame).name === "paw_swat");
  expect(paw).toBeDefined();
  expect(awayOf(paw!.frame)).toBe(120 - (CELL - TUNING.nearReachDots));
});

it("빠르게 와서 한 칸 안에 멈춘 커서에도 다가가 앞발을 휘두르고, 0.8초 가만두면 덮친다", () => {
  // 50ms마다 20도트(초당 8칸쯤)로 와서 칸 왼쪽 40도트에 멈추는 커서, 방 오른쪽 멀리서 한 번에 칸 왼쪽 20도트로 휙 옮겨 와 멈추는 커서
  const paths: [string, [number, Dot][]][] = [
    ["초당 8칸으로 와서", [[0, { x: -120, y: 24 }], [50, { x: -100, y: 24 }], [100, { x: -80, y: 24 }], [150, { x: -60, y: 24 }], [200, { x: -40, y: 24 }]]],
    ["한 번에 휙 와서", [[0, { x: 300, y: 24 }], [50, { x: -20, y: 24 }]]],
  ];
  for (const [label, path] of paths) {
    const w = world();
    const t0 = rested(w);
    const names: string[] = [];
    for (let dt = 0, i = 0; dt <= 7000; dt += 25) {
      while (i < path.length && path[i][0] <= dt) w.setRooms(stage(path[i][1]), t0 + path[i++][0]);
      const name = catOf(w.frame(t0 + dt, 1)).name;
      if (names[names.length - 1] !== name) names.push(name);
    }
    expect(names, label).toContain("paw_swat");
    expect(names, label).toContain("pounce");
    expect(names.indexOf("pounce"), label).toBeGreaterThan(names.indexOf("paw_swat"));
  }
});
