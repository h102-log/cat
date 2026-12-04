// 가짜 방과 가짜 브로커 메시지를 시간 순서로 적은 타임라인. 화면(main.ts)과 테스트가 같은 순서를 재생한다.
// 03 문서 5.1 표의 행과 sprites/actions/README.md 3장의 상황 A1–A9·B1–B3·C1–C4·E1이 한 번씩 나온다.
import type { Rect } from "../src/rooms";
import type { Phase } from "../src/situation";
import type { BrokerMessage, Room, SessionMessage } from "../src/world";

export interface Step {
  /** 처음부터 잰 시각(ms) */
  at: number;
  label: string;
  /** 이 시각에 보이는 방 전체 */
  rooms?: Room[];
  msg?: BrokerMessage;
}

// 2×2 분할. 창 사이 간격 6px은 150% 모니터에서 잰 값이고(experiments/01-uia-tree-dump/README.md),
// 방 크기는 배율 4의 고양이와 말풍선이 들어가도록 잡은 가짜 값이다
const W = 420;
const H = 260;
const GAP = 6;
const HALF = (W - GAP) / 2;

export const STAGE = { width: 2 * W + GAP, height: 2 * H + GAP };

const RECT: Record<string, Rect> = {
  r1: { x: 0, y: 0, w: W, h: H },
  r2: { x: W + GAP, y: 0, w: W, h: H },
  r3: { x: 0, y: H + GAP, w: W, h: H },
  r4: { x: W + GAP, y: H + GAP, w: W, h: H },
  // r4를 좌우로 나눈 뒤의 두 방
  r4_half: { x: W + GAP, y: H + GAP, w: HALF, h: H },
  r5: { x: W + GAP + HALF + GAP, y: H + GAP, w: HALF, h: H },
};

const FOUR: Room[] = ["r1", "r2", "r3", "r4"].map((id) => ({ runtime_id: id, rect: RECT[id] }));
const FIVE: Room[] = [...FOUR.slice(0, 3), { runtime_id: "r4", rect: RECT.r4_half }, { runtime_id: "r5", rect: RECT.r5 }];

/** 브로커의 `session` 메시지 모양으로 만든 가짜 세션 모습. 엔진은 방의 사각형을 방 목록에서 읽으므로 `pane.rect`는 뺐다. */
function session(id: string, room: string, phase: Phase, flags: Partial<SessionMessage> = {}): SessionMessage {
  return {
    type: "session",
    session_id: id,
    phase,
    zoomies: false,
    annoyed: false,
    error_loop: false,
    failures: 0,
    subagents: 0,
    pane: { runtime_id: room },
    ...flags,
  };
}

export const TIMELINE: Step[] = [
  { at: 0, label: "방 4개가 생김 — 상자가 떨어져 고양이가 입주(C1), 세션이 없어 잠(A1)", rooms: FOUR },
  { at: 4000, label: "r1 세션 시작 — Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 7000, label: "r1 프롬프트 제출 — Thinking(A3)", msg: session("s1", "r1", "thinking") },
  { at: 10000, label: "r1 도구 1회 — 조용한 작업(A4)", msg: session("s1", "r1", "working") },
  { at: 13000, label: "r1 도구 사이 공백 — 다시 Thinking(A3)", msg: session("s1", "r1", "thinking") },
  { at: 15000, label: "r1 도구 연속, 소음 30 이상 — 우다다(A5)", msg: session("s1", "r1", "working", { zoomies: true }) },
  { at: 21000, label: "r1 Stop — 소음이 남아 아직 우다다", msg: session("s1", "r1", "idle", { zoomies: true }) },
  { at: 23000, label: "r1 소음 30 미만 — 턴 완료 깜빡임(E1) 뒤 Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 25000, label: "r2 세션 시작, 프롬프트 제출 — Thinking(A3)", msg: session("s2", "r2", "thinking") },
  { at: 27000, label: "r2 권한 요청 — Permission 대기(A6)", msg: session("s2", "r2", "permission_wait") },
  // 브로커는 15초 뒤에 보낸다. 여기서는 5초로 줄였다
  { at: 32000, label: "r2 대기 15초 경과 — Permission 지연(A7), 옆방 r1이 구경(B2)", msg: session("s2", "r2", "permission_late") },
  { at: 37000, label: "r2 승인 — 조용한 작업(A4), r1은 Idle로", msg: session("s2", "r2", "working") },
  { at: 38000, label: "r2 도구 실패 1회 — 하던 동작 그대로 `!` 약 1초(A8)", msg: session("s2", "r2", "working", { failures: 1 }) },
  // 브로커는 실패 13–45ms 뒤에 PostToolBatch의 메시지를 보낸다 (broker/tests/fixtures/subagent-failures-clear-kill.jsonl)
  { at: 38050, label: "r2 실패 직후 Thinking(A3) — `!`가 이어진 뒤 `...`", msg: session("s2", "r2", "thinking", { failures: 1 }) },
  { at: 39000, label: "r3 실패 3회 — Error 루프(A9), 위쪽 방 r1이 구경(B3)", msg: session("s3", "r3", "working", { error_loop: true }) },
  { at: 44000, label: "r3 오류 60초 경과 — 조용한 작업(A4)", msg: session("s3", "r3", "working") },
  { at: 46000, label: "r3 도구 연속 — 우다다(A5)", msg: session("s3", "r3", "working", { zoomies: true }) },
  { at: 47000, label: "r1 받은 소음 60 이상 — 옆방이 시끄러움(B1)", msg: session("s1", "r1", "idle", { annoyed: true }) },
  { at: 52000, label: "r3 Stop, 소음 가라앉음 — 깜빡임(E1) 뒤 Idle(A2)", msg: session("s3", "r3", "idle") },
  { at: 53000, label: "r1 받은 소음 40 미만 — Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 55000, label: "r1 프롬프트 제출 — Thinking(A3)", msg: session("s1", "r1", "thinking") },
  { at: 56000, label: "r1 서브에이전트가 도구 실행 — 조용한 작업(A4)", msg: session("s1", "r1", "working", { subagents: 1 }) },
  { at: 58000, label: "r1 주 세션 Stop, 서브에이전트는 생각 중 — Idle이 아니라 Thinking(A3)", msg: session("s1", "r1", "thinking", { subagents: 1 }) },
  { at: 61000, label: "r1 서브에이전트 종료 — 깜빡임(E1) 뒤 Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 62000, label: "r4 세션 시작 — Idle(A2)", msg: session("s4", "r4", "idle") },
  { at: 64000, label: "r4를 분할 — 새 방 r5에 입주(C1), 좁아진 r4는 두리번(C2)", rooms: FIVE },
  { at: 69000, label: "탭 전환 — 방이 모두 사라짐", rooms: [] },
  { at: 71000, label: "탭 복귀 — 같은 고양이가 상자 없이 돌아옴(C4)", rooms: FIVE },
  { at: 74000, label: "r5 닫기 — 연출 없이 사라짐(C3)", rooms: FOUR },
  { at: 77000, label: "r1 세션 종료 — 다시 잠(A1)", msg: { type: "removed", session_id: "s1" } },
];
