// [의도] 동작별 프레임당 재생 시간(ms)을 한 곳에 둔다. 플레이그라운드에서 보고 정한 값으로 고친다
// [이유] 125ms는 03 문서 4.14의 "6–12fps" 안에서 고른 8fps이고, 확정값이 아니라 조정할 시작값이다
//        (specs/2026-12-03-canvas-engine-playground.md D6)
export const FRAME_MS: Record<string, number> = {
  idle_loaf: 125,
  loaf_blink: 125,
  loaf_gaze: 125,
  chatter_alert: 125,
  annoyed_hiss: 125,
  paw_push: 125,
  sleep_curl: 125,
  zoomies_run: 125,
  startle_jump: 125,
  knead_sit: 125,
  sit_look: 125,
  box_peek: 125,
};
