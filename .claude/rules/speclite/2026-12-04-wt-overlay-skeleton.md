---
paths:
  - 'broker/src/hook.rs'
  - 'broker/src/main.rs'
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/hook_holds_output_until_start_title.rs'
  - 'broker/tests/recorded_sessions_replay.rs'
  - 'broker/tests/registry_rooms_neighbors.rs'
  - 'engine/.gitignore'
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
- D1 오버레이 스택은 Tauri 2이고 렌더 창은 클릭 투과로 고정한다(03 8.3의 A). 클릭 ♥(8.1)는 5단계에서 '제거'와 '마우스 올려 두기' 중에 고른다 (답)
- D2 이 스펙은 4단계의 1번 조각(연결 뼈대)이다. 견고성과 저하 규칙은 다음 스펙으로 넘긴다 (답)
- D3 GNU 툴체인(`stable-x86_64-pc-windows-gnu`)으로 빌드한다 (답)
- D4 실행 파일 하나(`overlay/`)가 브로커를 내장하고 `SessionStart` hook 하위 명령도 겸한다. hook이 동작하지 않을 때만 `cat-broker.exe hook`으로 돌린다 (가정)
- D5 방 목록은 브로커 ws의 새 메시지 `rooms`(WT 창별, 그 창 왼쪽 위 기준 물리 px)와 스냅숏으로 보낸다. 웹뷰 호스트는 Tauri IPC를 쓰지 않는다. `pane.rect`도 같은 좌표다 (가정)
- D6 z-order는 WT를 owner로 두지 않고 `SetWindowPos`로 WT 바로 위에 끼운다 (가정)
- D7 UIA 구조 변경 이벤트는 구독하지 않는다. 250ms 폴링에서 사각형 변화·읽기 실패를 보거나 WinEvent(WT 프로세스 한정)가 오면 그때만 분할 창을 다시 찾는다 (가정)
- D8 브로커의 이웃(소음 전파)은 방 사각형에서 엔진과 같은 규칙·같은 시작값(간격 8px)으로 계산한다. 엔진 스펙 D6은 그대로다 (가정)
- D9 배율은 도트 1개 = round(2 × devicePixelRatio) 장치 px, 고양이 자리는 엔진 규칙(방 아랫변 가운데) 그대로 시작한다. 04 10.2 결정 5는 열어 둔다 (가정)
- D10 세션은 `claude --settings <오버레이가 쓴 파일>`로 띄운 것만 붙고, 짝짓기는 handshake만 한다 (가정)

아직 남은 것
- R3 (미결) 브로커의 이웃 간격 8px, WinEvent 뒤 조용한 시간 100ms, 빈 창 재탐색 2초, ws 재접속 1초는 문서에 없어 놓은 시작값이다 — broker/src/state.rs:27
- R9 (미검증) 사용자가 실제 화면을 보지 않았다 — overlay/README.md:11
- R10 (미검증) MSVC 툴체인으로는 빌드해 보지 않았다 — overlay/Cargo.toml:1
- R11 (수용) hook을 겸하는 실행 파일(24MB)의 hook 시간은 수정 전 58–65ms로 `cat-broker.exe`(41–77ms, 실험 항목 7)와 같은 범위였다 — overlay/src/main.rs:12
- R12 (보류) `experiments/01-uia-tree-dump/README.md`의 2×2 재현 명령이 2회 중 2회 왼쪽 3개·오른쪽 1개 배치를 만들었다 — experiments/01-uia-tree-dump/README.md:29

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
