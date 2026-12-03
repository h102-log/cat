// PR #14 코드 리뷰(2026-12-03)에서 나온 지적 가운데 다음 조각이 바로 걸리는 세 가지를 지킨다.
// - 경과 시간이 음수면 프레임 번호가 음수가 되어 고양이가 그려지지 않았다 → 시작 전에는 첫 프레임을 보인다
// - 아틀라스에 없는 동작이나 범위 밖 프레임 번호를 넘기면 뜻 모를 TypeError가 나거나 빈 칸이 조용히 그려졌다
//   → 무엇이 없는지 알리는 오류를 던진다
// - `atlas.json`에는 있고 `timing.ts`에는 없는 동작은 오류 없이 그려지지 않았다 → 두 곳의 동작 이름이 같다
import { expect, it } from "vitest";
import { frameRect } from "../src/atlas";
import { frameAt } from "../src/player";
import { FRAME_MS } from "../src/timing";
import { atlas } from "./fixtures";

it("경과 시간이 음수면 첫 프레임을 고른다", () => {
  expect(frameAt(4, 125, -1)).toBe(0);
  expect(frameAt(4, 125, -1000)).toBe(0);
});

it("아틀라스에 없는 동작과 범위 밖 프레임은 이름을 담은 오류를 던진다", () => {
  expect(() => frameRect(atlas, "idle", 0)).toThrow(/idle/);
  expect(() => frameRect(atlas, "idle_loaf", 4)).toThrow(/idle_loaf.*4/);
  expect(() => frameRect(atlas, "idle_loaf", -1)).toThrow(/idle_loaf/);
  expect(() => frameRect(atlas, "idle_loaf", NaN)).toThrow(/idle_loaf/);
  expect(frameRect(atlas, "idle_loaf", 3)).toEqual({ sx: 144, sy: 0, size: 48 });
});

it("프레임 시간 표와 아틀라스의 동작 이름이 같다", () => {
  expect(Object.keys(FRAME_MS).sort()).toEqual(Object.keys(atlas.actions).sort());
  for (const ms of Object.values(FRAME_MS)) expect(ms).toBeGreaterThan(0);
});
