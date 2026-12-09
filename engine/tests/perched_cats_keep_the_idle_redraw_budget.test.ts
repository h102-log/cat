// 스펙: specs/2026-12-07-text-cat-tower.md
// A9 비용: 글자 줄이 있는 방 네 개의 쉬는 고양이 4마리 30분을 144Hz로 세어도 그림이 바뀌는 횟수는 평균 초당 0.5회 이하다.
//    오르기는 유휴 동작 차례 안에서만 일어나고, 한 번 오르는 동안 다시 그리는 횟수에는 상한이 있다
// D2 올라가기는 유휴 동작 차례 하나다(창마다 45–75초에 한 번, specs/2026-12-05-idle-acts.md D1·D6)
// (해설) 웹뷰는 그림을 한 번 바꿀 때마다 넓이와 무관하게 초당 1회에 약 1%가 든다(specs/2026-12-04-overlay-idle-cpu.md). 2026-12-07에
//        이 테스트로 잰 값은 시드 1–12에서 0.30–0.41(배율 2는 0.26–0.36)이고, 글자 줄이 없는 같은 창은 0.30–0.65다(올라앉은
//        고양이는 어슬렁과 짝 동작을 하지 않는다). 달리기에 상한이 없어지고 짝 동작 비율이 0.1이 된 뒤
//        (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2·D5)에 다시 잰 값이다
// [바꿈 2026-12-09] 상한은 초당 1.5회(시드 평균은 같은 비율로 0.4 → 1.2)이고, 차례를 마친 뒤의 다음 차례는 TUNING.idleChainGapMs
//        뒤다(specs/2026-12-09-livelier-resting-and-working-cats.md D1·D2). 그 뒤 잰 값은 시드 1–12에서 배율 1이 평균 0.86(가장 큰
//        시드 0.96), 배율 2가 평균 0.85(0.93)다. 올라앉은 고양이는 어슬렁·자리 옮기기·짝 동작을 하지 않아 글자 줄이 없는 창(평균 1.11)보다
//        적다
import { expect, it } from "vitest";
import type { Ledge } from "../src/perch";
import { TUNING } from "../src/tuning";
import type { Frame } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";
import { fixed, host, seeded, STAIRS } from "./tower";

const FOUR = ["r1", "r2", "r3", "r4"];
const MINUTES = 30;

interface Tally {
  /** 30분 평균 초당 다시 그리기 횟수 */
  rate: number;
  /** 오를 때마다(시작부터 눌러앉을 때까지) 다시 그린 횟수 */
  climbs: number[];
  /** 유휴 동작 차례 수(혼자 하는 동작·짝 동작·오르기의 시작) */
  turns: number;
  /** 표본마다 글자 줄 위에 있던 고양이 수의 평균 */
  perched: number;
}

function tally(seed: number, scale = 1): Tally {
  const w = world(() => 0, seeded(seed));
  // 방 사각형과 글자 줄은 캔버스 픽셀이라 배율만큼 키운다
  const grown = (rect: { x: number; y: number; w: number; h: number }) => ({ x: rect.x * scale, y: rect.y * scale, w: rect.w * scale, h: rect.h * scale });
  const stage = rooms(...FOUR).map((room) => ({ ...room, rect: grown(room.rect) }));
  const ledges: Ledge[] = STAIRS.map(grown);
  w.setRooms(stage, 0);
  FOUR.forEach((room, i) => {
    w.apply(session(`s${i}`, room, "idle"));
    w.setLedges(`s${i}`, fixed(ledges));
  });
  const size = atlas.cell * scale;
  let changes = 0;
  let turns = 0;
  let perched = 0;
  let samples = 0;
  const climbs: number[] = [];
  let climbing = false;
  let busy = false;
  host(w, 0, MINUTES * 60_000, scale, (frame: Frame) => {
    if (frame.changed) changes++;
    const now = frame.rooms.some((room) => room.climb);
    if (now && !climbing) climbs.push(0);
    if (now && frame.changed) climbs[climbs.length - 1]++;
    climbing = now;
    const acting = frame.rooms.some((room) => room.climb || room.act !== undefined || room.pair !== undefined);
    if (acting && !busy) turns++;
    busy = acting;
    samples++;
    perched += frame.rooms.filter((room) => room.perch).length;
    for (const sprite of frame.sprites) {
      if (sprite.kind !== "cat") continue;
      // 고양이 칸은 늘 어느 한 방 안에 있다: 건너뛰는 포물선도, 뛰어내리는 길도 방 밖(윗방, 옆방)으로 나가지 않는다
      const inside = stage.some(
        ({ rect }) => sprite.x >= rect.x && sprite.x + size <= rect.x + rect.w && sprite.y >= rect.y && sprite.y + size <= rect.y + rect.h,
      );
      expect(inside).toBe(true);
      // 걷는 그림은 바닥에서만 나온다
      if (sprite.name === "walk_amble") expect(stage.some(({ rect }) => sprite.y === rect.y + rect.h - size)).toBe(true);
    }
  });
  return { rate: changes / (MINUTES * 60), climbs, turns, perched: perched / samples };
}

// 한 번 오르는 동안의 상한: 건너뛰기마다 웅크림 두 프레임과 길어야 leapMs[1] 동안 초당 neighborRunFps번의 뜀(+닿는 표본),
// 마지막에 착지 두 프레임
const PER_LEAP = Math.ceil((TUNING.leapMs[1] / 1000) * TUNING.neighborRunFps) + 1;
const CLIMB_MAX = TUNING.perchHops[1] * (TUNING.leapCrouchFrames.length + PER_LEAP) + TUNING.landFrames.length + 1;

for (const seed of [1, 3, 9, 10]) {
  it(`A9: 글자 줄이 있는 2×2의 쉬는 고양이 30분(시드 ${seed})을 144Hz로 세어도 평균 초당 1.5회 이하이고, 한 번 오르는 데 ${CLIMB_MAX}번 넘게 다시 그리지 않는다`, () => {
    const { rate, climbs, turns, perched } = tally(seed);
    // 여러 번 오르고 올라앉아 지낸 30분이어야 그 비용을 센 것이다
    expect(climbs.length).toBeGreaterThan(5);
    expect(perched).toBeGreaterThan(1);
    for (const count of climbs) expect(count).toBeLessThanOrEqual(CLIMB_MAX);
    // 오르기는 유휴 동작 차례 안에서만 일어난다: 차례 사이가 TUNING.idleChainGapMs[0](10초) 이상이라 30분에 181번을 넘지 않는다
    // [바꿈 2026-12-09] 이전 단언은 차례 사이 45초로 41번, 상한 0.5였다
    expect(turns).toBeLessThanOrEqual(Math.floor((MINUTES * 60_000) / TUNING.idleChainGapMs[0]) + 1);
    expect(rate).toBeLessThanOrEqual(1.5);
  });
}

it("A9: 글자 줄이 있는 2×2의 쉬는 고양이 30분을 시드 1–12로 144Hz로 세면 평균이 초당 1.5회 이하다(배율 2)", () => {
  const rates = Array.from({ length: 12 }, (_, i) => tally(i + 1, 2).rate);
  // [바꿈 2026-12-09] 이전 단언은 시드마다 0.5, 평균 0.4였다
  for (const rate of rates) expect(rate).toBeLessThanOrEqual(1.5);
  expect(rates.reduce((sum, rate) => sum + rate, 0) / rates.length).toBeLessThanOrEqual(1.2);
}, 60_000);
