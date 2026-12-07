// 스펙: specs/2026-12-06-neighbor-cats.md
// A4 엔진: 좌우 이웃 세션이 60초 넘게 쉬지 않으면 옆방의 쉬는 고양이가 분할선 쪽 벽으로 달려가 그쪽을 보고 앉고, 이웃이 쉬면 달려
//    돌아온다. 구경 중에는 유휴 동작을 하지 않고 1분 멈춤을 따른다
// D3 좌우로 맞닿은 이웃 방의 세션이 쉬지 않고(idle이 아닌 phase) 60초 넘게 이어지면, 그 옆방의 쉬는 고양이(높이 조건은 없음)는
//    분할선 쪽 벽까지 달려가 그쪽을 보고 앉아(`sit_look`) 구경하고, 이웃이 쉬게 되면 달려 돌아온다. 양쪽 이웃이 다 바쁘면 먼저 바빠진
//    쪽을 보고, 구경을 시작할 때 한 번 정한다. 구경하는 고양이는 유휴 동작·짝 동작을 하지 않고 그림이 멈춰 있어 1분 멈춤 규칙을 그대로
//    따른다. 구경 중에 커서·타자·쥠·`!`가 오거나 세션 상태가 바뀌면 그만두고 달려 돌아오며, 그것이 끝난 뒤 이웃이 아직 바쁘면 다시
//    간다. 60초는 엔진이 그 세션을 쉬지 않는 phase로 처음 본 때부터 센다(스냅숏으로 처음 받은 세션은 받은 때부터). 상황(B2·B3 옆방
//    구경)이 아니라 Idle(A2) 위에 얹는 연출이고, 상황의 우선순위는 그대로다
// D4 위아래로 맞닿은 이웃은 구경하지 않는다. 수면(A1)의 고양이도 하지 않는다
// specs/2026-12-06-work-rhythm.md D4(답): 자리 비움 동안 쉬는 고양이는 졸고, 돌아오면 졸던 고양이가 모두 기지개를 켠다. 구경도 이를 따른다
// specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2(답): 모든 달리기는 늘 초당 96도트이고 걸리는 시간의 상한이 없다.
//    D4(답): 달려 돌아오는 동안 온 `!`는 제자리에 닿은 뒤 제 길이만큼 뜬다
import { expect, it } from "vitest";
import { homeOf, type Rect } from "../src/rooms";
import { oneShotMs, runMs, type SessionView } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const SCREEN = 1000 / 144;
const CELL = atlas.cell;
const BUSY = TUNING.watchBusyMs;
// 제자리(방 아랫변 가운데)에서 분할선 쪽 벽까지 176도트를 초당 96도트로 달리는 시간(약 1.8초)
const RUN_MS = runMs((RECTS.r1.w - CELL) / 2);
const HOME = (rect: Rect) => homeOf(rect, { x: 0.5, y: 1 }, CELL);

const roomOf = (frame: Frame, id: string) => frame.rooms.find((room) => room.runtime_id === id)!;
const catIn = (frame: Frame, rect: Rect): Sprite =>
  frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x >= rect.x && sprite.x < rect.x + rect.w && sprite.y >= rect.y && sprite.y < rect.y + rect.h)!;
const key = (sprite: Sprite) => `${sprite.name}:${sprite.frame}:${sprite.x}:${sprite.flip}`;

const two = (r1: Partial<Room> = {}, r2: Partial<Room> = {}): Room[] => [
  { runtime_id: "r1", rect: RECTS.r1, ...r1 },
  { runtime_id: "r2", rect: RECTS.r2, ...r2 },
];

/**
 * r1에 쉬는 세션, r2에 생각 중인 세션을 0초에 둔 창. 유휴 동작 굴림은 0.99라 첫 유휴 동작 차례가 쉬기 시작하고 약 75초 뒤다
 * (그래서 60초째에 r1은 아무 동작도 하지 않는다).
 */
function busyRight(): World {
  const w = world(() => 0, () => 0.99);
  w.setRooms(two(), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "thinking"));
  return w;
}

/** 격자로 from부터 until 전까지 돌린다. */
function run(w: World, from: number, until: number): { t: number; frame: Frame }[] {
  const out = [];
  for (let t = from; t < until; t += STEP) out.push({ t, frame: w.frame(t, 1) });
  return out;
}

/** 구경하러 벽에 앉을 때까지 격자로 돌린다. 앉은 첫 틱의 시각을 낸다. */
function seated(w: World, id: string, from: number, within = 200_000): number {
  for (let t = from; t < from + within; t += STEP) if (roomOf(w.frame(t, 1), id).watch === "sit") return t;
  throw new Error(`${id} 고양이가 구경하러 앉지 않는다`);
}

it("바쁜 이웃을 구경하러 가는 때는 스펙의 시작값 60초다", () => {
  expect(TUNING.watchBusyMs).toBe(60_000);
});

it("A4·D3: 오른쪽 옆방이 쉬지 않은 지 60초가 되는 틱에 쉬는 고양이가 오른쪽 벽까지 달려가 칸 변을 벽에 대고 오른쪽을 보고 앉는다", () => {
  const w = busyRight();
  const before = run(w, 0, BUSY);
  for (const { frame } of before) {
    expect(roomOf(frame, "r1").watch).toBeUndefined();
    expect(roomOf(frame, "r1").act).toBeUndefined();
  }
  const samples: { t: number; frame: Frame }[] = [];
  for (let t = BUSY; t < BUSY + RUN_MS + 500; t += SCREEN) samples.push({ t, frame: w.frame(t, 1) });
  expect(roomOf(samples[0].frame, "r1")).toMatchObject({ situation: "A2", watch: "run" });
  let last = HOME(RECTS.r1).x;
  for (const { t, frame } of samples) {
    const cat = catIn(frame, RECTS.r1);
    if (t < BUSY + RUN_MS) {
      expect(roomOf(frame, "r1").watch).toBe("run");
      expect(cat).toMatchObject({ name: "zoomies_run", flip: true });
      expect(cat.x).toBeGreaterThanOrEqual(last);
      expect(frame.smooth).toBe(true);
      last = cat.x;
    } else {
      expect(roomOf(frame, "r1")).toMatchObject({ situation: "A2", watch: "sit" });
      expect(cat).toMatchObject({ name: "sit_look", frame: 1, flip: false, x: RECTS.r1.x + RECTS.r1.w - CELL, y: HOME(RECTS.r1).y });
    }
  }
});

it("A4·D3: 60초가 될 때 유휴 동작(어슬렁) 중이던 고양이는 동작을 마치고 제자리에 온 뒤에 구경하러 간다", () => {
  const w = busyRight();
  run(w, 0, BUSY - 1000);
  w.ask("r1", "amble");
  const samples = run(w, BUSY - 1000, BUSY + 20_000);
  const ended = samples.findIndex(({ frame }, i) => i > 0 && roomOf(frame, "r1").act === undefined);
  expect(samples[1].t).toBeLessThan(BUSY);
  expect(samples.slice(1, ended).every(({ frame }) => roomOf(frame, "r1").act === "amble")).toBe(true);
  expect(samples[ended].t).toBeGreaterThan(BUSY);
  // 동작이 끝난 틱이나 그 다음 틱에 간다
  const went = samples.findIndex(({ frame }) => roomOf(frame, "r1").watch !== undefined);
  expect(went - ended).toBeGreaterThanOrEqual(0);
  expect(went - ended).toBeLessThanOrEqual(1);
  expect(roomOf(samples[went].frame, "r1").watch).toBe("run");
});

it("A4·D3: 왼쪽 옆방이 바쁘면 왼쪽 벽에서 뒤집어 왼쪽을 보고 앉는다. 높이 조건은 없다", () => {
  const w = world(() => 0, () => 0.99);
  // r2 고양이를 위쪽에 놓아 두어도 구경한다
  w.setRooms(two({}, { at: { x: 0.5, y: 0 } }), 0);
  w.apply(session("a", "r1", "thinking"));
  w.apply(session("b", "r2", "idle"));
  const t = seated(w, "r2", 0);
  expect(t).toBeGreaterThanOrEqual(BUSY);
  expect(catIn(w.frame(t, 1), RECTS.r2)).toMatchObject({ name: "sit_look", frame: 1, flip: true, x: RECTS.r2.x, y: RECTS.r2.y });
});

it("A4·D3: 구경하는 동안 그림이 멈춰 있고 유휴 동작을 하지 않으며, 이웃이 쉬면 거리만큼 걸려 달려 돌아온 뒤 45–75초에 유휴 동작 차례가 온다", () => {
  const w = busyRight();
  const t = seated(w, "r1", 0);
  const still = key(catIn(w.frame(t, 1), RECTS.r1));
  // 첫 유휴 동작 차례(쉬기 시작하고 약 75초)를 지나 3분 동안
  for (const { frame } of run(w, t, t + 180_000)) {
    expect(key(catIn(frame, RECTS.r1))).toBe(still);
    expect(roomOf(frame, "r1").act).toBeUndefined();
    expect(roomOf(frame, "r1").watch).toBe("sit");
  }
  const idleAt = t + 180_000;
  w.apply(session("b", "r2", "idle"));
  const back = run(w, idleAt, idleAt + 80_000);
  expect(roomOf(back[0].frame, "r1").watch).toBeUndefined();
  expect(roomOf(back[0].frame, "r1").dash).toBe(true);
  const home = back.find(({ frame }) => catIn(frame, RECTS.r1).x === HOME(RECTS.r1).x)!;
  expect(home.t - idleAt).toBeLessThanOrEqual(RUN_MS + 2 * STEP);
  // 다음 차례는 혼자 하는 동작이거나, 이제 둘 다 쉬므로 짝 동작이다
  const acted = back.find(({ frame }) => roomOf(frame, "r1").act !== undefined || roomOf(frame, "r1").pair !== undefined)!;
  expect(acted).toBeDefined();
  expect(acted.t - home.t).toBeGreaterThanOrEqual(TUNING.idleGapMs[0]);
  expect(acted.t - home.t).toBeLessThanOrEqual(TUNING.idleGapMs[1] + 2 * STEP);
});


for (const [label, first, second] of [
  ["왼쪽이 먼저", "a", "c"],
  ["오른쪽이 먼저", "c", "a"],
] as const) {
  it(`D3: 양쪽 이웃이 다 바쁘면(${label}) 먼저 바빠진 쪽을 보고, 다른 쪽이 60초가 넘어도 그대로이며, 그쪽이 쉬면 제자리에 돌아온 뒤 아직 바쁜 다른 쪽으로 간다`, () => {
    const W = 300;
    const rects: Record<string, Rect> = {
      a: { x: 0, y: 0, w: W, h: 240 },
      b: { x: W + 6, y: 0, w: W, h: 240 },
      c: { x: 2 * (W + 6), y: 0, w: W, h: 240 },
    };
    const wall = (id: string) => (id === "a" ? { flip: true, x: rects.b.x } : { flip: false, x: rects.b.x + W - CELL });
    const w = world(() => 0, () => 0.99);
    w.setRooms(Object.entries(rects).map(([id, rect]) => ({ runtime_id: id, rect })), 0);
    // b는 80초까지 생각하다 쉰다. 그때는 양쪽 다 60초가 넘었다
    w.apply(session(`s${first}`, first, "thinking"));
    w.apply(session("sb", "b", "thinking"));
    run(w, 0, 10_000);
    w.apply(session(`s${second}`, second, "thinking"));
    run(w, 10_000, 80_000);
    w.apply(session("sb", "b", "idle"));
    const t = seated(w, "b", 80_000);
    expect(catIn(w.frame(t, 1), rects.b)).toMatchObject({ name: "sit_look", ...wall(first) });
    for (const { frame } of run(w, t, 120_000)) expect(catIn(frame, rects.b)).toMatchObject({ name: "sit_look", ...wall(first) });
    w.apply(session(`s${first}`, first, "idle"));
    const after = run(w, 120_000, 125_000);
    const homeAt = after.findIndex(({ frame }) => catIn(frame, rects.b).x === HOME(rects.b).x);
    expect(homeAt).toBeGreaterThan(0);
    const other = after.slice(homeAt).find(({ frame }) => roomOf(frame, "b").watch === "sit")!;
    expect(catIn(other.frame, rects.b)).toMatchObject({ name: "sit_look", ...wall(second) });
  });
}

it("D3: 한쪽 이웃만 60초가 넘은 때 구경을 시작하면 그쪽을 보고, 다른 쪽도 60초가 넘어도 그대로이며, 그쪽이 쉬면 다른 쪽으로 간다", () => {
  const W = 300;
  const rects: Record<string, Rect> = {
    a: { x: 0, y: 0, w: W, h: 240 },
    b: { x: W + 6, y: 0, w: W, h: 240 },
    c: { x: 2 * (W + 6), y: 0, w: W, h: 240 },
  };
  const w = world(() => 0, () => 0.99);
  w.setRooms(Object.entries(rects).map(([id, rect]) => ({ runtime_id: id, rect })), 0);
  w.apply(session("sa", "a", "thinking"));
  w.apply(session("sb", "b", "idle"));
  run(w, 0, 10_000);
  w.apply(session("sc", "c", "thinking"));
  const t = seated(w, "b", 10_000);
  expect(catIn(w.frame(t, 1), rects.b)).toMatchObject({ name: "sit_look", flip: true, x: rects.b.x });
  // c도 60초가 넘어도 처음 정한 왼쪽을 계속 본다
  for (const { frame } of run(w, t, 90_000)) expect(catIn(frame, rects.b)).toMatchObject({ name: "sit_look", flip: true, x: rects.b.x });
  w.apply(session("sa", "a", "idle"));
  const after = run(w, 90_000, 95_000);
  const homeAt = after.findIndex(({ frame }) => catIn(frame, rects.b).x === HOME(rects.b).x);
  expect(homeAt).toBeGreaterThan(0);
  const right = after.slice(homeAt).find(({ frame }) => roomOf(frame, "b").watch === "sit")!;
  expect(catIn(right.frame, rects.b)).toMatchObject({ name: "sit_look", flip: false, x: rects.b.x + W - CELL });
});

// holds는 그 원인이 end까지 이어지는지다. 칸 위의 커서에는 ♥를 한 번 띄우면 반응이 끝나고, `!`는 약 1초 뒤 사라진다
for (const [label, start, end, holds] of [
  [
    "커서가 들어옴",
    (w: World, t: number) => w.setRooms(two({ cursor: { x: 24, y: 24 } }), t),
    (w: World, t: number) => w.setRooms(two(), t),
    false,
  ],
  ["타자", (w: World, t: number) => w.setRooms(two({ typing: true }), t), (w: World, t: number) => w.setRooms(two(), t), true],
  ["쥠", (w: World, t: number) => w.setRooms(two({ held: true }), t), (w: World, t: number) => w.setRooms(two(), t), true],
  ["세션 상태가 바뀜(생각)", (w: World) => w.apply(session("a", "r1", "thinking")), (w: World) => w.apply(session("a", "r1", "idle")), true],
  ["`!`", (w: World) => w.apply(session("a", "r1", "idle", { failures: 1 })), () => {}, false],
] as const) {
  it(`A4·D3: 구경 중에 ${label} — 다음 틱에 그만두고 달려 돌아오며, 그것이 끝난 뒤 이웃이 아직 바쁘면 다시 간다`, () => {
    const w = busyRight();
    const t = seated(w, "r1", 0) + 1000;
    w.frame(t - STEP, 1);
    start(w, t);
    const during = run(w, t, t + 3000);
    expect(roomOf(during[0].frame, "r1").watch).toBeUndefined();
    const home = during.find(({ frame }) => catIn(frame, RECTS.r1).x === HOME(RECTS.r1).x);
    expect(home).toBeDefined();
    expect(home!.t - t).toBeLessThanOrEqual(RUN_MS + 2 * STEP);
    if (holds) {
      // 원인이 이어지는 동안에는 가지 않고, 끝나면 다시 간다
      for (const { frame } of during) expect(roomOf(frame, "r1").watch).toBeUndefined();
      end(w, t + 3000);
      expect(seated(w, "r1", t + 3000, 10_000)).toBeGreaterThan(t + 3000);
    } else {
      // 커서에 반응하거나 `!`를 띄운 뒤, 그것이 끝나면 다시 간다
      const busyAt = during.findIndex(({ frame }) => roomOf(frame, "r1").near !== undefined || frame.sprites.some((s) => s.name === "bubble_bang"));
      expect(busyAt).toBeGreaterThanOrEqual(0);
      const until = t + 3000 + 10_000;
      const later = [...during.slice(busyAt), ...run(w, t + 3000, until)];
      const doneAt = later.findIndex(({ frame }) => roomOf(frame, "r1").near === undefined && !frame.sprites.some((s) => s.name === "bubble_bang"));
      expect(doneAt).toBeGreaterThan(0);
      expect(later.slice(doneAt).some(({ frame }) => roomOf(frame, "r1").watch === "sit")).toBe(true);
    }
  });
}

it("D4: 위아래로 맞닿은 이웃이 오래 바빠도, 세션이 없는(자는) 고양이도 구경하지 않는다", () => {
  const vertical = world(() => 0, () => 0.99);
  vertical.setRooms([{ runtime_id: "r1", rect: RECTS.r1 }, { runtime_id: "r3", rect: RECTS.r3 }], 0);
  vertical.apply(session("a", "r1", "idle"));
  vertical.apply(session("c", "r3", "thinking"));
  for (const { frame } of run(vertical, 0, 180_000)) expect(frame.rooms.every((room) => room.watch === undefined)).toBe(true);

  const asleep = world(() => 0, () => 0.99);
  asleep.setRooms(two(), 0);
  asleep.apply(session("b", "r2", "thinking"));
  for (const { frame } of run(asleep, 0, 180_000)) expect(frame.rooms.every((room) => room.watch === undefined)).toBe(true);
});

it("D3: 옆방 구경(B2)이 우선이다. 그동안 바쁜 시간은 이어서 세어, B2가 풀린 틱에 60초가 지났으면 곧바로 구경하러 간다", () => {
  const w = busyRight();
  w.apply(session("b", "r2", "permission_late"));
  for (const { t, frame } of run(w, 0, 70_000)) {
    // 입주 상자가 끝난 뒤
    if (t >= oneShotMs("C1", FRAME_MS)) expect(roomOf(frame, "r1").situation).toBe("B2");
    expect(roomOf(frame, "r1").watch).toBeUndefined();
  }
  w.apply(session("b", "r2", "thinking"));
  expect(roomOf(w.frame(70_000, 1), "r1")).toMatchObject({ situation: "A2", watch: "run" });
});

it("D3: 스냅숏으로 처음 받은 바쁜 세션은 받은 때부터 60초를 세고, 다시 받은 스냅숏은 세던 것을 잇는다", () => {
  const view = (id: string, room: string, phase: SessionView["phase"]): SessionView => {
    const { type: _type, ...rest } = session(id, room, phase);
    return rest;
  };
  const w = world(() => 0, () => 0.99);
  w.setRooms(two(), 0);
  w.apply({ type: "snapshot", sessions: [view("a", "r1", "idle")] });
  run(w, 0, 20_000);
  w.apply({ type: "snapshot", sessions: [view("a", "r1", "idle"), view("b", "r2", "thinking")] });
  const first = run(w, 20_000, 50_000);
  w.apply({ type: "snapshot", sessions: [view("a", "r1", "idle"), view("b", "r2", "thinking")] });
  const rest = run(w, 50_000, 20_000 + BUSY + 1000);
  const watched = [...first, ...rest].find(({ frame }) => roomOf(frame, "r1").watch !== undefined)!;
  expect(watched.t).toBe(20_000 + BUSY);
});

it("A4·D3: 구경 중에 두 방이 자리를 맞바꾸면 그쪽 벽의 이웃이 아니게 되어 그만두고 달려 돌아온 뒤, 이웃이 아직 바쁘므로 새 쪽 벽으로 다시 간다", () => {
  const w = busyRight();
  const t = seated(w, "r1", 0) + 1000;
  w.frame(t - STEP, 1);
  // WT의 분할 창 맞바꾸기: r1이 오른쪽, r2가 왼쪽으로 가고 크기는 그대로다(`?`가 뜨지 않음)
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r2 }, { runtime_id: "r2", rect: RECTS.r1 }], t);
  // 오른쪽 벽에서 제자리까지, 제자리에서 왼쪽 벽까지 달린다(각 176도트)
  const during = run(w, t, t + 2 * RUN_MS + 1000);
  expect(roomOf(during[0].frame, "r1")).toMatchObject({ situation: "A2" });
  expect(roomOf(during[0].frame, "r1").watch).toBeUndefined();
  expect(during.some(({ frame }) => catIn(frame, RECTS.r2).x === HOME(RECTS.r2).x)).toBe(true);
  const again = during.find(({ frame }) => roomOf(frame, "r1").watch === "sit");
  expect(again).toBeDefined();
  // 이제 바쁜 r2는 왼쪽이라 칸 왼쪽 변을 왼쪽 벽에 대고 뒤집어 앉는다
  expect(catIn(again!.frame, RECTS.r2)).toMatchObject({ name: "sit_look", flip: true, x: RECTS.r2.x });
});

it("D3·work-rhythm D4: 자리 비움 동안에는 옆방이 60초 넘게 바빠도 구경하지 않고 졸며, 돌아온 틱에는 기지개가 먼저이고 그 뒤에 구경하러 간다", () => {
  const w = world(() => 0, () => 0.99);
  w.setRooms(two(), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "thinking"));
  run(w, 0, 5000);
  w.setRooms(two(), 5000, [], { away: true });
  const away = run(w, 5000, 90_000);
  for (const { frame } of away) expect(roomOf(frame, "r1").watch).toBeUndefined();
  expect(roomOf(away.at(-1)!.frame, "r1").doze).toBe(true);
  // 자리 비움이 풀리면 오버레이는 `away`를 빼고 보낸다
  w.setRooms(two(), 90_000, [], {});
  const back = run(w, 90_000, 100_000);
  expect(roomOf(back[0].frame, "r1")).toMatchObject({ rouse: "wake" });
  expect(roomOf(back[0].frame, "r1").watch).toBeUndefined();
  const woke = back.findIndex(({ frame }) => roomOf(frame, "r1").rouse === undefined);
  expect(woke).toBeGreaterThan(0);
  for (const { frame } of back.slice(0, woke)) expect(roomOf(frame, "r1").watch).toBeUndefined();
  expect(back.slice(woke).some(({ frame }) => roomOf(frame, "r1").watch === "sit")).toBe(true);
});

it("D3·work-rhythm D4: 구경 중에 자리 비움이 시작되면 그만두고 달려 돌아와 졸고, 돌아오면 기지개를 켠 뒤 이웃이 아직 바쁘면 다시 간다", () => {
  const w = busyRight();
  const t = seated(w, "r1", 0) + 1000;
  w.frame(t - STEP, 1);
  w.setRooms(two(), t, [], { away: true });
  const away = run(w, t, t + 10_000);
  expect(roomOf(away[0].frame, "r1").watch).toBeUndefined();
  const home = away.find(({ frame }) => catIn(frame, RECTS.r1).x === HOME(RECTS.r1).x);
  expect(home).toBeDefined();
  expect(home!.t - t).toBeLessThanOrEqual(RUN_MS + 2 * STEP);
  for (const { frame } of away) expect(roomOf(frame, "r1").watch).toBeUndefined();
  expect(roomOf(away.at(-1)!.frame, "r1").doze).toBe(true);
  w.setRooms(two(), t + 10_000, [], {});
  const back = run(w, t + 10_000, t + 20_000);
  expect(roomOf(back[0].frame, "r1").rouse).toBe("wake");
  expect(back.some(({ frame }) => roomOf(frame, "r1").watch === "sit")).toBe(true);
});

it("D3: 같은 쪽 벽에 맞닿은 두 방이 다 오래 바쁘면, 보던 방이 쉬어도 다른 방이 바쁜 동안 벽에 그대로 앉아 있고 둘 다 쉬면 달려 돌아온다", () => {
  // 키 큰 왼쪽 방 a 옆에 b(위)와 c(아래)가 쌓여 있다. a는 먼저 바빠진 b를 본다
  const rects: Record<string, Rect> = {
    a: { x: 0, y: 0, w: 300, h: 500 },
    b: { x: 306, y: 0, w: 300, h: 247 },
    c: { x: 306, y: 253, w: 300, h: 247 },
  };
  const w = world(() => 0, () => 0.99);
  const layout = Object.entries(rects).map(([id, rect]) => ({ runtime_id: id, rect }));
  w.setRooms(layout, 0);
  w.apply(session("sa", "a", "idle"));
  w.apply(session("sb", "b", "thinking"));
  run(w, 0, 5000);
  w.apply(session("sc", "c", "thinking"));
  // c도 60초가 넘은 뒤에 b가 쉰다(c는 5초에 바빠졌다)
  const t = Math.max(seated(w, "a", 5000) + 1000, 5000 + BUSY + 1000);
  w.frame(t - STEP, 1);
  const wall = rects.a.x + rects.a.w - CELL;
  expect(catIn(w.frame(t - STEP, 1), rects.a)).toMatchObject({ name: "sit_look", x: wall });
  w.apply(session("sb", "b", "idle"));
  for (const { frame } of run(w, t, t + 5000)) {
    expect(roomOf(frame, "a").watch).toBe("sit");
    expect(catIn(frame, rects.a)).toMatchObject({ name: "sit_look", x: wall });
  }
  w.apply(session("sc", "c", "idle"));
  const after_ = run(w, t + 5000, t + 7000);
  expect(roomOf(after_[0].frame, "a").watch).toBeUndefined();
  expect(after_.some(({ frame }) => catIn(frame, rects.a).x === HOME(rects.a).x)).toBe(true);
});
