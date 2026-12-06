// 스펙: specs/2026-12-04-stage1-3-leftovers.md
// A2 `failures`가 늘어난 `session` 메시지 뒤 약 1초 동안 그 방에 `bubble_bang`이 그려지고,
//    그동안 고양이의 동작·프레임·자리는 띄우지 않았을 때와 같다.
//    스냅숏, 처음 보는 세션, `failures`가 없는 녹화에서는 그려지지 않는다
// A3 A3에서는 `bubble_dots` 대신 `bubble_bang`이 그려지고, A6·A7·A9·B1·C1·C2에서는 더 그려지지 않는다
// D6 `!`는 상황을 바꾸지 않고 덧그린다. 방이 보이지 않을 때 온 실패는 나중에도 띄우지 않는다
// 스펙: specs/2026-12-06-work-variety.md
// A3 A4의 네 그림(꾹꾹이, 킁킁, 위 보기, 상자) 모두에 `!`가 뜬다. 그래서 첫 테스트를 도구 갈래마다 돌린다
import { expect, it } from "vitest";
import recorded from "../../experiments/07-hook-latency/two-sessions.broker.jsonl?raw";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import type { BrokerMessage, Room, SessionMessage, Sprite, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 입주 연출(C1)이 끝나고 한참 뒤의 시각
const T0 = oneShotMs("C1", FRAME_MS) + 1000;

const bangs = (sprites: Sprite[]) => sprites.filter((s) => s.name === "bubble_bang");
const props = (sprites: Sprite[]) => sprites.filter((s) => s.kind === "prop").map((s) => s.name);

/** 방 r1에 세션 s1이 first의 모습으로 자리 잡은 World. T0에 한 번 그려 둔 상태다. */
function settled(first: SessionMessage, stage: Room[] = rooms("r1")): World {
  const w = world();
  w.setRooms(stage, 0);
  w.apply(first);
  w.frame(T0, 1);
  return w;
}

/** T0 + from 뒤부터 T0 + to까지 공유 타이머 간격으로 그린 표본들. */
function samples(w: World, from: number, to: number) {
  const out = [];
  for (let t = T0 + from + STEP; t <= T0 + to; t += STEP) out.push({ t, ...w.frame(t, 1) });
  return out;
}

for (const tool of [undefined, "read", "web", "shell", "edit"] as const) {
  it(`실패가 늘면 그 방에 !가 약 1초 떴다 사라지고, 그동안 상황은 그대로다 (도구 ${tool ?? "없음"})`, () => {
    const w = settled(session("s1", "r1", "working", { tool }));
    expect(bangs(w.frame(T0, 1).sprites)).toEqual([]);

    w.apply(session("s1", "r1", "working", { failures: 1, tool }));
    const shown = samples(w, 0, 4000);
    const on = shown.map((s) => bangs(s.sprites).length);
    // 첫 표본부터 이어서 뜨고, 한 번 사라지면 다시 뜨지 않는다
    expect(on[0]).toBe(1);
    const count = on.indexOf(0);
    expect(on.slice(0, count).every((n) => n === 1)).toBe(true);
    expect(on.slice(count).every((n) => n === 0)).toBe(true);
    expect(count * STEP).toBeGreaterThanOrEqual(500);
    expect(count * STEP).toBeLessThanOrEqual(2000);
    expect(new Set(shown.map((s) => s.rooms[0].situation))).toEqual(new Set(["A4"]));
  });
}

it("우다다 고양이는 !가 떠도 달리던 대로 달리고, !는 고양이를 따라가며 함께 뒤집힌다", () => {
  // 방이 좁아 1초 안에 벽에서 돌아선다
  const narrow: Room[] = [{ runtime_id: "r1", rect: { ...RECTS.r1, w: 120 } }];
  const running = () => settled(session("s1", "r1", "working", { zoomies: true }), narrow);
  const plain = running();
  const failed = running();
  failed.apply(session("s1", "r1", "working", { zoomies: true, failures: 1 }));

  const cat = (sprites: Sprite[]) => sprites.find((s) => s.kind === "cat")!;
  const a = samples(plain, 0, 1500);
  const b = samples(failed, 0, 1500);
  const flips = new Set<boolean>();
  const width = atlas.props.bubble_bang[0].length;
  b.forEach((sample, i) => {
    expect(cat(sample.sprites)).toEqual(cat(a[i].sprites));
    for (const bang of bangs(sample.sprites)) {
      const body = cat(sample.sprites);
      expect(bang.flip).toBe(body.flip);
      expect(bang.x).toBeGreaterThanOrEqual(body.x);
      expect(bang.x + width).toBeLessThanOrEqual(body.x + atlas.cell);
      flips.add(bang.flip);
    }
  });
  expect(flips).toEqual(new Set([false, true]));
});

it("Thinking에서는 ... 대신 !가 뜨고, 끝나면 ...로 돌아온다", () => {
  const w = settled(session("s1", "r1", "thinking"));
  expect(props(w.frame(T0, 1).sprites)).toEqual(["bubble_dots"]);

  w.apply(session("s1", "r1", "thinking", { failures: 1 }));
  const shown = samples(w, 0, 4000);
  expect(props(shown[0].sprites)).toEqual(["bubble_bang"]);
  expect(props(shown.at(-1)!.sprites)).toEqual(["bubble_dots"]);
  for (const sample of shown) expect(props(sample.sprites).length).toBe(1);
});

it("실패 직후 Thinking으로 바뀌어도 !는 끊기지 않고 하나만 그려진다", () => {
  for (const drawBetween of [false, true]) {
    const w = settled(session("s1", "r1", "working"));
    // 실제 순서: PostToolUseFailure의 메시지 13–45ms 뒤에 PostToolBatch의 메시지가 온다
    w.apply(session("s1", "r1", "working", { failures: 1 }));
    if (drawBetween) expect(bangs(w.frame(T0 + 10, 1).sprites).length).toBe(1);
    w.apply(session("s1", "r1", "thinking", { failures: 1 }));

    const shown = samples(w, 0, 500);
    for (const sample of shown) {
      expect(sample.rooms[0].situation, String(drawBetween)).toBe("A3");
      expect(props(sample.sprites), String(drawBetween)).toEqual(["bubble_bang"]);
    }
  }
});

it("권한 대기·권한 지연·Error 루프·옆방 소음 짜증 중에는 띄우지 않고, 끝난 뒤에 뒤늦게 띄우지도 않는다", () => {
  const cases: [string, SessionMessage][] = [
    ["A6", session("s1", "r1", "permission_wait")],
    ["A7", session("s1", "r1", "permission_late")],
    ["A9", session("s1", "r1", "working", { error_loop: true })],
    ["B1", session("s1", "r1", "working", { annoyed: true })],
  ];
  for (const [situation, first] of cases) {
    const plain = settled(first);
    const failed = settled(first);
    expect(plain.frame(T0, 1).rooms[0].situation).toBe(situation);
    failed.apply({ ...first, failures: 1 });
    const a = samples(plain, 0, 250);
    const b = samples(failed, 0, 250);
    // 그 뒤 조용한 작업으로 바뀐다
    plain.apply(session("s1", "r1", "working"));
    failed.apply(session("s1", "r1", "working", { failures: 1 }));
    a.push(...samples(plain, 250, 2000));
    b.push(...samples(failed, 250, 2000));
    expect(b.map((s) => s.sprites), situation).toEqual(a.map((s) => s.sprites));
  }
});

it("입주(C1)와 두리번(C2) 중에 온 실패는 띄우지 않는다", () => {
  // C1: 방이 생긴 직후
  const born = () => {
    const w = world();
    w.setRooms(rooms("r1"), T0);
    w.apply(session("s1", "r1", "working"));
    return w;
  };
  // C2: 새 방이 생기며 좁아진 직후
  const shrunk = () => {
    const w = settled(session("s1", "r1", "working"));
    w.setRooms([{ runtime_id: "r1", rect: { ...RECTS.r1, w: 197 } }, { runtime_id: "r5", rect: { ...RECTS.r1, x: 203, w: 197 } }], T0);
    return w;
  };
  for (const [situation, make] of [["C1", born], ["C2", shrunk]] as const) {
    const plain = make();
    const failed = make();
    expect(plain.frame(T0, 1).rooms.find((r) => r.runtime_id === "r1")!.situation).toBe(situation);
    failed.frame(T0, 1);
    failed.apply(session("s1", "r1", "working", { failures: 1 }));
    expect(samples(failed, 0, 4000).map((s) => s.sprites), situation).toEqual(samples(plain, 0, 4000).map((s) => s.sprites));
  }
});

it("스냅숏, 처음 보는 세션, 값이 같거나 준 메시지, 필드가 없는 메시지는 띄우지 않는다", () => {
  const quiet: [string, (w: World) => void][] = [
    ["스냅숏", (w) => w.apply({ type: "snapshot", sessions: [session("s1", "r1", "working", { failures: 5 })] })],
    ["처음 보는 세션", (w) => w.apply(session("s2", "r1", "working", { failures: 2 }))],
    ["같은 값", (w) => w.apply(session("s1", "r1", "working", { failures: 3 }))],
    ["준 값", (w) => w.apply(session("s1", "r1", "working", { failures: 1 }))],
    [
      "필드 없음",
      (w) => {
        const old = session("s1", "r1", "working");
        delete old.failures;
        w.apply(old);
      },
    ],
  ];
  for (const [name, send] of quiet) {
    const w = settled(session("s1", "r1", "working", { failures: 3 }));
    send(w);
    for (const sample of samples(w, 0, 2000)) expect(bangs(sample.sprites), name).toEqual([]);
  }
});

it("failures가 없는 녹화된 브로커 출력에 창을 짝지어 넣어도 !는 한 번도 나오지 않는다", () => {
  const states: { t: number; state: BrokerMessage }[] = recorded
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
    .filter((line) => line.state);
  const paneOf: Record<string, string> = {};
  const w = world();
  w.setRooms(rooms("r1", "r2"), states[0].t - T0);
  const seen = new Set<string>();
  for (const { t, state } of states) {
    if (state.type === "session") paneOf[state.session_id] ??= Object.keys(paneOf).length === 0 ? "r1" : "r2";
    w.apply(state.type === "session" ? { ...state, pane: { runtime_id: paneOf[state.session_id] } } : state);
    const frame = w.frame(t, 1);
    for (const room of frame.rooms) seen.add(room.situation);
    expect(bangs(frame.sprites)).toEqual([]);
  }
  // 녹화가 실제로 그려졌는지: 도구를 쓰는 구간이 있다
  expect(seen).toContain("A4");
});

it("세션이 지워지고 같은 방에 새 세션이 오면 !가 넘어가지 않는다", () => {
  const w = settled(session("s1", "r1", "working"));
  w.apply(session("s1", "r1", "working", { failures: 1 }));
  expect(bangs(w.frame(T0 + STEP, 1).sprites).length).toBe(1);

  w.apply({ type: "removed", session_id: "s1" });
  w.apply(session("s2", "r1", "working", { failures: 0 }));
  expect(bangs(w.frame(T0 + 2 * STEP, 1).sprites)).toEqual([]);
});

it("방이 보이지 않을 때 온 실패는 방이 돌아와도 뜨지 않는다", () => {
  const w = settled(session("s1", "r1", "working"));
  // 탭 전환으로 방이 사라진 동안 실패가 온다
  w.setRooms([], T0 + STEP);
  w.apply(session("s1", "r1", "working", { failures: 1 }));
  for (let t = T0 + 2 * STEP; t < T0 + 3000; t += STEP) expect(w.frame(t, 1).sprites).toEqual([]);

  w.setRooms(rooms("r1"), T0 + 3000);
  const back = w.frame(T0 + 3000, 1);
  expect(back.rooms[0].situation).toBe("A4");
  expect(bangs(back.sprites)).toEqual([]);
});
