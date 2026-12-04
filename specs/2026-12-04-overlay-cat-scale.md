# 오버레이 고양이 배율 줄이기 — 도트 1개 = round(1 × devicePixelRatio)
잇는 스펙: specs/2026-12-04-wt-overlay-skeleton.md (확장)

## 요구
크기를 조금 작게할까? status line에 들어갈정도의 크기면 적당해 보인다.

## 결정
- D1 오버레이의 배율은 도트 1개 = round(1 × devicePixelRatio) 장치 px이다(100%에서 1, 150%에서 2). 잇는 스펙 D9의 배율(round(2 × devicePixelRatio), 가정)을 바꾼다 (변경) — 근거: 사용자가 세 선택지 가운데 고름. 150%에서 몸 74×76px ≈ 글자 2.6줄(줄 높이 약 29px은 Cascadia Mono 12pt에서 계산한 값) · 버린 대안: 배율 1 고정(몸 ≈ 1.3줄, 권장안이었음), 한 줄에 맞는 작은 스프라이트 새로 그리기

## 범위 밖
- 고양이 자리(방 아랫변 가운데)와 입력줄 가림. 잇는 스펙 R2에서 배율을 뺀 나머지로 열어 둔다
- 04 문서 10.2 결정 5(125%·200%의 배율 규칙 확정), 칸 크기, 스프라이트 다시 그리기
- 플레이그라운드의 배율 라디오(1–4), 말풍선·소품만 따로 키우기

## 완료 조건
- [x] A1 `devicePixelRatio`가 1이면 오버레이 호스트의 배율은 1이고, 1.5이면 2다 → engine/tests/overlay_scale_follows_device_pixel_ratio.test.ts::배율은 100%에서 1, 150%에서 2다
- [x] A2 150% 모니터의 테스트 창(2×2)에 release 빌드를 붙이면 고양이는 방 아랫변 가운데 96×96px 칸 안에만 그려진다 → 수동: 2026-12-04 사용자 WT와 프로세스가 다른 포터블 WT 테스트 창(2×2, 창 DPI 144)에 release 빌드를 붙이고, 상자 낙하가 끝난 뒤 오버레이 창을 `PrintWindow`로 찍음. 방 4개 모두 검정이 아닌 픽셀 3,456개가 그 칸 안에 있었고 칸 밖은 0개

## 남은 것
- [ ] R1 (미검증) 사용자가 새 배율의 실제 화면을 보지 않았다 — overlay/README.md:68 A2의 픽셀 확인은 2026-12-04에 포터블 WT 테스트 창에서 했다. 크기가 적당한지와 말풍선·소품이 읽히는지는 사용자가 본다(05의 V2). `overlay/target/release/nyang-overlay.exe`를 실행해 보고, `taskkill /IM nyang-overlay.exe /T /F`로 끝낸다
- [ ] R2 (미결) 고양이 자리(방 아랫변 가운데)는 시작값이다 — engine/src/world.ts:167 잇는 스펙 R2에서 배율을 뺀 나머지다. 배율 2에서도 칸(96px)이 Claude Code 입력줄 자리와 겹친다. 사용자가 정한다

닿는 곳: engine/overlay/route.ts, engine/tests/overlay_scale_follows_device_pixel_ratio.test.ts, engine/tests/overlay_host_routes_rooms_and_redraws.test.ts, engine/README.md, overlay/README.md, specs/2026-12-04-wt-overlay-skeleton.md, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md
