---
paths:
  - 'broker/src/state.rs'
  - 'broker/tests/fixtures/compact-during-subagent.jsonl'
  - 'broker/tests/fixtures/compact-in-subagent-during-permission.jsonl'
  - 'broker/tests/fixtures/compact-then-prompt.jsonl'
  - 'broker/tests/fixtures/permission-deny.jsonl'
  - 'broker/tests/recorded_sessions_replay.rs'
  - 'engine/playground/main.ts'
  - 'engine/src/situation.ts'
  - 'experiments/07-hook-latency/README.md'
  - 'experiments/07-hook-latency/deny-while-subagent-waits.hooks.jsonl'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 1–3단계 잔여 스펙의 남은 것 닫기: 권한 거부·압축 추가 녹화, 실제 브라우저 확인

출처: specs/2026-12-04-stage1-3-leftover-checks.md

그때의 결정
- D1 단발 오류 `!`를 띄우는 상황 목록은 지금 목록(A2·A3·A4·A5·B2·B3·E1)으로 확정한다. 잇는 스펙의 D6(가정)·R3에 대한 답이다 (답)
- D2 대기 중 수동 `/compact`가 도는 동안은 Idle로 둔다. `PreCompact`·`PostCompact` 등록과 규칙을 더하지 않는다. 잇는 스펙의 R4에 대한 답이다 (답)
- D3 "서브에이전트가 도는 중의 압축"은 백그라운드 서브에이전트가 도는 중의 수동 `/compact`로 녹화한다 (가정)
- D4 "권한 대기 중의 압축"은 주 스레드에서는 일어날 수 없다고 보고(추론), 백그라운드 서브에이전트의 자동 압축 중에 주 세션이 권한 대화상자를 열어 두는 변형을 최대 2회만 시도한다 (가정)
- D5 권한 거부에 `is_interrupt`가 참이 아닌 `PostToolUseFailure`가 오면 규칙을 고치지 않고, 거부를 실패로 셀지 사용자에게 묻는다 (가정)

아직 남은 것
- R1 (미결) 주 세션의 권한 거부(`Interrupt`)는 모든 주체를 쉬게 해, 아직 도는 서브에이전트가 있어도 세션이 Idle로 보인다 — broker/src/state.rs:328
- R2 (미검증) auto 모드에서 분류기가 도구를 거부하는 경우는 녹화하지 않았다 — broker/tests/fixtures/permission-deny.jsonl:1
- R3 (미검증) 주 세션이 권한을 기다리는 중에 주 세션 자신의 문맥이 압축되는 경우는 만들지 못했다 — broker/tests/fixtures/compact-in-subagent-during-permission.jsonl:16
- R4 (미검증) 배율 라디오는 크롬 158에서만 봤다 — engine/playground/main.ts:228
- R5 (수용) 새 녹화는 경우마다 1건이다(Claude Code 2.1.336, haiku) — broker/tests/recorded_sessions_replay.rs:266

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
