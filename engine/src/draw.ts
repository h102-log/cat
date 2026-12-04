import { frameRect, type AtlasManifest, type SceneAtlas } from "./atlas";
import { propRect } from "./paint";
import type { Sprite } from "./world";

/** 그림의 한 조각을 (dx, dy)에 scale배로 그린다. flip이면 같은 자리에서 좌우만 뒤집는다. */
function blit(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  sx: number,
  sy: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
  scale: number,
  flip: boolean,
): void {
  ctx.imageSmoothingEnabled = false;
  if (!flip) {
    ctx.drawImage(image, sx, sy, w, h, dx, dy, w * scale, h * scale);
    return;
  }
  ctx.save();
  ctx.translate(dx + w * scale, dy);
  ctx.scale(-1, 1);
  ctx.drawImage(image, sx, sy, w, h, 0, 0, w * scale, h * scale);
  ctx.restore();
}

/**
 * 동작의 frame번 칸을 (dx, dy)에 그린다.
 * dx, dy, scale은 캔버스 픽셀(호스트가 장치 픽셀에 맞춘 것) 기준 정수다. 도트 하나가 scale×scale 픽셀이 된다.
 */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  atlas: AtlasManifest,
  action: string,
  frame: number,
  dx: number,
  dy: number,
  scale: number,
): void {
  const { sx, sy, size } = frameRect(atlas, action, frame);
  blit(ctx, image, sx, sy, size, size, dx, dy, scale, false);
}

/** World가 낸 그릴 목록에 쓰는 그림. cats는 품종별 시트(`atlas.png`와 같은 배치), props는 `paintProps`의 소품 띠다. */
export interface SheetImages {
  cats: Record<string, CanvasImageSource>;
  props: CanvasImageSource;
}

/** World.frame()의 sprites를 순서대로 그린다. scale은 frame()에 넘긴 것과 같아야 한다. 제 배율이 있는 것은 그 배율로 그린다. */
export function drawSprites(
  ctx: CanvasRenderingContext2D,
  images: SheetImages,
  atlas: SceneAtlas,
  sprites: Sprite[],
  scale: number,
): void {
  for (const sprite of sprites) {
    const dot = sprite.scale ?? scale;
    if (sprite.kind === "cat") {
      const { sx, sy, size } = frameRect(atlas, sprite.name, sprite.frame);
      blit(ctx, images.cats[sprite.palette], sx, sy, size, size, sprite.x, sprite.y, dot, sprite.flip);
    } else {
      const { sx, sy, w, h } = propRect(atlas, sprite.name);
      blit(ctx, images.props, sx, sy, w, h, sprite.x, sprite.y, dot, sprite.flip);
    }
  }
}
