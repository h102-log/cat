// 스펙: specs/2026-12-06-cursor-follow.md
// A7 엔진: 놀고 난 고양이는 눌러앉거나 걸어서 돌아가고, 눌러앉은 고양이는 1분 뒤 멈추며, 다음 유휴 동작 차례에 걸어서 제자리로
//    돌아가고, 세션 상태가 바뀌면 달려 돌아온다
// D3 놀고 난 고양이가 제자리에서 4도트 넘게 떨어져 있으면 반은 그 자리에 눌러앉는다(식빵 자세, 1분 뒤 멈춤). 세션 상태가 바뀌거나
//    `!`·옆방 구경이 되면 달려 돌아오고, 그 창의 다음 유휴 동작 차례에는 눌러앉은 고양이가 먼저 어슬렁 빠르기로 걸어서 제자리로
//    돌아간다
import { expect, it } from "vitest";
import { spotsSender } from "../overlay/route";
import type { Dot } from "../src/near";
import { HOME_AT, homeOf, type At, type Rect } from "../src/rooms";
import { oneShotMs, runMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const RESTING = Math.ceil(oneShotMs("C1", FRAME_MS) / STEP) * STEP;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME = homeOf(RECTS.r1, HOME_AT, atlas.cell);

const room = (frame: Frame, id: string) => frame.rooms.find((each) => each.runtime_id === id)!;
const r1Cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;
const awayOf = (frame: Frame) => r1Cat(frame).x - HOME.x;

/** r1과 그 오른쪽 r2. r1에만 커서와 클릭 횟수를 싣는다 */
function stage(cursor: Dot | null, pets?: number): Room[] {
  return [
    { runtime_id: "r1", rect: RECTS.r1, ...(cursor && { cursor }), ...(pets !== undefined && { pets }) },
    { runtime_id: "r2", rect: RECTS.r2 },
  ];
}

function rolling(): { w: World; roll: { value: number } } {
  const roll = { value: 0 };
  return { w: world(() => 0, () => roll.value), roll };
}

/**
 * r1에 쉬는 세션, r2에 r2Phase 세션을 두고(null이면 r2는 잔다) r1이 1분 쉬어 멈춘 뒤 유휴 동작을 하지 않는 첫 틱.
 * [의도] 기본은 r2가 자는 창이다. [이유] 전에는 생각 중인 세션이 기본이었는데, 좌우 옆방이 60초 넘게 쉬지 않으면 쉬는 r1이 그 벽까지
 * 달려가 구경하게 되어 이 테스트가 보는 제자리의 r1이 없어진다 (specs/2026-12-06-neighbor-cats.md D3)
 */
function rested(w: World, r2Phase: "idle" | "thinking" | null = null): number {
  w.setRooms(stage(null), 0);
  w.apply(session("a", "r1", "idle"));
  if (r2Phase) w.apply(session("b", "r2", r2Phase));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms.some((each) => each.act !== undefined); t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

/**
 * t에 칸 왼쪽 20도트에 커서를 두고(그 첫 표본의 굴림만 start) 반응이 끝날 때까지 돌린다. 반응이 끝난 표본과 그 시각을 낸다.
 * 고양이는 다가가 앞발을 휘두르고 덮친 뒤 제자리에서 떨어진 데서 반응을 끝낸다.
 */
function playUntilDone(w: World, roll: { value: number }, start: number, t: number, after = 0): { t: number; frame: Frame } {
  w.setRooms(stage({ x: -20, y: 24 }), t);
  roll.value = start;
  w.frame(t, 1);
  roll.value = after;
  for (t += STEP; ; t += STEP) {
    const frame = w.frame(t, 1);
    if (room(frame, "r1").near === undefined) return { t, frame };
    if (t > 60_000 + PAUSED * 2) throw new Error("반응이 끝나지 않는다");
  }
}

it("반응이 끝날 때 제자리에서 4도트 넘게 떨어져 있으면, 굴림에 따라 그 자리에 눌러앉거나 걸어서 제자리로 돌아간다", () => {
  // 0.55: 따라오기이고 눌러앉는다
  const squat = rolling();
  const t0 = rested(squat.w);
  const { t: done, frame } = playUntilDone(squat.w, squat.roll, 0.55, t0);
  const x = awayOf(frame);
  expect(Math.abs(x)).toBeGreaterThan(TUNING.squatMinDots);
  expect(r1Cat(frame)).toMatchObject({ name: "idle_loaf", y: HOME.y });
  expect(room(frame, "r1")).toMatchObject({ situation: "A2", stay: true });
  expect(room(frame, "r1").dash).toBeUndefined();
  // 다음 유휴 동작 차례(45초 뒤) 전에는 그 자리에서 쉰다
  for (let t = done + STEP; t < done + 40_000; t += STEP) {
    const later = squat.w.frame(t, 1);
    expect(awayOf(later)).toBe(x);
    expect(r1Cat(later).name).toBe("idle_loaf");
    expect(room(later, "r1").dash).toBeUndefined();
  }

  // 0.3: 따라오기이고 걸어서 돌아간다
  const home = rolling();
  const t1 = rested(home.w);
  home.w.setRooms(stage({ x: -20, y: 24 }), t1);
  home.roll.value = 0.3;
  home.w.frame(t1, 1);
  home.roll.value = 0;
  let farthest = 0;
  let walkedBack = false;
  let t = t1 + STEP;
  for (; room(home.w.frame(t, 1), "r1").near !== undefined; t += STEP) {
    const each = home.w.frame(t, 1);
    farthest = Math.min(farthest, awayOf(each));
    if (r1Cat(each).name === "walk_amble" && r1Cat(each).flip) walkedBack = true;
    if (t > t1 + 30_000) throw new Error("반응이 끝나지 않는다");
  }
  expect(farthest).toBeLessThan(-TUNING.squatMinDots);
  expect(walkedBack).toBe(true);
  const back = home.w.frame(t, 1);
  expect(awayOf(back)).toBe(0);
  expect(room(back, "r1").stay).toBeUndefined();
});

it("눌러앉은 고양이는 1분 안에 멈추고, 그 창의 다음 유휴 동작 차례에 다른 고양이보다 먼저 어슬렁 빠르기로 걸어서 제자리로 돌아간다", () => {
  const { w, roll } = rolling();
  // 쉬기 시작한 지 얼마 안 된 두 고양이(r2도 쉰다). 반응이 끝난 뒤의 간격 굴림은 가장 길게(75초 쪽) 한다
  w.setRooms(stage(null), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "idle"));
  let t = 0;
  for (; t < RESTING + 1000; t += STEP) w.frame(t, 1);
  const { t: done, frame } = playUntilDone(w, roll, 0.55, t, 0.99);
  const x = awayOf(frame);
  expect(Math.abs(x)).toBeGreaterThan(TUNING.squatMinDots);

  // 눌러앉아 쉬는 동안: 꼬리를 살랑이다 쉬기 시작한 지 1분(TUNING.restPauseMs)이 지나면 멈춘다
  let lastChange = done;
  let homingAt: number | undefined;
  let before = JSON.stringify(r1Cat(frame));
  for (t = done + STEP; homingAt === undefined; t += STEP) {
    if (t > done + 120_000) throw new Error("다음 유휴 동작 차례가 오지 않는다");
    const each = w.frame(t, 1);
    expect(room(each, "r2").act).toBeUndefined();
    if (room(each, "r1").homing) {
      homingAt = t;
      break;
    }
    expect(room(each, "r1").stay).toBe(true);
    expect(awayOf(each)).toBe(x);
    const now = JSON.stringify(r1Cat(each));
    if (now !== before) lastChange = t;
    before = now;
  }
  expect(lastChange).toBeGreaterThan(done);
  expect(lastChange).toBeLessThanOrEqual(RESTING + TUNING.restPauseMs + FRAME_MS.idle_loaf);
  expect(homingAt! - done).toBeGreaterThanOrEqual(TUNING.idleGapMs[0]);
  expect(homingAt! - lastChange).toBeGreaterThan(10_000);

  // 걸어 돌아가기: walk_amble로 제자리 쪽을 보며, 걸음(walk_amble 한 프레임)마다 ambleStepDots씩 간다
  const walking: Frame[] = [];
  for (; room(w.frame(t, 1), "r1").homing; t += STEP) {
    const each = w.frame(t, 1);
    walking.push(each);
    expect(room(each, "r1").act).toBeUndefined();
    expect(room(each, "r2").act).toBeUndefined();
    expect(r1Cat(each)).toMatchObject({ name: "walk_amble", flip: x < 0, y: HOME.y });
    expect(each.smooth).toBe(true);
  }
  const ms = walking.length * STEP;
  const want = Math.ceil(Math.abs(x) / TUNING.ambleStepDots) * FRAME_MS.walk_amble;
  expect(Math.abs(ms - want)).toBeLessThanOrEqual(STEP);
  const arrived = w.frame(t, 1);
  expect(r1Cat(arrived)).toMatchObject({ name: "idle_loaf", x: HOME.x });
  expect(room(arrived, "r1").stay).toBeUndefined();
  // 그 차례의 동작은 걸어 돌아가기였다. 다음 유휴 동작은 다시 45초 넘게 뒤다
  for (let later = t + STEP; later < t + TUNING.idleGapMs[0] - STEP; later += STEP) {
    expect(w.frame(later, 1).rooms.every((each) => each.act === undefined && !each.homing)).toBe(true);
  }
});

it("눌러앉은 고양이의 세션 상태가 바뀌면 그 자리에서 초당 96도트로 달려 돌아와 제자리에서 새 상황을 그린다", () => {
  const { w, roll } = rolling();
  const { t: done, frame } = playUntilDone(w, roll, 0.55, rested(w));
  const x = awayOf(frame);
  w.apply(session("a", "r1", "thinking"));
  let t = done + STEP;
  const first = w.frame(t, 1);
  expect(room(first, "r1")).toMatchObject({ situation: "A3", dash: true });
  expect(room(first, "r1").stay).toBeUndefined();
  expect(r1Cat(first).name).toBe("zoomies_run");
  expect(Math.abs(awayOf(first))).toBeLessThanOrEqual(Math.abs(x));
  // [의도] 달려 돌아오는 데는 거리만큼(초당 96도트) 걸린다
  // [이유] specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2. 전에는 길어야 0.5초로 맞춰 먼 데서는 더 빨리 달렸다
  for (; room(w.frame(t, 1), "r1").dash; t += STEP) expect(t - done).toBeLessThan(runMs(x) + 2 * STEP);
  expect(r1Cat(w.frame(t, 1))).toMatchObject({ name: "chatter_alert", x: HOME.x });
});

it("눌러앉은 고양이는 그 자리에서 클릭 ♥를 받고, 움직인 커서에는 그 자리에서 반응한다", () => {
  const { w, roll } = rolling();
  const { t: done, frame } = playUntilDone(w, roll, 0.55, rested(w));
  const x = awayOf(frame);
  expect(Math.abs(x)).toBeGreaterThan(TUNING.squatMinDots);
  // 클릭 ♥: 그 자리의 고양이가 눈을 감고 ♥를 띄운다
  w.setRooms(stage({ x: -20, y: 24 }, 1), done + STEP);
  const petted = w.frame(done + STEP, 1);
  const [ax, ay] = atlas.anchors.loaf_blink.bubble_heart[1];
  expect(r1Cat(petted)).toMatchObject({ name: "loaf_blink", frame: 1, x: HOME.x + x });
  expect(petted.sprites.find((sprite) => sprite.name === "bubble_heart")).toMatchObject({ x: HOME.x + x + ax, y: HOME.y + ay });
  // 커서 반응: 그 자리에서 알아채고 바라본다. 제자리로 건너뛰지 않는다
  const t = done + 2000;
  w.setRooms(stage({ x: x + 160, y: 24 }, 1), t);
  for (let later = t; later < t + 600; later += STEP) {
    const each = w.frame(later, 1);
    expect(room(each, "r1").near).toBeDefined();
    expect(awayOf(each)).toBe(x);
  }
  expect(r1Cat(w.frame(t + 600, 1))).toMatchObject({ name: "loaf_gaze", frame: 1, x: HOME.x + x });
});

/**
 * 오버레이 호스트(overlay/main.ts)처럼 Frame.next·smooth(pace)·spots의 retry(route.ts spotsSender)와 입력에만 깨어나며 표본을 뜬다.
 * 입력은 t0에서 잰 시각에 방 목록을 넘긴다. 굴림은 rolls를 차례로 쓰고 다 쓰면 rest다. 마지막으로 반응이 끝난 표본과 그때 눌러앉았는지,
 * 걸어 돌아가기가 시작된 표본, 호스트가 입력 없이 잠든(다음에 깨어날 때가 없는) 표본의 시각(t0에서 잰 ms)을 낸다.
 */
function host(inputs: { at: number; cursor: Dot | null }[], rolls: number[], rest: number, until = 300_000) {
  const queue: number[] = [];
  const w = world(() => 0, () => queue.shift() ?? rest);
  // 두 방 모두 쉬어 멈춘 창이다. 그림이 바뀌는 다른 방이 있으면 호스트가 그 때문에 깨어난다
  const t0 = rested(w, "idle");
  queue.push(...rolls);
  const spots = spotsSender(1);
  const grid = (at: number) => Math.ceil(at / STEP) * STEP;
  let k = 0;
  let ended: number | undefined;
  let homing: number | undefined;
  let stayed = false;
  let reacting = false;
  let t = t0;
  for (let n = 0; n < 100_000 && t < t0 + until && homing === undefined; n++) {
    while (k < inputs.length && t0 + inputs[k].at <= t) w.setRooms(stage(inputs[k++].cursor), t);
    const frame = w.frame(t, 1);
    const offer = spots.offer(frame.spots, t);
    const r1 = room(frame, "r1");
    if (reacting && r1.near === undefined) {
      ended = t - t0;
      stayed = r1.stay === true;
    }
    reacting = r1.near !== undefined;
    if (r1.homing) homing = t - t0;
    let wake = frame.next === Infinity ? Infinity : grid(Math.max(frame.next, t + 1));
    if (offer.retry !== undefined) wake = Math.min(wake, grid(offer.retry));
    if (frame.smooth) wake = Math.min(wake, t + frame.pace);
    if (k < inputs.length) wake = Math.min(wake, t0 + inputs[k].at);
    if (wake === Infinity) return { ended, stayed, homing, slept: t - t0 };
    t = Math.max(wake, t + 1);
  }
  return { ended, stayed, homing, slept: undefined };
}

it("반응을 끝내고 눌러앉은 표본 뒤 입력이 없어도 호스트가 깨어나, 다음 유휴 동작 차례(간격 상한 안)에 걸어서 제자리로 돌아간다", () => {
  // 굴림: 따라오기(0), 눌러앉기(0.6). 그 뒤 간격 굴림은 가장 길게(75초 쪽) 한다
  const rolls = [0, 0.6];
  // 따라오다 커서가 3칸 밖으로 멀어져(초당 2.5칸) 멈춰 앉고, 커서를 둔 채 싫증 내 그 자리에 눌러앉는다
  const followed: { at: number; cursor: Dot | null }[] = [{ at: 0, cursor: { x: -60, y: 24 } }];
  for (let at = 1500, x = -60; at <= 3300; at += 100) followed.push({ at, cursor: { x: (x -= 12), y: 24 } });
  // 다가가 앞발을 휘두르고 덮친 뒤 싫증 내 그 자리에 눌러앉는다. 커서를 살짝 옮겨 그 자리에서 다시 반응하게 하고(굴림 0.99: 무시)
  // 둔다. 다시 그 자리에 눌러앉는다
  const pounced = [{ at: 0, cursor: { x: -100, y: 24 } }, { at: 5900, cursor: { x: -104, y: 24 } }];
  for (const [label, inputs] of [["멈춰 앉은 뒤", followed], ["덮친 뒤", pounced]] as const) {
    const { ended, stayed, homing, slept } = host([...inputs], rolls, 0.99);
    expect(ended, label).toBeDefined();
    expect(stayed, label).toBe(true);
    expect(slept, label).toBeUndefined();
    expect(homing, label).toBeDefined();
    expect(homing! - ended!, label).toBeGreaterThanOrEqual(TUNING.idleGapMs[0]);
    expect(homing! - ended!, label).toBeLessThanOrEqual(TUNING.idleGapMs[1] + 2 * STEP);
  }
});

/** 두 방 모두 쉬는 창에서 r1이 놀고 난 자리에 눌러앉았다가 다음 유휴 동작 차례에 걸어 돌아가기 시작한 표본의 시각. */
function homingStarted(w: World, roll: { value: number }): number {
  const { t: done } = playUntilDone(w, roll, 0.55, rested(w, "idle"));
  for (let t = done + STEP; ; t += STEP) {
    if (room(w.frame(t, 1), "r1").homing) return t;
    if (t > done + 120_000) throw new Error("다음 유휴 동작 차례가 오지 않는다");
  }
}

it("걸어 돌아가는 고양이가 있을 때 ask()로 다른 고양이에게 동작을 시키면, 걸어 돌아가던 고양이는 달려 돌아오고 한 창에서 동작이 둘 함께 돌지 않는다", () => {
  const { w, roll } = rolling();
  const start = homingStarted(w, roll);
  for (let t = start + STEP; t < start + 3 * STEP; t += STEP) expect(room(w.frame(t, 1), "r1").homing).toBe(true);
  w.ask("r2", "groom");
  let t = start + 3 * STEP;
  const first = w.frame(t, 1);
  expect(room(first, "r2").act).toBe("groom");
  expect(room(first, "r1").homing).toBeUndefined();
  expect(room(first, "r1").dash).toBe(true);
  for (const end = t + 3000; t < end; t += STEP) {
    const frame = w.frame(t, 1);
    const busy = frame.rooms.filter((each) => each.act !== undefined || each.homing);
    expect(busy.length, `${t - start}ms`).toBeLessThanOrEqual(1);
    expect(room(frame, "r1").homing).toBeUndefined();
  }
});

it("걸어 돌아가는 고양이 자신에게 ask()로 시킨 동작은 하지 않는다. 마지막 걸음에서 제자리에 선 때도 그렇다", () => {
  const { w, roll } = rolling();
  const start = homingStarted(w, roll);
  // 걷기 시작한 직후, 그리고 그려진 자리가 제자리(0)가 된 마지막 걸음
  w.ask("r1", "groom");
  let t = start + STEP;
  let asked = 1;
  for (; ; t += 10) {
    const frame = w.frame(t, 1);
    const r1 = room(frame, "r1");
    expect(r1.act, `${t - start}ms`).toBeUndefined();
    if (!r1.homing) break;
    if (asked === 1 && awayOf(frame) === 0) {
      w.ask("r1", "groom");
      asked++;
    }
    if (t > start + 60_000) throw new Error("걸어 돌아가기가 끝나지 않는다");
  }
  expect(asked).toBe(2);
});

it("공중에서 떠나 있는(눌러앉은) 고양이에 메뉴로 중력을 켜 그려진 자리를 접어 넣은 at이 오면, 그 자리에서 곧게 떨어져 가로로 튀지 않는다", () => {
  // 오버레이는 떠나 있는 공중 고양이의 중력을 켜면 at.x를 그려진 자리로, at.y를 바닥으로 바꿔 gravity와 함께 보낸다
  const rect: Rect = { x: 0, y: 0, w: 1000, h: 400 };
  const air: At = { x: 0.5, y: 0.3 };
  const one = (at: At, cursor: Dot | null, gravity = false): Room[] => [
    { runtime_id: "r1", rect, at, ...(gravity && { gravity }), ...(cursor && { cursor }) },
  ];
  const { w, roll } = rolling();
  w.setRooms(one(air, null), 0);
  w.apply(session("a", "r1", "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms[0].act !== undefined; t += STEP) if (t > PAUSED + 60_000) throw new Error("유휴 동작이 끝나지 않는다");
  // 칸 왼쪽 40도트의 커서에 다가가 놀고(0.55: 따라오기, 눌러앉기) 그 자리에 눌러앉는다
  w.setRooms(one(air, { x: -40, y: 24 }), t);
  roll.value = 0.55;
  w.frame(t, 1);
  roll.value = 0;
  let frame: Frame;
  for (t += STEP; ; t += STEP) {
    frame = w.frame(t, 1);
    if (frame.rooms[0].near === undefined) break;
    if (t > PAUSED + 120_000) throw new Error("반응이 끝나지 않는다");
  }
  w.setRooms(one(air, null), t);
  frame = w.frame((t += STEP), 1);
  expect(frame.rooms[0].stay).toBe(true);
  const cat = frame.sprites.find((sprite) => sprite.kind === "cat")!;
  const home = homeOf(rect, air, atlas.cell);
  expect(Math.abs(cat.x - home.x)).toBeGreaterThan(TUNING.squatMinDots);
  // 그려진 자리를 접어 넣은 at: 가로는 그려진 칸, 세로는 바닥
  const folded: At = { x: (cat.x - rect.x + 0.5) / (rect.w - atlas.cell), y: 1 };
  expect(homeOf(rect, folded, atlas.cell).x).toBe(cat.x);
  w.setRooms(one(folded, null, true), (t += STEP));
  const seen = new Set<string>();
  for (const end = t + 2000; t < end; t += 10) {
    const each = w.frame(t, 1);
    const body = each.sprites.find((sprite) => sprite.kind === "cat")!;
    seen.add(each.rooms[0].situation);
    expect(body.x, `${each.rooms[0].situation} ${body.name}`).toBe(cat.x);
    expect(each.spots).toEqual([]);
  }
  expect([...seen]).toEqual(["D4", "D5", "A2"]);
});
