---
paths:
  - 'broker/README.md'
  - 'broker/src/state.rs'
  - 'broker/tests/fixtures/compact-during-subagent.jsonl'
  - 'broker/tests/fixtures/compact-in-subagent-during-permission.jsonl'
  - 'broker/tests/fixtures/compact-then-prompt.jsonl'
  - 'broker/tests/fixtures/permission-deny.jsonl'
  - 'broker/tests/recorded_sessions_replay.rs'
  - 'docs/03-nyang-terminal-plan-v2-revisions.md'
  - 'docs/05-nyang-terminal-work-plan.md'
  - 'docs/06-nyang-terminal-decision-ledger.md'
  - 'engine/README.md'
  - 'engine/playground/main.ts'
  - 'engine/src/situation.ts'
  - 'experiments/07-hook-latency/README.md'
  - 'experiments/07-hook-latency/deny-while-subagent-waits.hooks.jsonl'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 1–3단계 잔여 스펙의 남은 것 닫기: 권한 거부·압축 추가 녹화, 실제 브라우저 확인

출처: specs/2026-12-04-stage1-3-leftover-checks.md

그때의 결정
- D1 단발 오류 `!`를 띄우는 상황 목록은 지금 목록(A2·A3·A4·A5·B2·B3·E1)으로 확정한다. 잇는 스펙의 D6(가정)·R3에 대한 답이다 (답) — 근거: 03 5.3 "사용자의 행동이 필요한 상태를 맨 위에", 말풍선은 한 번에 하나 · 버린 대안: 모든 상황에 띄움, 가정으로 두고 V2 뒤에 정함
- D2 대기 중 수동 `/compact`가 도는 동안은 Idle로 둔다. `PreCompact`·`PostCompact` 등록과 규칙을 더하지 않는다. 잇는 스펙의 R4에 대한 답이다 (답) — 근거: `PostCompact`로 깨우면 수동 압축 뒤에 `Stop`이 오지 않아 생각 중에 갇힘 · 버린 대안: 압축 중 Thinking 표시, 정하지 않고 5단계로 넘김
- D3 "서브에이전트가 도는 중의 압축"은 백그라운드 서브에이전트가 도는 중의 수동 `/compact`로 녹화한다 (가정 · 대안: 턴 중 자동 압축)
- D4 "권한 대기 중의 압축"은 주 스레드에서는 일어날 수 없다고 보고(추론), 백그라운드 서브에이전트의 자동 압축 중에 주 세션이 권한 대화상자를 열어 두는 변형을 최대 2회만 시도한다 (가정 · 대안: 시도하지 않음)
- D5 권한 거부에 `is_interrupt`가 참이 아닌 `PostToolUseFailure`가 오면 규칙을 고치지 않고, 거부를 실패로 셀지 사용자에게 묻는다 (가정 · 대안: 묻지 않고 거부를 실패에서 뺌)

아직 남은 것
- R1 (미결) 주 세션의 권한 거부(`Interrupt`)는 모든 주체를 쉬게 해, 아직 도는 서브에이전트가 있어도 세션이 Idle로 보인다 — broker/src/state.rs:328 A5의 첫 시도에서 권한 대화상자가 둘(주 세션의 `mkdir`, 서브에이전트의 `Read`) 떠 있을 때 앞의 것을 거부하자, 뒤의 것이 남아 있는 8.8초 동안 브로커 상태가 `idle`이었다(상태 파일은 `waiting`). 규칙은 고치지 않았다. 06의 Q18에 올렸고 원자료는 experiments/07-hook-latency/deny-while-subagent-waits.hooks.jsonl
- R2 (미검증) auto 모드에서 분류기가 도구를 거부하는 경우는 녹화하지 않았다 — broker/tests/fixtures/permission-deny.jsonl:1 녹화한 거부는 `--permission-mode default`의 대화상자 3건뿐이다. hook 문서는 그 경우에 `PermissionDenied`가 온다고 적는데, 녹화용 설정에 넣어 둔 그 이벤트는 한 번도 오지 않았다
- R3 (미검증) 주 세션이 권한을 기다리는 중에 주 세션 자신의 문맥이 압축되는 경우는 만들지 못했다 — broker/tests/fixtures/compact-in-subagent-during-permission.jsonl:16 D4의 추론대로 서브에이전트의 압축으로만 봤다
- R4 (미검증) 배율 라디오는 크롬 158에서만 봤다 — engine/playground/main.ts:228 새로 고침에서 폼 상태를 되살리는 브라우저(Firefox 등)와, CDP가 아니라 F5 키를 직접 누른 경우는 보지 않았다
- R5 (수용) 새 녹화는 경우마다 1건이다(Claude Code 2.1.336, haiku) — broker/tests/recorded_sessions_replay.rs:266 압축 4건(8.7–28.4초), 권한 거부 3건

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
