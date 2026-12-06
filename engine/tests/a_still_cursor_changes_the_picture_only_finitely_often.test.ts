// 스펙: specs/2026-12-06-cursor-follow.md
// A10 비용: 놓아 둔 커서에 대한 반응은 그림을 유한 번만 바꾸고, 쉬는 고양이 4마리 30분 테스트(평균 초당 0.5회 이하)가 그대로
//    통과한다 (30분 테스트는 idle_cats_act_now_and_then_one_at_a_time.test.ts 그대로다)
// D1 커서를 움직여야만 반응하고 놓아 둔 커서에는 다시 반응하지 않는다(커서 근접 스펙 D8)는 그대로다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { type Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const WIDE: Rect = { x: 0, y: 0, w: 1000, h: 240 };

function stage(cursor: Dot | null): Room[] {
  return [{ runtime_id: "r1", rect: WIDE, ...(cursor && { cursor }) }];
}

function rested(w: World): number {
  w.setRooms(stage(null), 0);
  w.apply(session("a", "r1", "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms[0].act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

const busy = (frame: Frame) => frame.rooms[0].near !== undefined || frame.rooms[0].homing === true || frame.rooms[0].dash === true;

// 칸 위, 한 칸 안, 1–3칸, 3칸 밖의 커서 × 기분(0 따라오기, 0.7 바라보기만, 0.95 무시)
const CURSORS: [string, Dot][] = [
  ["칸 위", { x: 24, y: 24 }],
  ["한 칸 안", { x: -20, y: 24 }],
  ["1–3칸", { x: -100, y: 24 }],
  ["3칸 밖", { x: -300, y: 24 }],
];
const ROLLS = [0, 0.7, 0.95];

for (const [label, cursor] of CURSORS) {
  for (const value of ROLLS) {
    it(`${label}에 놓아 둔 커서(굴림 ${value}): 반응은 끝나고, 그동안 그림은 유한 번 바뀌며, 그 뒤 40초 동안 바뀌지 않는다`, () => {
      const roll = { value: 0 };
      const w = world(() => 0, () => roll.value);
      const t0 = rested(w);
      w.setRooms(stage(cursor), t0);
      roll.value = value;
      w.frame(t0, 1);
      roll.value = 0;
      let changes = 0;
      let pounces = 0;
      let t = t0 + STEP;
      let before = "";
      for (; ; t += STEP) {
        const frame = w.frame(t, 1);
        if (frame.changed) changes++;
        if (frame.rooms[0].near === "pounce" && before !== "pounce") pounces++;
        before = frame.rooms[0].near ?? "";
        if (!busy(frame)) break;
        if (t > t0 + 60_000) throw new Error("놓아 둔 커서에 대한 반응이 1분 넘게 끝나지 않는다");
      }
      // 앞발·덮치기·걸음까지 다 해도 8fps로 100번 안쪽이다
      expect(changes).toBeLessThan(100);
      // 놓아 둔 커서에는 한 번만 덮친다
      expect(pounces).toBeLessThanOrEqual(1);
      const end = t;
      for (t = end + STEP; t < end + 40_000; t += STEP) {
        const frame = w.frame(t, 1);
        expect(frame.changed, `${t - end}ms`).toBe(false);
        expect(busy(frame)).toBe(false);
      }
    });
  }
}
