// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A9 우다다 고양이는 방 안에서만 움직이고 벽에서 방향과 뒤집기가 바뀐다
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const START = oneShotMs("C1", FRAME_MS);

for (const scale of [1, 3]) {
  it(`배율 ${scale}: 방 안에서만 달리고 벽에서 돌아선다`, () => {
    const w = world();
    w.setRooms(rooms("r2"), 0);
    w.apply(session("s", "r2", "working", { zoomies: true }));

    const rect = RECTS.r2;
    const leftWall = rect.x;
    const rightWall = rect.x + rect.w - atlas.cell * scale;
    // 표본 사이에 갈 수 있는 가장 먼 거리(픽셀). 방 너비가 도트로 나누어떨어지지 않아 남는 1도트를 더한다
    const reach = (Math.ceil((TUNING.zoomiesDotsPerSec * STEP) / 1000) + 1) * scale;

    const turns: string[] = [];
    let before: { x: number; flip: boolean } | undefined;
    for (let t = START; t < START + 60_000; t += STEP) {
      const frame = w.frame(t, scale);
      expect(frame.rooms[0].situation).toBe("A5");
      const cat = frame.sprites.find((s) => s.kind === "cat")!;
      expect(cat.name).toBe("zoomies_run");
      expect(cat.x).toBeGreaterThanOrEqual(leftWall);
      expect(cat.x).toBeLessThanOrEqual(rightWall);
      if (before && before.flip === cat.flip) {
        // zoomies_run은 머리가 왼쪽이다. 뒤집지 않으면 왼쪽으로, 뒤집으면 오른쪽으로 달린다
        if (cat.flip) expect(cat.x).toBeGreaterThan(before.x);
        else expect(cat.x).toBeLessThan(before.x);
      } else if (before) {
        // 방향은 벽에서만 바뀐다
        const wall = cat.flip ? leftWall : rightWall;
        expect(Math.abs(cat.x - wall)).toBeLessThanOrEqual(reach);
        turns.push(cat.flip ? "left wall" : "right wall");
      }
      before = { x: cat.x, flip: cat.flip };
    }
    expect(turns.length).toBeGreaterThanOrEqual(2);
    expect(new Set(turns).size).toBe(2);
  });
}

for (const scale of [1, 3]) {
  it(`배율 ${scale}: 먼지 구름은 달리는 반대쪽에 놓이고 고양이와 함께 뒤집히며, 벽 밖으로 나갈 자리에서는 그리지 않는다`, () => {
    const w = world();
    w.setRooms(rooms("r2"), 0);
    w.apply(session("s", "r2", "working", { zoomies: true }));
    const rect = RECTS.r2;
    const sides = new Set<string>();
    let samples = 0;
    let hidden = 0;
    for (let t = START; t < START + 60_000; t += STEP) {
      const { sprites } = w.frame(t, scale);
      const cat = sprites.find((s) => s.kind === "cat")!;
      const dust = sprites.find((s) => s.kind === "prop");
      samples++;
      if (!dust) {
        hidden++;
        continue;
      }
      const width = atlas.props[dust.name][0].length * scale;
      expect(dust.name).toMatch(/^dust_[12]$/);
      expect(dust.flip).toBe(cat.flip);
      expect(dust.x).toBeGreaterThanOrEqual(rect.x);
      expect(dust.x + width).toBeLessThanOrEqual(rect.x + rect.w);
      // 왼쪽으로 달리면(뒤집지 않음) 먼지는 고양이 칸의 오른쪽 밖, 오른쪽으로 달리면 왼쪽 밖
      if (cat.flip) expect(dust.x + width).toBeLessThanOrEqual(cat.x + 2 * scale);
      else expect(dust.x).toBeGreaterThanOrEqual(cat.x + (atlas.cell - 2) * scale);
      sides.add(cat.flip ? "left" : "right");
    }
    expect(sides.size).toBe(2);
    // 숨는 것은 벽에서 막 돌아선 짧은 구간뿐이다
    expect(hidden).toBeLessThan(samples / 4);
  });
}

it("고양이 칸보다 좁은 방에서는 제자리에서 달린다", () => {
  const w = world();
  w.setRooms([{ runtime_id: "narrow", rect: { x: 10, y: 0, w: 40, h: 200 } }], 0);
  w.apply(session("s", "narrow", "working", { zoomies: true }));
  const xs = new Set<number>();
  for (let t = START; t < START + 5000; t += STEP) xs.add(w.frame(t, 1).sprites.find((s) => s.kind === "cat")!.x);
  expect(xs.size).toBe(1);
});
