---
paths:
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/registry_rooms_neighbors.rs'
  - 'broker/tests/registry_stray_after_handshake_wait.rs'
  - 'broker/tests/registry_tabs_ride_the_rooms_message.rs'
  - 'engine/overlay/main.ts'
  - 'engine/overlay/route.ts'
  - 'engine/src/draw.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/stray_sessions_stand_at_the_floor.test.ts'
  - 'engine/tests/tab_heads_show_most_urgent_session.test.ts'
  - 'engine/tests/zoom_hides_siblings_and_unzoom_drops_no_box.test.ts'
  - 'experiments/05-geometry/README.md'
  - 'experiments/05-geometry/results-zoom-overlay.json'
  - 'experiments/05-geometry/results-zoom.json'
  - 'experiments/05-geometry/zoom.ps1'
  - 'experiments/09-tab-heads/README.md'
  - 'experiments/09-tab-heads/poll.ps1'
  - 'experiments/09-tab-heads/results-poll.json'
  - 'experiments/09-tab-heads/results.json'
  - 'experiments/09-tab-heads/run.ps1'
  - 'overlay/Cargo.toml'
  - 'overlay/src/track.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/uia.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/overlay_skips_terminals_it_cannot_read.rs'
  - 'overlay/tests/tracker_lists_inactive_tabs_with_seen_panes.rs'
  - 'specs/2026-12-04-wt-overlay-degradation.md'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — WT 오버레이 3번 조각: 저하 규칙 — 창 하단 자리, 탭 머리, zoom, 관리자 권한 창

출처: specs/2026-12-04-wt-overlay-degradation.md

그때의 결정
- D1 매핑 폴백은 창 하단 자리만 만든다. 실행기와 포커스 배정은 만들지 않고, 잇는 스펙 D10의 "짝짓기는 handshake만"은 그대로다 (답)
- D2 캣워크 후퇴는 만들지 않는다 (답)
- D3 비활성 탭은 탭 머리에 탭마다 한 마리를 두고 그 탭 세션들 가운데 가장 급한 상태를 연기한다. 탭 머리를 UIA로 읽을 수 없으면 숨김을 유지한다 (답)
- D4 "가장 급한 상태"는 상황 스펙 D1의 순서(권한 지연 > 권한 대기 > Error 루프 > 짜증 > 우다다 > Thinking > 조용한 작업 > Idle)로 고르고 그 세션이 있던 방의 품종으로 그린다. 세션이 없는 탭에는 그리지 않는다. 탭 머리와 창 하단의 고양이에는 상자·`?`·깜빡임·`!`·옆방 구경이 없다 (가정)
- D5 "매핑 실패"는 브로커가 정한다. `pane` 없이 2초(시작값)가 지난 세션을 `stray`로 내보낸다 (가정)
- D6 창 하단 자리는 `stray`이고 `hwnd`가 그 창인 세션을, 보이는 방들을 감싸는 사각형의 오른쪽 아래부터 왼쪽으로 한 칸씩 놓는다. 품종과 칸은 세션마다 기억한다. 보이는 방이 없으면 그리지 않는다 (가정)
- D7 탭 머리 고양이는 칸의 아랫변을 탭 머리 아랫변에, 오른쪽 변을 탭 머리 오른쪽 끝에서 탭 머리 높이만큼 안쪽에 맞춘다. 배율은 탭 머리 높이에 칸이 들어가는 가장 큰 정수(1 이상, 방 배율 이하)다 (가정)
- D8 WT가 오버레이보다 높은 권한이거나 권한을 읽지 못하면 그 창에는 오버레이 창을 만들지 않는다 (가정)
- D9 ws 스키마에는 선택 필드 둘만 더한다. `session`의 `stray`(거짓이면 뺌)와 `rooms`의 `tabs`(비활성 탭의 id·사각형·방 목록, 비면 뺌) (가정)
- D10 탭 전환·zoom 뒤 handshake를 다시 하지 않는다 (가정)

아직 남은 것
- R1 (미검증) 관리자 권한 WT의 실제 창에서 건너뛰는지는 보지 않았다 — overlay/src/track.rs:61
- R2 (미검증) 진짜 기본 터미널 경로(Win+R 등으로 연 `claude`)는 보지 않았다 — broker/src/state.rs:524
- R3 (미결) 창 하단·탭 머리의 자리와 배율, 짝짓기 유예 2초는 시작값이다 — engine/src/world.ts:253
- R4 (수용) 오버레이를 띄우기 전부터 가려져 있던 탭은 한 번 보이기 전까지 탭 머리 고양이가 없다 — overlay/src/track.rs:33
- R5 (수용) zoom 중에 숨은 형제 세션의 도구 소음은 확대된 세션에 계속 들리고 반대로는 들리지 않는다 — broker/src/state.rs:508

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
