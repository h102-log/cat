// 스펙: specs/2026-12-04-overlay-cat-scale.md
// A1 `devicePixelRatio`가 1이면 오버레이 호스트의 배율은 1이고, 1.5이면 2다
import { expect, it } from "vitest";
import { scaleFor } from "../overlay/route";

// 04 문서 10.2 결정 5가 정해지지 않아, 이 PC의 두 모니터(100%, 150%)에서 쓰는 값만 지킨다.
it("배율은 100%에서 1, 150%에서 2다", () => {
  expect(scaleFor(1)).toBe(1);
  expect(scaleFor(1.5)).toBe(2);
});
