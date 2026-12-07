// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A4 걷는 방 고양이는 앞의 것을 줄줄이 밀고 그 줄이 벽에 닿으면 더 가지 못하며, 방 고양이는 누구에게도 비키지 않는다. 더한 고양이의
//    걷기도 다른 것을 밀지만 방 고양이는 밀지 못하고 그 앞에서 멈춘다
// D6 (답) "기본적으로 옆으로 밀려 나란히": 걷는 몸에 닿은 것은 밀려 나란히 선다
// D7 (가정) 방 고양이(세션 고양이)는 세션 상태를 보이는 것이라 밀리지 않는다
import { expect, it } from "vitest";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { session, world } from "./fixtures";
import { AFTER_BOX, cellAt, clashes, floorOf, INSET, outside, play, put, RECT, residentX, room, ROOM, settle, stateOf, STEP, widthIn, widthOf } from "./guests";

// 상자에서 나와 쉬기 시작하고 1분이 지나 멈춘 뒤
const PAUSED = AFTER_BOX + TUNING.restPauseMs + 1000;
const HOME = cellAt({ x: 0.5, y: 1 }) + INSET;

type Rooms = Parameters<World["setRooms"]>[0];

// [의도] 손님은 방 고양이가 쉬다 멈춘 뒤에 더한다
// [이유] 쉬는 방 고양이는 45–75초마다 스스로 유휴 동작(어슬렁 포함)을 한다. 처음부터 더해 두면 시킨 어슬렁보다 먼저 한 어슬렁이
//        이미 밀어 놓아, 시킨 어슬렁이 무엇을 밀었는지 가릴 수 없다
/** 쉬는 방 고양이가 하는 동작이 없는 첫 틱까지 돌린 뒤 방 목록 rooms(손님 포함)를 넣고, 손님이 자리를 잡은 시각을 낸다. */
function rested(w: World, bare: Rooms, rooms: Rooms): number {
  w.setRooms(bare, 0);
  w.apply(session("s", ROOM, "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms[0].act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  w.setRooms(rooms, t);
  return settle(w, t).t;
}

/** 방 고양이에게 어슬렁을 시키고 끝날 때까지의 표본을 낸다. */
function amble(w: World, from: number): { t: number; frame: Frame }[] {
  w.ask(ROOM, "amble");
  const log: { t: number; frame: Frame }[] = [];
  for (let t = from + STEP; t < from + 60_000; t += STEP) {
    const frame = w.frame(t, 1);
    log.push({ t, frame });
    if (frame.rooms[0].act === undefined && !frame.smooth) return log;
  }
  throw new Error("어슬렁이 1분 넘게 끝나지 않는다");
}

for (const [label, dice] of [["작은 난수", () => 0], ["큰 난수", () => 0.999]] as const) {
  it(`${label}: 어슬렁하는 방 고양이는 가는 쪽의 것을 밀고, 밀린 것은 그 자리에 남는다`, () => {
    const w = world(() => 0, dice);
    // 양옆 6도트에 장난감 쥐와 컵, 그 너머에 상자와 고양이
    const extras = [
      put(1, "toy_mouse", HOME - 6 - widthOf("toy_mouse")),
      put(2, "cup", HOME + TUNING.bodyDots + 6),
      put(3, "box", HOME - 6 - widthOf("toy_mouse") - 8 - widthOf("box")),
      put(4, "cat", HOME + TUNING.bodyDots + 6 + widthOf("cup") + 8),
    ];
    const start = rested(w, [room()], [room(extras)]);
    const before = w.frame(start, 1);
    expect(before.rooms[0].act).toBeUndefined();
    const was = new Map(extras.map(({ id }) => [id, stateOf(before, id).x!]));
    expect(residentX(before)).toBe(HOME);

    const log = amble(w, start);
    const far = Math.max(...log.map(({ frame }) => Math.abs(residentX(frame) - HOME)));
    // 닿고도 더 걸었다(6도트의 틈보다 멀리 갔다)
    expect(far).toBeGreaterThan(6);
    const right = log.some(({ frame }) => residentX(frame) > HOME);
    for (const { frame, t } of log) {
      const floor = floorOf(frame, residentX(frame));
      // 걷는 동안에도 겹치지 않는다(밀리는 것이 걷는 것보다 빠르다)
      expect(clashes(floor), `t=${t}`).toEqual([]);
      expect(outside(floor, widthIn(RECT, 1))).toEqual([]);
    }
    // 가는 쪽의 것들만 밀렸다: 가까운 것은 (간 거리 - 틈)만큼, 그 너머의 것은 줄이 닿은 만큼
    const end = log.at(-1)!.frame;
    const [near, beyond, otherNear, otherBeyond] = right ? [2, 4, 1, 3] : [1, 3, 2, 4];
    const sign = right ? 1 : -1;
    expect(stateOf(end, near).x).toBe(was.get(near)! + sign * (far - 6));
    expect(stateOf(end, beyond).x).toBe(was.get(beyond)! + sign * Math.max(0, far - 6 - 8));
    expect(stateOf(end, otherNear).x).toBe(was.get(otherNear));
    expect(stateOf(end, otherBeyond).x).toBe(was.get(otherBeyond));
    // 방 고양이는 제자리로 돌아왔고 밀린 것은 따라오지 않는다
    expect(residentX(end)).toBe(HOME);
    // 밀린 자리는 번호와 함께 보고된다
    expect(end.spots).toContainEqual({ runtime_id: ROOM, x: stateOf(end, near).x! - was.get(near)!, extra: near });
  });
}

it("밀리는 줄이 벽에 닿으면 방 고양이는 더 가지 못한다", () => {
  // 왼쪽 벽에 붙은 방 고양이(오른쪽으로만 걷는다)와 오른쪽 벽 사이에 상자 하나: 방 108도트, 몸 4–44, 상자 60–92
  const rect = { ...RECT, w: 108 };
  // 큰 난수는 열 걸음(40도트)을 걸으려 한다. 상자까지 16도트, 상자를 벽까지 밀면 16도트 더: 32도트에서 막힌다
  const w = world(() => 0, () => 0.999);
  const bare = { runtime_id: ROOM, rect, at: { x: 0, y: 1 } };
  const start = rested(w, [bare], [{ ...bare, extras: [put(1, "box", 60, {}, 1, rect)] }]);
  expect(stateOf(w.frame(start, 1), 1).x).toBe(60);
  const log = amble(w, start);
  const xs = log.map(({ frame }) => residentX(frame, { x: 0, y: 1 }, 1, rect));
  // 상자가 벽에 닿는 데(108 - 32 = 76)까지만: 몸의 오른쪽 끝이 76을 넘지 않는다
  expect(Math.max(...xs) + TUNING.bodyDots).toBe(76);
  for (const { frame } of log) {
    const floor = floorOf(frame, residentX(frame, { x: 0, y: 1 }, 1, rect));
    expect(clashes(floor)).toEqual([]);
    expect(outside(floor, 108)).toEqual([]);
  }
  expect(stateOf(log.at(-1)!.frame, 1).x).toBe(76);
  // 방 고양이는 제자리로 돌아왔다
  expect(xs.at(-1)).toBe(INSET);
});

it("더한 고양이의 걷기는 앞의 소품을 밀고, 방 고양이 앞에서는 멈춘다. 방 고양이는 그대로다", () => {
  const w = world();
  w.setRooms([room()], 0);
  // 세션 없는 방의 상자 연출이 끝난 뒤에 더한다
  play(w, 0, AFTER_BOX + STEP);
  // 손님 고양이(20–60), 컵(70–79), 그리고 제자리의 방 고양이(자는 중)
  const extras = [put(1, "cat", 20), put(2, "cup", 70)];
  w.setRooms([room(extras)], AFTER_BOX + STEP);
  const { t } = settle(w, AFTER_BOX + STEP);
  // 자는 방 고양이의 자리와 그림 이름(숨쉬기 프레임은 보지 않는다)
  const resident = (frame: Frame) => {
    const { name, x, y, flip } = frame.sprites.find((each) => each.name === "sleep_curl")!;
    return { name, x, y, flip };
  };
  const still = resident(w.frame(t, 1));

  // 오른쪽으로 걷는다: 컵을 밀며 간다
  w.tell(ROOM, 1, "amble", 1);
  const walk = play(w, t + STEP, 20_000).filter(({ frame }) => stateOf(frame, 1).act === "amble");
  expect(walk.length).toBeGreaterThan(8);
  for (const { frame } of walk) {
    expect(clashes(floorOf(frame, HOME))).toEqual([]);
    expect(resident(frame)).toEqual(still);
    expect(frame.smooth).toBe(true);
    expect(frame.sprites.some((each) => each.name === "walk_amble" && each.flip)).toBe(true);
  }
  const mid = w.frame(t + 20_000 + STEP, 1);
  const walked = stateOf(mid, 1).x! - 20;
  expect(walked).toBeGreaterThan(10);
  expect(stateOf(mid, 2).x).toBe(70 + walked - 10);

  // 방 고양이에 닿을 때까지 거듭 걷게 한다: 줄(손님 고양이 + 컵)이 방 고양이 앞에서 멈춘다
  let at = t + 20_000 + 2 * STEP;
  for (let n = 0; n < 12; n++) {
    w.tell(ROOM, 1, "amble", 1);
    for (const { frame } of play(w, at, 20_000)) {
      expect(clashes(floorOf(frame, HOME))).toEqual([]);
      expect(resident(frame)).toEqual(still);
    }
    at += 20_000;
  }
  const end = w.frame(at, 1);
  expect(stateOf(end, 2).x! + widthOf("cup")).toBe(HOME);
  expect(stateOf(end, 1).x! + TUNING.bodyDots).toBe(HOME - widthOf("cup"));
  expect(stateOf(end, 1).act).toBeUndefined();
});

it("방 고양이의 제자리에 놓인 것은 옆으로 비키고 방 고양이는 움직이지 않는다", () => {
  const w = world();
  w.setRooms([room()], 0);
  w.apply(session("s", ROOM, "idle"));
  play(w, 0, AFTER_BOX + STEP);
  const cat = (frame: Frame) => frame.sprites.filter((each) => each.kind === "cat" && each.name !== "fall_flail" && each.name !== "land_squash")[0];
  const before = residentX(w.frame(AFTER_BOX + STEP, 1));
  w.setRooms([room([put(1, "cat", HOME + 2)])], AFTER_BOX + 2 * STEP);
  const log = play(w, AFTER_BOX + 2 * STEP, 4000);
  for (const { frame } of log) expect(residentX(frame)).toBe(before);
  const end = log.at(-1)!.frame;
  expect(stateOf(end, 1).x).toBe(HOME + TUNING.bodyDots);
  expect(cat(end)).toBeDefined();
});
