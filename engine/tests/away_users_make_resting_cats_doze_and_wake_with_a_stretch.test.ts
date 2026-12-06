// 스펙: specs/2026-12-06-work-rhythm.md
// A7 엔진: `away`인 동안 쉬는 고양이는 졸고 유휴 동작을 하지 않는다. `away`가 풀리면 졸던 고양이가 기지개를 켠 뒤 커서 쪽
//    (없으면 정면)을 1초 본다
// D4 PC 입력이 5분 없으면 쉬는 방 고양이(A2)는 식빵 자세로 존다(새 그림 `loaf_doze`). 그동안 유휴 동작을 시키지 않는다. 졸기는
//    1분 멈춤 시계를 다시 세지 않는다(이미 멈췄으면 그 순간의 프레임에서 멈춘 채 그림만 바뀜). 입력이 돌아오면 졸던 고양이가 모두
//    기지개(`stretch_bow`, 유휴 동작의 기지개와 같은 길이)를 켜고 커서 쪽(그 방에 `cursor`가 없으면 정면, `sit_look`)을 1초 본다.
//    자는 그림(`sleep_curl`)은 쓰지 않는다. 오버레이는 PC 전체의 값을 `rooms` 메시지의 창 단위 선택 필드 `away`로 싣는다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { frameAt } from "../src/player";
import { homeOf } from "../src/rooms";
import { actMs, oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const RESTING = oneShotMs("C1", FRAME_MS);
const PAUSED = RESTING + TUNING.restPauseMs + 1000;
const STRETCH_MS = actMs({ kind: "stretch", since: 0, dir: -1, strides: 0 }, FRAME_MS);
const LOOK_MS = 1000;
const FOUR = ["r1", "r2", "r3", "r4"];

const room = (frame: Frame, id: string) => frame.rooms.find((each) => each.runtime_id === id)!;
function catIn(frame: Frame, id: string): Sprite {
  const rect = RECTS[id];
  return frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x >= rect.x && sprite.x < rect.x + rect.w && sprite.y >= rect.y && sprite.y < rect.y + rect.h)!;
}

function stage(cursor: Record<string, Dot> = {}): Room[] {
  return FOUR.map((id) => ({ runtime_id: id, rect: RECTS[id], ...(cursor[id] && { cursor: cursor[id] }) }));
}

/** r1·r2는 쉬고, r3은 생각 중이고, r4는 세션이 없어 잔다. */
function setUp(): World {
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "idle"));
  w.apply(session("c", "r3", "thinking"));
  return w;
}

/** 1분 쉬어 멈춘 뒤, 하는 동작이 없는 첫 틱까지 돌린다. */
function untilStill(w: World): number {
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms.some((each) => each.act !== undefined); t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

it("자리 비움인 동안 쉬는 고양이만 식빵 자세로 졸고(loaf_doze), 생각 중·자는 고양이는 그대로다", () => {
  const w = setUp();
  const twin = setUp();
  const t0 = RESTING + 5000;
  for (let t = 0; t < t0; t += STEP) {
    w.frame(t, 1);
    twin.frame(t, 1);
  }
  w.setRooms(stage(), t0, [], { away: true });
  for (let t = t0; t < t0 + 3000; t += STEP) {
    const frame = w.frame(t, 1);
    const plain = twin.frame(t, 1);
    for (const id of ["r1", "r2"]) {
      // 멈추기 전에는 공유 시계로 숨을 쉰다(쉬는 그림과 같은 시계)
      expect(catIn(frame, id)).toMatchObject({ name: "loaf_doze", frame: frameAt(2, FRAME_MS.loaf_doze, t), x: catIn(plain, id).x, y: catIn(plain, id).y });
      expect(room(frame, id)).toMatchObject({ situation: "A2", doze: true });
    }
    expect(catIn(frame, "r3")).toEqual(catIn(plain, "r3"));
    expect(catIn(frame, "r4").name).toBe("sleep_curl");
    expect(room(frame, "r3").doze).toBeUndefined();
    expect(room(frame, "r4").doze).toBeUndefined();
  }
});

it("졸기는 1분 멈춤 시계를 다시 세지 않는다: 쉬기 시작한 지 1분이 되면 멈추고, 이미 멈췄으면 그 프레임에서 멈춘 채 그림만 바뀐다", () => {
  // 쉬는 도중에 자리를 비우면 쉬기 시작한 지 1분에 멈춘다
  const w = setUp();
  let t = 0;
  for (; t < RESTING + 30_000; t += STEP) w.frame(t, 1);
  w.setRooms(stage(), t, [], { away: true });
  let lastChange = -Infinity;
  let lastMine: Sprite[] = [];
  for (; t < RESTING + 5 * 60_000; t += STEP) {
    const frame = w.frame(t, 1);
    // 생각 중인 r3을 빼고 본다
    const mine = frame.sprites.filter((sprite) => sprite.y < RECTS.r3.y);
    if (JSON.stringify(mine) !== JSON.stringify(lastMine)) lastChange = t;
    lastMine = mine;
    expect(frame.rooms.every((each) => each.act === undefined)).toBe(true);
  }
  expect(lastChange).toBeLessThanOrEqual(RESTING + TUNING.restPauseMs + STEP);

  // 이미 멈춘 뒤에 자리를 비우면 멈춘 그 프레임 번호의 loaf_doze다
  const still = setUp();
  const s = untilStill(still);
  const before = still.frame(s, 1);
  still.setRooms(stage(), s, [], { away: true });
  const dozing = still.frame(s, 1);
  for (const id of ["r1", "r2"]) {
    expect(catIn(dozing, id)).toMatchObject({ name: "loaf_doze", x: catIn(before, id).x, y: catIn(before, id).y });
    expect(catIn(dozing, id).frame).toBe(catIn(before, id).frame % 2);
  }
});

it("자리 비움인 동안에는 유휴 동작을 시키지 않아, 쉬기 시작한 지 1분 뒤에는 그림이 바뀌지 않고 next가 Infinity다", () => {
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "idle"));
  let t = 0;
  for (; t < RESTING; t += STEP) w.frame(t, 1);
  w.setRooms(stage(), t, [], { away: true });
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; t < PAUSED + 10 * 60_000; t += STEP) {
    const frame = w.frame(t, 1);
    expect(frame.rooms.every((each) => each.act === undefined)).toBe(true);
    expect(frame.changed).toBe(false);
    expect(frame.next).toBe(Infinity);
  }
});

it("자리 비움이 풀리면 졸던 고양이가 모두 기지개를 켠 뒤 커서 쪽(없으면 정면)을 1초 보고 쉬던 그림으로 돌아간다", () => {
  const w = setUp();
  const s = untilStill(w);
  const before = w.frame(s, 1);
  w.setRooms(stage(), s, [], { away: true });
  for (let t = s; t < s + 60_000; t += STEP) w.frame(t, 1);
  const woke = s + 60_000;
  // 입력이 돌아오면서 r2에는 커서가 고양이 왼쪽에 있다
  const cursor = { x: -40, y: 24 };
  w.setRooms(stage({ r2: cursor }), woke, [], { away: false });
  const seen: Record<string, string[]> = { r1: [], r2: [] };
  const ticks: { t: number; frame: Frame }[] = [];
  for (let t = woke; t < woke + STRETCH_MS + LOOK_MS + 2000; t += STEP) ticks.push({ t, frame: w.frame(t, 1) });
  for (const { t, frame } of ticks) {
    for (const id of ["r1", "r2"] as const) {
      const cat = catIn(frame, id);
      seen[id].push(`${cat.name}:${cat.frame}:${cat.flip}`);
      const u = t - woke;
      if (u < STRETCH_MS + LOOK_MS) expect(room(frame, id)).toMatchObject({ situation: "A2", rouse: "wake" });
      else expect(room(frame, id).rouse).toBeUndefined();
      if (u < STRETCH_MS) {
        expect(cat.name).toBe("stretch_bow");
        expect(cat.frame).toBe(TUNING.stretchFrames[Math.floor(u / FRAME_MS.stretch_bow)]);
      }
    }
    expect(catIn(frame, "r3").name).not.toBe("stretch_bow");
    expect(catIn(frame, "r4").name).toBe("sleep_curl");
  }
  const look = (id: string) => ticks.filter(({ t }) => t - woke >= STRETCH_MS && t - woke < STRETCH_MS + LOOK_MS).map(({ frame }) => catIn(frame, id));
  // 커서가 없는 방은 정면(sit_look 0번), 커서가 왼쪽에 있는 방은 그쪽을 본다(sit_look 1번을 뒤집음)
  expect(look("r1").length * STEP).toBe(LOOK_MS);
  for (const cat of look("r1")) expect(cat).toMatchObject({ name: "sit_look", frame: 0, flip: false });
  for (const cat of look("r2")) expect(cat).toMatchObject({ name: "sit_look", frame: 1, flip: true });
  // 그 뒤에는 멈춰 있던 쉬는 그림이다
  const after = ticks.filter(({ t }) => t - woke >= STRETCH_MS + LOOK_MS);
  for (const { frame } of after) expect(catIn(frame, "r1")).toEqual(catIn(before, "r1"));
});

it("깨어난 뒤 다음 유휴 동작은 기지개를 마친 때부터 45초 넘게 지나서 온다", () => {
  const w = setUp();
  const s = untilStill(w);
  w.setRooms(stage(), s, [], { away: true });
  for (let t = s; t < s + 10 * 60_000; t += STEP) w.frame(t, 1);
  const woke = s + 10 * 60_000;
  w.setRooms(stage(), woke, [], { away: false });
  const done = woke + STRETCH_MS + LOOK_MS;
  let firstAct = Infinity;
  for (let t = woke; t < done + 80_000 && firstAct === Infinity; t += STEP) {
    if (w.frame(t, 1).rooms.some((each) => each.act !== undefined)) firstAct = t;
  }
  expect(firstAct).toBeGreaterThanOrEqual(done + TUNING.idleGapMs[0]);
  expect(firstAct).toBeLessThan(Infinity);
});

it("졸지 않던 고양이(생각 중, 유휴 동작 중)는 자리 비움이 풀려도 기지개를 켜지 않는다", () => {
  const w = setUp();
  const s = untilStill(w);
  w.setRooms(stage(), s, [], { away: true });
  w.frame(s, 1);
  // 자리를 비운 사이 r1의 세션이 생각을 시작했다
  w.apply(session("a", "r1", "thinking"));
  w.frame(s + STEP, 1);
  w.setRooms(stage(), s + 2 * STEP, [], { away: false });
  for (let t = s + 2 * STEP; t < s + 5000; t += STEP) {
    const frame = w.frame(t, 1);
    expect(catIn(frame, "r1").name).not.toBe("stretch_bow");
    expect(room(frame, "r1").rouse).toBeUndefined();
    expect(room(frame, "r2").rouse).toBe(t - (s + 2 * STEP) < STRETCH_MS + LOOK_MS ? "wake" : undefined);
  }
});

it("자는 그림(sleep_curl)은 졸기에 쓰지 않는다", () => {
  const w = setUp();
  w.setRooms(stage(), RESTING, [], { away: true });
  const frame = w.frame(RESTING + 1000, 1);
  const home = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
  expect(catIn(frame, "r1")).toMatchObject({ name: "loaf_doze", x: home.x, y: home.y });
  expect(frame.sprites.filter((sprite) => sprite.name === "sleep_curl").length).toBe(1);
});
