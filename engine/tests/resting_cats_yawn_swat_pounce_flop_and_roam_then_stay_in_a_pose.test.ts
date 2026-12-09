// 스펙: specs/2026-12-09-livelier-resting-and-working-cats.md
// D3 유휴 동작은 열한 가지다. 새 다섯(하품·앞발 휘두르기·덮치기·드러눕기·자리 옮기기)은 있는 그림만 쓴다. 하품은 조르기의 yawn,
//    앞발 휘두르기·덮치기·드러눕기는 커서 반응의 paw_swat·pounce·flop_side를 더한 고양이의 같은 동작과 같은 단계로 그린다. 왼쪽을 보고
//    그린 그림이라 오른쪽을 볼 때 뒤집는다
// D5 자리 옮기기는 어슬렁처럼 걷되 한쪽으로만 가서 그 자리에 눌러앉고, 그 창의 다음 차례에 먼저 걸어서 제자리로 돌아간다
//    (specs/2026-12-06-cursor-follow.md D3의 눌러앉은 고양이 규칙을 그대로 씀)
// D6 동작을 마친 고양이는 TUNING.holdChance의 비율로 그 동작에 어울리는 자세로 다음 차례까지 머문다. 그림 한 장이라 머무는 동안
//    다시 그리지 않는다. 세션 상태가 바뀌거나 `!`·새 동작이 오면 그만두고, 타자 지켜보기는 자세보다 앞에 그린다
import { expect, it } from "vitest";
import { homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Sprite, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하는 시각. 그때 잡은 첫 차례는 굴림이 0이면 45초 뒤, 0.99이면 약 75초 뒤다
const RESTING = oneShotMs("C1", FRAME_MS);
// 첫 차례 전에 동작을 시킨다
const ASK = RESTING + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);

const cat = (frame: Frame): Sprite => frame.sprites.find((sprite) => sprite.kind === "cat")!;
const room = (frame: Frame) => frame.rooms[0];
const bubble = (frame: Frame, name: string) => frame.sprites.some((sprite) => sprite.name === name);

/** r1 하나에 쉬는 세션을 둔 창. dice는 유휴 동작의 난수다(늘 같은 값). */
function alone(dice: number): World {
  const w = world(() => 0, () => dice);
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "idle"));
  for (let t = 0; t < ASK; t += STEP) w.frame(t, 1);
  return w;
}

/** 시각 at에 r1에게 동작 kind를 시킨다. 시킨 동작은 그 시각의 frame()에서 시작한다. */
function order(w: World, kind: Parameters<World["ask"]>[1], at = ASK): void {
  w.ask("r1", kind);
  w.frame(at, 1);
}

// 왼쪽을 보고 그린 그림을 오른쪽을 볼 때 뒤집는지(turns), 단계마다 그리는 프레임
const STEPPED = {
  yawn: { name: "yawn", frames: TUNING.yawnFrames, turns: false },
  swat: { name: "paw_swat", frames: Array.from({ length: TUNING.guestSwats }, () => TUNING.nearSwatFrames).flat(), turns: true },
  pounce: { name: "pounce", frames: TUNING.pounceFrames, turns: true },
  flop: { name: "flop_side", frames: TUNING.guestFlopFrames, turns: true },
} as const;

for (const [kind, { name, frames, turns }] of Object.entries(STEPPED) as [keyof typeof STEPPED, (typeof STEPPED)[keyof typeof STEPPED]][]) {
  for (const dice of [0, 0.99]) {
    const right = dice >= 0.5;
    it(`D3 (굴림 ${dice}): ${kind}은 제자리에서 ${name}를 ${frames.join("·")} 프레임으로 그리고${turns ? `, ${right ? "오른쪽을 보면 뒤집는다" : "왼쪽을 보면 뒤집지 않는다"}` : " 뒤집지 않는다"}`, () => {
      const w = alone(dice);
      order(w, kind);
      const ms = FRAME_MS[name];
      frames.forEach((frame, i) => {
        const now = w.frame(ASK + i * ms + ms / 2, 1);
        expect(room(now)).toMatchObject({ situation: "A2", act: kind });
        expect(cat(now)).toMatchObject({ name, frame, flip: turns && right, x: HOME.x, y: HOME.y });
      });
      const end = ASK + frames.length * ms;
      expect(room(w.frame(end - 1, 1)).act).toBe(kind);
      expect(room(w.frame(end + 1, 1)).act).toBeUndefined();
    });
  }
}

it("D5: 자리 옮기기는 한쪽으로만 걸어가 그 자리에 눌러앉고, 다음 차례에 걸어서 제자리로 돌아간다", () => {
  // 굴림이 0이라 왼쪽으로 가장 적은 걸음 수(3)를 걷고, 머무는 자세 없이 식빵 자세로 눌러앉는다. 다음 차례는 쉬기 시작하고 45초 뒤다
  const w = alone(0);
  order(w, "roam");
  const [fewest] = TUNING.ambleStrides;
  const far = fewest * TUNING.ambleStepDots;
  const step = FRAME_MS.walk_amble;
  let last = HOME.x;
  for (let t = ASK; t < ASK + (fewest + 1) * step; t += step / 2) {
    const now = w.frame(t, 1);
    expect(room(now)).toMatchObject({ situation: "A2", act: "roam" });
    expect(cat(now)).toMatchObject({ name: "walk_amble", flip: false, y: HOME.y });
    // 왼쪽으로만 간다
    expect(cat(now).x).toBeLessThanOrEqual(last);
    expect(cat(now).x).toBeGreaterThanOrEqual(HOME.x - far);
    last = cat(now).x;
  }
  const arrived = w.frame(ASK + (fewest + 1) * step + 1, 1);
  expect(room(arrived).act).toBeUndefined();
  expect(room(arrived).stay).toBe(true);
  expect(cat(arrived)).toMatchObject({ name: "idle_loaf", x: HOME.x - far, y: HOME.y });
  // 잡히는 칸이 그려진 몸을 따라가게 호스트에 제자리를 떠난 가로 자리를 알린다 (specs/2026-12-06-cursor-follow.md D4)
  expect(arrived.spots).toEqual([{ runtime_id: "r1", x: -far }]);
  // 다음 차례까지는 그 자리에 머문다
  const due = RESTING + TUNING.idleGapMs[0];
  for (let t = ASK + (fewest + 1) * step + STEP; t < due - STEP; t += STEP) expect(cat(w.frame(t, 1)).x).toBe(HOME.x - far);
  // 그 차례에는 동작 대신 오른쪽으로 걸어서 제자리로 돌아간다
  let homing = 0;
  let back = 0;
  for (let t = due - STEP; t < due + 5000 && !back; t += STEP / 4) {
    const now = w.frame(t, 1);
    expect(room(now).act).toBeUndefined();
    if (room(now).homing) {
      homing++;
      expect(cat(now)).toMatchObject({ name: "walk_amble", flip: true });
    } else if (homing > 0) back = t;
  }
  expect(homing).toBeGreaterThan(0);
  const home = w.frame(back + STEP, 1);
  expect(cat(home)).toMatchObject({ name: "idle_loaf", x: HOME.x, y: HOME.y });
  expect(room(home).stay).toBeUndefined();
  expect(home.spots).toEqual([]);
});

it("D5: 걸을 틈이 없는 좁은 방에서는 자리 옮기기를 하지 않는다", () => {
  const w = world(() => 0, () => 0);
  // 칸보다 조금 넓어 어느 쪽으로도 가장 적은 걸음 수만큼 걸을 틈이 없다
  w.setRooms([{ runtime_id: "r1", rect: { ...RECTS.r1, w: atlas.cell + 2 * (TUNING.ambleStrides[0] * TUNING.ambleStepDots - 1) } }], 0);
  w.apply(session("s1", "r1", "idle"));
  for (let t = 0; t < ASK; t += STEP) w.frame(t, 1);
  order(w, "roam");
  expect(room(w.frame(ASK + STEP, 1)).act).toBeUndefined();
  // 저절로 오는 차례에도 걷는 동작(어슬렁·자리 옮기기)은 고르지 않는다
  for (let t = ASK + STEP; t < ASK + 10 * 60_000; t += STEP) expect(["amble", "roam"]).not.toContain(room(w.frame(t, 1)).act);
});

it("D6: 굴림이 크면 동작을 마친 뒤 그 동작에 어울리는 자세로 다음 차례까지 머물고, 그동안 다시 그리지 않는다", () => {
  // 굴림이 0.99라 오른쪽을 보고 드러누웠다가 누운 채(flop_side 0번, 뒤집음) 머문다. 다음 차례는 쉬기 시작하고 약 75초 뒤다
  const w = alone(0.99);
  order(w, "flop");
  const end = ASK + STEPPED.flop.frames.length * FRAME_MS.flop_side;
  const after = w.frame(end + 1, 1);
  expect(room(after)).toMatchObject({ situation: "A2" });
  expect(room(after).act).toBeUndefined();
  expect(cat(after)).toMatchObject({ name: "flop_side", frame: 0, flip: true, x: HOME.x, y: HOME.y });
  const due = RESTING + TUNING.idleGapMs[0] + 0.99 * (TUNING.idleGapMs[1] - TUNING.idleGapMs[0]);
  // 쉬기 시작한 첫 1분(꼬리 살랑임)이 남아 있어도 머무는 자세는 그림 한 장이다
  expect(end).toBeLessThan(RESTING + TUNING.restPauseMs);
  const settled = w.frame(end + STEP, 1);
  expect(settled.next).toBeGreaterThanOrEqual(due - STEP);
  for (let t = end + 2 * STEP; t < due - STEP; t += STEP) {
    const now = w.frame(t, 1);
    expect(now.changed).toBe(false);
    expect(cat(now)).toMatchObject({ name: "flop_side", frame: 0, flip: true });
  }
});

it("D6: 머무는 자세의 고양이에게 `!`가 오면 자세를 그만두고 식빵 자세에서 `!`를 띄우며, 뜬 뒤에도 식빵 자세다", () => {
  const w = alone(0.99);
  order(w, "flop");
  const end = ASK + STEPPED.flop.frames.length * FRAME_MS.flop_side;
  expect(cat(w.frame(end + STEP, 1)).name).toBe("flop_side");
  const failed = end + 2 * STEP;
  w.apply(session("s1", "r1", "idle", { failures: 1 }));
  const banged = w.frame(failed, 1);
  expect(bubble(banged, "bubble_bang")).toBe(true);
  expect(cat(banged).name).toBe("idle_loaf");
  const later = w.frame(failed + 5000, 1);
  expect(bubble(later, "bubble_bang")).toBe(false);
  expect(cat(later).name).toBe("idle_loaf");
});

it("D6: 머무는 자세의 고양이는 세션 상태가 바뀌면 자세를 그만두고, 다시 쉬면 식빵 자세다", () => {
  const w = alone(0.99);
  order(w, "flop");
  const end = ASK + STEPPED.flop.frames.length * FRAME_MS.flop_side;
  expect(cat(w.frame(end + STEP, 1)).name).toBe("flop_side");
  w.apply(session("s1", "r1", "thinking"));
  const thinking = w.frame(end + 2 * STEP, 1);
  expect(room(thinking).situation).toBe("A3");
  expect(cat(thinking).name).not.toBe("flop_side");
  w.apply(session("s1", "r1", "idle"));
  // 턴이 끝난 연출(E1)이 지나면 식빵 자세다
  for (let t = end + 3 * STEP; t < end + 10_000; t += STEP) w.frame(t, 1);
  const rested = w.frame(end + 10_000, 1);
  expect(room(rested).situation).toBe("A2");
  expect(cat(rested).name).toBe("idle_loaf");
});

it("D6: 머무는 자세의 고양이의 방이 가려졌다 돌아오면 자세 없이 제자리의 식빵 자세다", () => {
  const w = alone(0.99);
  order(w, "flop");
  const end = ASK + STEPPED.flop.frames.length * FRAME_MS.flop_side;
  expect(cat(w.frame(end + STEP, 1)).name).toBe("flop_side");
  w.setRooms([], end + 2 * STEP);
  w.frame(end + 2 * STEP, 1);
  w.setRooms(rooms("r1"), end + 3 * STEP);
  expect(cat(w.frame(end + 3 * STEP, 1))).toMatchObject({ name: "idle_loaf", x: HOME.x, y: HOME.y });
});

it("D6: 타자를 치는 동안에는 머무는 자세보다 입력줄 쪽을 보는 자세가 앞이고, 타자가 끝나면 머물던 자세로 돌아간다", () => {
  const w = alone(0.99);
  order(w, "flop");
  const end = ASK + STEPPED.flop.frames.length * FRAME_MS.flop_side;
  expect(cat(w.frame(end + STEP, 1)).name).toBe("flop_side");
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, typing: true }], end + 2 * STEP);
  expect(cat(w.frame(end + 2 * STEP, 1))).toMatchObject({ name: "sit_look", frame: 1, flip: true });
  w.setRooms(rooms("r1"), end + 3 * STEP);
  expect(cat(w.frame(end + 3 * STEP, 1))).toMatchObject({ name: "flop_side", frame: 0, flip: true });
});

it("D6: 머물던 고양이가 새 동작을 시작하면 자세를 그만두고, 그 동작을 마친 뒤의 자세는 새로 고른다", () => {
  // 굴림이 0.99라 두리번 뒤에는 앉아 오른쪽을 보고(sit_look 1번) 머문다
  const w = alone(0.99);
  order(w, "flop");
  const first = ASK + STEPPED.flop.frames.length * FRAME_MS.flop_side;
  expect(cat(w.frame(first + STEP, 1)).name).toBe("flop_side");
  order(w, "look", first + 2 * STEP);
  const during = w.frame(first + 2 * STEP + 1, 1);
  expect(room(during).act).toBe("look");
  let t = first + 3 * STEP;
  while (room(w.frame(t, 1)).act === "look") t += STEP;
  expect(cat(w.frame(t + STEP, 1))).toMatchObject({ name: "sit_look", frame: 1, flip: false, x: HOME.x });
});
