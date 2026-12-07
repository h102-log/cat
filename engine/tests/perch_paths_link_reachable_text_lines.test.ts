// 스펙: specs/2026-12-07-text-cat-tower.md
// A4 설 수 있는 자리는 칸이 방 안이고, 바닥에서 24도트 이상 높고, 칸 가운데 24도트의 발밑 전체를 글자 줄 윗변이 받치는 자리다.
//    몸 상자가 윗줄 글자를 가려도 설 수 있다
// A5 길은 한 번에 닿는 자리(가로 96·오르기 144·내리기 144도트)만 잇고 2–3번 건너뛴다. 이번 길에서 밟은 줄과 지금 선 줄로는 가지 않고,
//    지금보다 높은 자리를 먼저, 그 가운데 글자를 덜 가리는 자리를 먼저 고른다
// D5 건너뛰기 한 번은 웅크림(pounce 0·1) → 뜀(pounce 2)이고 마지막 줄에서 착지(land_squash)한다. 오를 때는 줄보다 높이 떴다가
//    위에서 내려앉는다
// 글자 줄의 내용은 받지 않는다. 사각형만으로 자리와 길을 정한다
import { expect, it } from "vitest";
import {
  ahead, climbMs, climbOf, climbPose, cover, descentMs, FLOOR, landingOf, leapAt, leapMs, reaches, route, shelvesOf, stands, under, type Perch, type Shelf,
  type Walls,
} from "../src/perch";
import { FRAME_MS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { atlas } from "./fixtures";
import { FEET, HOME, LIFTS, STAIRS } from "./tower";

const CELL = atlas.cell;
// 방 r1(400×240)의 벽: 제자리 칸은 가운데라 양쪽으로 176도트, 위로 192도트가 남는다
const WALLS: Walls = { lo: -176, hi: 176, top: 192 };
const SHELVES = shelvesOf(STAIRS, HOME.x, FEET, 1);
const first = () => 0;
/** 적어 준 값을 차례로 돌려주는 굴림. */
const rolls = (...values: number[]) => () => values.shift() ?? 0;

it("A4: 방 기준 픽셀의 글자 줄은 제자리에서 잰 도트가 된다(배율로 나눔)", () => {
  expect(SHELVES).toEqual([
    { x: -56, lift: 55, w: 200, h: 16 },
    { x: 24, lift: 115, w: 150, h: 16 },
    { x: -116, lift: 175, w: 150, h: 16 },
  ]);
  expect(LIFTS).toEqual([55, 115, 175]);
  // 배율 2에서는 같은 픽셀이 반의 도트다
  expect(shelvesOf([{ x: 120, y: 180, w: 200, h: 16 }], 176, 235, 2)).toEqual([{ x: -28, lift: 28, w: 100, h: 8 }]);
});

it("A4: 발밑 24도트 전체가 줄 윗변 위에 있는 자리에만 선다", () => {
  const [low] = SHELVES;
  // 칸 가운데 24도트는 칸 왼쪽 변에서 12–36도트다. 줄은 -56부터 144까지다
  expect(stands({ x: -68, lift: 55 }, SHELVES, WALLS, CELL)).toBe(true);
  expect(stands({ x: -69, lift: 55 }, SHELVES, WALLS, CELL)).toBe(false);
  expect(stands({ x: 108, lift: 55 }, SHELVES, WALLS, CELL)).toBe(true);
  expect(stands({ x: 109, lift: 55 }, SHELVES, WALLS, CELL)).toBe(false);
  expect(under({ x: 0, lift: 55 }, SHELVES, CELL)).toBe(low);
  // 높이가 줄 윗변과 다르면 받치는 줄이 없다
  expect(stands({ x: 0, lift: 54 }, SHELVES, WALLS, CELL)).toBe(false);
  // 발 너비보다 짧은 줄 위에는 서지 못한다
  const short: Shelf[] = [{ x: 0, lift: 60, w: TUNING.perchFootDots - 1, h: 16 }];
  expect(stands({ x: -12, lift: 60 }, short, WALLS, CELL)).toBe(false);
});

it("A4: 바닥에서 24도트보다 낮은 줄, 방 밖으로 나가는 자리, 방 위쪽 끝을 넘는 자리에는 서지 않는다", () => {
  const low: Shelf[] = [{ x: -100, lift: TUNING.perchMinLiftDots - 1, w: 300, h: 16 }];
  expect(stands({ x: 0, lift: TUNING.perchMinLiftDots - 1 }, low, WALLS, CELL)).toBe(false);
  const wide: Shelf[] = [{ x: -400, lift: 60, w: 800, h: 16 }];
  expect(stands({ x: 176, lift: 60 }, wide, WALLS, CELL)).toBe(true);
  expect(stands({ x: 177, lift: 60 }, wide, WALLS, CELL)).toBe(false);
  expect(stands({ x: -177, lift: 60 }, wide, WALLS, CELL)).toBe(false);
  const high: Shelf[] = [{ x: -100, lift: 193, w: 300, h: 16 }];
  expect(stands({ x: 0, lift: 193 }, high, WALLS, CELL)).toBe(false);
});

it("A4: 몸 상자가 윗줄 글자를 가리는 자리에도 설 수 있고, 가리는 비율은 따로 잰다", () => {
  const [wide, tall] = TUNING.perchBodyDots;
  // 발밑 줄 바로 위에 높이 16도트의 줄이 가로 0부터 있다. 몸 상자는 칸 가운데 36도트다
  const stacked: Shelf[] = [
    { x: -200, lift: 60, w: 400, h: 16 },
    { x: 0, lift: 76, w: 200, h: 16 },
  ];
  // 윗줄이 몸 상자 전체 너비를 지나면 16/36을 가린다. 그래도 설 수 있다
  expect(cover({ x: 0, lift: 60 }, stacked, CELL)).toBeCloseTo(16 / tall);
  expect(stands({ x: 0, lift: 60 }, stacked, WALLS, CELL)).toBe(true);
  // 윗줄의 왼쪽 끝 밖에서는 가리지 않는다
  expect(cover({ x: -(CELL + wide) / 2, lift: 60 }, stacked, CELL)).toBe(0);
  expect(stands({ x: -(CELL + wide) / 2, lift: 60 }, stacked, WALLS, CELL)).toBe(true);
  // 발밑 줄은 가리는 것으로 치지 않는다
  expect(cover({ x: -100, lift: 60 }, stacked, CELL)).toBe(0);
  // 줄이 빈틈없이 쌓인 글(실제 화면의 문단)에서는 몸 상자 전체가 가려져도 선다
  const dense: Shelf[] = [60, 76, 92, 108].map((lift) => ({ x: -200, lift, w: 400, h: 16 }));
  expect(cover({ x: 0, lift: 60 }, dense, CELL)).toBeCloseTo(1);
  expect(stands({ x: 0, lift: 60 }, dense, WALLS, CELL)).toBe(true);
});

it("A5: 한 번에 닿는 거리는 가로 96·오르기 144·내리기 144도트다", () => {
  const { across, up, down } = TUNING.perchReachDots;
  expect([across, up, down]).toEqual([96, 144, 144]);
  expect(reaches(FLOOR, { x: across, lift: up })).toBe(true);
  expect(reaches(FLOOR, { x: across + 1, lift: 0 })).toBe(false);
  expect(reaches(FLOOR, { x: 0, lift: up + 1 })).toBe(false);
  expect(reaches({ x: 0, lift: down }, FLOOR)).toBe(true);
  expect(reaches({ x: 0, lift: down + 1 }, FLOOR)).toBe(false);
});

it("A5: 바닥에서 계단 세 줄을 아래부터 차례로 건너뛰는 길을 낸다", () => {
  // 첫 굴림(건너뛰는 횟수)이 가장 큰 값이면 세 번 건너뛴다. 자리는 가장 가까운 것을 고르게 굴린다
  const stops = route(FLOOR, SHELVES, WALLS, CELL, rolls(0.999, 0, 0, 0));
  expect(stops.map((stop) => stop.lift)).toEqual(LIFTS);
  let at: Perch = FLOOR;
  for (const stop of stops) {
    expect(reaches(at, stop)).toBe(true);
    expect(stands(stop, SHELVES, WALLS, CELL)).toBe(true);
    at = stop;
  }
  // 굴림이 가장 작은 값이면 두 번 건너뛴다
  expect(route(FLOOR, SHELVES, WALLS, CELL, first).map((stop) => stop.lift)).toEqual(LIFTS.slice(0, 2));
});

it("A5: 닿는 줄이 없으면 빈 길이고, 닿는 줄이 모자라면 닿는 데까지만 간다", () => {
  expect(route(FLOOR, [], WALLS, CELL, first)).toEqual([]);
  // 오르기 거리보다 1도트 높은 줄은 한 번에 오르지 못한다
  const tooHigh: Shelf[] = [{ x: -100, lift: TUNING.perchReachDots.up + 1, w: 300, h: 16 }];
  expect(route(FLOOR, tooHigh, WALLS, CELL, first)).toEqual([]);
  // 가로로 97도트 넘게 떨어진 줄도 닿지 않는다
  const tooFar: Shelf[] = [{ x: 96 + 12 + 1, lift: 60, w: 60, h: 16 }];
  expect(route(FLOOR, tooFar, WALLS, CELL, first)).toEqual([]);
  // 줄이 하나면 한 번만 건너뛴다
  expect(route(FLOOR, SHELVES.slice(0, 1), WALLS, CELL, () => 0.999)).toHaveLength(1);
});

it("A5: 올라앉은 자리에서는 지금 선 줄이 아닌 다른 줄로 건너뛰고, 한 길에서 같은 줄을 두 번 밟지 않는다", () => {
  const perched: Perch = { x: 0, lift: LIFTS[0] };
  for (const roll of [0, 0.3, 0.6, 0.999]) {
    const stops = route(perched, SHELVES, WALLS, CELL, () => roll);
    expect(stops.length).toBeGreaterThan(0);
    const lifts = stops.map((stop) => stop.lift);
    expect(lifts).not.toContain(LIFTS[0]);
    expect(new Set(lifts).size).toBe(lifts.length);
  }
});

it("A5: 글자를 덜 가리는 자리를 먼저 고른다", () => {
  const [, tall] = TUNING.perchBodyDots;
  // 같은 높이의 두 줄 가운데 왼쪽 줄 위에는 머리 끝에 걸치는 윗줄이 있다
  const shelves: Shelf[] = [
    { x: -90, lift: 60, w: 60, h: 16 },
    { x: -90, lift: 60 + tall + 6, w: 60, h: 16 },
    { x: 60, lift: 60, w: 60, h: 16 },
  ];
  for (const roll of [0, 0.5, 0.999]) {
    // 방 위쪽 끝을 낮춰 윗줄 위에는 서지 못하게 한다
    const [stop] = route(FLOOR, shelves, { lo: -176, hi: 176, top: 80 }, CELL, () => roll);
    expect(stop.x).toBeGreaterThan(0);
  }
});

it("A5: 지금보다 높은 자리가 닿으면 덜 가리는 낮은 자리보다 먼저 고른다", () => {
  // 가운데 줄(60)에서 닿는 것은 아무것도 가리지 않는 낮은 줄(30)과, 그 위에 줄이 한 줄 더 쌓여 몸이 가려지는 높은 줄(90)이다
  const shelves: Shelf[] = [
    { x: -40, lift: 60, w: 120, h: 16 },
    { x: 80, lift: 30, w: 80, h: 16 },
    { x: -150, lift: 90, w: 120, h: 16 },
    { x: -150, lift: 106, w: 120, h: 16 },
  ];
  const walls: Walls = { lo: -176, hi: 176, top: 100 };
  const from: Perch = { x: 0, lift: 60 };
  for (const roll of [0, 0.5, 0.999]) {
    const [stop] = route(from, shelves, walls, CELL, () => roll);
    expect(stop.lift).toBe(90);
    expect(cover(stop, shelves, CELL)).toBeGreaterThan(0);
  }
});

it("A5: 더 높은 자리가 없으면 낮은 자리로 건너뛴다", () => {
  const top: Perch = { x: -40, lift: LIFTS[2] };
  expect(stands(top, SHELVES, WALLS, CELL)).toBe(true);
  const stops = route(top, SHELVES, WALLS, CELL, first);
  expect(stops.length).toBeGreaterThan(0);
  expect(stops[0].lift).toBeLessThan(LIFTS[2]);
});

it("D5: 오를 때는 줄보다 높이 떴다가 위에서 내려앉고, 방 위쪽 끝은 넘지 않는다", () => {
  const to: Perch = { x: 40, lift: 80 };
  expect(leapAt(FLOOR, to, 0)).toEqual(FLOOR);
  expect(leapAt(FLOOR, to, 1)).toEqual(to);
  const heights = Array.from({ length: 21 }, (_, i) => leapAt(FLOOR, to, i / 20).lift);
  expect(Math.max(...heights)).toBeGreaterThan(to.lift);
  // 끝에서는 내려오는 중이다
  expect(heights[19]).toBeGreaterThanOrEqual(to.lift);
  // 가로로는 한쪽으로만 간다
  const xs = Array.from({ length: 21 }, (_, i) => leapAt(FLOOR, to, i / 20).x);
  for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThanOrEqual(xs[i - 1]);
  // 넘지 않을 높이를 주면 그 위로 솟지 않는다
  for (let i = 0; i <= 20; i++) expect(leapAt(FLOOR, to, i / 20, 80).lift).toBeLessThanOrEqual(80);
  // 내릴 때는 바닥 아래로 가지 않는다
  for (let i = 0; i <= 20; i++) expect(leapAt(to, FLOOR, i / 20, to.lift).lift).toBeGreaterThanOrEqual(0);
});

it("D5: 건너뛰기는 웅크림 → 뜀이고 마지막 줄에서만 착지 그림을 한다", () => {
  const stops = route(FLOOR, SHELVES, WALLS, CELL, rolls(0.999, 0, 0, 0));
  expect(stops).toHaveLength(3);
  const climb = climbOf(FLOOR, stops, 1000, WALLS.top);
  const crouch = TUNING.leapCrouchFrames.length * FRAME_MS.pounce;
  const land = TUNING.landFrames.length * FRAME_MS.land_squash;
  expect(climbMs(climb, FRAME_MS)).toBe(climb.hops.reduce((sum, hop) => sum + crouch + hop.ms, 0) + land);
  for (const hop of climb.hops) {
    expect(hop.ms).toBe(leapMs(hop.from, hop.to));
    expect(hop.ms).toBeGreaterThanOrEqual(TUNING.leapMs[0]);
    expect(hop.ms).toBeLessThanOrEqual(TUNING.leapMs[1]);
  }
  // 첫 웅크림은 바닥의 제자리에서 한다
  expect(climbPose(climb, 1000, FRAME_MS)).toMatchObject({ name: "pounce", frame: 0, x: 0, lift: 0, hop: 0 });
  expect(climbPose(climb, 1000 + FRAME_MS.pounce, FRAME_MS)).toMatchObject({ name: "pounce", frame: 1, x: 0, lift: 0 });
  // 뛰는 동안은 pounce 2번이다
  expect(climbPose(climb, 1000 + crouch + 1, FRAME_MS)).toMatchObject({ name: "pounce", frame: 2, hop: 0 });
  // 가운데 줄에 닿으면 착지 그림 없이 곧바로 다음 웅크림이다
  const second = 1000 + crouch + climb.hops[0].ms;
  expect(climbPose(climb, second, FRAME_MS)).toMatchObject({ name: "pounce", frame: 0, ...stops[0], hop: 1 });
  // 마지막 줄에서 착지 그림을 차례로 보인다
  const landed = 1000 + climbMs(climb, FRAME_MS) - land;
  expect(climbPose(climb, landed, FRAME_MS)).toMatchObject({ name: "land_squash", frame: TUNING.landFrames[0], ...stops[2] });
  expect(climbPose(climb, landed + FRAME_MS.land_squash, FRAME_MS)).toMatchObject({ name: "land_squash", frame: TUNING.landFrames[1], ...stops[2] });
  // 오른쪽으로 뛸 때만 뒤집는다 (pounce는 머리가 왼쪽이다)
  for (const [index, hop] of climb.hops.entries()) {
    const start = 1000 + climb.hops.slice(0, index).reduce((sum, each) => sum + crouch + each.ms, 0);
    expect(climbPose(climb, start, FRAME_MS).flip).toBe(hop.to.x > hop.from.x);
  }
  // 아직 닿지 않은 자리들
  expect(ahead(climb, 1000, FRAME_MS)).toEqual(stops);
  expect(ahead(climb, second, FRAME_MS)).toEqual(stops.slice(1));
});

it("D6: 뛰어내려 닿는 자리는 제자리 쪽으로 건너뛰기 한 번의 가로 거리까지이고, 걸리는 시간은 건너뛰기 한 번과 같다", () => {
  const { across } = TUNING.perchReachDots;
  // 제자리가 그 가로 거리 안이면 제자리에 닿는다(-0 없음)
  for (const x of [0, 18, -30, across, -across]) expect(Object.is(landingOf({ x, lift: 115 }, -200, 200), 0)).toBe(true);
  // 더 멀면 그 거리만큼만 제자리 쪽으로 간 바닥에 닿는다. 나머지는 달려 돌아온다
  expect(landingOf({ x: 150, lift: 175 }, -200, 200)).toBe(150 - across);
  expect(landingOf({ x: -150, lift: 175 }, -200, 200)).toBe(across - 150);
  // 닿는 자리는 방의 벽 안이다(방이 좁아져 벽 밖에 있던 고양이)
  expect(landingOf({ x: 300, lift: 60 }, -200, 120)).toBe(120);
  expect(landingOf({ x: -300, lift: 60 }, -120, 200)).toBe(-120);
  // 걸리는 시간은 건너뛰기의 빠르기로 재고 0.25–0.5초다
  const [shortest, longest] = TUNING.leapMs;
  expect(descentMs({ x: 0, lift: 24 }, 0)).toBe(shortest);
  expect(descentMs({ x: 36, lift: 48 }, 0)).toBeCloseTo((60 / TUNING.leapDotsPerSec) * 1000);
  expect(descentMs({ x: 150, lift: 175 }, 150 - across)).toBe(longest);
  expect(descentMs({ x: 150, lift: 175 }, 54)).toBe(leapMs({ x: 150, lift: 175 }, { x: 54, lift: 0 }));
});
