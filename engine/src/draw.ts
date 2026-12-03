import { frameRect, type AtlasManifest } from "./atlas";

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
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, sx, sy, size, size, dx, dy, size * scale, size * scale);
}
