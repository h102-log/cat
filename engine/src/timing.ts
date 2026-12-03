// [의도] 동작별 프레임당 재생 시간(ms)을 한 곳에 둔다. 플레이그라운드에서 보고 정한 값으로 고친다
// [이유] 125ms는 03 문서 4.14의 "6–12fps" 안에서 고른 8fps이고, 확정값이 아니라 조정할 시작값이다
//        (specs/2026-12-03-canvas-engine-playground.md D6).
//        idle_loaf 500ms와 sleep_curl 1000ms는 같은 절의 "대기·수면 상태의 고양이는 1–2fps"에서 고른 2fps와 1fps이고
//        역시 시작값이다. 둘을 배수로 맞춰 두어야 프레임이 같은 순간에 넘어가 다시 그리는 횟수가 늘지 않는다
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
};

/** 모든 고양이를 한 번에 표본하는 빈도. 03 문서 4.14의 "6–12fps 공유 타이머" 안에서 고른 시작값이고, 타이머는 호스트가 돌린다. */
export const SHARED_FPS = 8;
