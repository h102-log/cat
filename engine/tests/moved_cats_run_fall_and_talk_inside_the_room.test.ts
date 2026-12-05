// 스펙: specs/2026-12-05-cat-drag.md
// A2 옮긴 자리에서도 우다다는 방 벽 안에서 돌고 상자는 방 위 끝에서 그 자리로 떨어지며, `held`인 고양이는 제자리에서 뛴다
// D7 쥔 고양이는 우다다 중에도 제자리에서 뛴다
//    → specs/2026-12-05-cat-gravity.md D11로 바뀌었다: "쥔 고양이는 우다다 중에도 제자리에서 뛴다"는 쥠 동작으로 바뀐다.
//      쥔 고양이는 달리지 않고 제자리에서 `held_dangle`을 그린다 (마지막 테스트)
import { expect, it } from "vitest";
import { HOME_AT, homeOf, type At } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 입주 연출(C1)이 끝나 우다다가 시작되는 시각
const START = oneShotMs("C1", FRAME_MS);
const SCALE = 2;
const SIZE = atlas.cell * SCALE;
const RECT = RECTS.r2;

const PLACES: [string, At][] = [
  ["왼쪽 아래 구석", { x: 0, y: 1 }],
  ["오른쪽 위 구석", { x: 1, y: 0 }],
  ["방 안쪽", { x: 0.3, y: 0.4 }],
];

for (const [name, at] of PLACES) {
  it(`${name}에 둔 우다다 고양이는 그 높이에서 방 안에서만 달리고 양쪽 벽에서 돌아선다`, () => {
    const w = world();
    w.setRooms([{ runtime_id: "r2", rect: RECT, at }], 0);
    w.apply(session("s", "r2", "working", { zoomies: true }));
    const home = homeOf(RECT, at, SIZE);
    const turns = new Set<string>();
    let before: boolean | undefined;
    for (let t = START; t < START + 60_000; t += STEP) {
      const cat = w.frame(t, SCALE).sprites.find((s) => s.kind === "cat")!;
      expect(cat.name).toBe("zoomies_run");
      expect(cat.x).toBeGreaterThanOrEqual(RECT.x);
      expect(cat.x).toBeLessThanOrEqual(RECT.x + RECT.w - SIZE);
      expect(cat.y).toBe(home.y);
      // zoomies_run은 머리가 왼쪽이다. 뒤집히면 왼쪽 벽에서 돌아선 것이다
      if (before !== undefined && before !== cat.flip) turns.add(cat.flip ? "left wall" : "right wall");
      before = cat.flip;
    }
    expect(turns.size).toBe(2);
  });
}

it("상자는 방 위 끝에서 옮긴 자리까지 아래로만 떨어지고, 열린 상자와 고양이는 그 자리에 있다", () => {
  const at = { x: 0.8, y: 0.6 };
  const w = world();
  w.setRooms([{ runtime_id: "r2", rect: RECT, at }], 0);
  const home = homeOf(RECT, at, SIZE);
  const [boxX, floorY] = atlas.anchors.box_peek.box_closed[0];
  const ys: number[] = [];
  for (let t = 0; t < TUNING.boxFallMs; t += STEP) {
    const sprites = w.frame(t, SCALE).sprites;
    expect(sprites).toHaveLength(1);
    expect(sprites[0]).toMatchObject({ name: "box_closed", x: home.x + boxX * SCALE });
    ys.push(sprites[0].y);
  }
  // 방 위 끝에서 도트 하나 안쪽까지
  expect(ys[0]).toBeGreaterThanOrEqual(RECT.y);
  expect(ys[0]).toBeLessThan(RECT.y + SCALE);
  for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThan(ys[i - 1]);
  expect(ys[ys.length - 1]).toBeLessThanOrEqual(home.y + floorY * SCALE);
  const opened = w.frame(TUNING.boxFallMs, SCALE).sprites.find((s) => s.kind === "cat")!;
  expect(opened).toMatchObject({ name: "box_peek", x: home.x, y: home.y });
});

it("쥔 고양이는 우다다 중에도 달리지 않고 제자리에서 쥠 동작을 그린다", () => {
  const w = world();
  w.setRooms([{ runtime_id: "r2", rect: RECT, held: true }], 0);
  w.apply(session("s", "r2", "working", { zoomies: true }));
  const home = homeOf(RECT, HOME_AT, SIZE);
  const frames = new Set<number>();
  for (let t = START; t < START + 5000; t += STEP) {
    const sprites = w.frame(t, SCALE).sprites;
    // 먼지 구름도 그리지 않는다
    expect(sprites).toHaveLength(1);
    expect(sprites[0]).toMatchObject({ name: "held_dangle", x: home.x, y: home.y });
    frames.add(sprites[0].frame);
  }
  // 멈춘 것이 아니라 버둥거리는 동작은 이어진다
  expect(frames.size).toBeGreaterThan(1);
});
