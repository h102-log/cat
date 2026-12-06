// 스펙: specs/2026-12-06-cursor-proximity.md
// A2 쉬는 방 고양이의 구역에 커서가 들면 0.3초 뒤 커서 쪽을 보고, 칸 밖의 커서에는 0.6초 뒤 걸어가 앞발을 휘두른 뒤
//    든 앞발로 기다린다. 빨리 지나간 커서(0.3초 안에 사라짐)에는 그림이 그대로다
// A3 다가가는 고양이는 커서 쪽을 보며 걷고, 24도트와 방 벽을 넘지 않으며, 커서가 떠나거나 3초 그대로면 제자리로 걸어 돌아온다
// A5 커서를 놓아 두면 그림이 유한 번만 바뀐 뒤 멈추고 `next`가 Infinity다. 반응은 1분 멈춤 시계를 다시 세지 않는다
// D1 반응은 바라보기 → 다가가기 → 앞발로 잡으려 하기다
// D10 다가가는 거리는 많아야 24도트(칸 반)이고 벽 안이다
// specs/2026-12-06-cursor-follow.md D1로 D10의 24도트 상한이 없어져 앞발 끝이 커서에 닿는 자리(벽 안)까지 가고, 한 칸 안에 0.8초
// 가만둔 커서에는 앞발 뒤에 덮친다. 그래서 아래 처음 두 테스트의 다가가는 거리와 마지막 그림을 고쳤다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { homeOf, type At } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하고 1분이 지나 멈춘 뒤
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME_AT: At = { x: 0.5, y: 1 };

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
const r1Cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;

/** r1에 쉬는 세션, 옆방 r2는 잔다. r1의 커서와 자리만 바꿔 방 목록을 낸다 */
function roomsWith(cursor: Dot | null, at?: At): Room[] {
  return [
    { runtime_id: "r1", rect: RECTS.r1, ...(at && { at }), ...(cursor && { cursor }) },
    { runtime_id: "r2", rect: RECTS.r2 },
  ];
}

/** r1이 1분 쉬어 멈추고 유휴 동작도 하지 않는 첫 틱의 시각을 낸다. */
function rested(w: World, at?: At): number {
  w.setRooms(roomsWith(null, at), 0);
  w.apply(session("a", "r1", "idle"));
  // [의도] r2에는 세션을 두지 않는다(잔다). 그래야 r1만 쉬는 고양이다
  // [이유] 전에는 생각 중인 세션을 두었는데, 좌우 옆방이 60초 넘게 쉬지 않으면 쉬는 r1이 그 벽까지 달려가 구경하게 되어
  //        이 테스트가 보는 제자리의 r1이 없어진다 (specs/2026-12-06-neighbor-cats.md D3)
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; r1(w.frame(t, 1)).act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

/** from부터 until 전까지 틱마다 뜬 r1의 고양이와 단계. */
function run(w: World, from: number, until: number): { t: number; frame: Frame }[] {
  const out = [];
  for (let t = from; t < until; t += STEP) out.push({ t, frame: w.frame(t, 1) });
  return out;
}

it("칸 왼쪽의 커서: 0.3초 뒤 왼쪽을 보고, 0.6초 뒤 앞발 끝이 커서에 닿는 자리까지 왼쪽으로 걸어가 앞발을 휘두른 뒤, 그대로인 커서를 덮친다", () => {
  const w = world();
  const t0 = rested(w);
  const home = homeOf(RECTS.r1, HOME_AT, atlas.cell);
  // 쳐든 앞발 끝이 커서(칸 왼쪽 20도트)에 닿는 자리
  const reached = home.x - 20 - TUNING.nearReachDots;
  const before = r1Cat(w.frame(t0, 1));
  w.setRooms(roomsWith({ x: -20, y: 24 }), t0);
  const ticks = run(w, t0, t0 + 2500);

  for (const { t, frame } of ticks) {
    const cat = r1Cat(frame);
    expect(r1(frame).situation).toBe("A2");
    if (t < t0 + TUNING.nearNoticeMs) expect(cat).toEqual(before);
    // 왼쪽으로만 걷고 앞발이 닿는 자리를 넘지 않는다
    expect(cat.x).toBeLessThanOrEqual(home.x);
    expect(cat.x).toBeGreaterThanOrEqual(reached);
    if (cat.name === "walk_amble" || cat.name === "paw_swat" || cat.name === "pounce") expect(cat.flip).toBe(false);
  }
  // 그림이 바뀐 차례: 바라봄 → 걷기 → 앞발 → 덮치기
  const names = ticks.map(({ frame }) => r1Cat(frame).name).filter((name, i, all) => name !== all[i - 1]);
  expect(names).toEqual(["idle_loaf", "loaf_gaze", "walk_amble", "paw_swat", "pounce"]);
  const gazing = ticks.find(({ frame }) => r1Cat(frame).name === "loaf_gaze")!;
  expect(gazing.t).toBe(t0 + Math.ceil(TUNING.nearNoticeMs / STEP) * STEP);
  expect(r1Cat(gazing.frame).frame).toBe(0);
  const walking = ticks.find(({ frame }) => r1Cat(frame).name === "walk_amble")!;
  expect(walking.t).toBeGreaterThanOrEqual(t0 + TUNING.nearNoticeMs + TUNING.nearApproachMs);
  // 휘두른 뒤에는 0.8초 넘게 그대로인 커서를 그 자리에서 웅크려 덮친다
  const last = ticks[ticks.length - 1].frame;
  expect(r1Cat(last)).toMatchObject({ name: "pounce", frame: 0, x: reached, y: home.y });
  expect(r1(last).near).toBe("pounce");
  expect(ticks.some(({ frame }) => r1Cat(frame).name === "paw_swat" && r1Cat(frame).frame === 1)).toBe(true);
});

it("오른쪽 벽이 8도트 옆이면 오른쪽 커서 쪽으로 8도트만 걸어가고, 뒤집어 오른쪽을 친다", () => {
  const w = world();
  // 칸 오른쪽에서 벽까지 8도트가 남는 자리
  const free = RECTS.r1.w - atlas.cell;
  const at = { x: (free - 8 + 0.5) / free, y: 1 };
  const t0 = rested(w, at);
  const home = homeOf(RECTS.r1, at, atlas.cell);
  expect(RECTS.r1.x + RECTS.r1.w - (home.x + atlas.cell)).toBe(8);
  w.setRooms(roomsWith({ x: 52, y: 20 }, at), t0);
  const ticks = run(w, t0, t0 + 2500);
  for (const { frame } of ticks) {
    const cat = r1Cat(frame);
    expect(cat.x).toBeGreaterThanOrEqual(home.x);
    expect(cat.x).toBeLessThanOrEqual(home.x + 8);
    if (cat.name === "walk_amble" || cat.name === "paw_swat" || cat.name === "pounce") expect(cat.flip).toBe(true);
  }
  expect(ticks.some(({ frame }) => r1Cat(frame).name === "paw_swat" && r1Cat(frame).x === home.x + 8)).toBe(true);
  // 휘두른 뒤 그대로인 커서를 덮치지만 벽에 막혀 더 가지 않는다
  expect(r1Cat(ticks[ticks.length - 1].frame)).toMatchObject({ name: "pounce", x: home.x + 8 });
});

it("0.3초 안에 지나간 커서에는 그림이 그대로다", () => {
  const w = world();
  const t0 = rested(w);
  const before = r1Cat(w.frame(t0, 1));
  w.setRooms(roomsWith({ x: -20, y: 24 }), t0);
  w.frame(t0, 1);
  w.setRooms(roomsWith({ x: -40, y: 24 }), t0 + STEP);
  w.frame(t0 + STEP, 1);
  w.setRooms(roomsWith(null), t0 + 2 * STEP);
  for (const { frame } of run(w, t0 + 2 * STEP, t0 + 5000)) {
    expect(r1Cat(frame)).toEqual(before);
    expect(r1(frame).near).toBeUndefined();
  }
});

it("커서가 떠나면 0.5초 뒤 제자리로 걸어 돌아오고, 놓아 둔 커서에는 3초 뒤 싫증 내고 돌아온다. 그 뒤로는 멈춘 그림 그대로다", () => {
  for (const leaves of [true, false]) {
    const w = world();
    const t0 = rested(w);
    const before = r1Cat(w.frame(t0, 1));
    w.setRooms(roomsWith({ x: -20, y: 24 }), t0);
    run(w, t0, t0 + 2500);
    if (leaves) w.setRooms(roomsWith(null), t0 + 2500);
    const ticks = run(w, t0 + 2500, t0 + 5000);
    const walkedHome = ticks.filter(({ frame }) => r1Cat(frame).name === "walk_amble");
    expect(walkedHome.length).toBeGreaterThan(0);
    // 돌아올 때는 오른쪽(제자리 쪽)으로 걸으므로 뒤집는다
    for (const { frame } of walkedHome) expect(r1Cat(frame).flip).toBe(true);
    const back = ticks[ticks.length - 1];
    // 쉬어 멈춰 있던 고양이는 반응한 뒤에도 같은 멈춘 그림으로 돌아온다(1분 시계를 다시 세지 않음)
    expect(r1Cat(back.frame)).toEqual(before);
    expect(r1(back.frame).near).toBeUndefined();
    // 다음 유휴 동작(45초 뒤) 전에는 바뀔 일이 없다. 커서를 그대로 둔 경우도 다시 반응하지 않는다
    for (let t = back.t + STEP; t < back.t + 40_000; t += STEP) {
      const frame = w.frame(t, 1);
      expect(r1Cat(frame)).toEqual(before);
      expect(r1(frame).near).toBeUndefined();
    }
  }
});

it("놓아 둔 커서에 대한 반응은 그림을 40번 넘게 바꾸지 않는다", () => {
  const w = world();
  const t0 = rested(w);
  w.setRooms(roomsWith({ x: -20, y: 24 }), t0);
  let changes = 0;
  for (let t = t0; ; t += STEP) {
    const frame = w.frame(t, 1);
    if (frame.changed) changes++;
    if (t > t0 && r1(frame).near === undefined) break;
    if (t > t0 + 20_000) throw new Error("놓아 둔 커서에 20초 넘게 반응한다");
  }
  expect(changes).toBeGreaterThan(0);
  expect(changes).toBeLessThanOrEqual(40);
});
