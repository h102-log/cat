// 가짜 방과 가짜 브로커 메시지를 시간 순서로 적은 타임라인. 화면(main.ts)과 테스트가 같은 순서를 재생한다.
// 03 문서 5.1 표의 행과 sprites/actions/README.md 3장의 상황 A1–A9·B1–B3·C1–C4·D3–D5·E1이 한 번씩 나오고,
// 끝에 쉬는 고양이의 유휴 동작 여섯 가지가 한 번씩 나온다. 작업 변주(specs/2026-12-06-work-variety.md A7)의 도구 그림(10–13초의 r1,
// 37초의 r2), 좌우로 맞닿은 옆방 쪽 벽 두들기기(47.5–56.5초의 r4), 새끼 고양이(56–61초의 r1)도 그 사이에 나온다.
// 같이 일하는 리듬(turnScript)과 이웃 고양이끼리(pairScript, busyScript)는 타임라인 뒤에 단추로 재생하는 각본이다.
import type { PairKind } from "../src/neighbors";
import type { Rect } from "../src/rooms";
import type { IdleAct, Phase } from "../src/situation";
import { TUNING } from "../src/tuning";
import type { BrokerMessage, Room, SessionMessage } from "../src/world";

export interface Step {
  /** 처음부터 잰 시각(ms) */
  at: number;
  label: string;
  /** 이 시각에 보이는 방 전체 */
  rooms?: Room[];
  msg?: BrokerMessage;
  /** 이 방의 쉬는 고양이에게 시킬 유휴 동작이나 짝 동작 (짝 동작은 specs/2026-12-06-neighbor-cats.md) */
  act?: { room: string; kind: IdleAct | PairKind };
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

/** 방 네 개 가운데 적어 준 방의 자리·쥠·중력만 바꾼 방 목록. 사용자가 고양이를 끌 때 오버레이가 보내는 방 목록을 흉내 낸다. */
function four(changes: Record<string, Partial<Room>>): Room[] {
  return FOUR.map((room) => ({ ...room, ...changes[room.runtime_id] }));
}

// r1은 "놓으면 떨어지기"를 켠 고양이다. 위에서 놓으면 오버레이가 같은 가로 자리의 바닥을 자리로 보낸다
const R1_LANDED: Partial<Room> = { at: { x: 0.25, y: 1 }, gravity: true };
// r3은 떨어지기를 끈 고양이다. 놓은 자리에 그대로 있다
const R3_PLACED: Partial<Room> = { at: { x: 0.7, y: 0.3 } };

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
  // 작업 변주: 조용한 작업(A4)의 그림을 도구 갈래(`tool`)로 고른다 (specs/2026-12-06-work-variety.md D2)
  { at: 10000, label: "r1 Read 도구 — 조용한 작업(A4), 바닥을 킁킁(read)", msg: session("s1", "r1", "working", { tool: "read" }) },
  { at: 11000, label: "r1 Edit 도구 — 조용한 작업(A4), 꾹꾹이(edit)", msg: session("s1", "r1", "working", { tool: "edit" }) },
  { at: 12000, label: "r1 Bash 도구 — 조용한 작업(A4), 상자에 들어가 머리를 내밂(shell)", msg: session("s1", "r1", "working", { tool: "shell" }) },
  { at: 13000, label: "r1 도구 사이 공백 — 다시 Thinking(A3)", msg: session("s1", "r1", "thinking") },
  { at: 15000, label: "r1 도구 연속, 소음 30 이상 — 우다다(A5)", msg: session("s1", "r1", "working", { zoomies: true }) },
  { at: 21000, label: "r1 Stop — 소음이 남아 아직 우다다", msg: session("s1", "r1", "idle", { zoomies: true }) },
  { at: 23000, label: "r1 소음 30 미만 — 턴 완료 깜빡임(E1) 뒤 Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 25000, label: "r2 세션 시작, 프롬프트 제출 — Thinking(A3)", msg: session("s2", "r2", "thinking") },
  { at: 27000, label: "r2 권한 요청 — Permission 대기(A6)", msg: session("s2", "r2", "permission_wait") },
  // 브로커는 15초 뒤에 보낸다. 여기서는 5초로 줄였다
  { at: 32000, label: "r2 대기 15초 경과 — Permission 지연(A7), 옆방 r1이 구경(B2)", msg: session("s2", "r2", "permission_late") },
  { at: 37000, label: "r2 승인, WebFetch 도구 — 조용한 작업(A4), 위를 봄(web). r1은 Idle로", msg: session("s2", "r2", "working", { tool: "web" }) },
  { at: 38000, label: "r2 도구 실패 1회 — 하던 동작 그대로 `!` 약 1초(A8)", msg: session("s2", "r2", "working", { failures: 1, tool: "web" }) },
  // 브로커는 실패 13–45ms 뒤에 PostToolBatch의 메시지를 보낸다 (broker/tests/fixtures/subagent-failures-clear-kill.jsonl)
  { at: 38050, label: "r2 실패 직후 Thinking(A3) — `!`가 이어진 뒤 `...`", msg: session("s2", "r2", "thinking", { failures: 1 }) },
  { at: 39000, label: "r3 실패 3회 — Error 루프(A9), 위쪽 방 r1이 구경(B3)", msg: session("s3", "r3", "working", { error_loop: true }) },
  { at: 44000, label: "r3 오류 60초 경과 — 조용한 작업(A4)", msg: session("s3", "r3", "working") },
  { at: 46000, label: "r3 도구 연속 — 우다다(A5)", msg: session("s3", "r3", "working", { zoomies: true }) },
  { at: 47000, label: "r1 받은 소음 60 이상 — 옆방이 시끄러움(B1). 시끄러운 r3이 아래쪽이라 제자리에서 하악질", msg: session("s1", "r1", "idle", { annoyed: true }) },
  // [의도] r4에 잠깐 세션(s5)을 두어, 왼쪽으로 맞닿은 r3의 우다다에 짜증 나 벽까지 달려가 두들기는 것을 r1의 제자리 하악질과 함께 본다.
  //        우다다가 53.5초에 꺼지면 달려 돌아와 하악질을 잇고, 56.5초에 세션을 지워 r4는 다시 잔다(62초에 s4로 세션 시작). 같은 시각에
  //        단계를 두지 않도록 r1의 Idle은 54초, r4의 세션 종료는 56.5초에 둔다
  // [이유] specs/2026-12-06-work-variety.md A7·D4. 위아래 이웃(r1–r3)만 시끄러우면 제자리 하악질이다. 짜증은 9초로, 하악질 1.5초와
  //        달려가기 약 1.9초(벽까지 186도트를 초당 96도트로, specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2) 뒤 2.5초쯤
  //        두들기고, 같은 빠르기로 달려 돌아와 1초쯤 하악질한다. 뒤의 유휴 동작 단계가 그대로 나오게 r4를 56.5초 뒤에는 전처럼 비워 둔다.
  //        화면(main.ts)은 한 틱에 넘어간 단계의 설명을 덮어쓰므로 같은 시각에 단계를 둘 두지 않는다
  {
    at: 47500,
    label: "r4 세션 시작, 왼쪽 옆방 r3의 소음 60 이상 — 짜증(B1): 하악질 1.5초 뒤 r3 쪽 벽까지 달려가 앞발로 두들김",
    msg: session("s5", "r4", "idle", { annoyed: true }),
  },
  { at: 53500, label: "r3 Stop, 소음 가라앉음 — 깜빡임(E1) 뒤 Idle(A2). r4는 벽에서 달려 돌아와 제자리 하악질", msg: session("s3", "r3", "idle") },
  { at: 54000, label: "r1 받은 소음 40 미만 — Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 55000, label: "r1 프롬프트 제출 — Thinking(A3)", msg: session("s1", "r1", "thinking") },
  // 새끼 고양이: 서브에이전트 수만큼(많아야 3) 엄마 품종의 새끼가 엄마 제자리 둘레를 걷다 앉다 한다 (specs/2026-12-06-work-variety.md D3)
  { at: 56000, label: "r1 서브에이전트가 도구 실행 — 조용한 작업(A4), 새끼 고양이 1마리", msg: session("s1", "r1", "working", { subagents: 1, tool: "edit" }) },
  { at: 56500, label: "r4 받은 소음 40 미만, 세션 종료 — 다시 잠(A1)", msg: { type: "removed", session_id: "s5" } },
  {
    at: 57000,
    label: "r1 서브에이전트 3개 — 새끼 3마리가 엄마 둘레를 걷다 앉다 함(엄마 그림이 바뀔 때만 움직임)",
    msg: session("s1", "r1", "working", { subagents: 3, tool: "edit" }),
  },
  { at: 58000, label: "r1 주 세션 Stop, 서브에이전트는 생각 중 — Idle이 아니라 Thinking(A3), 새끼 3마리", msg: session("s1", "r1", "thinking", { subagents: 3 }) },
  { at: 60000, label: "r1 서브에이전트 둘이 끝남 — 번호가 큰 새끼부터 사라져 1마리", msg: session("s1", "r1", "thinking", { subagents: 1 }) },
  { at: 61000, label: "r1 서브에이전트 종료 — 새끼가 사라지고 깜빡임(E1) 뒤 Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 62000, label: "r4 세션 시작 — Idle(A2)", msg: session("s4", "r4", "idle") },
  { at: 64000, label: "r4를 분할 — 새 방 r5에 입주(C1), 좁아진 r4는 두리번(C2)", rooms: FIVE },
  { at: 69000, label: "탭 전환 — 방이 모두 사라짐", rooms: [] },
  { at: 71000, label: "탭 복귀 — 같은 고양이가 상자 없이 돌아옴(C4)", rooms: FIVE },
  { at: 74000, label: "r5 닫기 — 연출 없이 사라짐(C3)", rooms: FOUR },
  { at: 77000, label: "r1 세션 종료 — 다시 잠(A1)", msg: { type: "removed", session_id: "s1" } },
  { at: 80000, label: "r1 고양이를 마우스로 쥠 — 당황해 버둥거림(D3)", rooms: four({ r1: { held: true, gravity: true } }) },
  ...[
    { x: 0.45, y: 0.75 },
    { x: 0.4, y: 0.5 },
    { x: 0.3, y: 0.25 },
    { x: 0.25, y: 0.05 },
  ].map((at, i) => ({ at: 80500 + i * 250, label: "r1 쥔 채 위로 끌어 올림(D3)", rooms: four({ r1: { at, held: true, gravity: true } }) })),
  { at: 82500, label: "r1 \"놓으면 떨어지기\"를 켠 고양이를 놓음 — 바닥까지 낙하(D4), 착지(D5) 뒤 다시 잠(A1)", rooms: four({ r1: R1_LANDED }) },
  { at: 85000, label: "r3 고양이를 쥐고 위로 옮김(D3)", rooms: four({ r1: R1_LANDED, r3: { ...R3_PLACED, held: true } }) },
  { at: 87000, label: "r3 떨어지기를 끈 고양이를 놓음 — 놓은 자리에 착지(D5) 뒤 Idle(A2)", rooms: four({ r1: R1_LANDED, r3: R3_PLACED }) },
  // 아래 여섯은 쉬는 고양이가 가끔 혼자 하는 유휴 동작이다. 실제로는 창마다 45–75초에 한 번, 한 마리가 하나를 골라 한다.
  // 여기서는 차례로 시킨다. 그동안에도 상황은 Idle(A2)이다 (specs/2026-12-05-idle-acts.md D1·D2·D4)
  { at: 89000, label: "r4 쉬다가 어슬렁 — 걸어갔다가 제자리로 돌아옴", act: { room: "r4", kind: "amble" } },
  { at: 95000, label: "r4 그루밍 — 앞발을 핥음", act: { room: "r4", kind: "groom" } },
  { at: 99000, label: "r4 기지개", act: { room: "r4", kind: "stretch" } },
  { at: 102000, label: "r3 깜빡임", act: { room: "r3", kind: "blink" } },
  { at: 104000, label: "r3 눈길 — 왼쪽, 오른쪽을 차례로 봄", act: { room: "r3", kind: "gaze" } },
  { at: 107000, label: "r3 두리번 — 말풍선 없이 좌우를 살핌. 이 뒤로는 저절로 하는 동작이 가끔 나옴", act: { room: "r3", kind: "look" } },
];

// [의도] 같이 일하는 리듬은 타임라인 뒤에 단추로 본다. 프롬프트 받기·긴 생각 단추가 아래 각본을 r4의 세션 s4에 재생하고,
//        타자·자리 비움·조르기 단추는 방 목록의 값만 바꾼다(main.ts). 위 타임라인은 그대로 둔다
// [이유] specs/2026-12-06-work-rhythm.md A11. 긴 생각(서성임 10초, 조는 생각 40초)과 장난감 쥐(2분 넘은 턴)를 한 각본으로 본다
export const RHYTHM_ROOM = "r4";
const RHYTHM_SESSION = "s4";

/**
 * 프롬프트 하나의 턴을 흉내 내는 각본. at에 프롬프트를 보내 thinkMs 동안 생각한 뒤 Stop하고, 그 턴의 길이 turnMs를 싣는다.
 * from은 그 세션에 앞서 보낸 프롬프트·턴 횟수다. null이면(타임라인의 세션은 횟수를 싣지 않았다) 먼저 0을 기준으로 보낸다.
 */
export function turnScript(at: number, from: { prompts: number; turns: number } | null, thinkMs: number, turnMs: number): Step[] {
  const { prompts, turns } = from ?? { prompts: 0, turns: 0 };
  const steps: Step[] = [];
  if (!from) {
    steps.push({ at, label: "r4 세션이 프롬프트·턴 횟수를 싣기 시작함 — 그대로 Idle(A2)", msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "idle", { prompts, turns }) });
  }
  const long = thinkMs > TUNING.thinkPaceMs ? `. ${TUNING.thinkPaceMs / 1000}초가 넘으면 서성임, ${TUNING.thinkDozeMs / 1000}초가 넘으면 조는 생각` : "";
  steps.push({
    at,
    label: `r4 프롬프트 제출 — 벌떡 일어남(E2) 뒤 Thinking(A3)${long}`,
    msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "thinking", { prompts: prompts + 1, turns }),
  });
  const toy = turnMs >= TUNING.toyTurnMs ? ", 2분 넘게 걸린 턴이라 장난감 쥐를 둠(다음 프롬프트에 치움)" : "";
  steps.push({
    at: at + thinkMs,
    label: `r4 Stop (턴 ${turnMs / 1000}초) — 꼬리 세우기(E1) 뒤 Idle(A2)${toy}`,
    msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "idle", { prompts: prompts + 1, turns: turns + 1, turn_ms: turnMs }),
  });
  return steps;
}

// [의도] 이웃 고양이끼리도 타임라인 뒤에 단추로 본다. 짝 동작 단추는 아래쪽의 좌우 이웃 r3·r4의 쉬는 고양이에게 코 인사나 앞발 톡을
//        시키고(앞발은 r3이 내밂), 바쁜 이웃 단추는 r3의 세션 s3을 75초 동안 생각하게 해 60초가 지나면 오른쪽 옆방 r4의 쉬는 고양이가
//        r3 쪽 벽에서 구경하게 한다. 위 타임라인은 그대로 둔다
// [이유] specs/2026-12-06-neighbor-cats.md A6. 타임라인 끝(87초)에서 r3 고양이는 위쪽에 놓아 둔 채라 배율 1·2에서는 r4와 제자리 높이
//        차이가 칸 한 변보다 커 짝이 아니다(D1). 그래서 짝 동작 각본은 먼저 r3 고양이를 쥐었다 "놓으면 떨어지기"로 바닥에 내려놓는다
export const NEIGHBOR_ROOMS = { west: "r3", east: "r4" } as const;
// 바닥에 내려놓은 r3 고양이의 자리. 가로는 놓아 둔 그대로다
const R3_FLOOR: Partial<Room> = { at: { x: R3_PLACED.at!.x, y: 1 }, gravity: true };
// 내려놓은 고양이가 낙하·착지를 마치고 다시 쉬도록 짝 동작을 시키기 전에 두는 시간(ms)
const LANDED_MS = 2000;

/**
 * 짝 동작 각본. r3 고양이에게 짝 동작 kind를 시킨다. floored가 거짓이면 먼저 at에 r3 고양이를 쥐고 0.5초 뒤 바닥에 놓아(낙하·착지)
 * 그 뒤에 시킨다. 짝(r4)이 쉬고 있지 않으면 엔진이 시킨 것을 흘려보낸다
 */
export function pairScript(at: number, kind: PairKind, floored: boolean): Step[] {
  const name = kind === "boop" ? "코 인사" : "앞발 톡(r3이 앞발을 내밂)";
  const ask = (when: number): Step => ({
    at: when,
    label: `r3·r4 짝 동작 ${name} — 둘이 분할선 쪽 벽까지 달려가 마주 보고 ${TUNING.pairMs / 1000}초 한 뒤 달려 돌아옴`,
    act: { room: NEIGHBOR_ROOMS.west, kind },
  });
  if (floored) return [ask(at)];
  return [
    { at, label: "r3 고양이를 쥠(D3) — r4와 짝이 되도록 바닥에 내려놓음", rooms: four({ r1: R1_LANDED, r3: { ...R3_PLACED, held: true, gravity: true } }) },
    { at: at + 500, label: "r3 고양이를 놓음 — 바닥까지 낙하(D4), 착지(D5). 이제 r4와 높이가 같아 짝", rooms: four({ r1: R1_LANDED, r3: R3_FLOOR }) },
    ask(at + 500 + LANDED_MS),
  ];
}

/** 바쁜 이웃 각본. at에 r3의 세션 s3이 생각을 시작해 75초 뒤 Stop한다. */
export function busyScript(at: number): Step[] {
  const busy = TUNING.watchBusyMs;
  return [
    { at, label: `r3 프롬프트 제출 — Thinking(A3). ${busy / 1000}초 동안 쉬지 않으면 오른쪽 옆방 r4가 구경하러 감`, msg: session("s3", NEIGHBOR_ROOMS.west, "thinking") },
    { at: at + busy, label: `r3이 쉬지 않은 지 ${busy / 1000}초 — r4의 쉬는 고양이가 r3 쪽 벽까지 달려가 그쪽을 보고 앉음` },
    { at: at + busy + 15_000, label: "r3 Stop — 깜빡임(E1) 뒤 Idle(A2). r4는 달려 돌아옴", msg: session("s3", NEIGHBOR_ROOMS.west, "idle") },
  ];
}
