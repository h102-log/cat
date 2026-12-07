// 글자 캣타워 테스트가 함께 쓰는 가짜 글자 줄과 호스트 흉내 (specs/2026-12-07-text-cat-tower.md).
import type { Ledge } from "../src/perch";
import type { Rect } from "../src/rooms";
import { SHARED_FPS } from "../src/timing";
import type { Frame, Sprite, World } from "../src/world";
import { atlas, RECTS } from "./fixtures";

export const STEP = 1000 / SHARED_FPS;
// 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면)
export const SCREEN = 1000 / 144;

/** 배율 1에서 방 r1(400×240)의 제자리 칸의 왼쪽 위 (아랫변 가운데). */
export const HOME = { x: Math.floor((RECTS.r1.w - atlas.cell) / 2), y: RECTS.r1.h - atlas.cell };
/** 제자리에 선 고양이의 발 높이. 방 위쪽 끝에서 잰 픽셀이다 (배율 1). */
export const FEET = HOME.y + atlas.floor;

// 아래 줄들의 윗변은 바닥에서 55·115·175도트이고, 서로 한 번에 건너뛸 수 있는 계단이다
/** 방의 왼쪽 위에서 잰 픽셀 사각형의 글자 줄 세 개. 아래부터 차례로 어긋나 쌓인 계단이다. */
export const STAIRS: Ledge[] = [
  { x: 120, y: 180, w: 200, h: 16 },
  { x: 200, y: 120, w: 150, h: 16 },
  { x: 60, y: 60, w: 150, h: 16 },
];
/** STAIRS의 줄 윗변 높이(바닥에서 위로 잰 도트, 배율 1). */
export const LIFTS = STAIRS.map((ledge) => FEET - ledge.y);

/** 방 사각형과 무관하게 같은 줄을 내는 글자 줄 함수. */
export const fixed = (ledges: Ledge[]) => (_rect: Rect) => ledges;

/** 그릴 목록의 고양이 그림(새끼가 없는 방 하나짜리 창에서는 한 마리다). 상자가 떨어지는 동안에는 없다. */
export const body = (frame: Frame): Sprite | undefined => frame.sprites.find((sprite) => sprite.kind === "cat");

/** 고양이 그림이 바닥(제자리의 높이)에서 위로 떠 있는 도트 수 (배율 scale). */
export const liftOf = (sprite: Sprite, homeY = HOME.y, scale = 1) => (homeY - sprite.y) / scale;

/** smooth인 동안은 144Hz, 아니면 8fps 격자로 from부터 until 전까지 표본을 뜬다. 호스트가 뜨는 가장 촘촘한 표본이다. */
export function host(w: World, from: number, until: number, scale: number, each: (frame: Frame, t: number) => void): number {
  let t = from;
  while (t < until) {
    const frame = w.frame(t, scale);
    each(frame, t);
    const tick = (Math.floor(t / STEP) + 1) * STEP;
    t = frame.smooth ? Math.min(t + SCREEN, tick) : tick;
  }
  return t;
}

/** 시드가 같으면 같은 수열을 내는 난수(mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** 호스트처럼 표본을 뜨다가 found가 참이 되는 첫 표본에서 멈추고 그 시각과 표본을 낸다. limit까지 없으면 던진다. */
export function until(w: World, from: number, limit: number, scale: number, found: (frame: Frame, t: number) => boolean): { t: number; frame: Frame } {
  let t = from;
  while (t < limit) {
    const frame = w.frame(t, scale);
    if (found(frame, t)) return { t, frame };
    const tick = (Math.floor(t / STEP) + 1) * STEP;
    t = frame.smooth ? Math.min(t + SCREEN, tick) : tick;
  }
  throw new Error(`${from}–${limit}ms 사이에 찾는 표본이 없다`);
}
