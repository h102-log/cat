// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A4 세션 모습에서 상황을 고를 때 D1의 모든 쌍에서 순위가 높은 쪽이 나온다.
//    `zoomies`·`annoyed`·`error_loop` 값만 보고 `noise` 숫자로 다시 판정하지 않는다
// D1 겹침 우선순위는 권한 지연 > 권한 대기 > Error 루프 > 옆방 소음 짜증 > 우다다 > 옆방 구경 > Thinking > 조용한 작업 > Idle이고,
//    세션 없는 방은 수면이다
import { expect, it } from "vitest";
import { baseSituation, ownSituation, type SessionView, type Situation } from "../src/situation";
import { session } from "./fixtures";

// D1의 순서. 조건마다 그 상황을 만드는 세션 값(set)이나 이웃 방의 상황(neighbors)을 적는다
const RANKED: { want: Situation; set?: Partial<SessionView>; neighbors?: Situation[] }[] = [
  { want: "A7", set: { phase: "permission_late" } },
  { want: "A6", set: { phase: "permission_wait" } },
  { want: "A9", set: { error_loop: true } },
  { want: "B1", set: { annoyed: true } },
  { want: "A5", set: { zoomies: true } },
  { want: "B2", neighbors: ["A7"] },
  { want: "A3", set: { phase: "thinking" } },
  { want: "A4", set: { phase: "working" } },
  { want: "A2", set: { phase: "idle" } },
];

it("함께 성립하는 모든 쌍에서 순위가 높은 상황을 고른다", () => {
  let pairs = 0;
  RANKED.forEach((high, i) => {
    for (const low of RANKED.slice(i + 1)) {
      // phase는 한 번에 하나라 phase끼리는 함께 성립하지 않는다
      if (high.set?.phase && low.set?.phase) continue;
      const view = { ...session("s", "r1", "idle"), ...low.set, ...high.set };
      const neighbors = high.neighbors ?? low.neighbors ?? [];
      expect(baseSituation(ownSituation(view), neighbors), `${high.want} > ${low.want}`).toBe(high.want);
      pairs++;
    }
  });
  expect(pairs).toBe(26);
});

it("조건이 하나뿐이면 그 상황을 고른다", () => {
  for (const { want, set, neighbors } of RANKED) {
    const view = { ...session("s", "r1", "idle"), ...set };
    expect(baseSituation(ownSituation(view), neighbors ?? [])).toBe(want);
  }
});

it("옆방이 Error 루프이면 B3이고, 컵 낙하와 겹치면 B2다", () => {
  expect(baseSituation("A2", ["A9"])).toBe("B3");
  expect(baseSituation("A2", ["A9", "A7"])).toBe("B2");
});

it("세션 없는 방은 수면이고 옆방을 구경하지 않는다", () => {
  expect(ownSituation(undefined)).toBe("A1");
  expect(baseSituation("A1", ["A7", "A9"])).toBe("A1");
});

it("noise·heard 숫자로 다시 판정하지 않는다", () => {
  const loud = { ...session("s", "r1", "working"), noise: 100, heard: 100 };
  expect(ownSituation(loud)).toBe("A4");
  const quiet = { ...session("s", "r1", "working", { zoomies: true }), noise: 0, heard: 0 };
  expect(ownSituation(quiet)).toBe("A5");
  const calm = { ...session("s", "r1", "idle", { annoyed: true }), noise: 0, heard: 0 };
  expect(ownSituation(calm)).toBe("B1");
});
