---
paths:
  - 'broker/src/hook.rs'
  - 'broker/src/late.rs'
  - 'broker/src/lib.rs'
  - 'broker/src/main.rs'
  - 'broker/src/reconcile.rs'
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/late_finds_the_process_of_a_session_in_status_files.rs'
  - 'broker/tests/late_handshake_registers_and_pairs_sessions_without_a_room.rs'
  - 'broker/tests/late_helper_holds_the_marker_then_restores_the_title.rs'
  - 'experiments/10-late-handshake/README.md'
  - 'experiments/10-late-handshake/mark.ps1'
  - 'experiments/10-late-handshake/pane.ps1'
  - 'experiments/10-late-handshake/results.json'
  - 'experiments/10-late-handshake/run.ps1'
  - 'experiments/10-late-handshake/window.ps1'
  - 'overlay/README.md'
  - 'overlay/src/main.rs'
  - 'specs/2026-12-04-wt-overlay-degradation.md'
  - 'specs/2026-12-05-overlay-install-tray.md'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 설치·제거·종료 2번 조각: 늦은 handshake — 오버레이보다 먼저 시작한 세션과 오버레이를 다시 띄운 뒤의 세션을 방과 짝짓기

출처: specs/2026-12-05-late-handshake.md

그때의 결정
- D1 방이 없는 세션은 "늦은 handshake"로 짝짓는다. 브로커가 Claude Code 상태 파일에서 그 세션의 프로세스를 찾고, 따로 띄운 도우미 프로세스가 그 콘솔에 붙어 WT 창을 알아낸 뒤 콘솔 제목에 표식을 잠깐 쓴다. 오버레이는 전처럼 분할 창 제목에서 표식을 읽는다. 저하 규칙 스펙 D1(답)의 "짝짓기는 handshake만"은 그대로다 (가정)
- D2 대상은 방이 없고 끝나지 않은 세션이다. (가) 브로커가 `SessionStart`를 받지 못한 세션(오버레이보다 먼저 시작했거나 오버레이를 다시 띄운 뒤)은 깨우는 hook이 처음 닿을 때 건다. 쉬고 있는 세션은 다음 프롬프트까지 브로커가 모른다. (나) `SessionStart`로 등록한 세션은 표식을 보낸 지 2초(짝짓기 유예)가 지나도 방이 없을 때 건다 (가정)
- D3 프로세스는 `<설정 폴더>/sessions/<pid>.json` 가운데 `sessionId`가 같고, 살아 있는 `claude.exe`의 것이며, `statusUpdatedAt`이 가장 최근인 파일로 찾는다. 설정 폴더는 오버레이가 보는 `CLAUDE_CONFIG_DIR`(없으면 `%USERPROFILE%\.claude`)이다 (가정)
- D4 표식은 그 창에 다른 세션과 짝지어지지 않았고 이 세션이 아직 시도하지 않은 보이는 방이 있을 때만 쓴다. 쓸 때 비어 있던 방들을 시도한 것으로 적고, 그 창에 새 방이 보일 때(가려져 있던 탭을 열었을 때 등)만 다시 건다. 프로세스나 창을 모르는 세션은 한 번만 찾아본다 (가정)
- D5 도우미는 표식을 쓴 채 20ms마다 제목을 보고, 세션이 제목을 다시 쓰면 그 제목을 기억한 뒤 표식을 다시 쓴다. 짝지어지거나 2초가 지나면 제목이 아직 표식일 때만 마지막으로 기억한 제목으로 되돌린다. 브로커가 죽어 표준 입력이 닫혀도 되돌리고, 스스로의 상한은 3초다 (가정, 2초·3초·20ms는 시작값)
- D6 도우미는 같은 실행 파일의 하위 명령 `late <pid> <표식>`이다. 표준 출력 한 줄로 창을 알리고, 표준 입력으로 `mark` 한 줄을 받아야 표식을 쓴다 (가정)
- D7 늦은 handshake가 도는 동안(끝났다는 알림이 없어도 5초 뒤에는 끝난 것으로 봄, 시작값) 오버레이는 250ms로 읽고, 그 세션은 새로 `stray`가 되지 않는다. 끝나고도 방이 없으면 `stray`가 되어 알아낸 `hwnd`의 창 하단에 그려진다. 유휴 CPU 스펙 D6(변경)의 "유예가 지나 창 하단으로 간 뒤에는 1초 폴링을 따른다"는 그대로이고, 새 방이 보여 다시 거는 동안만 빨라진다 (가정)
- D8 저하 규칙 스펙 D10(가정)의 "탭 전환·zoom 뒤 handshake를 다시 하지 않는다"는 짝지어진 세션에는 그대로다. 방이 없는 세션은 탭 전환으로 새 방이 보이면 늦은 handshake를 건다 (가정)
- D9 설치 스펙 D2(답)의 재시작 안내 문구는 그대로 둔다 (가정)

아직 남은 것
- R1 (미검증) 사용자가 화면에서 보지 않았다 — broker/src/late.rs:27
- R2 (미결) 쉬고 있는 세션은 다음 프롬프트까지 고양이가 돌아오지 않는다 — broker/src/state.rs:475
- R3 (미결) 표식은 짝지어질 때까지 0.3–1.0초(잰 값) 제목에 보이고, 수치(쥐는 시간 2초, 도우미 상한 3초, 다시 쓰기 20ms, 끝난 것으로 보는 5초)는 시작값이다 — broker/src/late.rs:27
- R4 (미검증) `SessionStart`의 표식을 놓친 세션에 거는 경우(D2의 (나))는 실제 창에서 만들지 못했다 — broker/src/state.rs:347
- R5 (미검증) 표식을 쥔 동안 그 분할 창에서 Ctrl+C를 누르는 경우, 관리자 권한 세션, `suppressApplicationTitle`을 켠 프로필, WT가 아닌 터미널은 보지 않았다 — broker/src/late.rs:112
- R6 (보류) Claude Code agent view로 백그라운드에 옮겨진 세션은 다루지 않는다 — broker/src/reconcile.rs:119
- R7 (보류) 검증 중 시험 세션 하나가 agent view로 넘어가 백그라운드 세션과 감독 프로세스가 생겼고, 까닭을 확정하지 못했다 — experiments/10-late-handshake/window.ps1:34
- R8 (수용) 세션이 오버레이와 다른 설정 폴더(`CLAUDE_CONFIG_DIR`)를 쓰면 프로세스를 찾지 못한다 — broker/src/late.rs:45

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
