---
paths:
  - 'engine/README.md'
  - 'engine/overlay/route.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/overlay_host_routes_rooms_and_redraws.test.ts'
  - 'engine/tests/overlay_scale_follows_device_pixel_ratio.test.ts'
  - 'overlay/README.md'
  - 'specs/2026-12-04-wt-overlay-skeleton.md'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 오버레이 고양이 배율 줄이기 — 도트 1개 = round(1 × devicePixelRatio)

출처: specs/2026-12-04-overlay-cat-scale.md

그때의 결정
- D1 오버레이의 배율은 도트 1개 = round(1 × devicePixelRatio) 장치 px이다(100%에서 1, 150%에서 2). 잇는 스펙 D9의 배율(round(2 × devicePixelRatio), 가정)을 바꾼다 (변경) — 근거: 사용자가 세 선택지 가운데 고름. 150%에서 몸 74×76px ≈ 글자 2.6줄(줄 높이 약 29px은 Cascadia Mono 12pt에서 계산한 값) · 버린 대안: 배율 1 고정(몸 ≈ 1.3줄, 권장안이었음), 한 줄에 맞는 작은 스프라이트 새로 그리기

아직 남은 것
- R1 (미검증) A2를 실제 창에서 확인하지 않았다 — overlay/README.md:67 사용자가 직접 보기로 했다(테스트 창을 띄우면 같은 WT 프로세스의 작업 세션이 위험해서). 2026-12-04에 새 배율로 release 빌드만 해 두었다. `overlay/target/release/nyang-overlay.exe`를 실행해 크기와 말풍선·소품이 읽히는지 보고, `taskkill /IM nyang-overlay.exe /T /F`로 끝낸다
- R2 (미결) 고양이 자리(방 아랫변 가운데)는 시작값이다 — engine/src/world.ts:152 잇는 스펙 R2에서 배율을 뺀 나머지다. 배율 2에서도 칸(96px)이 Claude Code 입력줄 자리와 겹친다. 사용자가 정한다

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
