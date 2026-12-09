// 스펙: specs/2026-12-06-neighbor-cats.md
// A5 비용: 쉬는 고양이 4마리 30분 테스트(평균 초당 0.5회 이하)가 그대로 통과한다
//    [바꿈 2026-12-09] 상한은 초당 1.5회다(specs/2026-12-09-livelier-resting-and-working-cats.md D1, 답). 차례를 마친 뒤의 다음 차례는
//    TUNING.idleChainGapMs 뒤라 30분의 차례 수 상한도 그 간격으로 센다(같은 스펙 D2)
// D6 짝 동작은 유휴 동작 차례 안에서만 일어나고 달리는 동안만 초당 30번까지 표본을 뜬다
// (해설) 그대로 통과해야 하는 테스트는 idle_cats_act_now_and_then_one_at_a_time.test.ts(A3·A8·D6, 격자로 셈)와
// moving_cats_step_one_dot_every_screen_frame.test.ts(A7, 움직이는 동안 144Hz로 셈)다. 이 파일은 짝이 가장 잦은 배치(좌우로 맞닿은
// 두 방만 있는 창)와 2×2 창을 144Hz로 세고, 짝 동작 한 번의 다시 그리기 횟수에 상한을 둔다. 이웃 달리기는 엔진이 초당
// TUNING.neighborRunFps번으로 묶어 그린다(그러지 않으면 짝 동작 한 번이 144Hz에서 약 150번, 30Hz에서 약 38번 다시 그려져 30분
// 평균이 0.5를 넘었다)
import { expect, it } from "vitest";
import { oneShotMs, runMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면). Frame.pace를 지키지 않는 가장 촘촘한 호스트다
const SCREEN = 1000 / 144;
const MINUTES = 30;
// [의도] 짝 동작 한 번의 다시 그리기는 쉬기 시작한 첫 1분(입주 상자 뒤 restPauseMs)이 지나 시작한 것만 센다
// [이유] 그 1분 동안은 다른 쉬는 고양이도 꼬리를 살랑여(idle_loaf) 같은 창이 다시 그려진다. 달리기가 길어진 뒤(약 1.8초씩) 첫 1분 안에
//        시작한 짝 동작 하나가 그만큼 6번 더 세어졌다(2×2, 시드 24). 30분 평균에는 그대로 센다
const QUIET = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs;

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
  /** 짝 동작마다(시작부터 둘 다 제자리에 닿을 때까지) 다시 그린 횟수. QUIET 뒤에 시작한 것만 */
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
  let counting = false;
  let acting = false;
  host(w, MINUTES * 60_000, scale, (frame, t) => {
    if (frame.changed) changes++;
    const pairing = frame.rooms.some((room) => room.pair !== undefined);
    const busy = pairing || frame.rooms.some((room) => room.dash);
    if (pairing && !open) {
      counting = t >= QUIET;
      if (counting) pairs.push(0);
      turns++;
      open = true;
    } else if (!busy) open = false;
    if (open && counting && frame.changed) pairs[pairs.length - 1]++;
    const now = frame.rooms.some((room) => room.act !== undefined);
    if (now && !acting) turns++;
    acting = now;
  });
  return { rate: changes / (MINUTES * 60), pairs, turns };
}

// 짝 동작 한 번의 상한: 달려가기·돌아오기는 제자리(방 아랫변 가운데)에서 분할선 쪽 벽까지를 초당 96도트로 달리는 시간에
// 초당 neighborRunFps번(+닿는 표본), 동작은 프레임 차례가 바뀌는 횟수. 벽까지는 배율 1에서 (400 - 48) / 2 = 176도트(약 1.8초),
// 배율 2에서 (200 - 48) / 2 = 76도트(약 0.8초)다 (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2. 전에는 길어야 0.5초로 묶었다)
const runs = (scale: number) => Math.ceil((runMs(Math.floor((RECTS.r1.w / scale - atlas.cell) / 2)) / 1000) * TUNING.neighborRunFps) + 1;
const pairMax = (scale: number) => 2 * runs(scale) + Math.max(TUNING.boopFrames.length, TUNING.tapFrames.length) + 1;
const SEEDS = 24;

// [의도] 한 시드가 아니라 시드 1–24의 30분 평균을 배율 1·2로 본다. 짝 동작 한 번의 상한은 24번 모두에서 나온 짝 동작마다 본다
// [이유] 한 시드의 30분은 유휴 동작 굴림(특히 걸을 때마다 도트마다 다시 그리는 어슬렁의 수)에 크게 흔들린다. pairChance 0.1에서
//        시드마다 0.28–0.65이고, 비율을 바꾸면 같은 시드의 굴림이 다른 갈래로 가 값이 새로 섞인다. 전에 시드 10·13·3·4를 하나씩 보던
//        테스트는 비율 0.35에 맞춘 시드였다. 배율 1의 400px 방은 실제 분할 창(150%에서 벽까지 약 200–300도트)에 가까운 달리기다
//        (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D5)
for (const [label, ids] of [
  ["좌우로 맞닿은 두 방", ["r1", "r2"]],
  ["2×2", ["r1", "r2", "r3", "r4"]],
] as const) {
  for (const scale of [1, 2]) {
    it(`A5·D6: ${label}의 쉬는 고양이 30분을 시드 1–${SEEDS}, 배율 ${scale}로 144Hz로 세면 평균 초당 1.5회 이하이고, 짝 동작 한 번은 ${pairMax(scale)}번 넘게 다시 그리지 않는다`, () => {
      const tallies = Array.from({ length: SEEDS }, (_, i) => tally([...ids], i + 1, scale));
      const pairs = tallies.flatMap((each) => each.pairs);
      // 짝 동작이 여러 번 나온 30분들이어야 그 비용을 센 것이다
      expect(pairs.length).toBeGreaterThan(5);
      for (const count of pairs) expect(count).toBeLessThanOrEqual(pairMax(scale));
      // 짝 동작은 유휴 동작 차례 안에서만 일어난다: 차례 사이가 TUNING.idleChainGapMs[0](10초) 이상이라 30분에 181번을 넘지 않는다
      // [바꿈 2026-12-09] 이전 단언은 차례 사이 45초(idleGapMs[0])로 41번이었다
      for (const { turns } of tallies) expect(turns).toBeLessThanOrEqual(Math.floor((MINUTES * 60_000) / TUNING.idleChainGapMs[0]) + 1);
      // 시드 1–24의 평균은 두 배치 모두 배율 1에서 1.11(가장 큰 시드 1.36), 배율 2에서 0.97(1.17–1.18)이다. 2026-12-09 전(모든 차례 사이
      // 45–75초, 동작 여섯 가지)에는 배율 1에서 0.48, 배율 2에서 0.43이었다(pairChance 0.1. 0.35이면 0.60·0.45였다)
      const mean = tallies.reduce((sum, each) => sum + each.rate, 0) / SEEDS;
      expect(mean).toBeLessThanOrEqual(1.5);
    }, 60_000);
  }
}
