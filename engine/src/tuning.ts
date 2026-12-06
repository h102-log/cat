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
  /** 유휴 동작의 깜빡임에서 차례로 보이는 loaf_blink 프레임 (0 반쯤 감음, 1 감음). E1은 sit_tail_up으로 바뀌었다(tailUpFrames) */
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
  // 커서 근접(05의 5.2.1)과 마우스 올려 두기 ♥(5.2.2). 구역은 오버레이가 정하고(방 전체, specs/2026-12-06-cursor-follow.md D1)
  // 아래 값은 모두 시작값이며 사용자가 보고 정하지 않았다 (specs/2026-12-06-cursor-proximity.md D4·D10)
  /** 구역에 든 커서를 알아채기까지의 시간(ms). 이보다 빨리 지나간 커서에는 그림이 그대로다 */
  nearNoticeMs: 300,
  /** 칸 밖의 커서를 바라본 뒤 다가가기 시작할 때까지의 시간(ms) */
  nearApproachMs: 600,
  /** 다가가는 걸음 하나의 도트 수와 시간(ms). 어슬렁(250ms)보다 빠르다 */
  nearStepDots: 4,
  nearStepMs: 125,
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
  // 커서 따라오기. 아래 값은 모두 시작값이며 사용자가 보고 정하지 않았다 (specs/2026-12-06-cursor-follow.md D1–D3·D5)
  /**
   * 커서와 지금 그려진 고양이 칸 사이의 거리(칸)가 이 값 안이면 따라 걷는다. 한 칸 안은 앞발, 이보다 멀면 멈춰 앉는다.
   * 이보다 빠른(칸/초) 커서에는 걷지 않고 고개만 돌린다 (D1의 3칸·초당 6칸)
   */
  nearFollowCells: 3,
  nearFastCellsPerSec: 6,
  /**
   * 커서의 빠르기를 잴 때 앞 값과의 사이 시간을 자르는 범위(ms). 아래는 오버레이가 커서를 보내는 간격(50ms)이고, 위는 가만있다
   * 움직인 커서를 한 번의 움직임으로 보는 길이다. 스펙에 없는 값이다
   */
  nearSpeedMs: [50, 100],
  /** 따라 걷다 커서가 3칸 넘게 멀어졌을 때 가던 쪽으로 더 가는 거리의 상한(도트) (D1의 16도트) */
  nearStopDots: 16,
  /** 한 칸 안의 커서를 이만큼(ms) 가만두면 덮친다 (D1의 0.8초) */
  pounceStillMs: 800,
  /**
   * 덮치기에서 차례로 보이는 pounce 프레임(0 웅크림, 1 엉덩이 씰룩, 2 뛰어듦). 한 프레임은 FRAME_MS.pounce다.
   * 2번 프레임 동안 커서 쪽으로 pounceLeapDots 뛰어든다. 순서와 거리는 스펙에 없는 값이다
   */
  pounceFrames: [0, 0, 1, 0, 1, 2, 2],
  pounceLeapDots: 8,
  /** 한 번 반응하는 동안 덮치는 횟수의 상한 (A5의 2번) */
  nearPounces: 2,
  /** 반응을 시작할 때 굴리는 기분의 비중: 따라오기, 바라보기만, 무시 (D2) */
  moodWeights: { follow: 6, look: 2.5, snub: 1.5 },
  /** 마지막으로 논 뒤 이만큼(ms)마다 따라오기 비중에 1을 더하고, 많아야 moodBoostMax까지 더한다 (D2의 5분·3) */
  moodBoostMs: 300_000,
  moodBoostMax: 3,
  /** 무시할 때 커서 반대쪽을 보고 앉아 있는 시간(ms) (D2의 "앉았다 돌아옴". 스펙에 없는 값이다) */
  snubMs: 1500,
  /** 한 반응에서 걷기·앞발·덮치기를 합쳐 이만큼(ms) 넘게 놀면 드러눕고, flopMs 동안 커서에 반응하지 않는다 (D2의 20초·60초) */
  playMaxMs: 20_000,
  flopMs: 60_000,
  /** 드러누운 뒤 꼬리를 툭 치기 시작하는 때(ms). 한 번은 FRAME_MS.flop_side 동안이다. 스펙에 없는 값이다 */
  flopFlickAtMs: [3000, 8000, 15000],
  /** 반응이 끝날 때 제자리에서 이만큼(도트) 넘게 떨어져 있으면 squatChance의 확률로 그 자리에 눌러앉는다 (D3의 4도트·"반") */
  squatMinDots: 4,
  squatChance: 0.5,
  /** 다른 방의 쉬는 고양이가 커서 쪽을 보다가, 커서가 이만큼(ms) 가만있거나 창을 떠나 glanceGoneMs 지나면 정면으로 돌아온다 (D5의 2초·1초) */
  glanceStillMs: 2000,
  glanceGoneMs: 1000,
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
  // 같이 일하는 리듬. 아래 값은 모두 시작값이며 사용자가 보고 정하지 않았다 (specs/2026-12-06-work-rhythm.md D1·D3–D6)
  /** E2(프롬프트 받기)에서 차례로 보이는 perk_up 프레임 (0 웅크려 귀를 젖힘, 1 곧게 앉아 귀를 세움). 길이는 D1의 0.5초다 */
  perkFrames: [0, 0, 1, 1],
  /** E1(턴 완료)에서 차례로 보이는 sit_tail_up 프레임 (0 꼬리 내림, 1 꼬리 세움). 길이는 D3의 1.5초이고, 0번의 길이는 스펙에 없는 값이다 */
  tailUpFrames: [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  /** 끝난 턴의 길이(`turn_ms`)가 이 값(ms) 이상이면 장난감 쥐를 둔다 (D3의 2분) */
  toyTurnMs: 120_000,
  /** 조르기(D5)의 하품에서 차례로 보이는 yawn 프레임 (0 입 반쯤, 1 크게 벌리고 눈 감음). 순서는 스펙에 없는 값이다 */
  yawnFrames: [0, 1, 1, 1, 1, 0],
  /** 자리 비움에서 돌아와 기지개를 켠 뒤 커서 쪽(없으면 정면)을 보는 시간(ms) (D4의 1초) */
  wakeLookMs: 1000,
  /** 생각 중(A3)이 이만큼(ms) 이어지면 서성이고, thinkDozeMs 이어지면 존다 (D6의 10초·40초) */
  thinkPaceMs: 10_000,
  thinkDozeMs: 40_000,
  /** 서성이는 범위(제자리 둘레 도트)와 끝에서 서 있는 시간(ms) (D6의 ±16도트·3초) */
  thinkPaceDots: 16,
  thinkStandMs: 3000,
  /** 생각하며 조는 동안 `...`를 thinkDotsEveryMs마다 thinkDotsMs씩 띄운다 (D6의 5초마다 1초) */
  thinkDotsEveryMs: 5000,
  thinkDotsMs: 1000,
  // 작업 변주. 아래 값은 시작값이며 사용자가 보고 정하지 않았다 (specs/2026-12-06-work-variety.md D4)
  /**
   * 옆방 소음 짜증(B1)이 이만큼(ms) 이어지면 좌우로 맞닿은 시끄러운 옆방 쪽 벽까지 달려가 두들긴다. 빠르기와 걸리는 시간의
   * 상한은 달려 돌아오기와 같다(zoomiesDotsPerSec, dashMaxMs)
   */
  wallBangAfterMs: 1500,
  // 서브에이전트 새끼 고양이. 아래 값은 시작값이며 사용자가 보고 정하지 않았다 (specs/2026-12-06-work-variety.md D3)
  /** 엄마 방에 그리는 새끼의 상한. 서브에이전트가 이보다 많아도 이만큼만 그린다 */
  kittenMax: 3,
  /** 새끼가 다니는 범위: 엄마의 제자리 칸에서 좌우로 이 도트 안(방 벽 안으로 자름) */
  kittenRangeDots: 40,
  /**
   * 새끼가 한 걸음(8fps 격자 한 칸, FRAME_MS.kitten_walk)에 나아가는 도트 수. 어슬렁(walk_amble 250ms에 4도트)과 같은 빠르기다.
   * 스펙에 없는 값이다
   */
  kittenStepDots: 2,
  /** 새끼가 가는 곳에 닿은 뒤 앉아 있는 걸음 수의 범위(격자 칸. 엄마 그림이 125ms마다 바뀌면 1–3초). 스펙에 없는 값이다 */
  kittenSitSteps: [8, 24],
};
