// 스펙: specs/2026-12-06-work-rhythm.md
// A10 비용: 쉬는 고양이 4마리 30분 테스트(평균 초당 0.5회 이하)가 그대로 통과하고, `away`인 30분은 그보다 적게 그린다
//     [바꿈 2026-12-09] 상한은 초당 1.5회다(specs/2026-12-09-livelier-resting-and-working-cats.md D1, 답)
// A9 … 조는 단계의 다시 그리기는 처음 10초 단계보다 적다
// D6 … 조는 단계는 프레임 경계와 말풍선이 바뀔 때만 다시 그린다
// (쉬는 고양이 4마리 30분 테스트는 tests/idle_cats_act_now_and_then_one_at_a_time.test.ts의 A8 그대로다)
// 웹뷰는 그림을 한 번 바꿀 때마다 고정 비용이 든다(초당 1회에 약 1%, specs/2026-12-04-overlay-idle-cpu.md)
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import type { Presence, World } from "../src/world";
import { rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const FOUR = ["r1", "r2", "r3", "r4"];

/** 시드가 같으면 같은 수열을 내는 난수(mulberry32). idle_cats_act_now_and_then_one_at_a_time.test.ts와 같다. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** 방마다 쉬는 세션을 하나씩 둔 창을 30분 돌려 그림이 바뀐 횟수를 낸다. */
function changesOver30Minutes(seed: number, presence?: Presence): number {
  const w = world(() => 0, seeded(seed));
  w.setRooms(rooms(...FOUR), 0, [], presence);
  FOUR.forEach((room, i) => w.apply(session(`s${i}`, room, "idle")));
  let changes = 0;
  for (let t = 0; t < 30 * 60_000; t += STEP) if (w.frame(t, 1).changed) changes++;
  return changes;
}

for (const seed of [7, 11]) {
  it(`A10 (시드 ${seed}): 자리 비움인 30분은 쉬는 고양이 4마리의 30분보다 적게 그리고, 평균 초당 1.5회 이하다`, () => {
    const usual = changesOver30Minutes(seed);
    const away = changesOver30Minutes(seed, { away: true });
    expect(usual / (30 * 60)).toBeLessThanOrEqual(1.5);
    expect(away).toBeLessThan(usual);
    expect(away / (30 * 60)).toBeLessThanOrEqual(1.5);
  });
}

/** 방 r1의 세션이 t0에 생각을 시작한 World. */
function thinking(): { w: World; t0: number } {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  const t0 = oneShotMs("C1", FRAME_MS) + 1000;
  w.apply(session("s1", "r1", "idle"));
  for (let t = 0; t < t0; t += STEP) w.frame(t, 1);
  w.apply(session("s1", "r1", "thinking"));
  return { w, t0 };
}

/** 앞 표본이 낸 next 전의 틱은 건너뛰는 호스트처럼 from부터 ms 동안 표본을 떠, 깨어난 횟수와 그림이 바뀐 횟수를 낸다. */
function host(w: World, from: number, ms: number): { wakes: number; changes: number } {
  let next = -Infinity;
  let wakes = 0;
  let changes = 0;
  for (let t = from; t < from + ms; t += STEP) {
    if (t < next) continue;
    const frame = w.frame(t, 1);
    wakes++;
    if (frame.changed) changes++;
    next = frame.next;
  }
  return { wakes, changes };
}

it("A9: 길어지는 생각의 조는 단계(40초 뒤)는 처음 10초보다 적게 깨어나고 적게 그린다", () => {
  const { w, t0 } = thinking();
  const first = host(w, t0, 10_000);
  for (let t = t0 + 10_000; t < t0 + 45_000; t += STEP) w.frame(t, 1);
  const dozing = host(w, t0 + 45_000, 10_000);
  expect(dozing.wakes).toBeLessThan(first.wakes);
  expect(dozing.changes).toBeLessThan(first.changes);
  // 처음 10초는 매 틱(초당 8번), 조는 단계는 숨쉬기 초당 2번과 ...의 켜고 끔뿐이다
  expect(first.wakes).toBe(10 * SHARED_FPS);
  expect(dozing.changes).toBeLessThanOrEqual(10 * 2 + 2 * 2 + 1);
});
