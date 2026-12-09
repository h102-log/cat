// 스펙: specs/2026-12-06-neighbor-cats.md
// A2 엔진: 좌우 이웃 짝이 쉬면 유휴 동작 차례에 정해진 비율로 짝 동작을 하고(차례 하나로 셈), 둘이 분할선 쪽 벽으로 달려가 마주 보고
//    코 인사나 앞발 톡을 2초 한 뒤 달려 돌아온다. 위아래 이웃, 높이 차가 칸보다 큰 짝, 쉬지 않는 고양이는 하지 않는다
// D1 같은 WT 창에서 좌우로 맞닿은 두 방의 고양이가 둘 다 쉬고 제자리 높이 차이가 칸 한 변 이내이면 "짝"이다. 그 창의 유휴 동작 차례에
//    짝이 있으면 정해진 비율(시작값 0.35)로 혼자 하는 동작 대신 짝 동작을 하고, 이것을 유휴 동작 차례 하나로 센다
// D2 짝 동작은 두 고양이가 분할선 쪽 벽까지 달려가(달려 돌아오기와 같은 빠르기·상한) 서로 마주 보고, 코 인사(`nose_boop`) 또는 앞발 톡
//    (`paw_tap`: 한 마리가 앞발을 내밀고 다른 한 마리는 그쪽을 보고 앉음) 가운데 하나를 2초 하고 달려 돌아온다. 종류와 앞발을 내미는
//    쪽은 유휴 동작의 난수로 고른다
// D4 위아래로 맞닿은 이웃은 짝 동작을 하지 않는다. 수면(A1) 고양이도 하지 않는다
// D5 nose_boop·paw_tap은 오른쪽을 보고 그렸다(왼쪽이면 엔진이 뒤집음). 프레임 시간은 둘 다 250ms다
// D6 달리는 동안만 초당 30번까지 표본을 뜬다
// 스펙: specs/2026-12-07-zoomies-back-and-forth-steady-run.md
// D2 모든 달리기는 늘 초당 96도트이고 걸리는 시간의 상한이 없다. 분할선 쪽 벽까지 달려가고 돌아오는 데 거리만큼 걸린다
// D5 짝 동작의 비율을 0.1로 낮췄다
import { expect, it } from "vitest";
import { homeOf, type At, type Rect } from "../src/rooms";
import { oneShotMs, runMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면)
const SCREEN = 1000 / 144;
// 입주 상자(C1)가 끝나 쉬기 시작하는 시각
const RESTING = oneShotMs("C1", FRAME_MS);
const CELL = atlas.cell;
/** 배율 scale에서 제자리(방 아랫변 가운데)부터 분할선 쪽 벽까지 초당 96도트로 달리는 시간. 배율 1은 176도트, 2는 76도트다 */
const runFor = (scale = 1) => runMs((RECTS.r1.w - CELL * scale) / 2 / scale);
const RUN_MS = runFor();

const roomOf = (frame: Frame, id: string) => frame.rooms.find((room) => room.runtime_id === id)!;
/** 방 rect 안에 왼쪽 변이 있는 고양이. 이웃 방의 고양이와 가른다 */
const catIn = (frame: Frame, rect: Rect): Sprite =>
  frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x >= rect.x && sprite.x < rect.x + rect.w && sprite.y >= rect.y && sprite.y < rect.y + rect.h)!;
const home = (rect: Rect, at: At = { x: 0.5, y: 1 }, scale = 1) => homeOf(rect, at, CELL * scale);

/** values를 차례로 내고, 다 내면 rest를 낸다. 유휴 동작의 난수(dice)를 정해 둔다. */
function script(values: number[], rest = 0): () => number {
  const left = [...values];
  return () => left.shift() ?? rest;
}

/** 방 목록 layout에 sessions의 방마다 쉬는 세션을 둔 World. */
function resting(dice: () => number, layout: Room[], sessions = layout.map((room) => room.runtime_id)): World {
  const w = world(() => 0, dice);
  w.setRooms(layout, 0);
  sessions.forEach((id, i) => w.apply(session(`s${i}`, id, "idle")));
  return w;
}

const pair: Room[] = [
  { runtime_id: "r1", rect: RECTS.r1 },
  { runtime_id: "r2", rect: RECTS.r2 },
];

/** 짝 동작이 시작되는 첫 틱까지 격자로 돌린다. 그 틱의 시각을 낸다. */
function untilPair(w: World, scale = 1, within = 120_000): number {
  for (let t = 0; t < within; t += STEP) if (w.frame(t, scale).rooms.some((room) => room.pair !== undefined)) return t;
  throw new Error("짝 동작이 시작되지 않는다");
}

interface Sample {
  t: number;
  frame: Frame;
}

/** from부터 ms 동안 화면 주사율로 뜬 표본들. */
function sample(w: World, from: number, ms: number, scale = 1): Sample[] {
  const out: Sample[] = [];
  for (let t = from; t < from + ms; t += SCREEN) out.push({ t, frame: w.frame(t, scale) });
  return out;
}

// [의도] 비율은 0.1이다. 나머지는 스펙의 시작값 그대로다
// [이유] specs/2026-12-07-zoomies-back-and-forth-steady-run.md D5. 달리기가 늘 초당 96도트가 되어 다시 그리기 예산을 넘지 않게
//        0.35에서 낮췄다(neighbor_cats_keep_the_idle_redraw_budget.test.ts)
it("짝 동작의 수치: 비율 0.1, 2초, 새 그림의 프레임 시간 250ms", () => {
  expect(TUNING.pairChance).toBe(0.1);
  expect(TUNING.pairMs).toBe(2000);
  expect(FRAME_MS.nose_boop).toBe(250);
  expect(FRAME_MS.paw_tap).toBe(250);
  expect(atlas.actions.nose_boop.frames).toBe(2);
  expect(atlas.actions.paw_tap.frames).toBe(2);
});

it("D1: 짝이 있는 창의 유휴 동작 차례에 비율 굴림이 1 − 0.1 이상이면 짝 동작을, 아니면 혼자 하는 동작 하나를 한다", () => {
  // 굴림: 간격(45초), 비율, 짝 고르기, 종류
  const paired = resting(script([0, 1 - TUNING.pairChance, 0, 0.2]), pair);
  const t = untilPair(paired);
  const turn = paired.frame(t, 1);
  expect(roomOf(turn, "r1")).toMatchObject({ situation: "A2", pair: "run" });
  expect(roomOf(turn, "r2")).toMatchObject({ situation: "A2", pair: "run" });
  expect(turn.rooms.every((room) => room.act === undefined)).toBe(true);

  const alone = resting(script([0, 1 - TUNING.pairChance - 0.01]), pair);
  let acted = 0;
  for (let u = 0; u < 120_000 && !acted; u += STEP) {
    const frame = alone.frame(u, 1);
    expect(frame.rooms.every((room) => room.pair === undefined)).toBe(true);
    if (frame.rooms.some((room) => room.act !== undefined)) acted = u;
  }
  expect(acted).toBeGreaterThan(0);
});

for (const scale of [1, 2]) {
  it(`A2·D2 (배율 ${scale}) 코 인사: 둘이 분할선 쪽 벽까지 초당 96도트로 달려가 칸 변을 벽에 대고 마주 보고, 2초 코를 맞댄 뒤 달려 돌아온다`, () => {
    const RUN_MS = runFor(scale);
    const w = resting(script([0, 0.9, 0, 0.2]), pair);
    const t = untilPair(w, scale);
    const [west, east] = [home(RECTS.r1, undefined, scale), home(RECTS.r2, undefined, scale)];
    const size = CELL * scale;
    const samples = sample(w, t, RUN_MS + TUNING.pairMs + RUN_MS + 500, scale);

    // 달려가기: 왼쪽 방 고양이는 오른쪽으로(머리가 왼쪽인 그림을 뒤집음), 오른쪽 방 고양이는 왼쪽으로. 뒤로 가지 않고 벽을 넘지 않는다
    const running = samples.filter(({ t: u }) => u < t + RUN_MS);
    let [lastWest, lastEast] = [west.x, east.x];
    for (const { frame } of running) {
      expect(frame.rooms.map((room) => room.pair)).toEqual(["run", "run"]);
      expect(frame.smooth).toBe(true);
      expect(frame.pace).toBe(1000 / TUNING.moveFps);
      const [a, b] = [catIn(frame, RECTS.r1), catIn(frame, RECTS.r2)];
      expect(a).toMatchObject({ name: "zoomies_run", flip: true, y: west.y });
      expect(b).toMatchObject({ name: "zoomies_run", flip: false, y: east.y });
      expect(a.x).toBeGreaterThanOrEqual(lastWest);
      expect(b.x).toBeLessThanOrEqual(lastEast);
      expect(a.x + size).toBeLessThanOrEqual(RECTS.r1.x + RECTS.r1.w);
      expect(b.x).toBeGreaterThanOrEqual(RECTS.r2.x);
      [lastWest, lastEast] = [a.x, b.x];
    }

    // 둘 다 닿으면 2초 동안 마주 보고 코 인사. 왼쪽 고양이는 그대로, 오른쪽 고양이는 뒤집는다. 프레임은 TUNING.boopFrames 차례다
    const booping = samples.filter(({ t: u }) => u >= t + RUN_MS && u < t + RUN_MS + TUNING.pairMs);
    expect(booping.length).toBeGreaterThan(0);
    for (const { t: u, frame } of booping) {
      expect(frame.rooms.map((room) => room.pair)).toEqual(["boop", "boop"]);
      expect(frame.smooth).toBe(false);
      const beat = TUNING.boopFrames[Math.floor((u - t - RUN_MS) / FRAME_MS.nose_boop)];
      expect(catIn(frame, RECTS.r1)).toMatchObject({ name: "nose_boop", frame: beat, flip: false, x: RECTS.r1.x + RECTS.r1.w - size, y: west.y });
      expect(catIn(frame, RECTS.r2)).toMatchObject({ name: "nose_boop", frame: beat, flip: true, x: RECTS.r2.x, y: east.y });
    }

    // 그 뒤로 둘이 함께 같은 빠르기로 달려 돌아와 제자리에서 쉰다
    const back = samples.filter(({ t: u }) => u >= t + RUN_MS + TUNING.pairMs + STEP);
    const homeAt = back.find(({ frame }) => catIn(frame, RECTS.r1).x === west.x && catIn(frame, RECTS.r2).x === east.x)!;
    expect(homeAt).toBeDefined();
    expect(homeAt.t - (t + RUN_MS + TUNING.pairMs)).toBeLessThanOrEqual(RUN_MS + 2 * STEP);
    for (const { frame } of back.filter(({ t: u }) => u < homeAt.t)) {
      expect(frame.rooms.map((room) => room.dash)).toEqual([true, true]);
      expect(frame.rooms.map((room) => room.pair)).toEqual([undefined, undefined]);
      expect(catIn(frame, RECTS.r1)).toMatchObject({ name: "zoomies_run", flip: false });
      expect(catIn(frame, RECTS.r2)).toMatchObject({ name: "zoomies_run", flip: true });
    }
    for (const { frame } of back.filter(({ t: u }) => u >= homeAt.t)) {
      expect(frame.rooms.every((room) => room.situation === "A2" && room.pair === undefined && room.dash === undefined)).toBe(true);
      expect(catIn(frame, RECTS.r1).name).toBe("idle_loaf");
      expect(catIn(frame, RECTS.r2).name).toBe("idle_loaf");
    }
  });
}

for (const [label, roll, tapper, looker] of [
  ["왼쪽 방", 0.2, "r1", "r2"],
  ["오른쪽 방", 0.8, "r2", "r1"],
] as const) {
  it(`A2·D2 앞발 톡: 굴림이 ${roll}이면 ${label} 고양이가 분할선 쪽으로 앞발을 내밀고, 짝은 그쪽을 보고 앉는다(sit_look 1)`, () => {
    // 굴림: 간격, 비율, 짝 고르기, 종류(앞발 톡), 앞발을 내미는 쪽
    const w = resting(script([0, 0.9, 0, 0.7, roll]), pair);
    const t = untilPair(w);
    const acting = sample(w, t + RUN_MS, TUNING.pairMs);
    const facing = { r1: { rect: RECTS.r1, flip: false, x: RECTS.r1.x + RECTS.r1.w - CELL }, r2: { rect: RECTS.r2, flip: true, x: RECTS.r2.x } };
    const beats: number[] = [];
    for (const { t: u, frame } of acting) {
      expect(frame.rooms.map((room) => room.pair)).toEqual(["tap", "tap"]);
      const paw = catIn(frame, facing[tapper].rect);
      expect(paw).toMatchObject({ name: "paw_tap", flip: facing[tapper].flip, x: facing[tapper].x });
      expect(paw.frame).toBe(TUNING.tapFrames[Math.floor((u - t - RUN_MS) / FRAME_MS.paw_tap)]);
      if (beats.at(-1) !== paw.frame) beats.push(paw.frame);
      expect(catIn(frame, facing[looker].rect)).toMatchObject({ name: "sit_look", frame: 1, flip: facing[looker].flip, x: facing[looker].x });
    }
    // 앞발을 들었다 톡 치기를 되풀이한다
    expect(beats.filter((beat) => beat === 1).length).toBeGreaterThan(1);
  });
}

it("A2·D1: 짝 동작은 유휴 동작 차례 하나다 — 그동안 다른 동작은 없고, 다음 차례는 둘 다 제자리에 달려 돌아온 뒤 10–20초에 온다", () => {
  // 처음 차례는 짝 동작(코 인사)이고 그 뒤로는 굴림이 0이라, 다음 간격은 하한이고 다음 차례는 혼자 하는 동작이다.
  // 짝 동작은 달려 돌아와 끝나므로(D2) 간격은 둘 다 제자리에 닿은 틱부터 잰다 (specs/2026-12-05-idle-acts.md A3)
  // [바꿈 2026-12-09] 차례를 마친 뒤의 간격이 45–75초(idleGapMs)에서 10–20초(idleChainGapMs)로 바뀌었다. 하한 45초 → 10초
  //   (specs/2026-12-09-livelier-resting-and-working-cats.md D1·D2)
  const w = resting(script([0, 0.9, 0, 0.2], 0), pair);
  const t = untilPair(w);
  const homes = [home(RECTS.r1).x, home(RECTS.r2).x];
  let back = 0;
  let next = 0;
  for (let u = t; u < t + 200_000 && !next; u += STEP) {
    const frame = w.frame(u, 1);
    const pairing = frame.rooms.filter((room) => room.pair !== undefined).length;
    expect([0, 2]).toContain(pairing);
    const acting = frame.rooms.some((room) => room.act !== undefined);
    if (pairing > 0) {
      expect(acting).toBe(false);
      continue;
    }
    if (!back && catIn(frame, RECTS.r1).x === homes[0] && catIn(frame, RECTS.r2).x === homes[1]) back = u;
    if (back && acting) next = u;
  }
  expect(back).toBeGreaterThan(0);
  expect(next - back).toBeGreaterThanOrEqual(TUNING.idleChainGapMs[0]);
  expect(next - back).toBeLessThanOrEqual(TUNING.idleChainGapMs[0] + 2 * STEP);
});

/** dice가 늘 0.99인(짝이 있으면 늘 짝 동작인) 창을 4분 돌리며, 짝 동작이 없고 혼자 하는 동작이 나왔는지 본다. */
function neverPairs(w: World): void {
  let acted = false;
  for (let t = 0; t < 240_000; t += STEP) {
    const frame = w.frame(t, 1);
    expect(frame.rooms.every((room) => room.pair === undefined)).toBe(true);
    if (frame.rooms.some((room) => room.act !== undefined)) acted = true;
  }
  expect(acted).toBe(true);
}

it("D4·A2: 위아래로 맞닿은 두 방의 쉬는 고양이는 짝 동작을 하지 않고 혼자 하는 동작만 한다", () => {
  neverPairs(resting(() => 0.99, [{ runtime_id: "r1", rect: RECTS.r1 }, { runtime_id: "r3", rect: RECTS.r3 }]));
});

it("D1·A2: 제자리 높이 차이가 칸 한 변보다 크면 짝이 아니고, 칸 한 변이면 짝이다", () => {
  // r2의 자리를 위로 올린다. 방 높이 240, 칸 48이라 y 0.75는 48px 위(짝), 0.74는 50px 위(짝 아님)다
  const lifted = (y: number): Room[] => [pair[0], { ...pair[1], at: { x: 0.5, y } }];
  expect(home(RECTS.r1).y - home(RECTS.r2, { x: 0.5, y: 0.74 }).y).toBeGreaterThan(CELL);
  neverPairs(resting(() => 0.99, lifted(0.74)));
  neverPairs(resting(() => 0.99, lifted(0)));
  expect(home(RECTS.r1).y - home(RECTS.r2, { x: 0.5, y: 0.75 }).y).toBe(CELL);
  untilPair(resting(() => 0.99, lifted(0.75)));
});

it("D1·D4·A2: 쉬지 않는 고양이(생각 중)와 자는 고양이(세션 없음)는 짝 동작을 하지 않는다", () => {
  const thinking = resting(() => 0.99, pair, ["r1"]);
  thinking.apply(session("b", "r2", "thinking"));
  for (let t = 0; t < 240_000; t += STEP) expect(thinking.frame(t, 1).rooms.every((room) => room.pair === undefined)).toBe(true);
  neverPairs(resting(() => 0.99, pair, ["r1"]));
});

it("ask로 짝 동작을 시키면 다음 틱에 시작한다. 짝이 없거나(위아래), 짝이 커서에 반응하는 중이면 하지 않는다", () => {
  const rested = (w: World): number => {
    let t = 0;
    for (; t < RESTING + 1000; t += STEP) w.frame(t, 1);
    return t;
  };
  const w = resting(() => 0, pair);
  const t = rested(w);
  w.ask("r2", "boop");
  expect(w.frame(t, 1).rooms.map((room) => room.pair)).toEqual(["run", "run"]);

  const vertical = resting(() => 0, [{ runtime_id: "r1", rect: RECTS.r1 }, { runtime_id: "r3", rect: RECTS.r3 }]);
  const u = rested(vertical);
  vertical.ask("r1", "tap");
  for (let v = u; v < u + 1000; v += STEP) expect(vertical.frame(v, 1).rooms.every((room) => room.pair === undefined)).toBe(true);

  const busy = resting(() => 0, pair);
  const v = rested(busy);
  busy.setRooms([pair[0], { ...pair[1], cursor: { x: 60, y: 24 } }], v);
  for (let x = v; x < v + 1000; x += STEP) busy.frame(x, 1);
  expect(busy.frame(v + 1000, 1).rooms[1].near).toBeDefined();
  busy.ask("r1", "boop");
  for (let x = v + 1000 + STEP; x < v + 2000; x += STEP) expect(busy.frame(x, 1).rooms.every((room) => room.pair === undefined)).toBe(true);
});
