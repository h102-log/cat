// 스펙: specs/2026-12-06-work-rhythm.md
// A5 엔진: E1은 `sit_tail_up` 1.5초다. `turns`가 늘고 `turn_ms`가 2분 이상인 메시지 뒤에는 `toy_mouse`가 제자리 옆에 놓이고
//    `prompts`가 늘면 사라진다
// D3 턴이 끝나 Idle로 돌아오면(E1) 깜빡임 대신 사용자 쪽(정면)을 보고 앉아 꼬리를 세우는 새 그림 `sit_tail_up`을 1.5초 한다.
//    E1이 언제 뜨는지는 그대로다. 엔진은 `turns`가 늘어난 메시지의 `turn_ms`가 2분 이상이면 새 소품 `toy_mouse`(장난감 쥐)를
//    제자리 칸 옆 바닥(여유가 큰 쪽)에 두고 그 세션의 `prompts`가 늘 때까지 둔다. Esc 중단(`Interrupt`)은 턴으로 세지 않는다
import { expect, it } from "vitest";
import { homeOf, type At } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, SessionMessage, Sprite, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const LONG = 2 * 60_000;
const MOUSE = { w: atlas.props.toy_mouse[0].length, h: atlas.props.toy_mouse.length };

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
const r1Cat = (frame: Frame): Sprite => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;
const toys = (frame: Frame) => frame.sprites.filter((sprite) => sprite.name === "toy_mouse");

function stage(at?: At, extra: Partial<Room> = {}): Room[] {
  return [{ runtime_id: "r1", rect: RECTS.r1, ...(at && { at }), ...extra }];
}

/** 방 r1에 세션 s1이 first의 모습으로 자리 잡은 World. T0까지 그려 둔 상태다. */
function settled(first: SessionMessage, room: Room[] = stage()): World {
  const w = world();
  w.setRooms(room, 0);
  w.apply(first);
  for (let t = 0; t <= T0; t += STEP) w.frame(t, 1);
  return w;
}

function samples(w: World, from: number, to: number): (Frame & { t: number })[] {
  const out = [];
  for (let t = T0 + from + STEP; t <= T0 + to; t += STEP) out.push({ t, ...w.frame(t, 1) });
  return out;
}

const thinking = (prompts = 1, turns = 0) => session("s1", "r1", "thinking", { prompts, turns });
const stopped = (turn_ms?: number, prompts = 1, turns = 1) => session("s1", "r1", "idle", { prompts, turns, ...(turn_ms !== undefined && { turn_ms }) });

it("E1의 길이는 1.5초다", () => {
  expect(oneShotMs("E1", FRAME_MS)).toBe(1500);
});

it("턴이 끝나 Idle로 돌아오면 정면을 보고 앉아 꼬리를 내렸다가 세우는 sit_tail_up을 1.5초 한 뒤 쉰다", () => {
  const w = settled(thinking());
  w.apply(stopped(5000));
  const shown = samples(w, 0, 3000);
  const count = shown.findIndex((frame) => r1(frame).situation !== "E1");
  expect(count * STEP).toBe(1500);
  const home = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
  const during = shown.slice(0, count);
  for (const frame of during) {
    expect(r1Cat(frame)).toMatchObject({ name: "sit_tail_up", x: home.x, y: home.y, flip: false });
    expect(frame.sprites.filter((sprite) => sprite.kind === "prop")).toEqual([]);
  }
  // 꼬리를 내린 0번에서 세운 1번으로 가고, 세운 채 끝난다
  const order = during.map((frame) => r1Cat(frame).frame).filter((frame, i, all) => frame !== all[i - 1]);
  expect(order).toEqual([0, 1]);
  for (const frame of shown.slice(count)) {
    expect(r1(frame).situation).toBe("A2");
    expect(r1Cat(frame).name).toBe("idle_loaf");
  }
  // 2분이 안 된 턴에는 장난감 쥐가 없다
  for (const frame of shown) expect(toys(frame)).toEqual([]);
});

it("E1이 뜨는 때는 그대로다: Idle → Idle, 스냅숏, 처음 보는 세션에는 뜨지 않는다", () => {
  const cases: [string, (w: World) => void][] = [
    ["Idle → Idle", (w) => w.apply(stopped(5000, 1, 0))],
    ["스냅숏", (w) => w.apply({ type: "snapshot", sessions: [stopped(5000)] })],
    ["처음 보는 세션", (w) => w.apply({ ...stopped(5000), session_id: "s2" })],
  ];
  for (const [name, send] of cases) {
    const w = settled(name === "Idle → Idle" ? stopped(undefined, 1, 0) : session("s0", null, "idle"));
    send(w);
    for (const frame of samples(w, 0, 2000)) expect(r1(frame).situation, name).toBe("A2");
  }
});

it("2분 넘게 걸린 턴이 끝나면 제자리 칸 옆 바닥, 방의 여유가 큰 쪽에 장난감 쥐를 두고, 다음 프롬프트에 치운다", () => {
  for (const [at, side] of [
    [undefined, 1],
    [{ x: 0.8, y: 1 }, -1],
    [{ x: 0.1, y: 0.4 }, 1],
  ] as const) {
    const w = settled(thinking(), stage(at));
    w.apply(stopped(LONG));
    const home = homeOf(RECTS.r1, at ?? { x: 0.5, y: 1 }, atlas.cell);
    const shown = samples(w, 0, 4000);
    for (const frame of shown) {
      const [toy] = toys(frame);
      expect(toys(frame).length).toBe(1);
      expect(toy).toMatchObject({ kind: "prop", palette: "" });
      // 바닥은 고양이 칸의 바닥선이다
      expect(toy.y + MOUSE.h).toBe(home.y + atlas.floor);
      // 방 안, 제자리 칸의 옆. 코(왼쪽을 봄)가 고양이 쪽을 본다
      expect(toy.x).toBeGreaterThanOrEqual(RECTS.r1.x);
      expect(toy.x + MOUSE.w).toBeLessThanOrEqual(RECTS.r1.x + RECTS.r1.w);
      if (side > 0) {
        expect(toy.x).toBeGreaterThanOrEqual(home.x + atlas.cell);
        expect(toy.flip).toBe(false);
      } else {
        expect(toy.x + MOUSE.w).toBeLessThanOrEqual(home.x);
        expect(toy.flip).toBe(true);
      }
      // 쥐가 고양이 칸보다 먼저 그려져 고양이가 지나가면 쥐를 가린다
      expect(frame.sprites.indexOf(toy)).toBeLessThan(frame.sprites.indexOf(r1Cat(frame)));
    }
    // 턴이 끝난 표본부터 놓인다
    expect(r1(shown[0])).toMatchObject({ situation: "E1", toy: true });

    // 다음 프롬프트를 보내면 치운다
    w.apply(session("s1", "r1", "thinking", { prompts: 2, turns: 1 }));
    for (const frame of samples(w, 4000, 6000)) {
      expect(toys(frame)).toEqual([]);
      expect(r1(frame).toy).toBeUndefined();
    }
  }
});

it("2분이 안 됐거나, turn_ms가 없거나, turns가 늘지 않았거나(Esc 중단), 처음 보는 세션·스냅숏이면 두지 않는다", () => {
  const cases: [string, SessionMessage, (w: World) => void][] = [
    ["2분 미만", thinking(), (w) => w.apply(stopped(LONG - 1))],
    ["turn_ms 없음", thinking(), (w) => w.apply(stopped())],
    ["turns 그대로", thinking(1, 1), (w) => w.apply(stopped(LONG, 1, 1))],
    ["처음 보는 세션", session("s0", null, "idle"), (w) => w.apply(stopped(LONG))],
    ["스냅숏", thinking(), (w) => w.apply({ type: "snapshot", sessions: [stopped(LONG)] })],
  ];
  for (const [name, first, send] of cases) {
    const w = settled(first);
    send(w);
    for (const frame of samples(w, 0, 3000)) expect(toys(frame), name).toEqual([]);
  }
});

it("고양이가 걷거나 끌려가도 쥐는 놓인 자리에 남는다", () => {
  const w = settled(thinking());
  w.apply(stopped(LONG));
  let t = T0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  const placed = toys(w.frame(t, 1))[0];
  expect(placed).toBeDefined();
  for (; r1(w.frame(t, 1)).act !== undefined; t += STEP);
  // 어슬렁
  w.ask("r1", "amble");
  const xs = new Set<number>();
  for (let u = t + STEP; u < t + 8000; u += STEP) {
    const frame = w.frame(u, 1);
    xs.add(r1Cat(frame).x);
    expect(toys(frame)).toEqual([placed]);
  }
  expect(xs.size).toBeGreaterThan(5);
  // 쥐고 끌어 옮긴 뒤 놓는다
  t += 8000;
  w.setRooms(stage({ x: 0.2, y: 0.5 }, { held: true }), t);
  for (let u = t; u < t + 500; u += STEP) expect(toys(w.frame(u, 1))).toEqual([placed]);
  w.setRooms(stage({ x: 0.2, y: 0.5 }), t + 500);
  for (let u = t + 500; u < t + 2000; u += STEP) {
    const frame = w.frame(u, 1);
    expect(r1Cat(frame).x).not.toBe(placed.x);
    expect(toys(frame)).toEqual([placed]);
  }
});

it("방이 보이는 동안에만 그리고, 다시 보이면 그대로 있다", () => {
  const w = settled(thinking());
  w.apply(stopped(LONG));
  const placed = toys(w.frame(T0 + STEP, 1))[0];
  w.setRooms([], T0 + 2 * STEP);
  expect(w.frame(T0 + 2 * STEP, 1).sprites).toEqual([]);
  w.setRooms(stage(), T0 + 3 * STEP);
  expect(toys(w.frame(T0 + 3 * STEP, 1))).toEqual([placed]);
});
