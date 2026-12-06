---
paths:
  - 'engine/overlay/main.ts'
  - 'engine/playground/main.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/falling_cats_ask_for_every_screen_frame_until_landed.test.ts'
  - 'experiments/06-cost/results-overlay-near-idle-30.json'
  - 'overlay/README.md'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 낙하·착지를 화면 주사율로 그리기

출처: specs/2026-12-05-smooth-fall.md

그때의 결정
- D1 낙하(D4)·착지(D5)하는 방 고양이가 있는 동안에는 호스트가 8fps 격자를 기다리지 않고 화면이 갱신될 때마다(`requestAnimationFrame`) 표본을 뜬다. 중력 스펙 D10(가정)의 "8fps 격자에서 그린다"를 바꾸고, 유휴 CPU 스펙 D3(답)의 격자는 그 밖에서 그대로다 (답)
- D2 고양이의 낙하·착지만 고친다. 입주 상자의 낙하(C1)는 8fps 격자 그대로다 (답)
- D3 엔진은 `Frame.smooth`(낙하·착지 중인 방 고양이가 있는지)만 더 내고, `requestAnimationFrame`은 호스트(오버레이, 플레이그라운드)가 건다. 격자 틱은 그동안에도 남겨, 화면 갱신 알림이 오지 않으면(가려진 창 등) 지금처럼 8fps로 그린다 (가정)
- D4 가속도(1500도트/초²), 도트 단위 자리, 자세 그림(`fall_flail`·`land_squash` 2프레임씩, 125ms)은 그대로다. 달라지는 것은 자리를 다시 그리는 빈도와, 착지 그림이 바닥에 닿는 화면 프레임에 맞춰 넘어가는 것뿐이다 (가정)

아직 남은 것
- R1 (미검증) 고친 낙하를 사용자가 어떻게 봤는지 듣지 못했다 — overlay/README.md:409
- R2 (미검증) 화면 갱신 알림이 오지 않을 때 격자의 틱으로 그리는 예비 경로(D3)는 일어나게 해 보지 않았다 — engine/overlay/main.ts:76
- R3 (미검증) 100% 모니터와 60Hz 화면에서는 보지 않았다 — overlay/README.md:411
- R4 (미검증) 낙하·착지 동안의 CPU와 유휴 CPU 30분은 재지 않았다 — engine/src/world.ts:370

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
