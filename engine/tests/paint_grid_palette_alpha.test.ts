// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A3 격자를 팔레트로 칠하면 `.`은 알파 0, 나머지는 그 팔레트 색에 알파 255다
import { expect, it } from "vitest";
import { paintGrid, paintProps, paintSheet, propRect, type Bitmap } from "../src/paint";
import { atlas } from "./fixtures";

function pixel(b: Bitmap, x: number, y: number): number[] {
  return [...b.data.slice((y * b.width + x) * 4, (y * b.width + x) * 4 + 4)];
}

function rgba(hex: string): number[] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255];
}

it("빈 도트는 투명하고 글자 도트는 팔레트 색으로 불투명하다", () => {
  const b = paintGrid([".#", "h."], { "#": "#0C0814", h: "#F9A14B" });
  expect([b.width, b.height]).toEqual([2, 2]);
  expect([...b.data]).toEqual([0, 0, 0, 0, 12, 8, 20, 255, 249, 161, 75, 255, 0, 0, 0, 0]);
});

it("아틀라스의 모든 프레임을 네 팔레트로 칠해도 같다", () => {
  for (const palette of Object.values(atlas.palettes)) {
    for (const frames of Object.values(atlas.grids)) {
      for (const grid of frames) {
        const b = paintGrid(grid, palette);
        grid.forEach((row, y) => {
          for (let x = 0; x < row.length; x++) {
            expect(pixel(b, x, y)).toEqual(row[x] === "." ? [0, 0, 0, 0] : rgba(palette[row[x]]));
          }
        });
      }
    }
  }
});

it("품종 시트는 atlas.png와 같은 배치다 (동작마다 한 줄, 칸 48×48)", () => {
  const sheet = paintSheet(atlas, "black");
  expect([sheet.width, sheet.height]).toEqual([288, 576]);
  for (const [name, action] of Object.entries(atlas.actions)) {
    atlas.grids[name].forEach((grid, f) => {
      const cell = paintGrid(grid, atlas.palettes.black);
      for (let y = 0; y < atlas.cell; y++) {
        for (let x = 0; x < atlas.cell; x++) {
          expect(pixel(sheet, f * atlas.cell + x, action.row * atlas.cell + y)).toEqual(pixel(cell, x, y));
        }
      }
    });
  }
});

it("소품 띠에서 소품마다 겹치지 않는 제 크기의 사각형을 돌려주고, 그 자리에 그 소품이 칠해져 있다", () => {
  const strip = paintProps(atlas);
  let right = 0;
  for (const [name, grid] of Object.entries(atlas.props)) {
    const r = propRect(atlas, name);
    expect(r).toEqual({ sx: right, sy: 0, w: grid[0].length, h: grid.length });
    right += r.w;
    const alone = paintGrid(grid, atlas.palettes.ginger_white);
    for (let y = 0; y < r.h; y++) {
      for (let x = 0; x < r.w; x++) expect(pixel(strip, r.sx + x, y)).toEqual(pixel(alone, x, y));
    }
  }
  expect(strip.width).toBe(right);
});
