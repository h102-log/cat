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
// (2026-12-09) specs/2026-12-09-livelier-resting-and-working-cats.md가 D2·D3·D6과 A3·A8을 바꿨다. 동작은 열한 가지이고(D3), 차례를
//    하나 마친 뒤의 다음 차례는 TUNING.idleChainGapMs(10–20초) 뒤에 오며(D1·D2, 쉬기 시작했을 때와 반응 뒤의 첫 차례는 45–75초 그대로),
//    상한은 초당 1.5회다(D1, 답). 동작을 마친 고양이는 고른 자세로 머물거나 걸어간 자리에 눌러앉을 수 있고(D5·D6), 눌러앉은 고양이가 걸어
//    돌아가는 것도 차례 하나다(specs/2026-12-06-cursor-follow.md D3)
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
  const homes: { from: number; to: number }[] = [];
  for (const { t, frame } of ticks) {
    const open = pairs.at(-1);
    const joined = open !== undefined && t - open.to <= STEP;
    if (pairing(frame).length > 0 || (joined && running(frame))) {
      if (joined) open.to = t;
      else pairs.push({ from: t, to: t });
    }
    // 자리 옮기기로 눌러앉은 고양이가 다음 차례에 걸어 돌아가는 것도 차례 하나다 (specs/2026-12-06-cursor-follow.md D3)
    if (frame.rooms.some((room) => room.homing)) {
      const home = homes.at(-1);
      if (home && t - home.to <= STEP) home.to = t;
      else homes.push({ from: t, to: t });
    }
  }
  return [...acts(ticks), ...pairs, ...homes].sort((a, b) => a.from - b.from);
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

it("쉬기 시작했을 때와 반응 뒤의 첫 차례까지는 스펙의 45–75초다", () => {
  expect(TUNING.idleGapMs).toEqual([45_000, 75_000]);
});

for (const seed of [1, 2, 3]) {
  it(`A2 (시드 ${seed}): 멈춘 대기 고양이가 있으면 next가 다음 동작 시각이고, 그때 동작 하나를 한 뒤 다음 차례까지 멈춰 있다`, () => {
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
    // 다음 차례는 끝나고 TUNING.idleChainGapMs[0] 뒤에야 오므로(A3) 동작이 끝나고 그만큼 안에는 이 동작 하나뿐이다
    const from = still.t + STEP * Math.ceil((due - still.t) / STEP);
    const ran = run(w, from, from + 10_000 + TUNING.idleChainGapMs[0]);
    expect(ran[0].frame.changed).toBe(true);
    const [first] = acts(ran);
    expect(first.room).toBe("r2");
    expect(first.from).toBe(from);
    expect(first.to).toBeLessThan(from + 10_000);
    const during = ran.filter(({ t }) => t < first.to + TUNING.idleChainGapMs[0]);
    const done = acts(during);
    expect(done.length).toBe(1);
    // 동작하는 동안에는 매 틱 표본을 뜬다
    for (const { t, frame } of during.filter(({ t }) => t <= done[0].to)) expect(frame.next).toBeLessThanOrEqual(t);

    // [바꿈 2026-12-09] 끝난 뒤에는 다음 차례까지 멈춰 있다. 식빵 자세로 돌아왔으면 멈춰 있던 그림과 같고(이전 단언은 늘 같다였다),
    // 고른 자세로 머물거나 걸어간 자리에 눌러앉았으면 그 그림 한 장이다 (specs/2026-12-09-livelier-resting-and-working-cats.md D5·D6)
    const after = during.filter(({ t }) => t > done[0].to);
    expect(after.slice(1).filter(({ frame }) => frame.changed).length).toBe(0);
    const body = after[0].frame.sprites.filter((sprite) => sprite.kind === "cat" && sprite.x >= 406);
    expect(body.length).toBe(1);
    expect(after[0].frame.rooms[1]).toMatchObject({ runtime_id: "r2", situation: "A2" });
    expect(after[0].frame.rooms[1].act).toBeUndefined();
    if (body[0].name === "idle_loaf" && after[0].frame.rooms[1].stay === undefined) {
      expect(after[0].frame.sprites).toEqual(still.frame.sprites);
      expect(after[0].frame.rooms).toEqual(still.frame.rooms);
    }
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
  // [바꿈 2026-12-09] 다음 차례는 TUNING.idleChainGapMs[0] 뒤에야 온다(A3, 이전 단언은 45초 뒤라 40초를 봤다). 그 전에 그림이 바뀌지
  // 않아야 멈춤 시계가 다시 돌지 않은 것이다
  const rest = during.filter(({ t }) => t > act.to + STEP && t <= act.to + TUNING.idleChainGapMs[0] - STEP);
  expect(rest.length).toBeGreaterThan(60);
  expect(rest.filter(({ frame }) => frame.changed).length).toBe(0);
});

it("A3·A8·D6: 쉬는 고양이 4마리 30분 — 한 번에 한 마리, 차례 사이는 10–20초, 그림이 바뀌는 횟수는 평균 초당 1.5회 이하", () => {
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
  // [바꿈 2026-12-09] 쉬기 시작한 뒤 첫 차례는 45–75초 뒤이고, 그 뒤 차례 사이는 TUNING.idleChainGapMs(10–20초)다. 이전 단언은 모든
  // 차례 사이가 45–75초였다 (specs/2026-12-09-livelier-resting-and-working-cats.md D1·D2)
  const rest = oneShotMs("C1", FRAME_MS);
  expect(done[0].from - rest).toBeGreaterThanOrEqual(45_000);
  expect(done[0].from - rest).toBeLessThanOrEqual(75_000 + 2 * STEP);
  const [soonest, latest] = TUNING.idleChainGapMs;
  for (let i = 1; i < done.length; i++) {
    // 앞 차례의 마지막 틱에서 다음 차례의 첫 틱까지. 끝난 것을 다음 틱에 알고 그 뒤 첫 틱에 시작하므로 틱 둘만큼 더 걸릴 수 있다
    const gap = done[i].from - done[i - 1].to;
    expect(gap).toBeGreaterThanOrEqual(soonest);
    expect(gap).toBeLessThanOrEqual(latest + 2 * STEP);
  }

  // [바꿈 2026-12-09] 상한은 초당 1.5회다(이전 0.5회, specs/2026-12-09-livelier-resting-and-working-cats.md D1, 답)
  const changes = ticks.filter(({ frame }) => frame.changed).length;
  expect(changes / (minutes * 60)).toBeLessThanOrEqual(1.5);
});

it("D2: 오래 돌리면 열한 동작이 모두 나오고 네 마리가 모두 한다", () => {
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
