// 스펙: specs/2026-12-05-idle-acts.md
// A2 1분 쉬어 멈춘 대기 고양이가 있는 창은 `frame()`의 `next`가 다음 동작 시각이고, 그 시각에 한 마리가 동작 하나를 한 뒤
//    멈춰 있던 그림으로 돌아간다
// A3 동작하는 고양이는 한 창에 많아야 한 마리이고, 한 동작이 끝난 뒤 다음 동작까지는 45초 이상이다
// A6 유휴 동작 중에도 그 방의 상황은 A2이고, 동작이 끝나도 1분 멈춤 시계가 다시 돌지 않는다
// A7 수면·창 하단·탭 머리의 고양이만 있는 창은 1분 뒤 `next`가 Infinity다
// A8 쉬는 고양이 4마리로 30분을 돌리면 그림이 바뀌는 횟수가 평균 초당 0.5회 이하다
// D2 동작은 여섯 가지다 (어슬렁·그루밍·기지개·깜빡임·눈길·두리번)
// D6 동작 사이 간격은 45–75초에서 무작위로 고른다
// 웹뷰는 그림을 한 번 바꿀 때마다 고정 비용이 들어(초당 1회에 약 1%), 유휴 동작은 가끔만 하고 사이에는 멈춰 있어야 한다
// (2026-12-06) specs/2026-12-06-neighbor-cats.md D1이 "창마다 한 마리"를 바꿔, 좌우로 맞닿은 두 방의 쉬는 고양이가 함께 하는 짝 동작을
//    유휴 동작 차례 하나로 센다(D6 비용은 그대로). 그래서 30분 테스트는 짝 동작(두 방의 `pair`)도 차례 하나로 넣어 간격을 재고, 한
//    표본에는 혼자 하는 동작 한 마리이거나 짝 두 마리만 있는지 본다
import { expect, it } from "vitest";
import { IDLE_ACTS, oneShotMs, type IdleAct } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { World, type Frame } from "../src/world";
import { atlas, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하는 시각
const RESTING = oneShotMs("C1", FRAME_MS);
// 쉬기 시작하고 1분이 지난 뒤
const PAUSED = RESTING + TUNING.restPauseMs + 1000;
const FOUR = ["r1", "r2", "r3", "r4"];

/** 시드가 같으면 같은 수열을 내는 난수(mulberry32). 테스트가 실행마다 같은 결과를 낸다. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tick {
  t: number;
  frame: Frame;
}

/** from부터 until 전까지 매 틱 frame()을 부른다. */
function run(w: World, from: number, until: number): Tick[] {
  const ticks: Tick[] = [];
  for (let t = from; t < until; t += STEP) ticks.push({ t, frame: w.frame(t, 1) });
  return ticks;
}

const acting = (frame: Frame) => frame.rooms.filter((room) => room.act !== undefined);

interface Acted {
  room: string;
  kind: IdleAct;
  /** 첫 틱과 마지막 틱의 시각 */
  from: number;
  to: number;
}

/** 틱 하나를 유휴 동작이 이어진 구간들 found에 더한다. */
function note(found: Acted[], { t, frame }: Tick): void {
  for (const room of acting(frame)) {
    const open = found.at(-1);
    if (open && open.room === room.runtime_id && open.kind === room.act && t - open.to <= STEP) open.to = t;
    else found.push({ room: room.runtime_id, kind: room.act!, from: t, to: t });
  }
}

/** 틱 기록에서 유휴 동작이 이어진 구간들. */
function acts(ticks: Tick[]): Acted[] {
  const found: Acted[] = [];
  for (const tick of ticks) note(found, tick);
  return found;
}

const pairing = (frame: Frame) => frame.rooms.filter((room) => room.pair !== undefined);

const running = (frame: Frame) => frame.sprites.some((sprite) => sprite.kind === "cat" && sprite.name === "zoomies_run");

/**
 * 틱 기록에서 유휴 동작 차례들: 혼자 하는 동작이 이어진 구간과 짝 동작(두 방에 `pair`)이 이어진 구간을 시작 순서대로. 짝 동작은
 * 둘이 제자리로 달려 돌아와서 끝나므로(specs/2026-12-06-neighbor-cats.md D2) 그 뒤로 달리는 고양이가 그려진 틱까지 잇는다.
 * 모두 쉬는 창이라 다른 달리기는 없다.
 */
function turns(ticks: Tick[]): { from: number; to: number }[] {
  const pairs: { from: number; to: number }[] = [];
  for (const { t, frame } of ticks) {
    const open = pairs.at(-1);
    const joined = open !== undefined && t - open.to <= STEP;
    if (pairing(frame).length === 0 && !(joined && running(frame))) continue;
    if (joined) open.to = t;
    else pairs.push({ from: t, to: t });
  }
  return [...acts(ticks), ...pairs].sort((a, b) => a.from - b.from);
}

/** 방마다 쉬는 세션을 하나씩 둔 창. */
function resting(ids: string[], dice: () => number): World {
  const w = world(() => 0, dice);
  w.setRooms(rooms(...ids), 0);
  ids.forEach((room, i) => w.apply(session(`s${i}`, room, "idle")));
  return w;
}

/** 1분 쉬어 멈춘 뒤, 하는 동작이 없는 첫 틱까지 돌린다. 그 틱을 낸다. */
function untilStill(w: World): Tick {
  run(w, 0, PAUSED);
  for (let t = PAUSED; t < PAUSED + 60_000; t += STEP) {
    const frame = w.frame(t, 1);
    if (acting(frame).length === 0) return { t, frame };
  }
  throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
}

it("동작 사이 간격은 스펙의 45–75초다", () => {
  expect(TUNING.idleGapMs).toEqual([45_000, 75_000]);
});

for (const seed of [1, 2, 3]) {
  it(`A2 (시드 ${seed}): 멈춘 대기 고양이가 있으면 next가 다음 동작 시각이고, 그때 동작 하나를 한 뒤 멈춰 있던 그림으로 돌아간다`, () => {
    const w = world(() => 0, seeded(seed));
    w.setRooms(rooms("r1", "r2"), 0);
    w.apply(session("a", "r2", "idle"));
    const still = untilStill(w);
    const due = still.frame.next;
    expect(due).toBeGreaterThan(still.t);
    expect(due).not.toBe(Infinity);

    // 그 시각 전에는 그림이 바뀌지 않고 next도 그대로다
    const waiting = run(w, still.t + STEP, due);
    expect(waiting.filter(({ frame }) => frame.changed).length).toBe(0);
    expect(new Set(waiting.map(({ frame }) => frame.next))).toEqual(new Set(waiting.length > 0 ? [due] : []));

    // 그 시각의 첫 틱에 쉬는 방(r2)의 고양이가 동작을 시작한다. 자는 방(r1)은 하지 않는다
    // 다음 동작은 끝나고 45초 뒤에야 오므로(A3) 45초 안에는 이 동작 하나뿐이다
    const from = still.t + STEP * Math.ceil((due - still.t) / STEP);
    const during = run(w, from, from + 45_000);
    expect(during[0].frame.changed).toBe(true);
    const done = acts(during);
    expect(done.length).toBe(1);
    expect(done[0].room).toBe("r2");
    expect(done[0].from).toBe(from);
    // 동작하는 동안에는 매 틱 표본을 뜬다
    for (const { t, frame } of during.filter(({ t }) => t <= done[0].to)) expect(frame.next).toBeLessThanOrEqual(t);

    // 끝난 뒤의 그림은 멈춰 있던 그림과 같다
    const after = during.find(({ t }) => t > done[0].to)!;
    expect(after.frame.sprites).toEqual(still.frame.sprites);
    expect(after.frame.rooms).toEqual(still.frame.rooms);
  });
}

it("A6: 유휴 동작 중에도 그 방의 상황은 A2이고, 끝난 뒤에는 꼬리도 살랑이지 않고 멈춰 있다", () => {
  const w = world(() => 0, seeded(4));
  w.setRooms(rooms("r1"), 0);
  w.apply(session("a", "r1", "idle"));
  const still = untilStill(w);
  const during = run(w, still.t + STEP, still.frame.next + 60_000);
  const [act] = acts(during);
  expect(act).toBeDefined();
  for (const { frame } of during.filter(({ t }) => t >= act.from && t <= act.to)) {
    expect(frame.rooms).toEqual([{ runtime_id: "r1", situation: "A2", palette: frame.rooms[0].palette, act: act.kind }]);
  }
  // 다음 동작은 45초 뒤에야 온다(A3). 그 전 40초 동안 그림이 바뀌지 않아야 멈춤 시계가 다시 돌지 않은 것이다
  const rest = during.filter(({ t }) => t > act.to + STEP && t <= act.to + 40_000);
  expect(rest.length).toBeGreaterThan(300);
  expect(rest.filter(({ frame }) => frame.changed).length).toBe(0);
});

it("A3·A8·D6: 쉬는 고양이 4마리 30분 — 한 번에 한 마리, 동작 사이는 45–75초, 그림이 바뀌는 횟수는 평균 초당 0.5회 이하", () => {
  const minutes = 30;
  const ticks = run(resting(FOUR, seeded(7)), 0, minutes * 60_000);
  expect(Math.max(...ticks.map(({ frame }) => acting(frame).length))).toBe(1);
  // 짝 동작은 두 방이 함께 하고, 그동안 다른 고양이는 혼자 하는 동작을 하지 않는다. 이 30분에 짝 동작이 있어야 그것까지 센 것이다
  for (const { frame } of ticks) {
    expect([0, 2]).toContain(pairing(frame).length);
    if (pairing(frame).length > 0) expect(acting(frame).length).toBe(0);
  }
  expect(ticks.some(({ frame }) => pairing(frame).length > 0)).toBe(true);

  const done = turns(ticks);
  expect(done.length).toBeGreaterThan(1);
  for (let i = 1; i < done.length; i++) {
    // 앞 동작의 마지막 틱에서 다음 동작의 첫 틱까지. 끝난 것을 다음 틱에 알고 그 뒤 첫 틱에 시작하므로 틱 둘만큼 더 걸릴 수 있다
    const gap = done[i].from - done[i - 1].to;
    expect(gap).toBeGreaterThanOrEqual(45_000);
    expect(gap).toBeLessThanOrEqual(75_000 + 2 * STEP);
  }

  const changes = ticks.filter(({ frame }) => frame.changed).length;
  expect(changes / (minutes * 60)).toBeLessThanOrEqual(0.5);
});

it("D2: 오래 돌리면 여섯 동작이 모두 나오고 네 마리가 모두 한다", () => {
  // 세 시간이다. 틱 기록을 모두 쥐지 않고 동작 구간만 모은다
  const w = resting(FOUR, seeded(11));
  const done: Acted[] = [];
  for (let t = 0; t < 3 * 60 * 60_000; t += STEP) note(done, { t, frame: w.frame(t, 1) });
  expect([...new Set(done.map((act) => act.kind))].sort()).toEqual([...IDLE_ACTS].sort());
  expect([...new Set(done.map((act) => act.room))].sort()).toEqual(FOUR);
});

it("A7: 수면·창 하단·탭 머리의 고양이만 있으면 1분 뒤 next가 Infinity이고 유휴 동작을 하지 않는다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, 9, seeded(5));
  // r9는 가려진 탭의 방이다. 그 세션은 탭 머리에서 쉬고, lost는 방과 짝짓지 못해 창 하단에서 쉰다
  w.setRooms(rooms("r1"), 0, [{ runtime_id: "t2", rect: { x: 500, y: 0, w: 200, h: 48 }, panes: ["r9"] }]);
  w.apply(session("hidden", "r9", "idle"));
  w.apply({ ...session("lost", null, "idle"), hwnd: 9, stray: true });
  run(w, 0, PAUSED);
  const after = run(w, PAUSED, PAUSED + 5 * 60_000);
  expect(after.filter(({ frame }) => frame.changed).length).toBe(0);
  expect(new Set(after.map(({ frame }) => frame.next))).toEqual(new Set([Infinity]));
  expect(acts(after)).toEqual([]);
  // 세 마리가 실제로 그려지고 있다
  expect(after.at(-1)!.frame.sprites.filter((sprite) => sprite.kind === "cat").length).toBe(3);
});
