---
paths:
  - 'engine/overlay/route.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/overlay_host_routes_rooms_and_redraws.test.ts'
  - 'engine/tests/overlay_scale_follows_device_pixel_ratio.test.ts'
  - 'overlay/README.md'
  - 'overlay/target/release/nyang-overlay.exe'
  - 'specs/2026-12-04-wt-overlay-skeleton.md'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 오버레이 고양이 배율 줄이기 — 도트 1개 = round(1 × devicePixelRatio)

출처: specs/2026-12-04-overlay-cat-scale.md

그때의 결정
- D1 오버레이의 배율은 도트 1개 = round(1 × devicePixelRatio) 장치 px이다(100%에서 1, 150%에서 2). 잇는 스펙 D9의 배율(round(2 × devicePixelRatio), 가정)을 바꾼다 (변경)

아직 남은 것
- R1 (미검증) 사용자가 새 배율의 실제 화면을 보지 않았다 — overlay/README.md:68
- R2 (미결) 고양이 자리(방 아랫변 가운데)는 시작값이다 — engine/src/world.ts:167

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
