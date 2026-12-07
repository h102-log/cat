// 스펙: specs/2026-12-07-zoomies-back-and-forth-steady-run.md
// 요구(사용자, 2026-12-07): "좌우로 이동시 한방향으로만 가고 이따금 급가속 하는경향이 있다. 왔다갔다 이동하도록 하고 급가속 현상은
//    발생하지 않도록 개선."
// D1 (답) 우다다는 제자리 양옆 칸 한 칸(48도트) 안을 초당 96도트로 왔다갔다 한다. 벽이 그보다 가까우면 벽에서 돌아선다. 먼저 가는
//    쪽은 우다다마다 번갈아 바뀐다
// D2 (답) 모든 달리기(달려 돌아오기, 벽까지 달려가기, 짝 동작·구경하러 달려가기와 돌아오기)는 늘 초당 96도트이고 걸리는 시간의
//    상한이 없다
// D3 (가정) 우다다의 길(있던 자리와 오갈 두 끝)은 시작할 때 정하고 그리는 자리만 지금 벽 안으로 자른다. 있던 자리에서 먼 끝부터
//    가고, 같으면 지난번에 먼저 간 쪽의 반대부터 간다
// D4 (답) 달려 돌아오는 동안 온 `!`·꼬리 세우기(E1)·두리번(C2)은 제자리에 닿은 뒤 제 길이만큼 보인다
import { expect, it } from "vitest";
import { homeOf, type Rect } from "../src/rooms";
import { oneShotMs, runMs, zoomiesAt, zoomiesEnds } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면)
const SCREEN = 1000 / 144;
const CELL = atlas.cell;
const RUN = TUNING.zoomiesDotsPerSec;
const REACH = TUNING.zoomiesReachDots;
// 입주 상자(C1)가 끝나 상황을 그리기 시작하는 시각
const RESTING = oneShotMs("C1", FRAME_MS);
// 이웃 달리기는 초당 neighborRunFps번만 자리를 바꾼다. 한 번에 그만큼 더 갈 수 있다
const NEIGHBOR_SLACK = Math.ceil(RUN / TUNING.neighborRunFps) + 1;
// 시간 비교의 허용치: 표본 하나(부동소수 끝자리 오차를 더함), 이웃 달리기는 묶어 그리는 한 번을 더한다
const ONE = SCREEN + 1e-6;
const NEIGHBOR_ONE = 1000 / TUNING.neighborRunFps + ONE;

// 넓은 창: 좌우로 맞닿은 1600px 방 둘. 제자리(아랫변 가운데)에서 벽까지 배율 1은 776도트(약 8.1초), 배율 2는 376도트(약 3.9초)다
const WIDE: Record<"r1" | "r2", Rect> = { r1: { x: 0, y: 0, w: 1600, h: 240 }, r2: { x: 1606, y: 0, w: 1600, h: 240 } };
const wide = (): Room[] => [{ runtime_id: "r1", rect: WIDE.r1 }, { runtime_id: "r2", rect: WIDE.r2 }];
const homeX = (rect: Rect, scale: number) => homeOf(rect, { x: 0.5, y: 1 }, CELL * scale).x;
/** 제자리에서 방 rect의 오른쪽 벽까지(칸 오른쪽 변이 벽에 닿을 때까지)의 도트. 가운데 제자리라 왼쪽 벽까지도 같거나 1도트 적다 */
const toWall = (rect: Rect, scale: number) => Math.floor((rect.x + rect.w - homeX(rect, scale) - CELL * scale) / scale);

const roomOf = (frame: Frame, id: string) => frame.rooms.find((room) => room.runtime_id === id)!;
const inRect = (frame: Frame, rect: Rect) => frame.sprites.filter((s) => s.x >= rect.x && s.x < rect.x + rect.w && s.y >= rect.y && s.y < rect.y + rect.h);
const catIn = (frame: Frame, rect: Rect) => inRect(frame, rect).find((sprite) => sprite.kind === "cat")!;

interface Sample {
  t: number;
  frame: Frame;
}

/** from부터 ms 동안 화면 주사율로 뜬 표본들. each가 있으면 표본마다 먼저 부른다(방 목록 흔들기). */
function sample(w: World, from: number, ms: number, scale = 1, each?: (t: number, i: number) => void): Sample[] {
  const out: Sample[] = [];
  let i = 0;
  for (let t = from; t < from + ms; t += SCREEN) {
    each?.(t, i++);
    out.push({ t, frame: w.frame(t, scale) });
  }
  return out;
}

/** 격자로 from부터 until 전까지 돌린다. 다음 틱의 시각을 낸다. */
function grid(w: World, from: number, until: number, scale = 1): number {
  let t = from;
  for (; t < until; t += STEP) w.frame(t, scale);
  return t;
}

/** 표본마다 방 rect 고양이의 가로 자리(제자리에서 잰 도트). */
function track(samples: Sample[], rect: Rect, scale: number): { t: number; x: number }[] {
  const home = homeX(rect, scale);
  return samples.map(({ t, frame }) => ({ t, x: (catIn(frame, rect).x - home) / scale }));
}

/**
 * [의도] 어느 두 표본 사이(이웃한 표본, 약 0.25초, 약 1초 떨어진 표본)에서도 초당 96도트보다 빨리 가지 않는다. slack은 도트 내림으로
 *        남는 1도트, 이웃 달리기는 묶어 그리는 한 번의 도트까지다
 * [이유] D2. 전에는 0.5초를 넘길 거리를 0.5초에 맞춰 넓은 창에서 4–8배 빨리 달렸고 사용자가 "이따금 급가속"이라 했다
 */
function expectSteady(points: { t: number; x: number }[], slack: number, label: string): void {
  let worst: string | undefined;
  for (let i = 0; i < points.length && !worst; i++) {
    for (const k of [1, 36, 144]) {
      const j = i + k;
      if (j >= points.length) break;
      const moved = Math.abs(points[j].x - points[i].x);
      const most = (RUN * (points[j].t - points[i].t)) / 1000 + slack;
      if (moved > most) worst = `${label}: ${points[i].t.toFixed(0)}ms부터 ${k}표본에 ${moved}도트(많아야 ${most.toFixed(1)})`;
    }
  }
  expect(worst).toBeUndefined();
}

/** 고양이가 from에서 출발해 처음 to에 닿은 표본까지 걸린 시간(ms). 닿지 않으면 Infinity. */
function travel(points: { t: number; x: number }[], to: number): number {
  const at = points.findIndex(({ x }) => x === to);
  return at < 0 ? Infinity : points[at].t - points[0].t;
}

it("zoomiesEnds: 두 끝은 제자리 양옆 48도트이고 벽이 가까우면 벽이다. 있던 자리에서 먼 끝이 먼저이고, 같으면 rightFirst 쪽이 먼저다", () => {
  expect(REACH).toBe(48);
  expect(zoomiesEnds(0, 176, 176, false)).toEqual([-48, 48]);
  expect(zoomiesEnds(0, 176, 176, true)).toEqual([48, -48]);
  // 왼쪽 벽이 20도트: 두 끝은 -20과 48이고 먼 오른쪽이 먼저다
  expect(zoomiesEnds(0, 20, 176, false)).toEqual([48, -20]);
  // 제자리 밖(-200)에서 시작하면 먼 끝(48)으로 가며 범위 안으로 들어온다. 범위 안(30)이면 몇 도트 만에 돌아서지 않게 먼 끝(-48)부터
  expect(zoomiesEnds(-200, 776, 776, false)).toEqual([48, -48]);
  expect(zoomiesEnds(30, 176, 176, true)).toEqual([-48, 48]);
  // 칸보다 좁은 방은 두 끝이 제자리다. -0을 내지 않는다
  const [a, b] = zoomiesEnds(0, 0, 0, false);
  expect(Object.is(a, -0) || Object.is(b, -0)).toBe(false);
  expect([a, b]).toEqual([0, 0]);
});

it("zoomiesAt: 첫 끝까지 간 뒤 두 끝을 같은 빠르기로 오가고, 1도트씩 움직이며 범위를 넘지 않는다", () => {
  const ends = zoomiesEnds(0, 176, 176, false);
  expect(zoomiesAt(0, ends, 0)).toEqual({ x: 0, dir: -1 });
  expect(zoomiesAt(0, ends, 250).x).toBe(-24);
  expect(zoomiesAt(0, ends, 500).x).toBe(-48);
  expect(zoomiesAt(0, ends, 1500).x).toBe(48);
  expect(zoomiesAt(0, ends, 2500).x).toBe(-48);
  let last = 0;
  const turns: number[] = [];
  let dir = -1;
  for (let ms = 0; ms <= 6000; ms++) {
    const now = zoomiesAt(0, ends, ms);
    expect(Math.abs(now.x - last)).toBeLessThanOrEqual(1);
    expect(Math.abs(now.x)).toBeLessThanOrEqual(48);
    if (now.dir !== dir) turns.push(now.x);
    dir = now.dir;
    last = now.x;
  }
  // 돌아서는 곳은 두 끝뿐이다
  expect(new Set(turns)).toEqual(new Set([-48, 48]));
  expect(turns.length).toBeGreaterThanOrEqual(5);

  // 제자리 밖에서 시작: 먼 끝까지 곧게 가며 범위에 든 뒤로는 그 안이다
  const far = zoomiesEnds(-200, 776, 776, false);
  let inside = false;
  last = -200;
  for (let ms = 0; ms <= 8000; ms += 10) {
    const { x } = zoomiesAt(-200, far, ms);
    expect(x).toBeGreaterThanOrEqual(-200);
    if (!inside) expect(x).toBeGreaterThanOrEqual(last);
    inside ||= x >= -48;
    if (inside) expect(Math.abs(x)).toBeLessThanOrEqual(48);
    last = x;
  }
  expect(zoomiesAt(-200, far, runMs(248)).x).toBe(48);
  // 두 끝이 같으면(칸보다 좁은 방) 그 자리에 머문다
  expect(zoomiesAt(0, [0, 0], 3000)).toEqual({ x: 0, dir: 0 });
});

it("D1: 우다다하는 방 고양이는 제자리 양옆 48도트 안을 초당 96도트로 오가며 3초에 3번 넘게 돌아선다", () => {
  for (const scale of [1, 2]) {
    const w = world();
    w.setRooms(rooms("r1"), 0);
    w.apply(session("s", "r1", "working", { zoomies: true }));
    const samples = sample(w, RESTING, 3000, scale);
    const points = track(samples, RECTS.r1, scale);
    for (const { x } of points) expect(Math.abs(x), `배율 ${scale}`).toBeLessThanOrEqual(REACH);
    expect(Math.min(...points.map(({ x }) => x))).toBe(-REACH);
    expect(Math.max(...points.map(({ x }) => x))).toBe(REACH);
    expectSteady(points, 1, `배율 ${scale}`);
    const flips = samples.map(({ frame }) => catIn(frame, RECTS.r1).flip).filter((flip, i, all) => i > 0 && flip !== all[i - 1]);
    expect(flips.length, `배율 ${scale}`).toBeGreaterThanOrEqual(3);
  }
});

it("D1·D3: 제자리에서 시작한 우다다는 먼저 가는 쪽이 왼쪽 → 오른쪽 → 왼쪽으로 번갈아 바뀌고, 끝나면 0.5초 안에 돌아온다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "working", { zoomies: true }));
  let t = RESTING;
  const firsts: number[] = [];
  for (let round = 0; round < 3; round++) {
    if (round > 0) w.apply(session("s", "r1", "working", { zoomies: true }));
    const run = track(sample(w, t, 1300), RECTS.r1, 1);
    expect(run[0].x).toBe(0);
    firsts.push(Math.sign(run.find(({ x }) => x !== 0)!.x));
    t = run.at(-1)!.t + SCREEN;
    // 우다다가 꺼지면 있던 자리(많아야 48도트)에서 달려 돌아온다
    w.apply(session("s", "r1", "working"));
    const back = sample(w, t, 1500);
    const home = back.findIndex(({ frame }) => !roomOf(frame, "r1").dash && catIn(frame, RECTS.r1).x === homeX(RECTS.r1, 1));
    expect(home).toBeGreaterThan(0);
    expect(back[home].t - t).toBeLessThanOrEqual(runMs(REACH) + ONE);
    t = back.at(-1)!.t + SCREEN;
  }
  expect(firsts).toEqual([-1, 1, -1]);
});

it("D3: 우다다 중에 방 너비가 표본마다 1px씩 흔들려도 자리가 튀지 않고 두 끝에서만 돌아선다", () => {
  const widths = [400, 401, 402, 403, 402, 401];
  const at = (i: number): Room[] => [{ runtime_id: "r1", rect: { ...RECTS.r1, w: widths[i % widths.length] } }];
  const w = world();
  w.setRooms(at(0), 0);
  w.apply(session("s", "r1", "working", { zoomies: true }));
  let shown = at(0);
  const samples = sample(w, RESTING, 4000, 1, (t, i) => {
    shown = at(i);
    w.setRooms(shown, t);
  });
  // 표본마다 그때의 방에서 잰 자리
  const points = samples.map(({ t, frame }, i) => {
    const rect = at(i)[0].rect;
    return { t, x: catIn(frame, rect).x - homeX(rect, 1) };
  });
  for (const { x } of points) expect(Math.abs(x)).toBeLessThanOrEqual(REACH);
  expectSteady(points, 1, "흔들림");
  const turns = points.filter((p, i) => i > 0 && i < points.length - 1 && Math.sign(p.x - points[i - 1].x) * Math.sign(points[i + 1].x - p.x) < 0);
  for (const { x } of turns) expect(Math.abs(x)).toBeGreaterThanOrEqual(REACH - 1);
});

it("D1·D3: 우다다 도중에 방이 좁아져도 칸은 방 안에 그린다", () => {
  const narrow: Rect = { ...RECTS.r1, w: 120 };
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "working", { zoomies: true }));
  const before = sample(w, RESTING, 1000);
  const t = before.at(-1)!.t + SCREEN;
  w.setRooms([{ runtime_id: "r1", rect: narrow }], t);
  for (const { frame } of sample(w, t, 3000)) {
    const cat = catIn(frame, narrow);
    expect(cat.x).toBeGreaterThanOrEqual(narrow.x);
    expect(cat.x + CELL).toBeLessThanOrEqual(narrow.x + narrow.w);
  }
});

/** 넓은 창의 r1은 짜증(B1), 오른쪽 r2는 우다다다. 벽까지 달려가 두들기기 시작한 뒤의 시각을 낸다. phase는 r1 세션의 phase다 */
function bangingWide(scale: number, phase: "working" | "idle" = "working"): { w: World; t: number; run: Sample[] } {
  const w = world();
  w.setRooms(wide(), 0);
  w.apply(session("a", "r1", phase, { annoyed: true, failures: 0 }));
  w.apply(session("n", "r2", "working", { zoomies: true }));
  const run = sample(w, RESTING, TUNING.wallBangAfterMs + runMs(toWall(WIDE.r1, scale)) + 500, scale);
  expect(roomOf(run.at(-1)!.frame, "r1").wall).toBe("bang");
  return { w, t: run.at(-1)!.t + SCREEN, run };
}

it("D2: 넓은 창에서 벽까지 달려가기와 달려 돌아오기는 늘 초당 96도트이고 거리만큼 걸린다(배율 1·2)", () => {
  for (const scale of [1, 2]) {
    const dots = toWall(WIDE.r1, scale);
    const { w, t, run } = bangingWide(scale);
    const out = track(run.filter(({ frame }) => roomOf(frame, "r1").wall !== undefined), WIDE.r1, scale);
    expectSteady(out, 1, `벽까지 배율 ${scale}`);
    expect(Math.abs(travel(out, dots) - runMs(dots)), `벽까지 배율 ${scale}`).toBeLessThanOrEqual(ONE);
    // 짜증이 풀리면 같은 빠르기로 돌아온다
    w.apply(session("a", "r1", "working", { failures: 0 }));
    const back = track(sample(w, t, runMs(dots) + 1000, scale), WIDE.r1, scale);
    expect(back[0].x).toBe(dots);
    expectSteady(back, 1, `돌아오기 배율 ${scale}`);
    expect(Math.abs(travel(back, 0) - runMs(dots)), `돌아오기 배율 ${scale}`).toBeLessThanOrEqual(ONE);
  }
});

it("D1·D2: 벽에서 두들기던 고양이가 우다다를 시작하면 튀지 않고 그 자리에서 제자리 쪽으로 달려 양옆 48도트 안에 들어와 오간다", () => {
  const dots = toWall(WIDE.r1, 1);
  const { w, t } = bangingWide(1);
  // 짜증은 풀리고 그 세션이 우다다다
  w.apply(session("a", "r1", "working", { zoomies: true }));
  const points = track(sample(w, t, runMs(dots + REACH) + 2000), WIDE.r1, 1);
  expect(points[0].x).toBe(dots);
  expectSteady(points, 1, "벽에서 우다다");
  const entered = points.findIndex(({ x }) => x <= REACH);
  expect(entered).toBeGreaterThan(0);
  // 범위에 들 때까지 왼쪽으로만 간다
  for (let i = 1; i <= entered; i++) expect(points[i].x).toBeLessThanOrEqual(points[i - 1].x);
  for (const { x } of points.slice(entered)) expect(Math.abs(x)).toBeLessThanOrEqual(REACH);
});

/** 넓은 창의 r1·r2에 쉬는 세션을 두고 쉬기 시작하고 1초 뒤에 코 인사를 시킨다. 짝 동작이 시작된 틱의 시각을 낸다. */
function boopingWide(scale: number): { w: World; t: number } {
  const w = world();
  w.setRooms(wide(), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "idle"));
  const t = grid(w, 0, RESTING + 1000, scale);
  w.ask("r1", "boop");
  expect(w.frame(t, scale).rooms.map((room) => room.pair)).toEqual(["run", "run"]);
  return { w, t };
}

it("D2: 넓은 창에서 짝 동작하러 달려가고 돌아오는 두 고양이는 늘 초당 96도트이고 거리만큼 걸린다(배율 1·2)", () => {
  for (const scale of [1, 2]) {
    const dots = toWall(WIDE.r1, scale);
    const { w, t } = boopingWide(scale);
    const samples = sample(w, t, 2 * runMs(dots) + TUNING.pairMs + 1500, scale);
    for (const [id, rect, to] of [["r1", WIDE.r1, dots], ["r2", WIDE.r2, -dots]] as const) {
      const points = track(samples, rect, scale);
      expectSteady(points, NEIGHBOR_SLACK, `${id} 배율 ${scale}`);
      // 벽에 닿는 데 거리만큼(묶어 그리는 한 번까지) 걸린다
      expect(Math.abs(travel(points, to) - runMs(dots)), `${id} 배율 ${scale}`).toBeLessThanOrEqual(NEIGHBOR_ONE);
      // 코 인사를 마치고 제자리에 돌아온다
      // 마지막으로 벽에 있던 표본(lib가 es2022라 findLastIndex 대신 뒤에서 찾는다)
      const leftAt = points.length - 1 - [...points].reverse().findIndex((point) => point.x === to);
      expect(Math.abs(travel(points.slice(leftAt), 0) - runMs(dots)), `${id} 배율 ${scale}`).toBeLessThanOrEqual(NEIGHBOR_ONE);
    }
    expect(samples.at(-1)!.frame.rooms.map((room) => room.pair)).toEqual([undefined, undefined]);
  }
});

it("D2: 넓은 창에서 짝 동작하러 달려가다 그만두면 있던 자리에서 같은 빠르기로 돌아온다", () => {
  const { w, t } = boopingWide(1);
  const out = sample(w, t, 3000);
  const u = out.at(-1)!.t + SCREEN;
  const from = track(out, WIDE.r1, 1).at(-1)!.x;
  expect(from).toBeGreaterThan(200);
  w.apply(session("b", "r2", "thinking"));
  const back = track(sample(w, u, runMs(from) + 1000), WIDE.r1, 1);
  expectSteady([...track(out, WIDE.r1, 1), ...back], NEIGHBOR_SLACK, "그만두고 돌아오기");
  expect(Math.abs(travel(back, 0) - runMs(from))).toBeLessThanOrEqual(NEIGHBOR_ONE);
});

/** 넓은 창의 r1은 쉬고 r2는 생각 중이다. 60초가 지나 r1이 r2 쪽 벽까지 구경하러 가는 틱의 시각을 낸다. 유휴 동작은 75초쯤에 온다 */
function watchingWide(failures?: number): { w: World; t: number } {
  const w = world(() => 0, () => 0.99);
  w.setRooms(wide(), 0);
  w.apply(session("a", "r1", "idle", failures === undefined ? {} : { failures }));
  w.apply(session("b", "r2", "thinking"));
  const t = grid(w, 0, TUNING.watchBusyMs);
  expect(roomOf(w.frame(t, 1), "r1").watch).toBe("run");
  return { w, t };
}

it("D2: 넓은 창에서 바쁜 이웃을 구경하러 가고 돌아오는 고양이는 늘 초당 96도트이고 거리만큼 걸린다", () => {
  const dots = toWall(WIDE.r1, 1);
  const { w, t } = watchingWide();
  const out = track(sample(w, t + SCREEN, runMs(dots) + 1000), WIDE.r1, 1);
  expectSteady(out, NEIGHBOR_SLACK, "구경하러");
  expect(Math.abs(travel(out, dots) - runMs(dots))).toBeLessThanOrEqual(NEIGHBOR_ONE);
  const u = out.at(-1)!.t + SCREEN;
  w.apply(session("b", "r2", "idle"));
  const back = track(sample(w, u, runMs(dots) + 1000), WIDE.r1, 1);
  expectSteady(back, NEIGHBOR_SLACK, "구경에서 돌아오기");
  expect(Math.abs(travel(back, 0) - runMs(dots))).toBeLessThanOrEqual(NEIGHBOR_ONE);
});

/** samples 가운데 r1 고양이가 달려 돌아오는 동안이 아닌(dash가 없는) 첫 표본의 번호. */
const arrivedAt = (samples: Sample[]) => samples.findIndex(({ frame }) => !roomOf(frame, "r1").dash);

it("D4: 멀리서 달려 돌아오는 동안 온 `!`는 돌아오는 동안 그리지 않고, 제자리에 닿은 표본부터 1초 뜬다", () => {
  const dots = toWall(WIDE.r1, 1);
  const { w, t } = watchingWide(0);
  const seated = sample(w, t, runMs(dots) + 500);
  expect(roomOf(seated.at(-1)!.frame, "r1").watch).toBe("sit");
  const u = seated.at(-1)!.t + SCREEN;
  w.apply(session("a", "r1", "idle", { failures: 1 }));
  const after = sample(w, u, runMs(dots) + 2000);
  const home = arrivedAt(after);
  expect(after[home].t - u).toBeGreaterThan(runMs(dots) - 2 * SCREEN);
  const bangs = after.map(({ frame }) => inRect(frame, WIDE.r1).some((sprite) => sprite.name === "bubble_bang"));
  expect(bangs.slice(0, home).some(Boolean)).toBe(false);
  // 닿은 표본부터 이어서 1초
  const shown = bangs.slice(home).findIndex((bang) => !bang);
  expect(bangs[home]).toBe(true);
  expect(Math.abs(shown * SCREEN - TUNING.bangMs)).toBeLessThanOrEqual(ONE);
});

it("D4: 멀리서 달려 돌아오는 동안 턴이 끝나면(E1) 방의 상황은 곧바로 E1이고, 꼬리 세우기는 제자리에 닿은 표본부터 1.5초 보인다", () => {
  const dots = toWall(WIDE.r1, 1);
  const { w, t } = bangingWide(1);
  w.apply(session("a", "r1", "idle", { failures: 0 }));
  const after = sample(w, t, runMs(dots) + 3000);
  const home = arrivedAt(after);
  expect(after[home].t - t).toBeGreaterThan(runMs(dots) - 2 * SCREEN);
  for (const { frame } of after.slice(0, home)) {
    expect(roomOf(frame, "r1").situation).toBe("E1");
    expect(inRect(frame, WIDE.r1).map((sprite) => sprite.name)).toEqual(["zoomies_run"]);
  }
  const tail = after.slice(home).findIndex(({ frame }) => catIn(frame, WIDE.r1).name !== "sit_tail_up");
  expect(Math.abs(tail * SCREEN - oneShotMs("E1", FRAME_MS))).toBeLessThanOrEqual(ONE);
  expect(roomOf(after.at(-1)!.frame, "r1").situation).toBe("A2");
});

it("D4: 짝 동작 중에 방이 분할돼 좁아지면(C2) 달려 돌아오는 동안 `?`를 그리지 않고, 두리번은 제자리에 닿은 표본부터 제 길이만큼이다", () => {
  const dots = toWall(WIDE.r1, 1);
  const { w, t } = boopingWide(1);
  const before = sample(w, t, runMs(dots) + 500);
  expect(roomOf(before.at(-1)!.frame, "r1").pair).toBe("boop");
  const u = before.at(-1)!.t + SCREEN;
  // r1을 반으로 줄이고 그 오른쪽에 새 방 r5를 둔다. r2는 더는 r1의 이웃이 아니다
  const half: Rect = { x: 0, y: 0, w: 797, h: 240 };
  w.setRooms([{ runtime_id: "r1", rect: half }, { runtime_id: "r5", rect: { x: 803, y: 0, w: 797, h: 240 } }, { runtime_id: "r2", rect: WIDE.r2 }], u);
  const after = sample(w, u, runMs(toWall(half, 1)) + oneShotMs("C2", FRAME_MS) + 1500);
  const home = arrivedAt(after);
  expect(home).toBeGreaterThan(0);
  expect(after[home].t - u).toBeGreaterThan(runMs(toWall(half, 1)) - NEIGHBOR_ONE);
  for (const { frame } of after.slice(0, home)) {
    expect(roomOf(frame, "r1").situation).toBe("C2");
    expect(inRect(frame, half).map((sprite) => sprite.name)).toEqual(["zoomies_run"]);
  }
  const looked = after.slice(home).findIndex(({ frame }) => roomOf(frame, "r1").situation !== "C2");
  expect(Math.abs(looked * SCREEN - oneShotMs("C2", FRAME_MS))).toBeLessThanOrEqual(ONE);
});
