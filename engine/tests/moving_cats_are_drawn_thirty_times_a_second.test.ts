// 스펙: specs/2026-12-06-smooth-walk-leftovers.md
// A2 가로로 움직이는 방 고양이(우다다, 어슬렁, 다가가는 걸음·앞발, 달려 돌아오기)만 있는 표본의 `Frame.pace`는 1000/30ms이고,
//    낙하·착지하는 고양이가 있으면 0(화면이 갱신될 때마다)이다. smooth가 아닌 표본도 0이다
// A3 `pace`를 지키는 호스트(143Hz·60Hz 화면)에서 우다다하거나 달려 돌아오는 고양이의 그림은 1초에 30번 넘게 바뀌지 않고 표본
//    사이가 고르다. 어슬렁은 한 번에 1도트, 다가가는 걸음은 많아야 2도트씩 움직인다. 화면 갱신 알림이 오지 않으면 격자 타이머가
//    8fps로 표본을 뜬다
// D1 가로로 움직이는 동안의 표본은 초당 30번까지다. 낙하·착지는 그대로 화면이 갱신될 때마다다
// (2026-12-06) specs/2026-12-06-cursor-follow.md D1이 다가가는 거리의 24도트 상한을 없애, 칸 왼쪽 20도트의 커서에는 앞발 끝이 닿는
//    26도트까지 걷는다. 그래서 A3의 다가간 거리를 고쳤다
import { expect, it } from "vitest";
import { paced, sampleClock } from "../overlay/route";
import type { Dot } from "../src/near";
import { homeOf } from "../src/rooms";
import { oneShotMs, runMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const PACE = 1000 / 30;
const RESTING = Math.ceil(oneShotMs("C1", FRAME_MS) / STEP) * STEP;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);

interface Sample {
  frame: Frame;
  /** 표본을 뜬 실제 시각과 World에 넘긴 시각 */
  real: number;
  t: number;
}

/**
 * 오버레이 호스트(engine/overlay/main.ts)처럼 표본을 뜬다. 격자 타이머는 틱마다, 화면 갱신 알림은 앞 표본이 smooth였을 때만
 * vsync(ms)마다 깨우고(0이면 알림이 오지 않는다), 깨울 때마다 앞 표본이 낸 pace만큼 지났는지 보고 뜬다.
 */
function host(w: World, from: number, until: number, vsync: number, scale = 1): Sample[] {
  const out: Sample[] = [];
  let latest = -Infinity;
  let sampledAt = -Infinity;
  let pace = 0;
  let tickAt = Math.ceil(from / STEP) * STEP;
  let refreshAt = Infinity;
  for (;;) {
    const byTick = tickAt <= refreshAt;
    const now = byTick ? tickAt : refreshAt;
    if (now >= until) return out;
    if (!paced(now - sampledAt, pace)) {
      // 간격이 차지 않았으면 깨운 쪽만 다음 차례를 기다린다
      if (byTick) tickAt += STEP;
      else refreshAt += vsync;
      continue;
    }
    latest = sampleClock(byTick ? tickAt : undefined, now, latest);
    const frame = w.frame(latest, scale);
    out.push({ frame, real: now, t: latest });
    sampledAt = now;
    pace = frame.pace;
    tickAt = (Math.floor(now / STEP) + 1) * STEP;
    refreshAt = frame.smooth && vsync > 0 ? (Math.floor(now / vsync) + 1) * vsync : Infinity;
  }
}

const catX = (frame: Frame, scale = 1): number => (frame.sprites.find((sprite) => sprite.kind === "cat")!.x - HOME.x * scale) / scale;

function zooming(): World {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("a", "r1", "working", { zoomies: true }));
  for (let t = 0; t < RESTING; t += STEP) w.frame(t, 1);
  return w;
}

it("A2: pace는 가로로 움직이는 고양이만 있으면 1000/30ms, 낙하·착지가 섞이면 0, smooth가 아니면 0이다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2"), 0);
  w.apply(session("a", "r1", "idle"));
  let t = 0;
  for (; t < RESTING + 1000; t += STEP) w.frame(t, 1);
  // 쉬는 고양이와 자는 고양이
  expect(w.frame(t, 1)).toMatchObject({ smooth: false, pace: 0 });
  // 우다다
  w.apply(session("a", "r1", "idle", { zoomies: true }));
  expect(w.frame((t += STEP), 1)).toMatchObject({ smooth: true, pace: PACE });
  // 옆방 고양이를 위에서 놓아 떨어뜨린다: 떨어지는 동안에는 화면이 갱신될 때마다
  w.setRooms([rooms("r1")[0], { ...rooms("r2")[0], at: { x: 0.5, y: 0.1 }, held: true, gravity: true }], (t += STEP));
  w.frame(t, 1);
  w.setRooms([rooms("r1")[0], { ...rooms("r2")[0], at: { x: 0.5, y: 1 }, gravity: true }], (t += STEP));
  const falling = w.frame(t, 1);
  expect(falling.rooms.map((room) => room.situation)).toEqual(["A5", "D4"]);
  expect(falling).toMatchObject({ smooth: true, pace: 0 });
  // 착지를 마치면 다시 우다다만 남는다
  expect(w.frame(t + 3000, 1)).toMatchObject({ smooth: true, pace: PACE });
});

for (const [label, vsync] of [["143Hz", 1000 / 143], ["60Hz", 1000 / 60]] as const) {
  it(`A3: ${label} 화면 — 우다다하는 고양이는 1초에 30번 넘게 다시 그려지지 않고, 표본 사이가 고르며 한 번에 4도트를 넘지 않는다`, () => {
    for (const scale of [1, 2]) {
      const w = zooming();
      const seconds = 8;
      const samples = host(w, RESTING, RESTING + seconds * 1000, vsync, scale);
      const changes = samples.filter(({ frame }) => frame.changed).length;
      expect(changes / seconds).toBeLessThanOrEqual(30);
      // 8fps 격자(초당 8번)보다는 세 배 넘게 촘촘하다
      expect(changes / seconds).toBeGreaterThan(24);
      for (let i = 1; i < samples.length; i++) {
        const gap = samples[i].real - samples[i - 1].real;
        // 화면 갱신 알림이 이어지는 동안에는 격자 타이머가 끼어들지 않는다: 표본 사이는 늘 같은 수의 화면 갱신이다
        expect(gap).toBeGreaterThanOrEqual(PACE - 2);
        expect(gap).toBeLessThan(PACE + vsync);
        expect(Math.abs(catX(samples[i].frame, scale) - catX(samples[i - 1].frame, scale))).toBeLessThanOrEqual(4);
      }
    }
  });
}

it("A3: 화면 갱신 알림이 오지 않으면 격자 타이머가 8fps로 표본을 뜬다", () => {
  const w = zooming();
  const samples = host(w, RESTING, RESTING + 4000, 0);
  expect(samples.length).toBe(4 * SHARED_FPS);
  for (const { t, real } of samples) {
    expect(real % STEP).toBe(0);
    expect(t).toBe(real);
  }
});

it("A3: 143Hz 화면 — 우다다가 끝나 달려 돌아오는 동안에도 초당 30번까지이고, 도착한 뒤에는 격자로 돌아간다", () => {
  const w = zooming();
  const stop = RESTING + 1200;
  host(w, RESTING, stop, 1000 / 143);
  w.apply(session("a", "r1", "idle"));
  const samples = host(w, stop, stop + 1500, 1000 / 143);
  const dash = samples.filter(({ frame }) => frame.rooms[0].dash);
  expect(dash.length).toBeGreaterThan(5);
  // 우다다는 제자리 양옆 48도트 안을 오가므로 돌아오는 거리는 많아야 48도트다 (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D1·D2)
  expect(dash.length).toBeLessThanOrEqual(Math.ceil((runMs(TUNING.zoomiesReachDots) / 1000) * 30) + 1);
  for (const { frame } of dash) expect(frame).toMatchObject({ smooth: true, pace: PACE });
  // 제자리에 닿은 뒤의 표본은 격자 틱에서만 뜬다
  const home = samples.slice(samples.findIndex(({ frame }) => !frame.rooms[0].dash) + 1);
  expect(home.length).toBeGreaterThan(3);
  for (const { real } of home) expect(real % STEP).toBe(0);
  expect(catX(samples.at(-1)!.frame)).toBe(0);
});

it("A3: 143Hz 화면 — 어슬렁은 한 번에 1도트, 커서에 다가가는 걸음은 많아야 2도트씩 움직인다", () => {
  // 어슬렁
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("a", "r1", "idle"));
  for (let t = 0; t < RESTING + 1000; t += STEP) w.frame(t, 1);
  w.ask("r1", "amble");
  let last = 0;
  let far = 0;
  for (const { frame } of host(w, RESTING + 1000, RESTING + 9000, 1000 / 143)) {
    const x = catX(frame);
    expect(Math.abs(x - last)).toBeLessThanOrEqual(1);
    far = Math.max(far, Math.abs(x));
    last = x;
  }
  expect(far).toBeGreaterThanOrEqual(TUNING.ambleStrides[0] * TUNING.ambleStepDots);
  expect(last).toBe(0);

  // 커서에 다가가기: 칸 왼쪽 20도트의 커서
  const cursor: Dot = { x: -20, y: 24 };
  const stage = (dot: Dot | null): Room[] => [{ runtime_id: "r1", rect: RECTS.r1, ...(dot && { cursor: dot }) }];
  const from = RESTING + 9000;
  w.setRooms(stage(cursor), from);
  let near = 0;
  let walked = 0;
  for (const { frame } of host(w, from, from + 2600, 1000 / 143)) {
    const x = catX(frame);
    expect(Math.abs(x - near)).toBeLessThanOrEqual(2);
    walked = Math.max(walked, Math.abs(x));
    near = x;
  }
  expect(walked).toBe(20 + TUNING.nearReachDots);
});
