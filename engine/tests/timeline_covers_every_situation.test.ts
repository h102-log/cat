// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A11 가짜 이벤트 타임라인을 재생하면 A1–A7·A9·B1–B3·C1–C4·E1이 모두 한 번 이상 나오고,
//     주 세션 `Stop` 뒤 서브에이전트가 도는 구간은 Idle이 아니다
// 스펙: specs/2026-12-05-cat-gravity.md
// A7 플레이그라운드 타임라인에 쥠(D3)·낙하(D4)·착지(D5)가 나온다
// 스펙: specs/2026-12-05-idle-acts.md
// A9 플레이그라운드 타임라인에 여섯 동작이 한 번씩 나온다
//   [바꿈 2026-12-09] 동작이 열한 가지가 되어 열한 동작이 한 번씩 나온다 (specs/2026-12-09-livelier-resting-and-working-cats.md D3)
import { expect, it } from "vitest";
import { TIMELINE } from "../playground/timeline";
import { IDLE_ACTS } from "../src/situation";
import { SHARED_FPS } from "../src/timing";
import type { Room, RoomState } from "../src/world";
import { world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;

/** 타임라인을 공유 타이머 간격으로 재생하며 표본마다 방의 상황을 적는다. dice는 유휴 동작의 난수다. */
function replay(dice: () => number = () => 0): { t: number; rooms: RoomState[] }[] {
  let pick = 0;
  // 방마다 다른 팔레트가 돌아가며 배정되게 한다
  const w = world(() => (pick++ % 4) / 4, dice);
  const log: { t: number; rooms: RoomState[] }[] = [];
  let next = 0;
  for (let t = 0; t <= TIMELINE.at(-1)!.at + 5000; t += STEP) {
    for (; next < TIMELINE.length && TIMELINE[next].at <= t; next++) {
      const step = TIMELINE[next];
      if (step.rooms) w.setRooms(step.rooms, t);
      if (step.msg) w.apply(step.msg);
      if (step.act) w.ask(step.act.room, step.act.kind);
    }
    log.push({ t, rooms: w.frame(t, 1).rooms });
  }
  return log;
}

const log = replay();
const of = (rooms: RoomState[], id: string) => rooms.find((r) => r.runtime_id === id);

it("시간 순서로 적혀 있고 단계마다 설명이 있다", () => {
  expect(TIMELINE.length).toBeGreaterThan(0);
  TIMELINE.forEach((step, i) => {
    expect(step.label).not.toBe("");
    if (i > 0) expect(step.at).toBeGreaterThanOrEqual(TIMELINE[i - 1].at);
  });
});

it("A1–A7·A9·B1–B3·C1·C2·D3–D5·E1이 모두 한 번 이상 나온다", () => {
  const shown = new Set(log.flatMap((entry) => entry.rooms.map((r) => r.situation)));
  expect([...shown].sort()).toEqual(["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A9", "B1", "B2", "B3", "C1", "C2", "D3", "D4", "D5", "E1"]);
});

// 스펙: specs/2026-12-07-always-floor-no-gravity-menu.md D2 — 놓인 고양이는 늘 바닥으로 떨어진다
it("D3–D5: 쥐었다 놓은 방은 모두 쥠 → 낙하 → 착지 순서로 나오고 하던 상황으로 돌아간다", () => {
  const held = TIMELINE.flatMap((step) => (step.rooms ?? []).filter((room) => room.held).map((room) => room.runtime_id));
  const after = (id: string) => {
    const seen = log.flatMap((entry) => of(entry.rooms, id)?.situation ?? []);
    const order = seen.filter((situation, i) => situation !== seen[i - 1]);
    return order.slice(order.indexOf("D3") - 1);
  };
  const falls = [...new Set(held)].map(after);
  expect(falls.length).toBeGreaterThanOrEqual(2);
  for (const order of falls) expect(order.at(-1)).toBe(order[0]);
  expect(falls.map((order) => order.slice(1, -1).join(" ")).sort()).toEqual(["D3 D4 D5", "D3 D4 D5"]);
});

it("유휴 동작 열한 가지가 한 번씩 나오고, 그동안 그 방의 상황은 Idle(A2)이다", () => {
  const acting = log.flatMap((entry) => entry.rooms.flatMap((room) => (room.act ? [{ t: entry.t, room }] : [])));
  // 같은 방의 같은 동작이 틱마다 이어지면 한 번이다
  const runs = acting.filter(({ t, room }, i) => {
    const before = acting[i - 1];
    return !before || before.room.runtime_id !== room.runtime_id || before.room.act !== room.act || t - before.t > STEP;
  });
  expect(runs.map(({ room }) => room.act).sort()).toEqual([...IDLE_ACTS].sort());
  expect(new Set(acting.map(({ room }) => room.situation))).toEqual(new Set(["A2"]));
  // 타임라인이 시킨 동작이다. 시킨 방에서 나온다
  const asked = TIMELINE.flatMap((step) => (step.act ? [`${step.act.room} ${step.act.kind}`] : []));
  expect(runs.map(({ room }) => `${room.runtime_id} ${room.act}`)).toEqual(asked);
});

// 스펙: specs/2026-12-09-livelier-resting-and-working-cats.md
// 시킨 동작은 창마다 한 마리라 앞 동작을 그만두게 한다. 플레이그라운드(난수는 Math.random)에서 앞 동작이 끊기지 않아야 한다
it("시킨 유휴 동작은 앞 동작을 끊지 않는다: 어슬렁·자리 옮기기가 가장 많이 걸어도 다음 동작 전에 끝나고, 그 사이 달려 돌아오는 고양이가 없다", () => {
  // 난수가 늘 큰 값이면 걸음 수가 가장 많다. 저절로 하는 첫 차례는 재생이 끝난 뒤에 온다
  const longest = replay(() => 0.999);
  const first = TIMELINE.find((step) => step.act)!.at;
  const acting = longest.flatMap((entry) => entry.rooms.flatMap((room) => (room.act ? [{ t: entry.t, room }] : [])));
  const runs = acting.filter(({ t, room }, i) => {
    const before = acting[i - 1];
    return !before || before.room.runtime_id !== room.runtime_id || before.room.act !== room.act || t - before.t > STEP;
  });
  const asked = TIMELINE.flatMap((step) => (step.act ? [`${step.act.room} ${step.act.kind}`] : []));
  expect(runs.map(({ room }) => `${room.runtime_id} ${room.act}`)).toEqual(asked);
  expect(longest.filter((entry) => entry.t >= first).flatMap((entry) => entry.rooms.filter((room) => room.dash))).toEqual([]);
});

// 스펙: specs/2026-12-04-stage1-3-leftovers.md
// A5 타임라인의 단발 오류 단계에서 약 1초 동안 `bubble_bang`이 하나 그려지고 그 방은 A9가 아니다.
//    직후 Thinking으로 바뀌어도 끊기지 않는다
it("A8: 단발 오류 단계에서 그 방에 !가 약 1초 이어서 뜨고, 그 사이 Thinking으로 바뀐다", () => {
  const failed = TIMELINE.flatMap((step) => (step.msg?.type === "session" && Number(step.msg.failures) > 0 ? [{ at: step.at, msg: step.msg }] : []));
  expect(failed.length).toBeGreaterThan(0);
  const room = failed[0].msg.pane!.runtime_id;

  // 그 방에 그린 것만 보려고 같은 타임라인을 방의 사각형과 함께 다시 재생한다
  let pick = 0;
  const w = world(() => (pick++ % 4) / 4);
  let stage: Room[] = [];
  let next = 0;
  const during: string[] = [];
  for (let t = 0; t <= failed[0].at + 3000; t += STEP) {
    for (; next < TIMELINE.length && TIMELINE[next].at <= t; next++) {
      const step = TIMELINE[next];
      if (step.rooms) {
        stage = step.rooms;
        w.setRooms(step.rooms, t);
      }
      if (step.msg) w.apply(step.msg);
    }
    const frame = w.frame(t, 1);
    const { rect } = stage.find((r) => r.runtime_id === room)!;
    const bangs = frame.sprites.filter((s) => s.name === "bubble_bang" && s.x >= rect.x && s.x < rect.x + rect.w && s.y >= rect.y && s.y < rect.y + rect.h);
    expect(bangs.length).toBeLessThanOrEqual(1);
    if (bangs.length === 1) during.push(of(frame.rooms, room)!.situation);
  }
  expect(during.length * STEP).toBeGreaterThanOrEqual(500);
  expect(during.length * STEP).toBeLessThanOrEqual(2000);
  expect(during).not.toContain("A9");
  expect(during[0]).not.toBe("A3");
  expect(during.at(-1)).toBe("A3");
});

it("C4: 사라졌다 돌아온 방은 같은 팔레트이고 상자가 다시 떨어지지 않는다", () => {
  const ids = [...new Set(log.flatMap((entry) => entry.rooms.map((r) => r.runtime_id)))];
  const returned = ids.filter((id) => {
    const present = log.map((entry) => of(entry.rooms, id) !== undefined);
    const firstGone = present.indexOf(false, present.indexOf(true));
    return firstGone !== -1 && present.indexOf(true, firstGone) !== -1;
  });
  expect(returned.length).toBeGreaterThan(0);
  for (const id of returned) {
    const present = log.map((entry) => of(entry.rooms, id) !== undefined);
    const gone = present.indexOf(false, present.indexOf(true));
    const back = present.indexOf(true, gone);
    expect(of(log[back].rooms, id)!.palette).toBe(of(log[gone - 1].rooms, id)!.palette);
    for (const entry of log.slice(back)) expect(of(entry.rooms, id)?.situation).not.toBe("C1");
  }
});

it("C3: 닫힌 방은 다른 방이 남아 있는 동안 그려지지 않는다", () => {
  const last = log.at(-1)!.rooms.map((r) => r.runtime_id);
  const ever = new Set(log.flatMap((entry) => entry.rooms.map((r) => r.runtime_id)));
  expect(last.length).toBeGreaterThan(0);
  expect([...ever].filter((id) => !last.includes(id)).length).toBeGreaterThan(0);
});

it("주 세션 Stop 뒤 서브에이전트가 도는 구간은 Idle이 아니다", () => {
  const sessions = TIMELINE.flatMap((step) => (step.msg?.type === "session" ? [{ at: step.at, msg: step.msg }] : []));
  const withSubagent = sessions.filter(({ msg }) => Number(msg.subagents) > 0);
  expect(withSubagent.length).toBeGreaterThan(0);
  for (const { at, msg } of withSubagent) {
    const until = sessions.find((next) => next.at > at && next.msg.session_id === msg.session_id)!.at;
    const during = log.filter((entry) => entry.t >= at && entry.t < until).map((entry) => of(entry.rooms, msg.pane!.runtime_id)!.situation);
    expect(during.length).toBeGreaterThan(0);
    expect(during).not.toContain("A2");
    expect(during).not.toContain("E1");
  }
});
