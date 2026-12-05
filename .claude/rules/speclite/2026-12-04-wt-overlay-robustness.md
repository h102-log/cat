---
paths:
  - 'overlay/src/geometry.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/overlay_uncloaks_only_while_terminal_shows.rs'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — WT 오버레이 2번 조각: 견고성 — cloak 복구, z-order 경합·topmost, 미검증 닫기

출처: specs/2026-12-04-wt-overlay-robustness.md

그때의 결정
- D1 실제 창 검증은 포터블 WT(공식 릴리스 ZIP 1.25.3131.0, `.portable`, 저장소 밖)에 붙여서 한다. 사용자의 WT와 다른 프로세스인지 PID로 확인하고, 같으면 멈추고 묻는다 (답)
- D2 PC 전체에 닿는 조작은 입력 주입(가상 데스크톱 만들기·전환·닫기, Alt+Tab, 테스트 창 클릭)까지 직접 하고 실행 직전에 알린다. 절전 해제, 해상도 변경, 모니터 연결·해제는 하지 않는다 (답)
- D3 검은 화면 감지·복구는 넣지 않고, 장시간·모니터 간 이동 뒤에도 투명한지만 재서 적는다 (답)
- D4 전체화면 앱 양보는 감지 코드를 넣지 않는다. 전역 topmost를 쓰지 않아 WT를 덮은 창이 오버레이도 덮는 구조(잇는 스펙 D6)를 모니터 크기의 창으로 확인만 한다 (가정)
- D5 cloak 복구는 WT 창이 보이는데 오버레이 창이 cloak 상태일 때만 한다. WT가 최소화됐거나 다른 가상 데스크톱에 있는 동안에는 건드리지 않는다 (가정)
- D6 "장시간"은 최종 빌드를 1시간 이상 띄운 측정으로 본다 (가정)
- D7 복구 시간의 합격선은 잇는 스펙 A10의 "1초 안"을 그대로 쓰고, 전경 전환은 "20회 모두 100ms 안"(250ms 폴링을 기다리지 않음)으로 둔다 (가정)

아직 남은 것
- R1 (미검증) 절전 해제, 해상도 변경, 모니터 연결·해제, RDP 재연결 뒤의 복구는 해 보지 않았다(D2) — overlay/src/tracker.rs:117
- R2 (미검증) WT 창을 Win+Tab으로 다른 가상 데스크톱에 옮기는 경우는 해 보지 않았다 — overlay/src/tracker.rs:115
- R3 (미검증) 셸이 건 cloak(값 2)을 `DWMWA_CLOAK = FALSE`로 풀 수 있는지 확인하지 못했다 — overlay/src/win.rs:82
- R4 (미검증) 실제 전체화면 앱(게임·동영상)으로는 확인하지 않았다 — overlay/src/tracker.rs:166
- R5 (미결) WinEvent 뒤에 z-order를 한 번 더 맞추기까지의 30ms는 측정(전경이 되고 0.8–6.2ms 뒤에 z-order가 바뀜)보다 넉넉히 놓은 시작값이다 — overlay/src/tracker.rs:26
- R6 (수용) `Place::Top` 경로는 실제 창에서 닿지 않아 단위 테스트만 둔다 — overlay/src/geometry.rs:40

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
