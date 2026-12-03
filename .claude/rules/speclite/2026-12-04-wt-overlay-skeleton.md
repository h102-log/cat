---
paths:
  - '/CLAUDE.md'
  - '/README.md'
  - 'broker/README.md'
  - 'broker/src/hook.rs'
  - 'broker/src/main.rs'
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/hook_holds_output_until_start_title.rs'
  - 'broker/tests/recorded_sessions_replay.rs'
  - 'broker/tests/registry_rooms_neighbors.rs'
  - 'docs/03-nyang-terminal-plan-v2-revisions.md'
  - 'engine/.gitignore'
  - 'engine/README.md'
  - 'engine/overlay.html'
  - 'engine/overlay/main.ts'
  - 'engine/overlay/route.ts'
  - 'engine/package.json'
  - 'engine/tests/overlay_host_routes_rooms_and_redraws.test.ts'
  - 'engine/tsconfig.json'
  - 'engine/vite.config.ts'
  - 'experiments/01-uia-tree-dump/README.md'
  - 'experiments/04-handshake/README.md'
  - 'experiments/07-hook-latency/README.md'
  - 'overlay/.gitignore'
  - 'overlay/Cargo.lock'
  - 'overlay/Cargo.toml'
  - 'overlay/README.md'
  - 'overlay/build.rs'
  - 'overlay/icons/icon.ico'
  - 'overlay/src/geometry.rs'
  - 'overlay/src/lib.rs'
  - 'overlay/src/main.rs'
  - 'overlay/src/track.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/uia.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tauri.conf.json'
  - 'overlay/tests/hook_argument_runs_hook_only.rs'
  - 'overlay/tests/tracker_refinds_only_on_change_and_places_window.rs'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — WT 오버레이 1번 조각: 연결 뼈대 — 실제 분할 창과 실제 세션을 고양이로 잇기

출처: specs/2026-12-04-wt-overlay-skeleton.md

그때의 결정
- D1 오버레이 스택은 Tauri 2이고 렌더 창은 클릭 투과로 고정한다(03 8.3의 A). 클릭 ♥(8.1)는 5단계에서 '제거'와 '마우스 올려 두기' 중에 고른다 (답) — 근거: `experiments/tauri-transparent`에서 이 PC 기준 정상, 브로커를 같은 프로세스에 넣을 수 있음 · 버린 대안: 결정 보류, Electron
- D2 이 스펙은 4단계의 1번 조각(연결 뼈대)이다. 견고성과 저하 규칙은 다음 스펙으로 넘긴다 (답) — 근거: 3단계처럼 조각으로 나눔 · 버린 대안: 4단계 전체, 창과 좌표만
- D3 GNU 툴체인(`stable-x86_64-pc-windows-gnu`)으로 빌드한다 (답) — 근거: Build Tools 미설치(UAC 필요) · 버린 대안: 먼저 설치
- D4 실행 파일 하나(`overlay/`)가 브로커를 내장하고 `SessionStart` hook 하위 명령도 겸한다. hook이 동작하지 않을 때만 `cat-broker.exe hook`으로 돌린다 (가정 · 대안: 처음부터 hook 전용 실행 파일)
- D5 방 목록은 브로커 ws의 새 메시지 `rooms`(WT 창별, 그 창 왼쪽 위 기준 물리 px)와 스냅숏으로 보낸다. 웹뷰 호스트는 Tauri IPC를 쓰지 않는다. `pane.rect`도 같은 좌표다 (가정 · 대안: Tauri 이벤트, 화면 좌표)
- D6 z-order는 WT를 owner로 두지 않고 `SetWindowPos`로 WT 바로 위에 끼운다 (가정 · 대안: owner 관계) — 근거: 프로세스 간 owner는 입력 큐가 묶여 오버레이가 멈추면 WT도 멈출 수 있음
- D7 UIA 구조 변경 이벤트는 구독하지 않는다. 250ms 폴링에서 사각형 변화·읽기 실패를 보거나 WinEvent(WT 프로세스 한정)가 오면 그때만 분할 창을 다시 찾는다 (가정 · 대안: UIA 이벤트 구독) — 근거: 구독이 WT에 주는 부담은 잰 적이 없음(`experiments/06-cost`)
- D8 브로커의 이웃(소음 전파)은 방 사각형에서 엔진과 같은 규칙·같은 시작값(간격 8px)으로 계산한다. 엔진 스펙 D6은 그대로다 (가정 · 대안: 엔진 계산을 브로커로 되돌려 보냄)
- D9 배율은 도트 1개 = round(2 × devicePixelRatio) 장치 px, 고양이 자리는 엔진 규칙(방 아랫변 가운데) 그대로 시작한다. 04 10.2 결정 5는 열어 둔다 (가정 · 대안: 1 × devicePixelRatio)
- D10 세션은 `claude --settings <오버레이가 쓴 파일>`로 띄운 것만 붙고, 짝짓기는 handshake만 한다 (가정 · 대안: 전역 설정에 설치)

아직 남은 것
- R1 (미결) `SessionStart` hook이 Claude Code의 시작 제목을 기다리는 것(상한 1초, `startup`·`resume`)은 묻지 않고 넣은 수정이다 — broker/src/hook.rs:24 Claude Code 2.1.336이 먼저 끝난 hook의 표식을 버려서 넣었다. Claude Code가 잰 hook 시간이 58–65ms에서 304–332ms가 됐다. 계획서의 "Hook 추가 지연 100ms 미만"을 이 hook에 적용할지(`experiments/07-hook-latency/README.md`의 결정 필요)와 함께 사용자가 정한다
- R2 (미결) 배율 `round(2 × devicePixelRatio)`와 고양이 자리(방 아랫변 가운데)는 시작값이다 — engine/overlay/route.ts:57 고양이가 Claude Code 입력줄 자리와 겹쳐 글자를 가린다. 04 문서 10.2 결정 5와 함께 사용자가 정한다
- R3 (미결) 브로커의 이웃 간격 8px, WinEvent 뒤 조용한 시간 100ms, 빈 창 재탐색 2초, ws 재접속 1초는 문서에 없어 놓은 시작값이다 — broker/src/state.rs:27 나머지는 overlay/src/tracker.rs:21, overlay/src/track.rs:15, engine/overlay/main.ts:12
- R4 (미결) 유휴 CPU가 코어 1개 기준 1.00%로 계획서의 "1% 미만" 경계에 있다 — overlay/README.md:68 판정은 이 조각의 범위 밖이다. 측정은 hook 수정 전 빌드(`d2be0d7`)로 했다(수정은 hook 하위 명령에만 닿는다)
- R5 (보류) WT를 클릭해 앞으로 가져올 때 7회 중 1회는 오버레이가 다음 250ms 주기에야 WT 위로 돌아왔다 — overlay/src/tracker.rs:137 전경 이벤트와 z-order 변화의 경합으로 보인다(추론). 견고성 조각에서 다룬다
- R6 (미검증) Alt+Tab 목록은 직접 눌러 보지 않고 확장 스타일로만 판단했다 — overlay/src/win.rs:103
- R7 (미검증) WT 바로 위가 topmost 창뿐일 때의 z-order(`Place::Top`)는 실제 창에서 확인하지 못했다 — overlay/src/geometry.rs:29 단위 테스트만 있다
- R8 (미검증) 창 끝을 끌어 크기를 바꾸는 동안에는 주기마다 분할 창을 다시 찾는다. 그동안의 WT 메모리는 재지 않았다 — overlay/src/track.rs:22
- R9 (미검증) 사용자가 실제 화면을 보지 않았다 — overlay/README.md:11 어두운 배경의 검은 고양이, 배율 3의 크기, 입력줄 가림, 대화 전까지 탭 제목에 남는 `nyang:<8자>`를 직접 실행해 본다
- R10 (미검증) MSVC 툴체인으로는 빌드해 보지 않았다 — overlay/Cargo.toml:1 GNU 링커가 `.rsrc merge failure: multiple non-default manifests` 경고를 낸다(실행은 정상)
- R11 (수용) hook을 겸하는 실행 파일(24MB)의 hook 시간은 수정 전 58–65ms로 `cat-broker.exe`(41–77ms, 실험 항목 7)와 같은 범위였다 — overlay/src/main.rs:12 D4를 그대로 둔다
- R12 (보류) `experiments/01-uia-tree-dump/README.md`의 2×2 재현 명령이 2회 중 2회 왼쪽 3개·오른쪽 1개 배치를 만들었다 — experiments/01-uia-tree-dump/README.md:29 `move-focus`를 따로 호출하면 2×2가 된다. 그 README는 고치지 않았다

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
