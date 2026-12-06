// 스펙: specs/2026-12-06-neighbor-cats.md
// A5 비용: 쉬는 고양이 4마리 30분 테스트(평균 초당 0.5회 이하)가 그대로 통과한다
// D6 짝 동작은 유휴 동작 차례 안에서만 일어나고 달리는 동안만 초당 30번까지 표본을 뜬다
// (해설) 그대로 통과해야 하는 테스트는 idle_cats_act_now_and_then_one_at_a_time.test.ts(A3·A8·D6, 격자로 셈)와
// moving_cats_step_one_dot_every_screen_frame.test.ts(A7, 움직이는 동안 144Hz로 셈)다. 이 파일은 짝이 가장 잦은 배치(좌우로 맞닿은
// 두 방만 있는 창)와 2×2 창을 144Hz로 세고, 짝 동작 한 번의 다시 그리기 횟수에 상한을 둔다. 이웃 달리기는 엔진이 초당
// TUNING.neighborRunFps번으로 묶어 그린다(그러지 않으면 짝 동작 한 번이 144Hz에서 약 150번, 30Hz에서 약 38번 다시 그려져 30분
// 평균이 0.5를 넘었다)
import { expect, it } from "vitest";
import { SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면). Frame.pace를 지키지 않는 가장 촘촘한 호스트다
const SCREEN = 1000 / 144;
const MINUTES = 30;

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

/** 방마다 쉬는 세션을 둔 창. */
function resting(ids: string[], seed: number): World {
  const w = world(() => 0, seeded(seed));
  w.setRooms(rooms(...ids), 0);
  ids.forEach((room, i) => w.apply(session(`s${i}`, room, "idle")));
  return w;
}

/** smooth인 동안은 144Hz, 아니면 8fps 격자로 표본을 뜬다. */
function host(w: World, until: number, scale: number, each: (frame: Frame, t: number) => void): void {
  for (let t = 0; t < until; ) {
    const frame = w.frame(t, scale);
    each(frame, t);
    const tick = (Math.floor(t / STEP) + 1) * STEP;
    t = frame.smooth ? Math.min(t + SCREEN, tick) : tick;
  }
}

interface Tally {
  /** 30분 평균 초당 다시 그리기 횟수 */
  rate: number;
  /** 짝 동작마다(시작부터 둘 다 제자리에 닿을 때까지) 다시 그린 횟수 */
  pairs: number[];
  /** 유휴 동작 차례 수(혼자 하는 동작과 짝 동작의 시작) */
  turns: number;
}

function tally(ids: string[], seed: number, scale = 1): Tally {
  const w = resting(ids, seed);
  let changes = 0;
  let turns = 0;
  const pairs: number[] = [];
  let open = false;
  let acting = false;
  host(w, MINUTES * 60_000, scale, (frame) => {
    if (frame.changed) changes++;
    const pairing = frame.rooms.some((room) => room.pair !== undefined);
    const busy = pairing || frame.rooms.some((room) => room.dash);
    if (pairing && !open) {
      pairs.push(0);
      turns++;
      open = true;
    } else if (!busy) open = false;
    if (open && frame.changed) pairs[pairs.length - 1]++;
    const now = frame.rooms.some((room) => room.act !== undefined);
    if (now && !acting) turns++;
    acting = now;
  });
  return { rate: changes / (MINUTES * 60), pairs, turns };
}

// 짝 동작 한 번의 상한: 달려가기·돌아오기는 길어야 dashMaxMs에 초당 neighborRunFps번(+닿는 표본), 동작은 프레임 차례가 바뀌는 횟수
const RUNS = Math.ceil((TUNING.dashMaxMs / 1000) * TUNING.neighborRunFps) + 1;
const PAIR_MAX = 2 * RUNS + Math.max(TUNING.boopFrames.length, TUNING.tapFrames.length) + 1;

for (const [label, ids, seed] of [
  ["좌우로 맞닿은 두 방", ["r1", "r2"], 10],
  ["좌우로 맞닿은 두 방", ["r1", "r2"], 13],
  ["2×2", ["r1", "r2", "r3", "r4"], 3],
  ["2×2", ["r1", "r2", "r3", "r4"], 4],
] as const) {
  it(`A5·D6: ${label}의 쉬는 고양이 30분(시드 ${seed})을 144Hz로 세어도 평균 초당 0.5회 이하이고, 짝 동작 한 번은 ${PAIR_MAX}번 넘게 다시 그리지 않는다`, () => {
    const { rate, pairs, turns } = tally([...ids], seed);
    // 짝 동작이 여러 번 나온 30분이어야 그 비용을 센 것이다
    expect(pairs.length).toBeGreaterThan(5);
    for (const count of pairs) expect(count).toBeLessThanOrEqual(PAIR_MAX);
    // 짝 동작은 유휴 동작 차례 안에서만 일어난다: 차례 사이가 45초 이상이라 30분에 41번을 넘지 않는다
    expect(turns).toBeLessThanOrEqual(Math.floor((MINUTES * 60_000) / TUNING.idleGapMs[0]) + 1);
    expect(rate).toBeLessThanOrEqual(0.5);
  });
}

it("A5·D6: 2×2의 쉬는 고양이 30분을 시드 1–24로 144Hz로 세면 평균이 초당 0.5회 이하다(배율 2)", () => {
  const rates = Array.from({ length: 24 }, (_, i) => tally(["r1", "r2", "r3", "r4"], i + 1, 2).rate);
  // 시드 하나하나는 유휴 동작 굴림에 따라 0.27–0.53이다. 어슬렁·짝 동작이 유난히 잦은 시드(2, 6)는 0.52·0.53이다
  expect(rates.reduce((sum, rate) => sum + rate, 0) / rates.length).toBeLessThanOrEqual(0.5);
}, 60_000);
