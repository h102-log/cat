// 스펙: specs/2026-12-04-real-breed-assets.md
// A5 `paintSheet(atlas, 품종)`은 덧칠을 덮은 격자를 그 품종 팔레트로 칠한 것과 같고, 덧칠이 없는 품종은 기준 격자 그대로다
// D4 덧칠은 품종 → 동작 → 프레임 → 줄 번호 → 그 줄의 글자다. 달라진 줄만 통째로 싣는다
import { expect, it } from "vitest";
import type { SceneAtlas } from "../src/atlas";
import { paintGrid, paintSheet, type Bitmap } from "../src/paint";
import { atlas } from "./fixtures";

function cell(sheet: Bitmap, size: number, col: number, row: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < size; y++) {
    const from = ((row * size + y) * sheet.width + col * size) * 4;
    out.push(...sheet.data.slice(from, from + size * 4));
  }
  return out;
}

const tiny: SceneAtlas = {
  cell: 2,
  floor: 2,
  actions: { nap: { row: 0, frames: 2 } },
  grids: { nap: [["#h", "h#"], ["hh", "##"]] },
  props: {},
  palettes: { plain: { "#": "#000000", h: "#FF0000" }, spotted: { "#": "#000000", h: "#FFFFFF", o: "#00FF00" } },
  anchors: {},
  patches: { spotted: { nap: { "1": { "1": "o." } } } },
};

it("덧칠의 줄은 기준 격자의 그 줄을 통째로 바꾸고, 덧칠의 빈 도트는 투명으로 남는다", () => {
  const sheet = paintSheet(tiny, "spotted");
  // 0번 프레임에는 덧칠이 없다
  expect(cell(sheet, 2, 0, 0)).toEqual([...paintGrid(["#h", "h#"], tiny.palettes.spotted).data]);
  expect(cell(sheet, 2, 1, 0)).toEqual([...paintGrid(["hh", "o."], tiny.palettes.spotted).data]);
});

it("덧칠이 없는 품종은 기준 격자 그대로 칠한다", () => {
  const sheet = paintSheet(tiny, "plain");
  expect(cell(sheet, 2, 1, 0)).toEqual([...paintGrid(["hh", "##"], tiny.palettes.plain).data]);
  expect(atlas.patches?.ginger_white).toBeUndefined();
});

it("아틀라스의 모든 품종 시트는 덧칠을 덮은 격자를 그 품종 팔레트로 칠한 것이다", () => {
  expect(Object.keys(atlas.patches ?? {}).length).toBeGreaterThan(0);
  for (const breed of Object.keys(atlas.palettes)) {
    const sheet = paintSheet(atlas, breed);
    for (const [name, action] of Object.entries(atlas.actions)) {
      atlas.grids[name].forEach((grid, f) => {
        const lines = atlas.patches?.[breed]?.[name]?.[f] ?? {};
        const rows = grid.map((row, y) => lines[y] ?? row);
        expect(cell(sheet, atlas.cell, f, action.row), `${breed} ${name} ${f}`).toEqual([...paintGrid(rows, atlas.palettes[breed]).data]);
      });
    }
  }
});
