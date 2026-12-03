// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A5 `snapshot`은 세션 전체를 바꾸고, `session`은 그 세션을 통째로 바꾸고, `removed` 뒤 그 방은 수면이다.
//    `pane` 없는 세션은 그리지 않는다. 녹화된 실제 브로커 출력(`experiments/07-hook-latency/two-sessions.broker.jsonl`)을
//    그대로 넣어도 적용된다
import { expect, it } from "vitest";
import recorded from "../../experiments/07-hook-latency/two-sessions.broker.jsonl?raw";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import type { BrokerMessage } from "../src/world";
import { rooms, session, world } from "./fixtures";

// 입주 연출(C1)이 끝난 뒤의 시각
const AFTER_BOX = oneShotMs("C1", FRAME_MS) + 1;

function situations(w: ReturnType<typeof world>, t: number): Record<string, string> {
  return Object.fromEntries(w.frame(t, 1).rooms.map((r) => [r.runtime_id, r.situation]));
}

it("snapshot은 세션 전체를 바꾼다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2"), 0);
  w.apply({ type: "snapshot", sessions: [session("s1", "r1", "thinking")] });
  expect(situations(w, AFTER_BOX)).toEqual({ r1: "A3", r2: "A1" });
  w.apply({ type: "snapshot", sessions: [session("s2", "r2", "working")] });
  expect(situations(w, AFTER_BOX)).toEqual({ r1: "A1", r2: "A4" });
});

it("session은 그 세션을 통째로 바꾼다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2"), 0);
  w.apply(session("s1", "r1", "working", { zoomies: true }));
  w.apply(session("s2", "r2", "thinking"));
  expect(situations(w, AFTER_BOX)).toEqual({ r1: "A5", r2: "A3" });
  w.apply(session("s1", "r1", "working"));
  expect(situations(w, AFTER_BOX)).toEqual({ r1: "A4", r2: "A3" });
});

it("removed 뒤 그 방은 수면이다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "thinking"));
  w.apply({ type: "removed", session_id: "s1" });
  expect(situations(w, AFTER_BOX)).toEqual({ r1: "A1" });
});

it("pane 없는 세션은 그리지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", null, "thinking"));
  const frame = w.frame(AFTER_BOX, 1);
  expect(frame.rooms).toEqual([{ runtime_id: "r1", situation: "A1", palette: "ginger_white" }]);
  expect(frame.sprites.map((s) => s.name)).toEqual(["sleep_curl"]);
});

// 녹화 파일은 hook 줄과 브로커 출력 줄(`state`)이 번갈아 나온다. 실제 세션이라 `pane`은 모두 null이다
const STATES: { t: number; state: BrokerMessage }[] = recorded
  .split("\n")
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line))
  .filter((line) => line.state);

it("녹화된 브로커 출력을 그대로 넣으면 창과 짝이 없어 모든 방이 잔다", () => {
  expect(STATES.length).toBe(14);
  const w = world();
  const t0 = STATES[0].t - AFTER_BOX;
  w.setRooms(rooms("r1", "r2"), t0);
  for (const { t, state } of STATES) {
    w.apply(state);
    expect(situations(w, t)).toEqual({ r1: "A1", r2: "A1" });
  }
});

it("녹화된 출력에 창만 짝지어 넣으면 phase대로 상황이 바뀌고 removed 뒤에는 잔다", () => {
  const paneOf: Record<string, string> = {
    "f13c6023-6e0e-4b7d-a888-ca03ca1b07e2": "r1",
    "78eb7f1a-8382-4396-ab28-13f0a878034b": "r2",
  };
  const w = world();
  const t0 = STATES[0].t - AFTER_BOX;
  w.setRooms(rooms("r1", "r2"), t0);
  const seen: Record<string, string[]> = { r1: [], r2: [] };
  for (const { t, state } of STATES) {
    w.apply(state.type === "session" ? { ...state, pane: { runtime_id: paneOf[state.session_id] } } : state);
    for (const [room, situation] of Object.entries(situations(w, t))) {
      if (seen[room].at(-1) !== situation) seen[room].push(situation);
    }
  }
  // r1: 대기 → 생각 → 도구 → 생각 → 턴 완료(깜빡임) → 대기 → 종료. r2는 세션이 붙기 전에 자고, 도구 뒤에 권한 대기가 낀다
  expect(seen.r1).toEqual(["A2", "A3", "A4", "A3", "E1", "A2", "A1"]);
  expect(seen.r2).toEqual(["A1", "A2", "A3", "A4", "A6", "A4", "A3", "E1", "A2", "A1"]);
});
