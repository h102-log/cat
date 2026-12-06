/** 방(분할 창)의 사각형. 호스트가 넘기는 캔버스 픽셀 기준이다. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 방 안에서 고양이 칸이 놓이는 곳. 방의 여유(방 − 칸)에 대한 가로·세로 비율(0–1)이다. */
export interface At {
  x: number;
  y: number;
}

/** 처음 기본 자리: 방 아랫변 가운데. */
export const HOME_AT: At = { x: 0.5, y: 1 };

// [의도] 고양이 칸의 제자리를 한 식으로 낸다. 방 안으로 가두지 않는다
// [이유] 오버레이(`overlay/src/place.rs`)가 같은 식으로 마우스가 잡을 칸을 계산하므로 두 곳이 같은 픽셀을 내야 한다
//        (specs/2026-12-05-cat-drag.md D4·D5, 사례 표는 tests/home-cases.json). 칸보다 좁은 방에서는 여유가 음수라
//        칸이 방 밖으로 고르게 넘치는데, 자리를 옮길 수 있기 전의 그림과 같게 두려고 그대로 둔다
/** 방 rect 안에서 한 변이 size px인 고양이 칸의 왼쪽 위. */
export function homeOf(rect: Rect, at: At, size: number): { x: number; y: number } {
  return { x: rect.x + Math.floor((rect.w - size) * at.x), y: rect.y + Math.floor((rect.h - size) * at.y) };
}

/** 두 방이 벽을 맞대고 있는지. 한 축에서는 변이 겹치고 다른 축에서는 gap 이하로 떨어져 있어야 한다. */
export function touching(a: Rect, b: Rect, gap: number): boolean {
  // 음수면 그 축에서 겹친다
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
  return (dy < 0 && dx >= 0 && dx <= gap) || (dx < 0 && dy >= 0 && dy <= gap);
}

// [의도] 맞닿은 방이 a의 어느 쪽 벽에 붙었는지 낸다. 위아래로 맞닿았거나 맞닿지 않았으면 0이다
// [이유] 짜증 난 고양이는 좌우로 맞닿은 옆방 쪽 벽으로만 달려가 두들긴다. 위아래 이웃만 시끄러우면 제자리에서 하악질한다
//        (specs/2026-12-06-work-variety.md D4). touching()은 쪽을 내지 않는다
/** 방 b가 방 a의 왼쪽 벽에 맞닿았으면 -1, 오른쪽 벽이면 1, 위아래로 맞닿았거나 맞닿지 않았으면 0. */
export function wallSide(a: Rect, b: Rect, gap: number): -1 | 0 | 1 {
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
  if (!(dy < 0 && dx >= 0 && dx <= gap)) return 0;
  return b.x < a.x ? -1 : 1;
}
