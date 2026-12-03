// 스펙: specs/2026-12-03-canvas-engine-playground.md
// A6 배율 n으로 그리면 엔진은 보간을 끄고(`imageSmoothingEnabled = false`) 칸을 받은 좌표에 48n×48n 크기로 그린다
import { expect, it, vi } from "vitest";
import { drawFrame } from "../src/draw";

const atlas = { cell: 48, floor: 43, actions: { paw_push: { row: 5, frames: 4 } } };

it("보간을 끄고 칸을 배율만큼 키워 받은 좌표에 그린다", () => {
  const ctx = { imageSmoothingEnabled: true, drawImage: vi.fn() };
  const image = {} as CanvasImageSource;

  drawFrame(ctx as unknown as CanvasRenderingContext2D, image, atlas, "paw_push", 2, 10, 20, 3);

  expect(ctx.imageSmoothingEnabled).toBe(false);
  expect(ctx.drawImage).toHaveBeenCalledTimes(1);
  expect(ctx.drawImage).toHaveBeenCalledWith(image, 96, 240, 48, 48, 10, 20, 144, 144);
});
