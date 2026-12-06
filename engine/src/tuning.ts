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
  /**
   * 쉬는 고양이가 유휴 동작을 한 번 하고 다음 동작까지 두는 간격의 범위(ms). 창마다 이 사이에서 무작위로 고른다.
   * 사용자가 "평균 1분에 한 번, 유휴 CPU 1% 유지"를 골랐다 (specs/2026-12-05-idle-acts.md D1·D6).
   * 아래 유휴 동작 값들은 모두 시작값이고 사용자가 보고 정하지 않았다 (같은 스펙 D7)
   */
  idleGapMs: [45_000, 75_000],
  /** 유휴 동작을 고르는 비중. 걸을 틈이 없는 방에서는 어슬렁을 뺀다 */
  idleActWeights: { amble: 3, groom: 2, stretch: 2, blink: 1, gaze: 1, look: 1 },
  /** 어슬렁에서 walk_amble 한 프레임마다 나아가는 도트 수 */
  ambleStepDots: 4,
  /** 어슬렁에서 한쪽으로 걷는 걸음 수의 범위. 벽까지 가장 적은 걸음 수만큼도 틈이 없으면 걷지 않는다 */
  ambleStrides: [3, 10],
  /** 그루밍에서 앞발을 핥는 횟수 (groom_paw의 두 프레임이 한 번이다) */
  groomLicks: 6,
  /** 기지개에서 차례로 보이는 stretch_bow 프레임 (0 눈을 뜸, 1 눈을 감음) */
  stretchFrames: [0, 1, 1, 1, 1, 1, 1, 0],
  /** 눈길에서 왼쪽, 오른쪽을 한 번씩 보는 시간(ms) */
  gazeHoldMs: 1000,
  /** 두리번에서 오른쪽 → 정면 → 왼쪽 → 정면의 한 단계 시간(ms). 말풍선 `?`가 뜨는 C2보다 느리다 */
  lookStepMs: 500,
  // 커서 근접(05의 5.2.1)과 마우스 올려 두기 ♥(5.2.2). 구역은 오버레이가 정하고(칸 한 개 폭) 아래 값은 모두 시작값이며
  // 사용자가 보고 정하지 않았다 (specs/2026-12-06-cursor-proximity.md D4·D10)
  /** 구역에 든 커서를 알아채기까지의 시간(ms). 이보다 빨리 지나간 커서에는 그림이 그대로다 */
  nearNoticeMs: 300,
  /** 칸 밖의 커서를 바라본 뒤 다가가기 시작할 때까지의 시간(ms) */
  nearApproachMs: 600,
  /** 다가가는 걸음 하나의 도트 수와 시간(ms). 어슬렁(250ms)보다 빠르다 */
  nearStepDots: 4,
  nearStepMs: 125,
  /** 제자리에서 다가가는 거리의 상한(도트). 칸 반이라 다가간 고양이도 그림의 절반이 잡히는 칸에 걸친다 */
  nearMaxDots: 24,
  /** 쳐든 앞발 끝이 앞쪽 칸 변에서 들어온 도트 수 (sprites/actions/gen_actions.py의 SWAT_HIGH) */
  nearReachDots: 6,
  /** 바라볼 때 정면 그대로 두는 칸 가운데 양쪽의 너비(도트) */
  nearDeadDots: 8,
  /** 앞발을 한 번 휘두를 때 차례로 보이는 paw_swat 프레임 (0 가슴 앞에 듦, 1 얼굴 옆까지 쳐듦) */
  nearSwatFrames: [1, 0, 1, 0],
  /** 한 번 반응하는 동안 앞발을 휘두르는 횟수의 상한 */
  nearSwats: 3,
  /** 다시 휘두르려면 커서가 움직여야 하는 거리(도트)와, 앞 휘두르기의 시작에서 지나야 하는 시간(ms) */
  nearReswipeDots: 8,
  nearReswipeMs: 1500,
  /** 커서가 이만큼(ms) 그대로면 싫증을 내고 제자리로 돌아간다 */
  nearBoredMs: 3000,
  /** 커서가 구역을 나가 이만큼(ms) 지나야 떠난 것으로 본다. 구역 경계에서 깜빡이지 않게 둔다 */
  nearLeaveMs: 500,
  /** 고양이 칸 위에 커서를 가만둔 채 ♥가 뜨기까지의 시간(ms)과 ♥를 띄워 두는 시간(ms) */
  heartHoverMs: 1200,
  heartShowMs: 1500,
  /**
   * 제자리를 떠나 있던 고양이가 달려 돌아오는 데 쓰는 가장 긴 시간(ms). 빠르기는 우다다(zoomiesDotsPerSec)와 같고, 그 빠르기로
   * 이 시간을 넘길 거리면 이 시간에 맞춰 더 빨리 달린다. 사용자가 "달려 돌아온 뒤 새 상태(길어야 0.5초)"를 골랐다
   * (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1·D6)
   */
  dashMaxMs: 500,
  /**
   * 가로로 움직이는 고양이(우다다, 어슬렁, 커서에 다가가기, 달려 돌아오기)가 있는 동안 호스트가 1초에 뜨는 표본 수의 상한.
   * 화면이 갱신될 때마다 뜨면 우다다(초당 96도트)가 초당 약 96번 다시 그려져 웹뷰가 코어 1개의 31–37%를 썼고, 사용자가
   * "초당 30번까지"를 골랐다 (specs/2026-12-06-smooth-walk-leftovers.md D1). 낙하·착지에는 쓰지 않는다
   */
  moveFps: 30,
};
