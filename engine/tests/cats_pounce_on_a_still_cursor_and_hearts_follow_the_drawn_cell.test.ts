// 스펙: specs/2026-12-06-cursor-follow.md
// A5 엔진: 한 칸 안에 0.8초 가만둔 커서에는 웅크렸다 덮치고(반응마다 많아야 2번), 칸 위에 가만둔 커서의 ♥는 지금 그려진 칸을
//    기준으로 뜬다
// D1 한 칸 안이면 지금처럼 앞발을 휘두르고, 커서가 0.8초 가만있으면 웅크렸다 덮친다
// D6 `pounce`는 0 웅크림, 1 엉덩이 씰룩, 2 뛰어듦이다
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
const WIDE: Rect = { x: 0, y: 0, w: 1000, h: 240 };
const HOME = homeOf(WIDE, HOME_AT, CELL);

const catOf = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat")!;
const heartOf = (frame: Frame) => frame.sprites.find((sprite) => sprite.name === "bubble_heart");
const awayOf = (frame: Frame) => catOf(frame).x - HOME.x;

function stage(cursor: Dot | null): Room[] {
  return [{ runtime_id: "r1", rect: WIDE, ...(cursor && { cursor }) }];
}

function rested(w: World): number {
  w.setRooms(stage(null), 0);
  w.apply(session("a", "r1", "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms[0].act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

function run(w: World, from: number, until: number): { t: number; frame: Frame }[] {
  const out = [];
  for (let t = from; t < until; t += STEP) out.push({ t, frame: w.frame(t, 1) });
  return out;
}

/** 덮치기를 시작한 표본들의 번호. */
function pounceStarts(ticks: { frame: Frame }[]): number[] {
  return ticks.flatMap(({ frame }, i) => (catOf(frame).name === "pounce" && (i === 0 || catOf(ticks[i - 1].frame).name !== "pounce") ? [i] : []));
}

it("한 칸 안에 가만둔 커서: 앞발을 휘두른 뒤 0.8초가 지나 있으면 웅크렸다 엉덩이를 씰룩이고 커서 쪽으로 몇 도트 뛰어든다", () => {
  const w = world();
  const t0 = rested(w);
  w.setRooms(stage({ x: -20, y: 24 }), t0);
  const ticks = run(w, t0, t0 + 5000);
  const starts = pounceStarts(ticks);
  expect(starts.length).toBe(1);
  const start = starts[0];
  // 앞발이 먼저다
  expect(ticks.slice(0, start).some(({ frame }) => catOf(frame).name === "paw_swat")).toBe(true);
  expect(ticks[start].t).toBeGreaterThanOrEqual(t0 + TUNING.pounceStillMs);
  expect(ticks[start].frame.rooms[0].near).toBe("pounce");
  const pouncing = ticks.slice(start).filter(({ frame }) => catOf(frame).name === "pounce");
  // 웅크림(0) → 씰룩(1) → 뛰어듦(2) 차례이고, 뛰어들기 전에는 제자리에서, 뛰어들 때는 커서 쪽(왼쪽)으로 옮긴다
  const order = pouncing.map(({ frame }) => catOf(frame).frame).filter((frame, i, all) => frame !== all[i - 1]);
  expect(order[0]).toBe(0);
  expect(order).toContain(1);
  expect(order[order.length - 1]).toBe(2);
  expect(order.indexOf(1)).toBeLessThan(order.indexOf(2));
  const from = awayOf(pouncing[0].frame);
  for (const { frame } of pouncing) {
    const cat = catOf(frame);
    expect(cat.flip).toBe(false);
    if (cat.frame !== 2) expect(awayOf(frame)).toBe(from);
  }
  const landed = awayOf(pouncing[pouncing.length - 1].frame);
  expect(landed).toBeLessThan(from);
  expect(from - landed).toBeLessThanOrEqual(TUNING.pounceLeapDots);
  // 덮치기 동안에는 화면이 갱신될 때마다 표본을 뜬다(뛰어들며 가로로 옮긴다)
  for (const { frame } of pouncing) expect(frame.smooth).toBe(true);
});

it("한 번 반응하는 동안 덮치기는 많아야 두 번이다", () => {
  const w = world();
  const t0 = rested(w);
  const ticks: { t: number; frame: Frame }[] = [];
  let t = t0;
  let cursor: Dot = { x: -20, y: 24 };
  w.setRooms(stage(cursor), t);
  // 2.5초마다 고양이 칸 왼쪽 20(또는 24)도트 쪽으로 커서를 천천히(틱마다 4도트) 옮기고 가만둔다. 한 칸 안에 0.8초 넘게 가만둔
  // 커서가 여러 번 생기고, 커서가 계속 움직이므로 반응이 끝나지 않는다
  for (let n = 0; n < 8; n++) {
    let target = n === 0 ? cursor.x : awayOf(ticks[ticks.length - 1].frame) - 20 - 4 * (n % 2);
    if (target === cursor.x && n > 0) target -= 8;
    for (const end = t + 2500; t < end; t += STEP) {
      if (cursor.x !== target) {
        cursor = { x: cursor.x + Math.sign(target - cursor.x) * Math.min(4, Math.abs(target - cursor.x)), y: 24 };
        w.setRooms(stage(cursor), t);
      }
      const frame = w.frame(t, 1);
      expect(frame.rooms[0].near).toBeDefined();
      ticks.push({ t, frame });
    }
  }
  expect(pounceStarts(ticks).length).toBe(TUNING.nearPounces);
  expect(TUNING.nearPounces).toBe(2);
});

it("칸 위에 가만둔 커서의 ♥는 지금 그려진 칸에 뜨고, 고양이는 그 자리에 있다", () => {
  const w = world();
  const t0 = rested(w);
  // 1–3칸 왼쪽의 커서를 따라가 앞발을 휘두르기 시작할 때까지
  w.setRooms(stage({ x: -100, y: 24 }), t0);
  let t = t0;
  let frame = w.frame(t, 1);
  for (; catOf(frame).name !== "paw_swat"; frame = w.frame(t, 1)) {
    t += STEP;
    if (t > t0 + 10_000) throw new Error("앞발을 휘두르지 않는다");
  }
  const x = awayOf(frame);
  expect(x).toBeLessThan(-48);
  // 그려진 칸의 가운데에 커서를 올려 두고 가만둔다
  t += STEP;
  w.setRooms(stage({ x: x + 24, y: 24 }), t);
  // 싫증 내고 돌아가기 전까지
  const ticks = run(w, t, t + TUNING.nearBoredMs);
  const shown = ticks.filter(({ frame: each }) => heartOf(each));
  expect(shown.length).toBeGreaterThan(0);
  expect(shown[0].t).toBe(t + Math.ceil(TUNING.heartHoverMs / STEP) * STEP);
  const [ax, ay] = atlas.anchors.loaf_blink.bubble_heart[1];
  for (const { frame: each } of shown) {
    expect(catOf(each)).toMatchObject({ name: "loaf_blink", frame: 1, x: HOME.x + x, y: HOME.y });
    expect(heartOf(each)).toMatchObject({ x: HOME.x + x + ax, y: HOME.y + ay });
    expect(each.rooms[0].near).toBe("heart");
  }
  // 그동안 자리를 옮기지 않는다
  for (const { frame: each } of ticks) expect(awayOf(each)).toBe(x);
});
