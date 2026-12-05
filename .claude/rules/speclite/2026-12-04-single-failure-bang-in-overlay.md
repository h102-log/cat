---
paths:
  - 'engine/overlay/route.ts'
  - 'specs/2026-12-04-stage1-3-leftovers.md'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 실제 오버레이 창에서 단발 오류 `!` 확인

출처: specs/2026-12-04-single-failure-bang-in-overlay.md

그때의 결정
- D1 사용자의 확인 세션 V2를 기다리지 않고, 실제 WT 창에 붙인 release 빌드의 오버레이 창을 `PrintWindow`로 찍어 판정한다 (가정)
- D2 테스트 창은 포터블 WT(저장소 밖, 사용자의 WT와 다른 프로세스)에 띄우고 오버레이는 `NYANG_ONLY_HWND`로 그 창에만 붙인다 (가정)

아직 남은 것
- R1 (미검증) 화면에 합성된 모습은 보지 않았다 — engine/overlay/route.ts:57

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
