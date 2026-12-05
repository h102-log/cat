// [의도] 문서에 값이 없는 연출 수치를 한 곳에 모은다
// [이유] 01·03·04 문서와 sprites/actions/README.md는 아래 값을 정하지 않았다. 사용자가 플레이그라운드에서 보고
//        이 값으로 확정했다 (specs/2026-12-04-stage1-3-leftovers.md A11).
//        테스트는 값이 아니라 구조(방 안에 머묾, 상자가 닿은 뒤에 고양이가 나옴 등)만 본다
//        (specs/2026-12-03-canvas-engine-situations-rooms.md)
export const TUNING = {
  /** 이웃으로 보는 방 사이 간격의 상한(px). 150% 모니터에서 잰 간격은 6px이다 (experiments/01-uia-tree-dump/README.md) */
  neighborGapPx: 8,
  /** 우다다의 달리기 속도(도트/초) */
  zoomiesDotsPerSec: 96,
  /** startle_jump 프레임별로 바닥에서 띄우는 도트 수 */
  jumpDots: [0, 4, 4, 0],
  /** 닫힌 상자가 방 위쪽 끝에서 바닥까지 떨어지는 시간(ms) */
  boxFallMs: 500,
  /** 상자가 열린 뒤 귀만 보이는 시간(ms) */
  boxPeekLowMs: 500,
  /** 머리를 내민 채 머무는 시간(ms) */
  boxPeekMs: 1000,
  /** C2에서 오른쪽 → 정면 → 왼쪽 → 정면을 되풀이하는 횟수 */
  lookAroundCycles: 2,
  /** E1에서 차례로 보이는 loaf_blink 프레임 (0 반쯤 감음, 1 감음) */
  blinkFrames: [0, 1, 1, 0],
  /** 단발 오류(A8)의 `!`를 띄워 두는 시간(ms). sprites/actions/README.md 3장 A8의 "약 1초"다 */
  bangMs: 1000,
  /**
   * 대기·수면이 그대로 이어지면 멈추기까지의 시간(ms). 유휴 CPU를 1% 아래로 줄이려고 사용자가 제안값을 그대로 받았다
   * (specs/2026-12-04-overlay-idle-cpu.md D5)
   */
  restPauseMs: 60_000,
  /**
   * 놓인 고양이가 떨어지는 가속도(도트/초²). 아래 두 값은 시작값이고 사용자가 보고 정하지 않았다
   * (specs/2026-12-05-cat-gravity.md D10·D12)
   */
  fallDotsPerSec2: 1500,
  /** D5에서 차례로 보이는 land_squash 프레임 (0 몸을 낮춤, 1 반쯤 일어섬) */
  landFrames: [0, 1],
};
