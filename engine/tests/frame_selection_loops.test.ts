// 스펙: specs/2026-12-03-canvas-engine-playground.md
// A5 프레임 n장, 프레임 시간 d인 동작은 경과 시간 t에서 `floor(t/d) mod n`번 프레임을 고른다
import { expect, it } from "vitest";
import { frameAt } from "../src/player";

it("프레임 시간이 지날 때마다 다음 프레임으로 넘어간다", () => {
  expect(frameAt(4, 125, 0)).toBe(0);
  expect(frameAt(4, 125, 124)).toBe(0);
  expect(frameAt(4, 125, 125)).toBe(1);
  expect(frameAt(4, 125, 499)).toBe(3);
});

it("마지막 프레임 다음에는 처음으로 돌아간다", () => {
  expect(frameAt(4, 125, 500)).toBe(0);
  expect(frameAt(4, 125, 625)).toBe(1);
  expect(frameAt(6, 100, 1234)).toBe(0);
  expect(frameAt(2, 300, 950)).toBe(1);
});
