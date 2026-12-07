// 스펙: specs/2026-12-07-text-cat-tower.md
// A9 글자 줄을 건너뛰는 동안 표본은 다른 움직임처럼 초당 30번까지 뜨지만(Frame.smooth·pace) 뛰는 그림은 초당 15번만 바뀐다.
//    웅크림과 착지는 프레임이 넘어갈 때만 바뀐다
// D5 한 번 건너뛰기는 웅크림(pounce 0·1) → 뜀(pounce 2) → (마지막에만) 착지(land_squash)다
// (해설) 웹뷰는 그림을 한 번 바꿀 때마다 넓이와 무관하게 비용이 든다(specs/2026-12-04-overlay-idle-cpu.md). 이웃 달려가기와 같은
//        묶음(specs/2026-12-06-neighbor-cats.md D6)을 쓴다
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame } from "../src/world";
import { rooms, session, world } from "./fixtures";
import { body, fixed, host, LIFTS, liftOf, STAIRS, until } from "./tower";

const RESTING = oneShotMs("C1", FRAME_MS);
const room = (frame: Frame) => frame.rooms.find((each) => each.runtime_id === "r1")!;

interface Drawn {
  t: number;
  name: string;
  frame: number;
  x: number;
  y: number;
}

/** 방 r1의 고양이가 계단을 오르는 동안(시작부터 눌러앉을 때까지) 그림이 바뀐 표본들과, 그동안의 표본 수. */
function climb(dice: number[]): { drawn: Drawn[]; samples: number; paces: Set<number>; smooth: Set<boolean>; lift: number } {
  // 길 고르기의 첫 굴림이 건너뛸 횟수를 정하고, 나머지는 가장 가까운 자리를 고른다. 시키기 직전에 넣어야 쉬는 동안의 굴림
  // (유휴 동작 간격)이 먼저 가져가지 않는다
  let rolls: number[] = [];
  const w = world(() => 0, () => rolls.shift() ?? 0);
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "idle"));
  w.setLedges("s1", fixed(STAIRS));
  host(w, 0, RESTING + 500, 1, () => {});
  rolls = [...dice];
  w.ask("r1", "climb");
  const start = until(w, RESTING + 500, RESTING + 2000, 1, (frame) => room(frame).climb === true).t;
  const drawn: Drawn[] = [];
  const paces = new Set<number>();
  const smooth = new Set<boolean>();
  let samples = 0;
  let done = false;
  let lift = 0;
  host(w, start + 1, start + 6000, 1, (frame, t) => {
    if (done) return;
    if (!room(frame).climb) {
      done = true;
      lift = liftOf(body(frame)!);
      return;
    }
    samples++;
    paces.add(frame.pace);
    smooth.add(frame.smooth);
    const cat = body(frame)!;
    if (frame.changed) drawn.push({ t, name: cat.name, frame: cat.frame, x: cat.x, y: cat.y });
  });
  expect(done).toBe(true);
  return { drawn, samples, paces, smooth, lift };
}

for (const [label, dice, hops] of [
  ["두 번 건너뛰는 길", [0], 2],
  ["세 번 건너뛰는 길", [0.999], 3],
] as const) {
  it(`A9·D5: ${label} — 표본은 화면 갱신마다 청해도 그림은 뛰는 동안 초당 ${TUNING.neighborRunFps}번, 그 밖에는 프레임이 넘어갈 때만 바뀐다`, () => {
    const { drawn, samples, paces, smooth, lift } = climb([...dice]);
    // 건너뛴 횟수만큼의 줄에 올라앉았다
    expect(lift).toBe(LIFTS[hops - 1]);
    // 오르는 동안에는 움직이는 고양이로 알린다: 호스트는 초당 TUNING.moveFps번까지 표본을 뜬다
    expect([...smooth]).toEqual([true]);
    expect([...paces]).toEqual([1000 / TUNING.moveFps]);
    // 144Hz로 뜬 표본은 그림이 바뀐 횟수보다 훨씬 많다
    expect(samples).toBeGreaterThan(drawn.length * 3);

    const leaps = drawn.filter((each) => each.name === "pounce" && each.frame === 2);
    const crouches = drawn.filter((each) => each.name === "pounce" && each.frame !== 2);
    const lands = drawn.filter((each) => each.name === "land_squash");
    // 웅크림은 건너뛸 때마다 두 프레임, 착지는 마지막에만 두 프레임이다
    expect(crouches.length).toBeLessThanOrEqual(hops * TUNING.leapCrouchFrames.length);
    expect(crouches.length).toBeGreaterThanOrEqual(hops * TUNING.leapCrouchFrames.length - 1);
    expect(lands.length).toBe(TUNING.landFrames.length);
    // 뛰는 그림은 건너뛰기마다 길어야 leapMs[1] 동안 초당 neighborRunFps번(+닿는 표본)이다
    const perLeap = Math.ceil((TUNING.leapMs[1] / 1000) * TUNING.neighborRunFps) + 1;
    expect(leaps.length).toBeLessThanOrEqual(hops * perLeap);
    // 뛰는 그림 사이의 간격은 1/15초보다 짧지 않다(다음 건너뛰기의 첫 그림은 빼고 본다)
    const gap = 1000 / TUNING.neighborRunFps;
    for (let i = 1; i < drawn.length; i++) {
      const [a, b] = [drawn[i - 1], drawn[i]];
      if (a.name === "pounce" && a.frame === 2 && b.name === "pounce" && b.frame === 2) expect(b.t - a.t).toBeGreaterThanOrEqual(gap - 1000 / 144 - 0.001);
    }
    // 한 번에 건너뛰는 거리(그림 사이)는 뛰는 빠르기의 1/15초어치와 포물선의 솟음을 넘지 않는다
    for (let i = 1; i < drawn.length; i++) {
      const [a, b] = [drawn[i - 1], drawn[i]];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThanOrEqual(40);
    }
  });
}
