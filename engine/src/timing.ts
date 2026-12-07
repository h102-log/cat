// [의도] 동작별 프레임당 재생 시간(ms)을 한 곳에 둔다
// [이유] 125ms는 03 문서 4.14의 "6–12fps" 안에서 고른 8fps이고(specs/2026-12-03-canvas-engine-playground.md D6),
//        idle_loaf 500ms와 sleep_curl 1000ms는 같은 절의 "대기·수면 상태의 고양이는 1–2fps"에서 고른 2fps와 1fps다.
//        사용자가 플레이그라운드에서 보고 이 값으로 확정했다 (specs/2026-12-04-stage1-3-leftovers.md A11).
//        대기와 수면을 배수로 맞춰 두어야 프레임이 같은 순간에 넘어가 다시 그리는 횟수가 늘지 않는다
//        (specs/2026-12-03-canvas-engine-situations-rooms.md D8, tests/frame_budget_shared_timer.test.ts)
export const FRAME_MS: Record<string, number> = {
  idle_loaf: 500,
  loaf_blink: 125,
  loaf_gaze: 125,
  chatter_alert: 125,
  annoyed_hiss: 125,
  paw_push: 125,
  sleep_curl: 1000,
  zoomies_run: 125,
  startle_jump: 125,
  knead_sit: 125,
  sit_look: 125,
  box_peek: 125,
  // 쥠·낙하·착지의 세 값은 시작값이고 사용자가 보고 정하지 않았다 (specs/2026-12-05-cat-gravity.md D12)
  held_dangle: 125,
  fall_flail: 125,
  land_squash: 125,
  // 유휴 동작의 세 값도 시작값이다 (specs/2026-12-05-idle-acts.md D7). 느리게 넘겨야 다시 그리는 횟수가 적다
  walk_amble: 250,
  groom_paw: 250,
  stretch_bow: 250,
  // 커서 근접의 앞발도 시작값이다 (specs/2026-12-06-cursor-proximity.md D5)
  paw_swat: 125,
  // 커서 따라오기의 덮치기·드러눕기도 시작값이다 (specs/2026-12-06-cursor-follow.md D6). 드러누운 고양이는 꼬리만 툭 치므로 느리게 넘긴다
  pounce: 125,
  flop_side: 500,
  // 같이 일하는 리듬의 네 그림도 시작값이다 (specs/2026-12-06-work-rhythm.md D7). 오래 이어지는 졸기는 느리게 넘긴다
  perk_up: 125,
  sit_tail_up: 125,
  loaf_doze: 500,
  yawn: 250,
  // 작업 변주의 다섯 그림도 시작값이다 (specs/2026-12-06-work-variety.md D5의 킁킁·위 보기 250ms, 벽 두들기기·새끼 걸음 125ms).
  // 새끼 앉기는 한 프레임이라 넘길 그림이 없다. 1000은 스펙에 없는 값으로, 수면처럼 격자의 배수로 둔 자리값이다
  sniff_floor: 250,
  look_up: 250,
  wall_bang: 125,
  kitten_walk: 125,
  kitten_sit: 1000,
  // 이웃 고양이끼리의 두 그림도 시작값이다 (specs/2026-12-06-neighbor-cats.md D5의 250ms). 짝 동작 2초 동안 넘길 그림이 적어 다시 그리기가 적다
  nose_boop: 250,
  paw_tap: 250,
  // 달리다 부딪힌 고양이의 헤롱헤롱도 시작값이다 (specs/2026-12-07-add-remove-objects-collision.md D9). 네 프레임이 충돌 동작 1초에 한 바퀴다
  dizzy_sway: 250,
};

/** 모든 고양이를 한 번에 표본하는 빈도. 03 문서 4.14의 "6–12fps 공유 타이머" 안에서 골라 사용자가 확정한 값이고, 타이머는 호스트가 돌린다. */
export const SHARED_FPS = 8;
