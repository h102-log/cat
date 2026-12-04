---
paths:
  - '/CLAUDE.md'
  - '/README.md'
  - 'broker/README.md'
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/registry_rooms_neighbors.rs'
  - 'broker/tests/registry_stray_after_handshake_wait.rs'
  - 'broker/tests/registry_tabs_ride_the_rooms_message.rs'
  - 'docs/03-nyang-terminal-plan-v2-revisions.md'
  - 'docs/05-nyang-terminal-work-plan.md'
  - 'docs/06-nyang-terminal-decision-ledger.md'
  - 'engine/README.md'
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
  - 'overlay/README.md'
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
- D1 매핑 폴백은 창 하단 자리만 만든다. 실행기와 포커스 배정은 만들지 않고, 잇는 스펙 D10의 "짝짓기는 handshake만"은 그대로다 (답) — 근거: 엉뚱한 방에 붙을 일이 없음, handshake 5회 중 5회 성공 · 버린 대안: 포커스 배정까지, 실행기까지
- D2 캣워크 후퇴는 만들지 않는다 (답) — 근거: 좌표가 0–1px 오차로 읽혀 방 배치를 '분할 창 위'로 정했음 · 버린 대안: 만듦
- D3 비활성 탭은 탭 머리에 탭마다 한 마리를 두고 그 탭 세션들 가운데 가장 급한 상태를 연기한다. 탭 머리를 UIA로 읽을 수 없으면 숨김을 유지한다 (답) — 근거: 실험 항목 9에서 탭 머리의 사각형·선택 여부·`RuntimeId`를 읽을 수 있었음 · 버린 대안: 방마다 한 마리, 숨김 유지
- D4 "가장 급한 상태"는 상황 스펙 D1의 순서(권한 지연 > 권한 대기 > Error 루프 > 짜증 > 우다다 > Thinking > 조용한 작업 > Idle)로 고르고 그 세션이 있던 방의 품종으로 그린다. 세션이 없는 탭에는 그리지 않는다. 탭 머리와 창 하단의 고양이에는 상자·`?`·깜빡임·`!`·옆방 구경이 없다 (가정 · 대안: 세션 없는 탭에 자는 고양이, 방과 같은 연출 전부)
- D5 "매핑 실패"는 브로커가 정한다. `pane` 없이 2초(시작값)가 지난 세션을 `stray`로 내보낸다 (가정 · 대안: 엔진이 시간을 셈) — 근거: handshake가 `SessionStart` 뒤 343–495ms에 끝나 그 전에는 모든 세션이 `pane`이 없고, hook의 제목 대기 상한이 1초임
- D6 창 하단 자리는 `stray`이고 `hwnd`가 그 창인 세션을, 보이는 방들을 감싸는 사각형의 오른쪽 아래부터 왼쪽으로 한 칸씩 놓는다. 품종과 칸은 세션마다 기억한다. 보이는 방이 없으면 그리지 않는다 (가정 · 대안: 왼쪽·가운데, 창 경계 기준) — 근거: 입력줄 글자가 왼쪽에서 시작함, WT가 최소화되면 방이 비어 함께 사라짐
- D7 탭 머리 고양이는 칸의 아랫변을 탭 머리 아랫변에, 오른쪽 변을 탭 머리 오른쪽 끝에서 탭 머리 높이만큼 안쪽에 맞춘다. 배율은 탭 머리 높이에 칸이 들어가는 가장 큰 정수(1 이상, 방 배율 이하)다 (가정 · 대안: 오른쪽 끝, 가운데, 방과 같은 배율) — 근거: 닫기 단추가 탭 머리 오른쪽 끝에 있음. 탭 머리 높이는 150%에서 48px, 100%에서 32px이라 100%에서는 칸(48px)이 위로 16px 넘침(실험 항목 9)
- D8 WT가 오버레이보다 높은 권한이거나 권한을 읽지 못하면 그 창에는 오버레이 창을 만들지 않는다 (가정 · 대안: 관리자 권한이면 무조건 제외) — 근거: UAC를 끈 PC에서는 오버레이도 관리자 권한이라 읽을 수 있음
- D9 ws 스키마에는 선택 필드 둘만 더한다. `session`의 `stray`(거짓이면 뺌)와 `rooms`의 `tabs`(비활성 탭의 id·사각형·방 목록, 비면 뺌) (가정 · 대안: 새 메시지 종류) — 잇는 스펙 D5의 확장
- D10 탭 전환·zoom 뒤 handshake를 다시 하지 않는다 (가정 · 대안: 03의 4.4대로 재실행) — 근거: zoom 3회 왕복과 탭 전환 내내 `RuntimeId`가 같았고(실험 항목 5·9), `SessionStart` 밖의 응답으로 보낸 표식은 제목에 보인 적이 없음(`broker/README.md`)

아직 남은 것
- R1 (미검증) 관리자 권한 WT의 실제 창에서 건너뛰는지는 보지 않았다 — overlay/src/track.rs:61 UAC 승인이 필요하다. 포터블 `wt.exe`를 관리자 권한으로 띄우고 보통 권한 오버레이를 `NYANG_ONLY_HWND`로 붙여, 오류 로그의 "건너뜁니다"와 오버레이 창이 없는지 본다. 토큰 읽기(`win::elevated`)는 보통 권한 WT 두 프로세스에서 읽혔다(둘 다 상승 아님)
- R2 (미검증) 진짜 기본 터미널 경로(Win+R 등으로 연 `claude`)는 보지 않았다 — broker/src/state.rs:524 사용자의 WT 프로세스에서 열려서다. `WT_SESSION`을 지운 세션으로 대신 확인했다(A11)
- R3 (미결) 창 하단·탭 머리의 자리와 배율, 짝짓기 유예 2초는 시작값이다 — engine/src/world.ts:253 100%에서는 탭 머리(32px)가 칸(48px)보다 낮아 고양이 귀 끝이 창 위 가장자리에서 잘린다(탭 머리 밖 204px). 유예는 broker/src/state.rs:31. V2에서 보고 Q2·Q14와 함께 정한다
- R4 (수용) 오버레이를 띄우기 전부터 가려져 있던 탭은 한 번 보이기 전까지 탭 머리 고양이가 없다 — overlay/src/track.rs:33 탭 머리와 분할 창이 UIA에서 부모·자식이 아니라 보이는 동안에만 짝을 안다. 그 탭을 한 번 열면 생긴다
- R5 (수용) zoom 중에 숨은 형제 세션의 도구 소음은 확대된 세션에 계속 들리고 반대로는 들리지 않는다 — broker/src/state.rs:508 보이는 방끼리만 이웃을 다시 맞추고 숨은 방은 마지막 이웃을 두는 규칙(뼈대 스펙 A4) 때문이다
- R6 (보류) 오버레이보다 먼저 시작한 세션은 `hwnd`가 없어 `stray`가 돼도 창 하단에 그려지지 않는다 — broker/src/state.rs:569 `SessionStart` 등록이 없어 어느 창인지 모른다. 05의 5.1.5에서 다룬다

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
