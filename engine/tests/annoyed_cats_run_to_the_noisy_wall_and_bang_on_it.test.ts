// 스펙: specs/2026-12-06-work-variety.md
// A5 엔진: B1 고양이는 1.5초 하악질 뒤 좌우 이웃 가운데 `zoomies`인 방 쪽 벽으로 달려가 `wall_bang`을 하고, 위아래 이웃만이면
//    제자리, 짜증이 풀리면 달려 돌아온다. 방 너비가 흔들려도 대상과 자리가 튀지 않는다
// D4 옆방 소음 짜증(B1)은 지금처럼 하악질과 💢로 시작하고, 1.5초 뒤 시끄러운 옆방 쪽 벽까지 달려가(달려 돌아오기와 같은 빠르기·상한)
//    앞발로 벽을 두들긴다(💢는 방 안쪽). 짜증이 풀리면 달려 돌아온다. 시끄러운 옆방은 좌우로 맞닿은 이웃 가운데 그 세션의 `zoomies`가
//    참인 방이고(그 방 그림이 A5가 아니어도), 둘이면 벽까지 가까운 쪽이며, 달려가기 시작할 때 한 번 정한다. 그 방이 이웃이 아니게
//    되거나 `zoomies`가 꺼지면 달려 돌아와 하악질을 잇는다. 위아래 이웃만 시끄러우면 제자리에서 하악질을 잇는다
// 스펙: specs/2026-12-06-smooth-walk-leftovers.md
// D1 가로로 움직이는 동안의 표본은 초당 30번까지다. 벽까지 달려가는 동안도 그렇다
// 스펙: specs/2026-12-07-zoomies-back-and-forth-steady-run.md
// D2 모든 달리기는 늘 초당 96도트이고 걸리는 시간의 상한이 없다. 벽까지 달려가기와 돌아오기도 거리만큼 걸린다
import { expect, it } from "vitest";
import { homeOf, wallSide, type At, type Rect } from "../src/rooms";
import { oneShotMs, runMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, SessionMessage, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면)
const SCREEN = 1000 / 144;
// 입주 상자(C1)가 끝나 짜증(B1)을 그리기 시작하는 시각
const BORN = oneShotMs("C1", FRAME_MS);
const AFTER = TUNING.wallBangAfterMs;
// 2×2 방(400px, 배율 1)의 가운데 제자리에서 벽까지의 도트와 그만큼 달리는 시간
const WALL = (RECTS.r1.w - atlas.cell) / 2;
const WALL_MS = runMs(WALL);
// 144Hz 표본 하나에 달려 움직일 수 있는 도트(초당 96도트에 도트 내림 1)
const PER_SAMPLE = (TUNING.zoomiesDotsPerSec * (1000 / 144)) / 1000 + 1;
const CELL = atlas.cell;
const ANGER_W = atlas.props.bubble_anger[0].length;

interface Sample {
  t: number;
  frame: Frame;
}

/** 방 rect 안에 왼쪽 변이 있는 것들. 이웃 방의 고양이와 가른다 */
const inside = (frame: Frame, rect: Rect): Sprite[] => frame.sprites.filter((sprite) => sprite.x >= rect.x && sprite.x < rect.x + rect.w);
const catIn = (frame: Frame, rect: Rect): Sprite => inside(frame, rect).find((sprite) => sprite.kind === "cat")!;
const roomOf = (frame: Frame, id: string) => frame.rooms.find((room) => room.runtime_id === id)!;

/** 방 목록 layout을 놓고 annoyed 방에는 짜증 난 세션, noisy 방들에는 우다다 세션을 둔 World. 입주 상자가 끝나는 BORN까지 돌린다. */
function scene(layout: Room[], annoyed: string, noisy: string[], loud: Partial<SessionMessage> = {}): World {
  const w = world();
  w.setRooms(layout, 0);
  w.apply(session("a", annoyed, "idle", { annoyed: true }));
  noisy.forEach((id, i) => w.apply({ ...session(`n${i}`, id, "working", { zoomies: true }), ...loud }));
  for (let t = 0; t < BORN; t += STEP) w.frame(t, 1);
  return w;
}

/** from부터 ms 동안 화면 주사율로 뜬 표본들. each가 있으면 표본마다 먼저 부른다(방 목록 흔들기). */
function watch(w: World, from: number, ms: number, each?: (t: number, i: number) => void): Sample[] {
  const out: Sample[] = [];
  let i = 0;
  for (let t = from; t < from + ms; t += SCREEN) {
    each?.(t, i++);
    out.push({ t, frame: w.frame(t, 1) });
  }
  return out;
}

/** 방 rect의 고양이 자리 at에서 제자리 칸의 왼쪽 위(배율 1). */
const home = (rect: Rect, at: At = { x: 0.5, y: 1 }) => homeOf(rect, at, CELL);

it("맞닿은 방이 어느 쪽 벽의 이웃인지: 왼쪽 -1, 오른쪽 1, 위아래·대각선·떨어진 방 0", () => {
  const gap = TUNING.neighborGapPx;
  expect(wallSide(RECTS.r1, RECTS.r2, gap)).toBe(1);
  expect(wallSide(RECTS.r2, RECTS.r1, gap)).toBe(-1);
  expect(wallSide(RECTS.r1, RECTS.r3, gap)).toBe(0);
  expect(wallSide(RECTS.r1, RECTS.r4, gap)).toBe(0);
  expect(wallSide(RECTS.r1, { ...RECTS.r2, x: RECTS.r1.w + gap + 1 }, gap)).toBe(0);
});

it("1.5초 동안 제자리에서 하악질한 뒤, 오른쪽 옆방이 우다다면 오른쪽 벽까지 달려가 칸 오른쪽 변을 벽에 대고 두들긴다. 💢는 방 안쪽이다", () => {
  const r1 = RECTS.r1;
  const at = home(r1);
  const w = scene([{ runtime_id: "r1", rect: r1 }, { runtime_id: "r2", rect: RECTS.r2 }], "r1", ["r2"]);
  const samples = watch(w, BORN, AFTER + WALL_MS + 2000);
  for (const { frame } of samples) expect(roomOf(frame, "r1").situation).toBe("B1");

  // 처음 1.5초는 제자리 하악질
  const hissing = samples.filter(({ t }) => t < BORN + AFTER);
  for (const { frame } of hissing) {
    expect(roomOf(frame, "r1").wall).toBeUndefined();
    expect(catIn(frame, r1)).toMatchObject({ name: "annoyed_hiss", x: at.x, y: at.y });
    expect(inside(frame, r1).map((sprite) => sprite.name)).toEqual(["annoyed_hiss", "bubble_anger"]);
  }

  // 1.5초가 된 표본부터 먼지 없이 오른쪽 벽으로 달려간다. 달려 돌아오기와 같은 초당 96도트이고 거리만큼 걸린다
  const right = r1.x + r1.w - at.x - CELL;
  expect(right).toBe(WALL);
  const running = samples.filter(({ frame }) => roomOf(frame, "r1").wall === "run");
  expect(running[0].t - (BORN + AFTER)).toBeLessThan(SCREEN);
  expect(running.at(-1)!.t - running[0].t).toBeLessThan(runMs(right));
  expect(running.at(-1)!.t - running[0].t).toBeGreaterThan(runMs(right) - 2 * SCREEN);
  const perSample = PER_SAMPLE;
  let x = 0;
  for (const { frame } of running) {
    const cat = catIn(frame, r1);
    expect(inside(frame, r1).map((sprite) => sprite.name)).toEqual(["zoomies_run"]);
    // zoomies_run은 머리가 왼쪽이라 오른쪽으로 달릴 때 뒤집는다
    expect(cat).toMatchObject({ flip: true, y: at.y });
    expect(cat.x - at.x).toBeGreaterThanOrEqual(x);
    expect(cat.x - at.x - x).toBeLessThanOrEqual(perSample);
    expect(cat.x - at.x).toBeLessThan(right);
    x = cat.x - at.x;
  }

  // 벽에 닿은 뒤: 칸 오른쪽 변이 방 오른쪽 벽이고, 💢는 wall_bang의 자리(머리 왼쪽 위, 방 안쪽)에 있다
  const banging = samples.filter(({ frame }) => roomOf(frame, "r1").wall === "bang");
  expect(banging.length).toBeGreaterThan(0);
  expect(samples.indexOf(banging[0])).toBe(samples.indexOf(running.at(-1)!) + 1);
  const frames = new Set<number>();
  for (const { frame } of banging) {
    const cat = catIn(frame, r1);
    expect(cat).toMatchObject({ name: "wall_bang", x: r1.x + r1.w - CELL, y: at.y, flip: false });
    frames.add(cat.frame);
    const anger = inside(frame, r1).filter((sprite) => sprite.kind === "prop");
    const [ax, ay] = atlas.anchors.wall_bang.bubble_anger[cat.frame];
    expect(anger).toEqual([{ kind: "prop", name: "bubble_anger", frame: 0, palette: "", x: cat.x + ax, y: cat.y + ay, flip: false }]);
    expect(anger[0].x + ANGER_W).toBeLessThanOrEqual(r1.x + r1.w);
    expect(anger[0].y).toBeGreaterThanOrEqual(r1.y);
    // 마우스로 잡히는 칸은 그려진 자리를 따른다
    expect(frame.spots.filter((spot) => spot.runtime_id === "r1")).toEqual([{ runtime_id: "r1", x: right }]);
  }
  expect(frames).toEqual(new Set([0, 1, 2]));
});

it("왼쪽 옆방이 우다다면 왼쪽 벽까지 달려가 뒤집어 두들기고, 💢도 함께 뒤집혀 방 안쪽(오른쪽)에 있다", () => {
  const r2 = RECTS.r2;
  const at = home(r2);
  const w = scene([{ runtime_id: "r1", rect: RECTS.r1 }, { runtime_id: "r2", rect: r2 }], "r2", ["r1"]);
  const samples = watch(w, BORN, AFTER + WALL_MS + 1000);
  const running = samples.filter(({ frame }) => roomOf(frame, "r2").wall === "run");
  expect(running.length).toBeGreaterThan(0);
  for (const { frame } of running) expect(catIn(frame, r2)).toMatchObject({ name: "zoomies_run", flip: false });
  const banging = samples.filter(({ frame }) => roomOf(frame, "r2").wall === "bang");
  expect(banging.length).toBeGreaterThan(0);
  for (const { frame } of banging) {
    const cat = catIn(frame, r2);
    expect(cat).toMatchObject({ name: "wall_bang", x: r2.x, y: at.y, flip: true });
    const [ax, ay] = atlas.anchors.wall_bang.bubble_anger[cat.frame];
    const anger = inside(frame, r2).filter((sprite) => sprite.kind === "prop");
    expect(anger).toEqual([{ kind: "prop", name: "bubble_anger", frame: 0, palette: "", x: cat.x + CELL - ax - ANGER_W, y: cat.y + ay, flip: true }]);
    expect(anger[0].x).toBeGreaterThan(cat.x + CELL / 2 - ANGER_W);
    expect(frame.spots.filter((spot) => spot.runtime_id === "r2")).toEqual([{ runtime_id: "r2", x: r2.x - at.x }]);
  }
});

it("위아래로 맞닿은 옆방만 우다다면 벽으로 가지 않고 제자리에서 하악질을 잇는다", () => {
  const r1 = RECTS.r1;
  const at = home(r1);
  // r3은 r1의 아래쪽 방이고 r2는 조용한 오른쪽 방이다
  const w = scene([{ runtime_id: "r1", rect: r1 }, { runtime_id: "r2", rect: RECTS.r2 }, { runtime_id: "r3", rect: RECTS.r3 }], "r1", ["r3"]);
  w.apply(session("q", "r2", "working"));
  for (const { frame } of watch(w, BORN, AFTER + 5000)) {
    expect(roomOf(frame, "r1")).toMatchObject({ situation: "B1" });
    expect(roomOf(frame, "r1").wall).toBeUndefined();
    expect(catIn(frame, r1)).toMatchObject({ name: "annoyed_hiss", x: at.x, y: at.y });
    expect(frame.spots.filter((spot) => spot.runtime_id === "r1")).toEqual([]);
  }
});

// 세 방이 한 줄: 왼쪽 L, 가운데 M(짜증), 오른쪽 R. 둘 다 우다다다
const ROW = (width = 400): Record<string, Rect> => ({
  L: { x: 0, y: 0, w: 300, h: 240 },
  M: { x: 306, y: 0, w: width, h: 240 },
  R: { x: 712, y: 0, w: 300, h: 240 },
});
const row = (at: At, width = 400): Room[] => Object.entries(ROW(width)).map(([id, rect]) => ({ runtime_id: id, rect, ...(id === "M" && { at }) }));

/**
 * 가운데 방 M 고양이가 벽을 두들기는 동안의 그려진 쪽(뒤집힘)과 제자리에서 잰 자리들. wall은 칸의 그쪽 변(왼쪽 벽이면 왼쪽 변)이
 * 그 표본의 방의 그쪽 벽과 같은지다
 */
function banging(samples: Sample[], at: At, width: (i: number) => number): { flip: boolean; x: number; wall: boolean }[] {
  return samples.flatMap(({ frame }, i) => {
    if (roomOf(frame, "M").wall !== "bang") return [];
    const rect = ROW(width(i)).M;
    const cat = catIn(frame, rect);
    expect(cat.name).toBe("wall_bang");
    const wall = cat.flip ? cat.x === rect.x : cat.x + CELL === rect.x + rect.w;
    return [{ flip: cat.flip, x: cat.x - home(rect, at).x, wall }];
  });
}

it("양쪽 옆방이 다 우다다면 벽까지 가까운 쪽으로 가고, 같으면 왼쪽으로 간다", () => {
  for (const [at, flip] of [
    [{ x: 0.3, y: 1 }, true],
    [{ x: 0.7, y: 1 }, false],
    [{ x: 0.5, y: 1 }, true],
  ] as const) {
    const w = scene(row(at), "M", ["L", "R"]);
    const seen = banging(watch(w, BORN, AFTER + WALL_MS + 1000), at, () => 400);
    expect(seen.length, `at ${at.x}`).toBeGreaterThan(0);
    expect(new Set(seen.map((s) => s.flip)), `at ${at.x}`).toEqual(new Set([flip]));
  }
});

it("양쪽 벽까지가 1도트 차이로 오가게 방 너비가 표본마다 흔들려도, 달려가기 시작할 때 고른 쪽과 벽에 닿은 자리가 그대로다", () => {
  // 제자리가 가운데보다 조금 오른쪽이면 너비 400에서는 양쪽 벽까지가 같고(왼쪽), 401에서는 오른쪽 벽이 1도트 가깝다
  const at = { x: 0.502, y: 1 };
  for (const start of [400, 401]) {
    const width = (i: number) => (i < 2 ? start : start + (i % 2 === 0 ? 0 : start === 400 ? 1 : -1));
    const w = scene(row(at, start), "M", ["L", "R"]);
    // 달려가기 시작하기 조금 전부터 흔든다
    const from = watch(w, BORN, AFTER - 10 * SCREEN).at(-1)!.t + SCREEN;
    const samples = watch(w, from, WALL_MS + 1500, (t, i) => w.setRooms(row(at, width(i)), t));
    const seen = banging(samples, at, width);
    expect(seen.length, `너비 ${start}`).toBeGreaterThan(20);
    // 처음 고른 쪽: 400이면 같아서 왼쪽, 401이면 오른쪽
    expect(new Set(seen.map((s) => s.flip)), `너비 ${start}`).toEqual(new Set([start === 400]));
    // [의도] 벽에 닿은 뒤의 자리는 제자리에서 잰 도트가 아니라 지금 방의 그쪽 벽이다. 너비가 1px 흔들리면 오른쪽 벽은 그만큼 따라
    //        움직이고(왼쪽 벽은 그대로), 칸의 그쪽 변은 표본마다 벽에 붙어 있다
    // [이유] specs/2026-12-06-work-variety.md D4 "벽까지 달려가 앞발로 벽을 두들긴다". 제자리에서 잰 자리가 하나로 같다는 예전 단언은
    //        방이 넓어지면 벽에서 떨어진 채 허공을 치는 그림도 통과시켰다(검토 결함 2)
    expect(seen.every((s) => s.wall), `너비 ${start}`).toBe(true);
    // 달려가는 동안에도 쪽이 바뀌지 않는다
    const runs = samples.filter(({ frame }) => roomOf(frame, "M").wall === "run");
    expect(runs.length).toBeGreaterThan(0);
    expect(new Set(runs.map(({ frame }) => catIn(frame, ROW(start).M).flip)).size).toBe(1);
  }
});

it("양쪽 옆방이 다 우다다라 왼쪽 벽을 두들기다 왼쪽만 조용해지면, 곧장 건너가지 않고 제자리로 달려 돌아온 뒤 오른쪽 벽으로 간다", () => {
  // 제자리가 왼쪽 벽에 가까워 왼쪽을 고른다. L의 세션은 n0, R의 세션은 n1이다
  const at = { x: 0.3, y: 1 };
  const rect = ROW().M;
  const w = scene(row(at), "M", ["L", "R"]);
  const before = watch(w, BORN, AFTER + WALL_MS + 500);
  const last = before.at(-1)!.frame;
  expect(roomOf(last, "M").wall).toBe("bang");
  expect(catIn(last, rect)).toMatchObject({ name: "wall_bang", x: rect.x, flip: true });
  const t = before.at(-1)!.t + SCREEN;
  w.apply(session("n0", "L", "working"));
  // 왼쪽 벽에서 제자리까지(약 105도트)와 제자리에서 오른쪽 벽까지(약 247도트)를 달린다
  const after = watch(w, t, runMs(rect.w - CELL) + 1000);
  const state = ({ frame }: Sample) => roomOf(frame, "M").wall ?? (roomOf(frame, "M").dash ? "dash" : "hiss");
  // [의도] 벽을 버린 표본에서는 새 벽을 고르지 않는다. 달려 돌아오는 동안에도 고르지 않고, 제자리에 닿은 다음 표본에 오른쪽으로 간다
  // [이유] specs/2026-12-06-work-variety.md D4 "그 방이 이웃이 아니게 되거나 `zoomies`가 꺼지면 달려 돌아와 하악질을 잇는다".
  //        고친 앞에는 같은 표본에 반대쪽 벽으로 곧장 건너가 352도트를 0.5초에 달렸다(검토 결함 3)
  expect(after.map(state).filter((value, i, all) => i === 0 || value !== all[i - 1])).toEqual(["dash", "hiss", "run", "bang"]);
  let x = -Infinity;
  for (const sample of after) {
    const cat = catIn(sample.frame, rect);
    const from = cat.x - home(rect, at).x;
    if (state(sample) === "dash") {
      // 왼쪽 벽에서 제자리(오른쪽)로 달려 돌아오며 제자리를 넘지 않는다
      expect(cat).toMatchObject({ name: "zoomies_run", flip: true });
      expect(from).toBeGreaterThanOrEqual(x);
      expect(from).toBeLessThan(0);
      x = from;
    } else if (state(sample) === "hiss") {
      expect(cat).toMatchObject({ name: "annoyed_hiss", x: home(rect, at).x });
    } else if (state(sample) === "bang") {
      expect(cat).toMatchObject({ name: "wall_bang", flip: false });
      expect(cat.x + CELL).toBe(rect.x + rect.w);
    }
  }
});

/** 오른쪽 벽을 두들기는 r1 고양이. 시끄러운 옆방 r2의 세션은 n0이다 */
function bangingAtRight(): { w: World; t: number; layout: Room[] } {
  const layout = [{ runtime_id: "r1", rect: RECTS.r1 }, { runtime_id: "r2", rect: RECTS.r2 }];
  const w = scene(layout, "r1", ["r2"]);
  const samples = watch(w, BORN, AFTER + WALL_MS + 500);
  expect(roomOf(samples.at(-1)!.frame, "r1").wall).toBe("bang");
  return { w, t: samples.at(-1)!.t + SCREEN, layout };
}

/** after의 표본들이 '벽에서 제자리까지 이어서 초당 96도트로 달려와 거리만큼 걸려 도착'인지 보고, 제자리에 닿은 첫 표본의 번호를 낸다. */
function expectRunHome(after: Sample[], situation: string): number {
  const r1 = RECTS.r1;
  const at = home(r1);
  let x = r1.x + r1.w - CELL - at.x;
  let arrived = -1;
  after.forEach(({ t, frame }, i) => {
    expect(roomOf(frame, "r1").situation).toBe(situation);
    expect(roomOf(frame, "r1").wall).toBeUndefined();
    const now = catIn(frame, r1).x - at.x;
    if (arrived === -1 && now === 0 && !roomOf(frame, "r1").dash) arrived = i;
    if (arrived !== -1) {
      expect(now).toBe(0);
      return;
    }
    expect(roomOf(frame, "r1").dash).toBe(true);
    expect(inside(frame, r1).map((sprite) => sprite.name)).toEqual(["zoomies_run"]);
    // 제자리(왼쪽)로 달리므로 뒤집지 않는다
    expect(catIn(frame, r1).flip).toBe(false);
    expect(now).toBeLessThanOrEqual(x);
    expect(x - now).toBeLessThanOrEqual(PER_SAMPLE);
    expect(t - after[0].t).toBeLessThan(WALL_MS);
    x = now;
  });
  expect(arrived).toBeGreaterThan(0);
  return arrived;
}

it("시끄러운 옆방의 우다다가 꺼지면 벽에서 달려 돌아와 제자리에서 하악질을 잇고, 다시 켜지면 곧바로 다시 달려간다", () => {
  const { w, t } = bangingAtRight();
  w.apply(session("n0", "r2", "working"));
  const after = watch(w, t, WALL_MS + 1000);
  const arrived = expectRunHome(after, "B1");
  for (const { frame } of after.slice(arrived)) {
    expect(catIn(frame, RECTS.r1)).toMatchObject({ name: "annoyed_hiss", x: home(RECTS.r1).x });
    expect(inside(frame, RECTS.r1).map((sprite) => sprite.name)).toEqual(["annoyed_hiss", "bubble_anger"]);
  }
  // 짜증은 1.5초 넘게 이어졌으므로 기다리지 않는다
  w.apply(session("n0", "r2", "working", { zoomies: true }));
  const again = watch(w, t + WALL_MS + 1000, 300);
  expect(roomOf(again[0].frame, "r1").wall).toBe("run");
});

it("시끄러운 옆방이 이웃이 아니게 되면(분할 창이 닫히거나 멀어짐) 달려 돌아와 하악질을 잇는다", () => {
  for (const moved of [
    [{ runtime_id: "r1", rect: RECTS.r1 }],
    [{ runtime_id: "r1", rect: RECTS.r1 }, { runtime_id: "r2", rect: { ...RECTS.r2, x: RECTS.r2.x + 40 } }],
  ]) {
    const { w, t } = bangingAtRight();
    w.setRooms(moved, t);
    const after = watch(w, t, WALL_MS + 1000);
    const arrived = expectRunHome(after, "B1");
    expect(catIn(after.at(-1)!.frame, RECTS.r1)).toMatchObject({ name: "annoyed_hiss", x: home(RECTS.r1).x });
    // 표본 수로 견준다(부동소수 곱의 끝자리 오차를 피함)
    expect(arrived).toBeLessThanOrEqual(Math.ceil(WALL_MS / SCREEN) + 1);
  }
});

it("벽을 두들기던 방을 시끄러운 옆방 쪽으로 분할해 새 방이 그 사이에 생기면, 좁아진 방의 벽 안에서 제자리로 달려 돌아와 하악질을 잇는다", () => {
  const wide: Rect = { x: 0, y: 0, w: 800, h: 300 };
  const noisy: Rect = { x: 806, y: 0, w: 800, h: 300 };
  const half: Rect = { x: 0, y: 0, w: 397, h: 300 };
  const split: Rect = { x: 403, y: 0, w: 397, h: 300 };
  const w = scene([{ runtime_id: "r1", rect: wide }, { runtime_id: "r2", rect: noisy }], "r1", ["r2"]);
  const before = watch(w, BORN, AFTER + runMs((wide.w - CELL) / 2) + 500);
  expect(roomOf(before.at(-1)!.frame, "r1").wall).toBe("bang");
  expect(catIn(before.at(-1)!.frame, wide).x + CELL).toBe(wide.x + wide.w);
  // 분할: r1이 반으로 줄고 새 방 r5가 r1과 시끄러운 r2 사이에 생겨, 같은 표본에 r2가 이웃이 아니게 된다
  const t = before.at(-1)!.t + SCREEN;
  w.setRooms([{ runtime_id: "r1", rect: half }, { runtime_id: "r2", rect: noisy }, { runtime_id: "r5", rect: split }], t);
  const after = watch(w, t, runMs((half.w - CELL) / 2) + 1000);
  // r1의 고양이. 칸이 r1 밖(r5)에 그려져도 찾도록 방이 아니라 그림 이름으로 고른다. r5는 입주 상자, r2는 오른쪽 끝 방의 우다다다
  const own = (frame: Frame) =>
    frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < noisy.x && ["zoomies_run", "annoyed_hiss", "wall_bang"].includes(sprite.name))!;
  const at = home(half);
  // [의도] 벽을 버리는 표본에 지금 자리를 좁아진 방의 벽 안으로 잘라, 그 벽에서 제자리로 달려 돌아온다(커서 반응·눌러앉기와 같은 규칙)
  // [이유] 고친 앞에는 넓던 방의 벽 자리에서 달려 돌아오기를 시작해 약 0.27초 동안 자기 방 벽 밖(새 방 r5)에 그려졌다(검토 결함 1)
  expect(roomOf(after[0].frame, "r1").dash).toBe(true);
  expect(own(after[0].frame).x + CELL).toBe(half.x + half.w);
  for (const { frame } of after) {
    expect(roomOf(frame, "r1")).toMatchObject({ situation: "B1" });
    expect(roomOf(frame, "r1").wall).toBeUndefined();
    const cat = own(frame);
    expect(cat.x).toBeGreaterThanOrEqual(half.x);
    expect(cat.x + CELL).toBeLessThanOrEqual(half.x + half.w);
  }
  expect(own(after.at(-1)!.frame)).toMatchObject({ name: "annoyed_hiss", x: at.x });
});

it("두들기는 동안 방이 넓어지거나 좁아져도(분할선 이동, 창 최대화) 칸의 그쪽 변은 지금 방의 그쪽 벽에 붙어 있다", () => {
  // [의도] 시끄러운 옆방은 그대로 맞닿아 있고 분할선만 옮긴다. 오른쪽 벽을 두들기는 r1과 왼쪽 벽을 두들기는 r2를 함께 본다
  // [이유] 고친 앞에는 넓어지면 달려가기 시작할 때 정한 자리에 남아 벽에서 떨어진 채 허공을 쳤다(검토 결함 2,
  //        specs/2026-12-06-work-variety.md A5 "방 너비가 흔들려도 대상과 자리가 튀지 않는다")
  for (const shift of [100, -100, 60, -60]) {
    for (const annoyed of ["r1", "r2"]) {
      const layout = [{ runtime_id: "r1", rect: RECTS.r1 }, { runtime_id: "r2", rect: RECTS.r2 }];
      const w = scene(layout, annoyed, [annoyed === "r1" ? "r2" : "r1"]);
      const before = watch(w, BORN, AFTER + WALL_MS + 500);
      expect(roomOf(before.at(-1)!.frame, annoyed).wall).toBe("bang");
      const t = before.at(-1)!.t + SCREEN;
      // 분할선을 shift만큼 오른쪽으로 옮긴다. 두 방은 그대로 맞닿아 있다
      const moved: Record<string, Rect> = {
        r1: { ...RECTS.r1, w: RECTS.r1.w + shift },
        r2: { ...RECTS.r2, x: RECTS.r2.x + shift, w: RECTS.r2.w - shift },
      };
      w.setRooms([{ runtime_id: "r1", rect: moved.r1 }, { runtime_id: "r2", rect: moved.r2 }], t);
      const rect = moved[annoyed];
      for (const { frame } of watch(w, t, 1500)) {
        const label = `${annoyed} ${shift}`;
        expect(roomOf(frame, annoyed).wall, label).toBe("bang");
        const cat = catIn(frame, rect);
        expect(cat.name, label).toBe("wall_bang");
        if (annoyed === "r1") expect(cat.x + CELL, label).toBe(rect.x + rect.w);
        else expect(cat.x, label).toBe(rect.x);
        // 마우스로 잡히는 칸도 그려진 자리를 따른다
        expect(frame.spots.filter((spot) => spot.runtime_id === annoyed), label).toEqual([{ runtime_id: annoyed, x: cat.x - home(rect).x }]);
      }
    }
  }
});

it("짜증이 풀리면 벽에서 거리만큼 걸려 달려 돌아와 제자리에서 새 상황을 그린다", () => {
  const { w, t } = bangingAtRight();
  w.apply(session("a", "r1", "working"));
  const after = watch(w, t, WALL_MS + 1000);
  const arrived = expectRunHome(after, "A4");
  for (const { frame } of after.slice(arrived)) expect(catIn(frame, RECTS.r1)).toMatchObject({ name: "knead_sit", x: home(RECTS.r1).x });
});

it("벽을 두들기다 쥐이면 그 표본에 손에 들리고, 놓으면 착지한 뒤 하악질부터 다시 한다", () => {
  const { w, t, layout } = bangingAtRight();
  w.setRooms([{ ...layout[0], held: true }, layout[1]], t);
  const held = watch(w, t, 300);
  for (const { frame } of held) {
    expect(roomOf(frame, "r1")).toMatchObject({ situation: "D3" });
    expect(roomOf(frame, "r1").wall).toBeUndefined();
    expect(catIn(frame, RECTS.r1)).toMatchObject({ name: "held_dangle", x: home(RECTS.r1).x });
  }
  const dropAt = held.at(-1)!.t + SCREEN;
  w.setRooms(layout, dropAt);
  const after = watch(w, dropAt, oneShotMs("D5", FRAME_MS) + AFTER - 100);
  for (const { frame } of after) {
    expect(roomOf(frame, "r1").wall).toBeUndefined();
    expect(catIn(frame, RECTS.r1).x).toBe(home(RECTS.r1).x);
  }
  expect(catIn(after.at(-1)!.frame, RECTS.r1).name).toBe("annoyed_hiss");
});

it("벽까지 달려가는 동안에는 초당 30번까지 표본을 뜨게 알리고, 벽에 닿으면 격자로 돌아간다. 벽 두들기기에는 !가 뜨지 않는다", () => {
  // 시끄러운 옆방도 짜증 나 있어 제자리에서 하악질한다(B1이 A5보다 앞선다). 그 방의 고양이는 움직이지 않는다
  const w = scene([{ runtime_id: "r1", rect: RECTS.r1 }, { runtime_id: "r2", rect: RECTS.r2 }], "r1", ["r2"], { annoyed: true });
  const samples = watch(w, BORN, AFTER + WALL_MS + 1000);
  for (const { frame } of samples) {
    expect(roomOf(frame, "r2")).toMatchObject({ situation: "B1" });
    expect(roomOf(frame, "r2").wall).toBeUndefined();
    const wall = roomOf(frame, "r1").wall;
    if (wall === "run") expect(frame).toMatchObject({ smooth: true, pace: 1000 / TUNING.moveFps });
    else expect(frame).toMatchObject({ smooth: false, pace: 0 });
  }
  const runs = samples.filter(({ frame }) => roomOf(frame, "r1").wall === "run");
  expect(runs.length).toBeGreaterThan(5);
  expect(runs.length).toBeLessThanOrEqual(Math.ceil(WALL_MS / SCREEN) + 1);
  expect(roomOf(samples.at(-1)!.frame, "r1").wall).toBe("bang");

  w.apply(session("a", "r1", "idle", { annoyed: true, failures: 1 }));
  for (const { frame } of watch(w, samples.at(-1)!.t + SCREEN, 1000)) {
    expect(frame.sprites.filter((sprite) => sprite.name === "bubble_bang")).toEqual([]);
    expect(roomOf(frame, "r1").wall).toBe("bang");
  }
});
