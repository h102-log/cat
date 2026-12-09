// 스펙: specs/2026-12-09-livelier-resting-and-working-cats.md
// D1 쉬는 고양이 4마리 30분의 다시 그리기 상한은 평균 초당 1.5회다(답). 그 안에서 유휴 동작 차례의 간격을 두 단으로 나눈다. 쉬기
//    시작했을 때와 커서 반응·자리 비움·조르기·구경을 마친 뒤의 첫 차례는 지금처럼 TUNING.idleGapMs(45–75초) 뒤이고, 차례(혼자 하는
//    동작·짝 동작·오르기·눌러앉은 고양이가 걸어 돌아가기)를 하나 마친 뒤의 다음 차례는 TUNING.idleChainGapMs 뒤다
// D2 이어지는 차례의 간격은 10–20초다(가정, 시드 1–24 × 배율 1·2의 2×2 30분으로 고름)
// D3 같은 창은 바로 앞 차례에 시킨 동작을 다시 고르지 않는다. 짝 동작도 잇따라 하지 않는다. 난수는 더 굴리지 않는다
import { expect, it } from "vitest";
import { oneShotMs, type IdleAct } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하는 시각
const RESTING = oneShotMs("C1", FRAME_MS);

/** 시드가 같으면 같은 수열을 내는 난수(mulberry32). 테스트가 실행마다 같은 결과를 낸다. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** 방마다 쉬는 세션을 하나씩 둔 창. */
function resting(ids: string[], dice: () => number): World {
  const w = world(() => 0, dice);
  w.setRooms(rooms(...ids), 0);
  ids.forEach((room, i) => w.apply(session(`s${i}`, room, "idle")));
  return w;
}

interface Turn {
  what: string;
  from: number;
  to: number;
}

/**
 * 격자로 from부터 until 전까지 돌리며 유휴 동작 차례(혼자 하는 동작, 짝 동작, 눌러앉은 고양이가 걸어 돌아가기)를 시작 순서대로 모은다.
 * 같은 것이 틱마다 이어지면 한 차례다. 짝 동작은 둘이 달려 돌아오는 동안(`pair`가 없음)을 넣지 않는다.
 */
function turns(w: World, from: number, until: number, onFrame: (t: number, frame: Frame) => void = () => {}): Turn[] {
  const out: Turn[] = [];
  const open = new Map<string, Turn>();
  for (let t = from; t < until; t += STEP) {
    const frame = w.frame(t, 1);
    onFrame(t, frame);
    const now = new Set<string>();
    for (const room of frame.rooms) {
      const what = room.act ?? (room.pair !== undefined ? "pair" : room.homing ? "homing" : undefined);
      if (what === undefined) continue;
      const key = `${room.runtime_id}:${what}`;
      now.add(key);
      const turn = open.get(key);
      if (turn) turn.to = t;
      else {
        const fresh = { what, from: t, to: t };
        // 짝 동작은 두 방이 함께 하는 차례 하나다
        if (what !== "pair" || !out.some((each) => each.what === "pair" && each.from === t)) out.push(fresh);
        open.set(key, fresh);
      }
    }
    for (const key of [...open.keys()]) if (!now.has(key)) open.delete(key);
  }
  return out;
}

for (const dice of [0, 0.99]) {
  it(`D1·D2: 굴림이 ${dice}이면 쉬기 시작하고 ${(45 + dice * 30).toFixed(1)}초 뒤에 첫 차례가, 그 뒤로는 차례를 마칠 때마다 ${(10 + dice * 10).toFixed(1)}초 뒤에 다음 차례가 온다`, () => {
    const first = TUNING.idleGapMs[0] + dice * (TUNING.idleGapMs[1] - TUNING.idleGapMs[0]);
    const chain = TUNING.idleChainGapMs[0] + dice * (TUNING.idleChainGapMs[1] - TUNING.idleChainGapMs[0]);
    const found = turns(resting(["r1"], () => dice), 0, 5 * 60_000);
    expect(found.length).toBeGreaterThan(5);
    expect(found[0].from - RESTING).toBeGreaterThanOrEqual(first);
    expect(found[0].from - RESTING).toBeLessThanOrEqual(first + 2 * STEP);
    for (let i = 1; i < found.length; i++) {
      expect(found[i].from - found[i - 1].to, `${found[i - 1].what} → ${found[i].what}`).toBeGreaterThanOrEqual(chain);
      expect(found[i].from - found[i - 1].to, `${found[i - 1].what} → ${found[i].what}`).toBeLessThanOrEqual(chain + 2 * STEP);
    }
    // 굴림이 0.99이면 맨 뒤의 자리 옮기기가 나와 다음 차례에 걸어 돌아가고, 그것도 차례 하나로 센다
    if (dice > 0.5) expect(found.map(({ what }) => what)).toContain("homing");
  });
}

it("D1: 차례를 이어 가던 창도 커서 반응을 마친 뒤의 첫 차례는 다시 45초 뒤다", () => {
  // 굴림이 0이라 차례 간격은 하한이다: 쉬기 시작하고 45초에 첫 차례, 그 뒤로는 10초마다
  const w = resting(["r1"], () => 0);
  const before = turns(w, 0, RESTING + TUNING.idleGapMs[0] + 3 * TUNING.idleChainGapMs[0]);
  expect(before.length).toBeGreaterThanOrEqual(2);
  // 둘째 차례를 마친 다음 틱부터 r1 칸 위에서 커서를 2초마다 조금씩 움직여 반응을 10초 이어 간다
  let t = before[1].to + STEP;
  for (let n = 0; n < 5; n++) {
    w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, cursor: { x: 20 + 4 * (n % 2), y: 24 } } as Room], t);
    for (const end = t + 2000; t < end; t += STEP) expect(w.frame(t, 1).rooms[0].near).toBeDefined();
  }
  w.setRooms(rooms("r1"), t);
  let over = 0;
  const after = turns(w, t, t + 2 * 60_000, (at, frame) => {
    if (!over && frame.rooms[0].near === undefined) over = at;
  });
  expect(over).toBeGreaterThan(0);
  expect(after.length).toBeGreaterThan(0);
  expect(after[0].from - over).toBeGreaterThanOrEqual(TUNING.idleGapMs[0]);
  expect(after[0].from - over).toBeLessThanOrEqual(TUNING.idleGapMs[0] + 2 * STEP);
});

for (const [label, ids] of [
  ["한 마리 창", ["r1"]],
  ["2×2 창", ["r1", "r2", "r3", "r4"]],
] as const) {
  it(`D3: ${label}의 쉬는 고양이 30분(시드 1–6)에서 혼자 하는 동작은 그 창의 바로 앞 동작과 늘 다르다`, () => {
    for (let seed = 1; seed <= 6; seed++) {
      const solo = turns(resting([...ids], seeded(seed)), 0, 30 * 60_000).filter(({ what }) => what !== "pair" && what !== "homing");
      expect(solo.length).toBeGreaterThan(50);
      const kinds = solo.map(({ what }) => what as IdleAct);
      kinds.forEach((kind, i) => {
        if (i > 0) expect(kind, `시드 ${seed}의 ${i}번째 동작`).not.toBe(kinds[i - 1]);
      });
    }
  }, 60_000);
}

it("D3: 2×2 창의 쉬는 고양이 30분(시드 1–24)에서 짝 동작은 잇따르지 않는다(바로 앞 차례가 짝 동작이면 혼자 하는 동작을 한다)", () => {
  let pairs = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const order = turns(resting(["r1", "r2", "r3", "r4"], seeded(seed)), 0, 30 * 60_000).map(({ what }) => what);
    order.forEach((what, i) => {
      if (what !== "pair") return;
      pairs++;
      if (i > 0) expect(order[i - 1], `시드 ${seed}의 ${i}번째 차례`).not.toBe("pair");
    });
  }
  // 짝 동작이 드물지 않게 나온 것을 본 것이다(바뀌기 전 시드 1–24에서 두 번 잇따른 것이 16번, 세 번이 2번이었다)
  expect(pairs).toBeGreaterThan(100);
}, 120_000);
