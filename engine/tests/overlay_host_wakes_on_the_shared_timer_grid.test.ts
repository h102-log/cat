// 스펙: specs/2026-12-04-overlay-idle-cpu.md
// D3 동작이 바뀌지 않는 개선부터 한다. 8fps 공유 타이머와 동작별 재생 시간은 바꾸지 않는다
//    → 오버레이 호스트는 틱을 건너뛰어도 매 틱 뜨던 때와 같은 격자(타이머를 시작한 시각 + 125ms의 배수)에서만 표본을 뜬다
import { expect, it } from "vitest";
import { gridTick } from "../overlay/route";
import { SHARED_FPS } from "../src/timing";

const STEP = 1000 / SHARED_FPS;

it("깨어날 시각은 그 시각 이후의 첫 격자 틱이다", () => {
  const origin = 1000.5;
  expect(gridTick(origin, origin, STEP)).toBe(origin);
  expect(gridTick(origin, origin + 1, STEP)).toBe(origin + STEP);
  expect(gridTick(origin, origin + STEP, STEP)).toBe(origin + STEP);
  expect(gridTick(origin, origin + 7 * STEP + 0.01, STEP)).toBe(origin + 8 * STEP);
});

it("격자보다 이른 시각을 주면 첫 틱(시작 시각)이다", () => {
  expect(gridTick(500, 0, STEP)).toBe(500);
  expect(gridTick(500, -Infinity, STEP)).toBe(500);
});
