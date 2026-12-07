// 스펙: specs/2026-12-07-text-cat-tower.md
// A10 글자 줄 위에 올라앉은 고양이는 커서를 바라보기만 하고(기분을 굴리지 않음, 걷기·앞발·덮치기 없음), 올려 두기 ♥는 그려진 칸
//     위의 커서에 뜨며, 어슬렁·짝 동작·바쁜 이웃 구경·프롬프트 받기(E2)를 하지 않는다. 클릭 ♥·타자 지켜보기·졸기·기지개는 그
//     자리에서 한다
// D7 (가정) 올라앉은 고양이에게만 다르게 두는 규칙이다. 바닥의 고양이는 전과 같다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { World, type Frame, type Room } from "../src/world";
import { atlas, RECTS, session } from "./fixtures";
import { fixed, HOME, host, LIFTS, STAIRS, STEP, until } from "./tower";

const RESTING = oneShotMs("C1", FRAME_MS);
// 올라앉은 자리: 둘째 글자 줄의 (12, 115)
const SEAT = { x: HOME.x + 12, y: HOME.y - LIFTS[1] };
const room = (frame: Frame, id = "r1") => frame.rooms.find((each) => each.runtime_id === id)!;
/** 방 r1의 고양이 그림. 옆방 r2의 고양이는 x가 r2의 왼쪽 끝보다 크다. */
const cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r2.x)!;
const heartOf = (frame: Frame) => frame.sprites.find((sprite) => sprite.name === "bubble_heart");

interface Extra {
  cursor?: Dot;
  pets?: number;
  typing?: boolean;
}

function stage(ids: string[], extra: Extra = {}): Room[] {
  return ids.map((id) => ({ runtime_id: id, rect: RECTS[id], ...(id === "r1" && extra) }));
}

interface Scene {
  w: World;
  t: number;
  /** 유휴 동작의 난수를 굴린 횟수 */
  rolls: () => number;
}

/** 방 r1의 쉬는 고양이가 둘째 줄에 올라앉은(up) 또는 바닥의 제자리에 있는 창. ids는 보이는 방, others는 r1 밖의 쉬는 세션이 든 방이다. */
function scene(up: boolean, ids: string[] = ["r1"], others: string[] = []): Scene {
  let rolled = 0;
  const w = new World(atlas, FRAME_MS, () => 0, undefined, () => {
    rolled += 1;
    return 0;
  });
  w.setRooms(stage(ids), 0);
  // 프롬프트 횟수는 값이 있던 세션에서 늘어야 센다 (specs/2026-12-06-work-rhythm.md D1)
  w.apply(session("s1", "r1", "idle", { prompts: 0 }));
  for (const id of others) w.apply(session(`s-${id}`, id, "idle"));
  w.setLedges("s1", fixed(STAIRS));
  host(w, 0, RESTING + 500, 1, () => {});
  let t = RESTING + 500;
  if (up) {
    w.ask("r1", "climb");
    t = until(w, t, t + 5000, 1, (frame) => room(frame).perch === true).t + STEP;
    expect(cat(w.frame(t, 1))).toMatchObject({ name: "idle_loaf", ...SEAT });
  }
  return { w, t, rolls: () => rolled };
}

/** from부터 ms 동안 호스트처럼 뜬 표본들. */
function watch(w: World, from: number, ms: number): Frame[] {
  const frames: Frame[] = [];
  host(w, from, from + ms, 1, (frame) => frames.push(frame));
  return frames;
}

it("A10·D7: 올라앉은 고양이는 방 안에서 움직이는 커서를 그 자리에서 바라보기만 한다 — 기분을 굴리지 않고 걷지도 앞발을 들지도 않는다", () => {
  const { w, t, rolls } = scene(true);
  const before = rolls();
  const phases = new Set<string>();
  const names = new Set<string>();
  // 바닥 높이에서 왼쪽 두 칸 밖의 커서가 0.25초마다 조금씩 움직인다. 바닥의 고양이라면 따라 걷는 거리다
  let at = t;
  for (let i = 0; i < 12; i++) {
    w.setRooms(stage(["r1"], { cursor: { x: -100 + 4 * i, y: 24 } }), at);
    for (const frame of watch(w, at, 250)) {
      const state = room(frame);
      if (state.near) phases.add(state.near);
      names.add(cat(frame).name);
      expect(cat(frame)).toMatchObject(SEAT);
      expect(state).toMatchObject({ situation: "A2", perch: true });
      expect(frame.smooth).toBe(false);
    }
    at += 250;
  }
  expect([...phases].sort()).toEqual(["gaze", "notice"]);
  // 왼쪽의 커서를 본다 (loaf_gaze 0번)
  expect([...names].sort()).toEqual(["idle_loaf", "loaf_gaze"]);
  expect(cat(w.frame(at, 1))).toMatchObject({ name: "loaf_gaze", frame: 0, ...SEAT });
  // 반응하는 동안 난수를 굴리지 않았다
  expect(rolls()).toBe(before);

  // 커서가 가만있으면 싫증 나서 그 자리에서 반응을 끝낸다. 걸어 돌아가지 않는다
  const after = watch(w, at, TUNING.nearBoredMs + 1000);
  for (const frame of after) {
    expect(cat(frame)).toMatchObject(SEAT);
    expect(["idle_loaf", "loaf_gaze"]).toContain(cat(frame).name);
  }
  const last = after[after.length - 1];
  expect(room(last).near).toBeUndefined();
  expect(room(last)).toMatchObject({ perch: true });
  expect(cat(last)).toMatchObject({ name: "idle_loaf", ...SEAT });
});

it("대조: 같은 커서에 바닥의 고양이는 따라 걷는다", () => {
  const { w, t } = scene(false);
  const names = new Set<string>();
  let at = t;
  for (let i = 0; i < 12; i++) {
    w.setRooms(stage(["r1"], { cursor: { x: -100 + 4 * i, y: 24 } }), at);
    for (const frame of watch(w, at, 250)) names.add(cat(frame).name);
    at += 250;
  }
  expect(names).toContain("walk_amble");
});

it("A10: 올려 두기 ♥는 그려진 칸 위의 커서에 뜬다 — 바닥의 빈 제자리 칸 위의 커서에는 뜨지 않는다", () => {
  // 그려진 칸은 제자리 칸에서 오른쪽 12, 위로 115도트다. 커서 자리는 제자리 칸의 왼쪽 위에서 잰다
  const on = scene(true);
  on.w.setRooms(stage(["r1"], { cursor: { x: 12 + 24, y: 24 - LIFTS[1] } }), on.t);
  const shown = watch(on.w, on.t, 4000).filter((frame) => heartOf(frame));
  expect(shown.length).toBeGreaterThan(0);
  const [ax, ay] = atlas.anchors.loaf_blink.bubble_heart[1];
  for (const frame of shown) {
    expect(cat(frame)).toMatchObject({ name: "loaf_blink", frame: 1, ...SEAT });
    expect(heartOf(frame)).toMatchObject({ x: SEAT.x + ax, y: SEAT.y + ay });
    expect(room(frame)).toMatchObject({ near: "heart", perch: true });
  }

  const off = scene(true);
  off.w.setRooms(stage(["r1"], { cursor: { x: 24, y: 24 } }), off.t);
  for (const frame of watch(off.w, off.t, 4000)) {
    expect(heartOf(frame)).toBeUndefined();
    expect(cat(frame)).toMatchObject(SEAT);
  }
});

it("A10: 클릭 ♥·타자 지켜보기·졸기·복귀 기지개는 올라앉은 자리에서 한다", () => {
  const { w, t } = scene(true);
  // 클릭 ♥: 감은 눈과 ♥
  w.setRooms(stage(["r1"], { pets: 1 }), t);
  const petted = w.frame(t, 1);
  const [ax, ay] = atlas.anchors.loaf_blink.bubble_heart[1];
  expect(cat(petted)).toMatchObject({ name: "loaf_blink", frame: 1, ...SEAT });
  expect(heartOf(petted)).toMatchObject({ x: SEAT.x + ax, y: SEAT.y + ay });
  // 타자 지켜보기: 왼쪽을 보고 앉는다
  const typeAt = t + TUNING.heartShowMs + STEP;
  w.setRooms(stage(["r1"], { pets: 1, typing: true }), typeAt);
  expect(cat(w.frame(typeAt, 1))).toMatchObject({ name: "sit_look", frame: 1, flip: true, ...SEAT });
  // 자리 비움: 식빵 자세로 존다
  const awayAt = typeAt + 1000;
  w.setRooms(stage(["r1"], { pets: 1 }), awayAt, [], { away: true });
  expect(cat(w.frame(awayAt, 1))).toMatchObject({ name: "loaf_doze", ...SEAT });
  expect(room(w.frame(awayAt, 1))).toMatchObject({ doze: true, perch: true });
  // 돌아오면 그 자리에서 기지개를 켠다
  const backAt = awayAt + 1000;
  w.setRooms(stage(["r1"], { pets: 1 }), backAt, [], { away: false });
  const woke = watch(w, backAt, 3000);
  expect(woke.some((frame) => cat(frame).name === "stretch_bow")).toBe(true);
  for (const frame of woke) {
    expect(cat(frame)).toMatchObject(SEAT);
    expect(room(frame)).toMatchObject({ perch: true });
  }
});

it("A10: 올라앉은 고양이는 어슬렁을 시켜도 걷지 않는다", () => {
  const { w, t } = scene(true);
  w.ask("r1", "amble");
  for (const frame of watch(w, t, 3000)) {
    expect(room(frame).act).toBeUndefined();
    expect(cat(frame)).toMatchObject({ name: "idle_loaf", ...SEAT });
  }
  // 대조: 바닥의 고양이는 걷는다
  const floor = scene(false);
  floor.w.ask("r1", "amble");
  expect(watch(floor.w, floor.t, 3000).some((frame) => room(frame).act === "amble")).toBe(true);
});

it("A10: 올라앉은 고양이는 좌우 옆방의 쉬는 고양이와 짝 동작을 하지 않는다", () => {
  const { w, t } = scene(true, ["r1", "r2"], ["r2"]);
  w.ask("r1", "boop");
  for (const frame of watch(w, t, 3000)) {
    expect(room(frame).pair).toBeUndefined();
    expect(room(frame, "r2").pair).toBeUndefined();
    expect(cat(frame)).toMatchObject(SEAT);
  }
  // 옆방 고양이가 시켜도 짝이 되지 않는다
  w.ask("r2", "tap");
  for (const frame of watch(w, t + 3000, 3000)) expect(room(frame, "r2").pair).toBeUndefined();
  // 대조: 둘 다 바닥에 있으면 짝 동작을 한다
  const floor = scene(false, ["r1", "r2"], ["r2"]);
  floor.w.ask("r1", "boop");
  expect(watch(floor.w, floor.t, 3000).some((frame) => room(frame).pair !== undefined)).toBe(true);
});

it("A10: 올라앉은 고양이는 60초 넘게 바쁜 옆방을 구경하러 내려가지 않는다", () => {
  const { w, t } = scene(true, ["r1", "r2"]);
  w.apply(session("s2", "r2", "thinking"));
  for (const frame of watch(w, t, TUNING.watchBusyMs + 10_000)) {
    expect(room(frame).watch).toBeUndefined();
    expect(room(frame)).toMatchObject({ situation: "A2", perch: true });
    expect(room(frame).dash).toBeUndefined();
  }
  // 대조: 바닥의 고양이는 벽까지 달려가 구경한다
  const floor = scene(false, ["r1", "r2"]);
  floor.w.apply(session("s2", "r2", "thinking"));
  expect(watch(floor.w, floor.t, TUNING.watchBusyMs + 10_000).some((frame) => room(frame).watch !== undefined)).toBe(true);
});

it("A10: 올라앉은 고양이는 프롬프트 받기(perk_up)를 건너뛰고 뛰어내린 뒤 새 상황을 그린다", () => {
  const { w, t } = scene(true);
  w.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  const names = watch(w, t, 2000).map((frame) => cat(frame).name);
  expect([...new Set(names)]).toEqual(["pounce", "chatter_alert"]);
  // 대조: 바닥의 고양이는 벌떡 일어난다
  const floor = scene(false);
  floor.w.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  expect(watch(floor.w, floor.t, 2000).map((frame) => cat(frame).name)).toContain("perk_up");
});
