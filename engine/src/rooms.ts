/** 방(분할 창)의 사각형. 호스트가 넘기는 캔버스 픽셀 기준이다. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 두 방이 벽을 맞대고 있는지. 한 축에서는 변이 겹치고 다른 축에서는 gap 이하로 떨어져 있어야 한다. */
export function touching(a: Rect, b: Rect, gap: number): boolean {
  // 음수면 그 축에서 겹친다
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
  return (dy < 0 && dx >= 0 && dx <= gap) || (dx < 0 && dy >= 0 && dy <= gap);
}
