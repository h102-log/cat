---
paths:
  - 'engine/overlay/main.ts'
  - 'engine/overlay/route.ts'
  - 'engine/playground/main.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/moving_cats_are_drawn_thirty_times_a_second.test.ts'
  - 'engine/tests/moving_cats_step_one_dot_every_screen_frame.test.ts'
  - 'engine/tests/overlay_host_samples_late_grid_ticks_at_the_tick_time.test.ts'
  - 'experiments/06-cost/README.md'
  - 'experiments/06-cost/results-zoomies-cost-30fps-2.json'
  - 'experiments/06-cost/results-zoomies-cost-30fps-60hz.json'
  - 'experiments/06-cost/results-zoomies-cost-30fps.json'
  - 'overlay/README.md'
  - 'overlay/shots/leftover-checks-2026-12-06.png'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 순간이동·화면 주사율·클릭 ♥ 스펙의 남은 것 닫기 — 움직임 표본 초당 30번, 격자 틱의 시각, 실제 창 확인

출처: specs/2026-12-06-smooth-walk-leftovers.md

그때의 결정
- D1 가로로 움직이는 동안(우다다, 어슬렁, 커서에 다가가기·앞발, 달려 돌아오기)의 표본은 초당 30번까지다. 호스트는 화면 갱신에 맞춰 뜨되 앞 표본에서 1000/30ms가 지나야 뜬다. 앞 스펙 D2(답)의 "화면이 갱신될 때마다"를 바꾸고 그 스펙의 R1을 닫는다. 낙하·착지는 그대로 화면이 갱신될 때마다다(낙하 스펙 D1) (답)
- D2 호스트(오버레이 웹뷰, 플레이그라운드)는 격자 타이머가 깨운 표본에서 타이머가 실제로 온 시각이 아니라 그 틱의 시각을 `frame()`에 넘긴다. World에 이미 넘긴 시각보다 앞서지는 않는다 (가정)
- D3 표본 간격(D1)은 격자 틱에도 쓴다. 화면 갱신 표본이 이어지는 동안에는 틱의 표본을 거르고, 알림이 끊기면(가려진 창) 틱이 8fps로 뜬다. 그래서 같은 창의 다른 고양이가 움직이는 동안에는 제자리 동작의 그림이 한 간격(약 35ms)까지 늦게 바뀔 수 있다 (가정)
- D4 실제 창 확인은 지금 하고(약 10분, 클릭 3번과 커서 이동을 넣음), 유휴 30분 CPU 측정은 남은 것으로 둔다 (답)
- D5 작업이 끝나면 쓰는 설치본(test1 폴더)을 새 빌드로 바꾼다. 떠 있는 설치본 오버레이를 끝내고, 예전 실행 파일은 `.bak`으로 남기며, hook 설정(포트·토큰)은 그대로 둔다 (답)

아직 남은 것
- R1 (미결) 초당 30번까지로 묶은 뒤에도 고양이가 우다다하는 동안 웹뷰가 코어 1개의 15–18%를 쓴다 — engine/src/tuning.ts:97
- R2 (미검증) 화면 갱신 알림이 60Hz로 오는 PC와, 알림이 오지 않을 때(가려진 창)의 격자 예비 경로는 실제 창에서 보지 않았다 — engine/overlay/main.ts:70
- R3 (미검증) 사용자가 새 빌드를 어떻게 봤는지 듣지 못했다 — overlay/README.md:69
- R4 (수용) 가로로 움직이는 고양이가 있는 동안에는 그 창의 그림이 모두 표본 간격(약 35ms)에 맞춰 바뀐다 — engine/overlay/main.ts:70

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
