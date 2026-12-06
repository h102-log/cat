// 스펙: specs/2026-12-06-smooth-walk-leftovers.md
// A1 격자 타이머가 몇 ms 늦게(또는 1ms 안쪽으로 일찍) 깨워도 호스트는 그 틱의 시각으로 표본을 떠, 제자리 유휴 동작(그루밍·기지개·
//    깜빡임·눈길·두리번)의 그림이 늦지 않는 타이머에서와 같은 틱에 바뀐다. 화면 갱신이 깨운 표본은 지금 시각으로 뜨고,
//    어느 표본도 World에 이미 넘긴 시각보다 앞서지 않는다
// D2 호스트는 격자 틱에서 타이머가 실제로 온 시각이 아니라 틱의 시각을 `frame()`에 넘긴다
import { expect, it } from "vitest";
import { sampleClock } from "../overlay/route";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 입주 상자(C1)가 끝나고 쉬는 그림이 된 뒤의 틱
const T0 = Math.ceil((oneShotMs("C1", FRAME_MS) + 2000) / STEP) * STEP;

/** 시드가 같으면 같은 수열을 내는 난수(mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** 틱마다 타이머가 off()만큼 어긋나게 깨우는 격자 호스트가 유휴 동작 하나를 그린 차례(틱마다의 동작·프레임). */
function shown(act: "groom" | "stretch" | "blink" | "gaze" | "look", off: () => number): string[] {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("a", "r1", "idle"));
  let latest = -Infinity;
  const sample = (tick: number): string => {
    latest = sampleClock(tick, tick + off(), latest);
    // 입주 상자가 떨어지는 동안에는 고양이가 보이지 않는다
    const cat = w.frame(latest, 1).sprites.find((sprite) => sprite.kind === "cat");
    return cat ? `${cat.name}#${cat.frame}` : "";
  };
  for (let tick = 0; tick < T0; tick += STEP) sample(tick);
  w.ask("r1", act);
  const out: string[] = [];
  for (let tick = T0; tick < T0 + 5000; tick += STEP) out.push(sample(tick));
  return out;
}

for (const act of ["groom", "stretch", "blink", "gaze", "look"] as const) {
  it(`타이머가 틱마다 1–9ms 늦거나 1ms 안쪽으로 일러도 ${act}의 그림은 늦지 않는 타이머에서와 같은 틱에 바뀐다`, () => {
    const exact = shown(act, () => 0);
    // 동작의 그림이 나온 5초다
    expect(new Set(exact).size).toBeGreaterThan(1);
    for (const seed of [1, 2, 3]) {
      const dice = seeded(seed);
      expect(shown(act, () => 1 + dice() * 8)).toEqual(exact);
      expect(shown(act, () => -dice())).toEqual(exact);
    }
  });
}

it("화면 갱신이 깨운 표본은 지금 시각으로 뜬다", () => {
  expect(sampleClock(undefined, 1007.3, 1000)).toBe(1007.3);
});

it("틱 뒤에 이미 넘긴 시각이 있으면 시각이 거꾸로 가지 않게 그 시각으로 뜬다", () => {
  // 틱 1000의 타이머가 늦는 사이에 방 목록이 1003에 왔다
  expect(sampleClock(1000, 1005, 1003)).toBe(1003);
  // 화면 갱신 표본이 틱 직후에 먼저 떴다
  expect(sampleClock(undefined, 1004, 1006)).toBe(1006);
});
