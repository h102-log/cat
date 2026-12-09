// 스펙: specs/2026-12-07-text-cat-tower.md
// A6 쉬는 방 고양이는 유휴 동작 차례에 그 방의 글자 줄을 건너뛰어 올라가 마지막 줄에 식빵 자세로 눌러앉는다. 그동안 방의 상황은
//    A2 그대로이고 1분 멈춤 시계를 다시 세지 않는다. 다음 차례에는 다른 줄로 건너뛰거나 그 자리에서 제자리 동작을 한다
// A11 글자 줄 위에 있는 고양이의 `spots`에는 가로 자리와 함께 높이 y(바닥에서 위로 잰 도트)가 실린다
// D2 사용자가 "올라가서 눌러앉기"를 골랐다. 유휴 동작 차례의 반(시작값)은 혼자 하는 동작 대신 글자 줄로 건너뛴다
// D5 새 그림 없이 웅크림·뜀(pounce)과 착지(land_squash)로 그린다
import { expect, it } from "vitest";
import { climbMs, climbOf, route, FLOOR, shelvesOf } from "../src/perch";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { atlas, rooms, session, world } from "./fixtures";
import { body, FEET, fixed, HOME, host, LIFTS, liftOf, STAIRS, STEP, until } from "./tower";

// 상자에서 나와 쉬기 시작하는 시각과, 그 뒤 1분이 지나 멈춘 때
const RESTING = oneShotMs("C1", FRAME_MS);
const PAUSED = RESTING + TUNING.restPauseMs + 1000;

/** 방 r1에 쉬는 세션과 계단 모양의 글자 줄을 둔 창. */
function tower(dice: () => number = () => 0): World {
  const w = world(() => 0, dice);
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "idle"));
  w.setLedges("s1", fixed(STAIRS));
  return w;
}

const room = (frame: Frame) => frame.rooms[0];

it("A6·D5: 시키면 바닥에서 웅크렸다 글자 줄로 건너뛰어 올라가 마지막 줄에 식빵 자세로 눌러앉는다", () => {
  const w = tower();
  host(w, 0, RESTING + 500, 1, () => {});
  const start = RESTING + 500;
  w.ask("r1", "climb");
  // 굴림이 0이면 두 번 건너뛰어 둘째 줄의 가장 가까운 자리에 닿는다
  const stops = route(FLOOR, shelvesOf(STAIRS, HOME.x, FEET, 1), { lo: -HOME.x, hi: HOME.x, top: HOME.y }, atlas.cell, () => 0);
  expect(stops).toEqual([{ x: 0, lift: LIFTS[0] }, { x: 12, lift: LIFTS[1] }]);
  const total = climbMs(climbOf(FLOOR, stops, start, HOME.y), FRAME_MS);

  const names = new Set<string>();
  let last: { x: number; y: number } | undefined;
  let highest = 0;
  host(w, start, start + total, 1, (frame) => {
    // 오르는 동안에도 방의 상황은 Idle이고, 호스트는 초당 30번까지 표본을 뜬다
    expect(room(frame)).toMatchObject({ situation: "A2", climb: true });
    expect(room(frame).perch).toBeUndefined();
    expect(frame.smooth).toBe(true);
    expect(frame.pace).toBeCloseTo(1000 / TUNING.moveFps);
    const cat = body(frame)!;
    names.add(cat.name);
    // 한 표본에 멀리 건너뛰지 않는다 (초당 15번으로 묶은 뜀의 한 걸음)
    if (last) expect(Math.hypot(cat.x - last.x, cat.y - last.y)).toBeLessThanOrEqual(40);
    last = { x: cat.x, y: cat.y };
    highest = Math.max(highest, liftOf(cat));
  });
  expect([...names].sort()).toEqual(["land_squash", "pounce"]);
  // 둘째 줄보다 조금 높이 떴다가 내려앉는다
  expect(highest).toBeGreaterThan(LIFTS[1]);

  const frame = w.frame(start + total, 1);
  expect(room(frame)).toMatchObject({ situation: "A2", perch: true });
  expect(room(frame).climb).toBeUndefined();
  expect(body(frame)).toMatchObject({ name: "idle_loaf", x: HOME.x + 12, y: HOME.y - LIFTS[1], flip: false });
  // 발 높이가 둘째 줄의 윗변이다
  expect(body(frame)!.y + atlas.floor).toBe(STAIRS[1].y);
});

it("A11: 글자 줄 위에 있는 동안 spots에 높이가 실리고, 바닥의 제자리에서는 실리지 않는다", () => {
  const w = tower();
  host(w, 0, RESTING + 500, 1, (frame) => expect(frame.spots).toEqual([]));
  w.ask("r1", "climb");
  const seen: number[] = [];
  const { t } = until(w, RESTING + 500, RESTING + 5000, 1, (frame) => {
    const cat = body(frame)!;
    const spot = frame.spots[0];
    if (liftOf(cat) > 0) {
      // 그려진 몸의 자리 그대로다
      expect(spot).toEqual({ runtime_id: "r1", x: cat.x - HOME.x, y: liftOf(cat) });
      seen.push(spot.y!);
    } else if (cat.x !== HOME.x) {
      expect(spot).toEqual({ runtime_id: "r1", x: cat.x - HOME.x });
    } else {
      expect(spot).toBeUndefined();
    }
    return room(frame).perch === true;
  });
  expect(seen.length).toBeGreaterThan(5);
  expect(w.frame(t + STEP, 1).spots).toEqual([{ runtime_id: "r1", x: 12, y: LIFTS[1] }]);
});

it("A6: 올라앉아도 1분 멈춤 시계를 다시 세지 않는다 — 멈춰 있던 고양이는 올라앉은 뒤에도 그림이 바뀌지 않는다", () => {
  const w = tower();
  host(w, 0, PAUSED, 1, () => {});
  // 멈춘 고양이는 다음 유휴 동작 차례까지 그림이 바뀌지 않는다
  const before = w.frame(PAUSED, 1);
  expect(before.changed).toBe(false);
  w.ask("r1", "climb");
  const { t } = until(w, PAUSED, PAUSED + 5000, 1, (frame) => room(frame).perch === true);
  const rested = w.frame(t + STEP, 1);
  expect(body(rested)).toMatchObject({ name: "idle_loaf" });
  // 그 뒤로 다음 유휴 동작 차례 전까지는 입력이 없으면 같은 그림이다
  expect(rested.next).toBeGreaterThan(t + STEP);
  let changes = 0;
  host(w, t + 2 * STEP, Math.min(rested.next, t + 30_000), 1, (frame) => {
    if (frame.changed) changes++;
    expect(frame.smooth).toBe(false);
  });
  expect(changes).toBe(0);
});

it("A6·D2: 유휴 동작 차례의 굴림이 0.5 이상이면 저절로 올라가고, 다음 차례에는 다른 줄로 건너뛴다", () => {
  // 굴림이 늘 큰 값이면 차례마다 글자 줄로 건너뛴다
  const w = tower(() => 0.999);
  const first = until(w, 0, 3 * 60_000, 1, (frame) => room(frame).climb === true);
  // 첫 차례는 쉬기 시작한 뒤 45–75초 사이다
  expect(first.t).toBeGreaterThanOrEqual(TUNING.idleGapMs[0]);
  const up = until(w, first.t, first.t + 5000, 1, (frame) => room(frame).perch === true);
  const where = body(w.frame(up.t + STEP, 1))!;
  expect(liftOf(where)).toBeGreaterThan(0);
  // 다음 차례에는 올라앉은 자리에서 다른 줄로 건너뛴다. 바닥으로 내려오지 않는다
  // [바꿈 2026-12-09] 차례를 마친 뒤의 간격이 45–75초(idleGapMs)에서 10–20초(idleChainGapMs)로 바뀌었다. 하한 45초 → 10초
  //   (specs/2026-12-09-livelier-resting-and-working-cats.md D1·D2)
  const again = until(w, up.t + STEP, up.t + 3 * 60_000, 1, (frame) => room(frame).climb === true);
  expect(again.t - up.t).toBeGreaterThanOrEqual(TUNING.idleChainGapMs[0]);
  let lowest = Infinity;
  const there = until(w, again.t, again.t + 5000, 1, (frame) => {
    lowest = Math.min(lowest, liftOf(body(frame)!));
    return room(frame).perch === true;
  });
  expect(lowest).toBeGreaterThanOrEqual(TUNING.perchMinLiftDots);
  const now = body(w.frame(there.t + STEP, 1))!;
  expect(now.y).not.toBe(where.y);
});

it("A6: 굴림이 0.5보다 작은 차례에는 올라앉은 자리에서 제자리 동작을 한다(어슬렁은 하지 않는다)", () => {
  // 시킨 건너뛰기는 굴림 0으로 둘째 줄에 닿는다. 그 뒤의 차례들은 굴림 0이라 혼자 하는 동작이고, 줄 위에서는 어슬렁이 빠져 그루밍이다
  const w = tower();
  host(w, 0, RESTING + 500, 1, () => {});
  w.ask("r1", "climb");
  const up = until(w, RESTING + 500, RESTING + 5000, 1, (frame) => room(frame).perch === true);
  const acted = until(w, up.t, up.t + 3 * 60_000, 1, (frame) => room(frame).act !== undefined);
  expect(room(acted.frame)).toMatchObject({ situation: "A2", act: "groom", perch: true });
  // 동작은 올라앉은 자리에서 하고, 끝나도 그 자리다
  host(w, acted.t, acted.t + 10_000, 1, (frame) => {
    const cat = body(frame)!;
    expect({ x: cat.x, y: cat.y }).toEqual({ x: HOME.x + 12, y: HOME.y - LIFTS[1] });
    expect(room(frame).perch).toBe(true);
    expect(room(frame).dash).toBeUndefined();
  });
});

it("A6: 글자 줄을 받지 못한 방, 닿는 줄이 없는 방에서는 시켜도 오르지 않는다", () => {
  const bare = world();
  bare.setRooms(rooms("r1"), 0);
  bare.apply(session("s1", "r1", "idle"));
  host(bare, 0, RESTING + 500, 1, () => {});
  bare.ask("r1", "climb");
  host(bare, RESTING + 500, RESTING + 3000, 1, (frame) => {
    expect(room(frame).climb).toBeUndefined();
    expect(body(frame)).toMatchObject({ x: HOME.x, y: HOME.y });
  });
  // 바닥에서 97도트 넘게 높은 줄만 있다
  const far = world();
  far.setRooms(rooms("r1"), 0);
  far.apply(session("s1", "r1", "idle"));
  far.setLedges("s1", fixed([STAIRS[2]]));
  host(far, 0, RESTING + 500, 1, () => {});
  far.ask("r1", "climb");
  host(far, RESTING + 500, RESTING + 3000, 1, (frame) => expect(room(frame).climb).toBeUndefined());
});

it("A6: 쉬지 않는 방의 고양이는 시켜도 오르지 않는다", () => {
  const w = tower();
  w.apply(session("s1", "r1", "thinking"));
  host(w, 0, RESTING + 500, 1, () => {});
  w.ask("r1", "climb");
  host(w, RESTING + 500, RESTING + 3000, 1, (frame) => {
    expect(room(frame).situation).toBe("A3");
    expect(room(frame).climb).toBeUndefined();
  });
});
