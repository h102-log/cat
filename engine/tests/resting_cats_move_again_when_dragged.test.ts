// 스펙: specs/2026-12-05-cat-drag.md
// A3 1분 쉬어 멈춘 고양이는 `at`이 바뀌면 다시 움직인다
// D7 끌어 옮긴 고양이는 멈춰 있었어도 다시 움직이고 1분을 새로 센다. 유휴 스펙(specs/2026-12-04-overlay-idle-cpu.md) D5의
//    깨우는 것 셋(상황·방 사각형·세션 메시지)에 '자리'를 더한다
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { RECTS, rooms, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하고 1분이 지난 뒤
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;

/** from부터 seconds 동안 매 틱 frame()을 불러, from 뒤의 틱에서 그림이 바뀐 횟수와 마지막 프레임을 낸다. */
function run(w: World, from: number, seconds: number): { changes: number; last: Frame } {
  let changes = 0;
  let last!: Frame;
  for (let t = from; t < from + seconds * 1000; t += STEP) {
    last = w.frame(t, 1);
    if (last.changed && t > from) changes++;
  }
  return { changes, last };
}

function paused(): World {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  run(w, 0, PAUSED / 1000);
  expect(w.frame(PAUSED, 1).next).toBe(Infinity);
  return w;
}

it("멈춘 고양이는 자리가 바뀌면 다음 틱부터 다시 움직이고, 그때부터 1분 뒤에 다시 멈춘다", () => {
  const w = paused();
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, at: { x: 0.2, y: 0.7 } }], PAUSED);
  // 수면은 1초마다 바뀐다
  const after = run(w, PAUSED + STEP, 5);
  expect(after.changes).toBeGreaterThanOrEqual(4);
  expect(after.last.next).not.toBe(Infinity);

  run(w, PAUSED + STEP + 5000, 57);
  const again = run(w, PAUSED + STEP + 62_000, 10);
  expect(again.changes).toBe(0);
  expect(again.last.next).toBe(Infinity);
});

it("멈춘 고양이는 쥐기만 해도 다시 움직인다", () => {
  const w = paused();
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, held: true }], PAUSED);
  const after = run(w, PAUSED + STEP, 5);
  expect(after.changes).toBeGreaterThanOrEqual(4);
  expect(after.last.next).not.toBe(Infinity);
});

it("자리도 쥠도 그대로인 방 목록이 다시 와도 멈춘 고양이는 깨지 않는다", () => {
  const w = paused();
  w.setRooms(rooms("r1"), PAUSED);
  const after = run(w, PAUSED + STEP, 5);
  expect(after.changes).toBe(0);
  expect(after.last.next).toBe(Infinity);
});
