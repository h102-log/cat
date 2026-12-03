// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// 완료 조건이 전제하는 그리기를 지킨다: A6의 소품, A7·A9의 좌우 뒤집기.
// 고양이는 품종 시트의 칸을, 소품은 소품 띠의 제 사각형을 그리고, 뒤집힌 것은 그 자리에서 좌우만 뒤집는다
import { expect, it, vi } from "vitest";
import { drawSprites } from "../src/draw";
import { propRect } from "../src/paint";
import type { Sprite } from "../src/world";
import { atlas } from "./fixtures";

function context() {
  const calls: string[] = [];
  const note = (name: string) => vi.fn((...args: unknown[]) => void calls.push(`${name}(${args.filter((a) => typeof a === "number").join(",")})`));
  const ctx = {
    imageSmoothingEnabled: true,
    drawImage: note("drawImage"),
    save: note("save"),
    restore: note("restore"),
    translate: note("translate"),
    scale: note("scale"),
  };
  return { ctx, calls };
}

const black = {} as CanvasImageSource;
const props = {} as CanvasImageSource;
const images = { cats: { black }, props };

it("고양이는 품종 시트의 칸을, 소품은 소품 띠의 제 사각형을 배율만큼 키워 그린다", () => {
  const { ctx, calls } = context();
  const sprites: Sprite[] = [
    { kind: "cat", name: "paw_push", frame: 2, palette: "black", x: 10, y: 20, flip: false },
    { kind: "prop", name: "cup", frame: 0, palette: "", x: 16, y: 122, flip: false },
  ];
  drawSprites(ctx as unknown as CanvasRenderingContext2D, images, atlas, sprites, 3);

  expect(ctx.imageSmoothingEnabled).toBe(false);
  const cup = propRect(atlas, "cup");
  expect(ctx.drawImage).toHaveBeenNthCalledWith(1, black, 96, 240, 48, 48, 10, 20, 144, 144);
  expect(ctx.drawImage).toHaveBeenNthCalledWith(2, props, cup.sx, cup.sy, cup.w, cup.h, 16, 122, cup.w * 3, cup.h * 3);
  expect(calls.filter((c) => !c.startsWith("drawImage"))).toEqual([]);
});

it("뒤집힌 것은 그릴 자리의 오른쪽 끝에서 좌우를 뒤집어 같은 자리에 그린다", () => {
  const { ctx, calls } = context();
  drawSprites(ctx as unknown as CanvasRenderingContext2D, images, atlas, [{ kind: "cat", name: "sit_look", frame: 1, palette: "black", x: 10, y: 20, flip: true }], 2);
  expect(calls).toEqual(["save()", "translate(106,20)", "scale(-1,1)", "drawImage(48,480,48,48,0,0,96,96)", "restore()"]);
});
