// 스펙: specs/2026-12-06-work-rhythm.md
// D6 생각 중(A3)이 이어지면 그림을 바꾼다. … 10–40초는 `...`를 띄운 채 제자리 둘레 ±16도트(벽 안)를 서성인다(어슬렁 빠르기로
//    한쪽 끝까지 걷고, `chatter_alert`로 3초 서고, 반대쪽 끝으로 걷기를 되풀이). 40초가 넘으면 제자리로 걸어 돌아가 `loaf_doze`로
//    졸다가 …
// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// D1 (답) 사용자가 "갑자기 원 위치로 순간이동"을 지적해, 고양이가 순간이동하지 않게 했다
// 지키는 것: 서성이는 길(먼저 갈 쪽과 두 끝)은 방 너비의 홀짝에 흔들리지 않는다(제자리가 가운데면 너비가 1px 바뀔 때마다 왼쪽·오른쪽
// 여유가 같아졌다 1 달라졌다 한다). 서성이는 도중이나 40초 뒤 걸어 돌아가는 동안 방 너비가 표본마다 조금씩 바뀌어도, 고양이의
// 그려진 자리는 벽이 밀고 들어온 만큼을 빼면 한 표본에 걸음 한 번(어슬렁 빠르기로 한 표본에 걷는 도트)보다 크게 건너뛰지 않는다
import { expect, it } from "vitest";
import { HOME_AT, homeOf, type At, type Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { atlas, session, world } from "./fixtures";

// 걷는 동안 호스트가 뜨는 표본보다 촘촘한 간격. 정수라 시각이 어긋나지 않는다
const SAMPLE = 25;
// 입주가 끝나고 1초 뒤에 생각을 시작한다
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const PACE_AT = TUNING.thinkPaceMs;
// 40초 뒤 걸어 돌아가 졸기 시작할 때까지 본다
const END = TUNING.thinkDozeMs + 5000;
// 어슬렁 빠르기: walk_amble 한 프레임에 ambleStepDots. 한 표본에 걷는 도트 수가 걸음 한 번이다
const DOT_MS = FRAME_MS.walk_amble / TUNING.ambleStepDots;
const STRIDE = Math.ceil(SAMPLE / DOT_MS);

interface Sample {
  u: number;
  /** 고양이 칸이 제자리에서 떨어진 가로 도트. 왼쪽이 음수다 */
  x: number;
  /** 제자리 칸에서 왼쪽·오른쪽 벽까지 남은 도트 */
  left: number;
  right: number;
  name: string;
  ponder: string | undefined;
}

/**
 * 방 r1의 세션이 T0에 생각을 시작하고, 서성이기 시작한 뒤로는 k번째 표본마다 방 너비가 width(k) px인 World를 END까지 그린다.
 * 그 전까지의 너비는 width(0)이다.
 */
function pacing(width: (k: number) => number, scale: number, at: At = HOME_AT): Sample[] {
  const size = atlas.cell * scale;
  const rect = (w: number): Rect => ({ x: 0, y: 0, w, h: 240 * scale });
  const w = world();
  w.setRooms([{ runtime_id: "r1", rect: rect(width(0)), at }], 0);
  w.apply(session("s1", "r1", "idle"));
  for (let t = 0; t < T0; t += 1000 / SHARED_FPS) w.frame(t, scale);
  w.apply(session("s1", "r1", "thinking"));
  const out: Sample[] = [];
  let k = 0;
  for (let u = 0; u < END; u += SAMPLE) {
    let room = rect(width(0));
    if (u >= PACE_AT) {
      room = rect(width(k++));
      w.setRooms([{ runtime_id: "r1", rect: room, at }], T0 + u);
    }
    const frame = w.frame(T0 + u, scale);
    const home = homeOf(room, at, size);
    const cat = frame.sprites.find((sprite) => sprite.kind === "cat")!;
    out.push({
      u,
      x: (cat.x - home.x) / scale,
      left: Math.floor((home.x - room.x) / scale),
      right: Math.floor((room.x + room.w - home.x - size) / scale),
      name: cat.name,
      ponder: frame.rooms[0].ponder,
    });
  }
  return out;
}

/** 이어진 두 표본 사이에 고양이가 벽이 밀고 들어온 만큼과 걸음 한 번 가운데 큰 것보다 더 건너뛴 곳들. */
function jumps(samples: Sample[]): string[] {
  const bad: string[] = [];
  samples.forEach((sample, i) => {
    if (i === 0) return;
    const before = samples[i - 1];
    const pushed = Math.max(Math.abs(sample.left - before.left), Math.abs(sample.right - before.right));
    if (Math.abs(sample.x - before.x) > Math.max(STRIDE, pushed)) {
      bad.push(`u=${sample.u}: ${before.x} → ${sample.x} (${before.name} → ${sample.name}, 벽 ${before.left}·${before.right} → ${sample.left}·${sample.right})`);
    }
  });
  return bad;
}

it("제자리가 가운데인 방의 너비가 표본마다 1px씩 홀짝을 오가도, 서성이고 걸어 돌아가는 고양이는 한 표본에 걸음 한 번 넘게 건너뛰지 않는다", () => {
  const samples = pacing((k) => 400 + (k % 2), 1);
  expect(jumps(samples)).toEqual([]);
  // 벽은 멀어서 밀고 들어오지 않는다
  expect(Math.min(...samples.map(({ left, right }) => Math.min(left, right)))).toBeGreaterThan(TUNING.thinkPaceDots);
  // 실제로 ±16도트를 서성이고, 40초 뒤에는 제자리로 돌아가 존다
  const xs = samples.map(({ x }) => x);
  expect(Math.min(...xs)).toBe(-TUNING.thinkPaceDots);
  expect(Math.max(...xs)).toBe(TUNING.thinkPaceDots);
  expect(samples.filter(({ u }) => u >= PACE_AT && u < TUNING.thinkDozeMs).every(({ ponder }) => ponder === "pace")).toBe(true);
  expect(samples.at(-1)).toMatchObject({ name: "loaf_doze", x: 0, ponder: "doze" });
});

it("배율 2에서 방 너비가 표본마다 1–4px씩 바뀌어도 한 표본에 걸음 한 번 넘게 건너뛰지 않는다", () => {
  const wobble = [0, 3, 1, 4, 2, 0, 4, 1];
  const samples = pacing((k) => 800 + wobble[k % wobble.length], 2);
  expect(jumps(samples)).toEqual([]);
  const xs = samples.map(({ x }) => x);
  expect(Math.min(...xs)).toBe(-TUNING.thinkPaceDots);
  expect(Math.max(...xs)).toBe(TUNING.thinkPaceDots);
});

it("벽 가까이에서 왼쪽 벽이 표본마다 1도트씩 들고 나도, 고양이는 벽이 밀고 들어온 만큼과 걸음 한 번보다 크게 건너뛰지 않고 벽 밖에 그려지지 않는다", () => {
  // 너비 400에서는 왼쪽 벽까지 15도트, 401에서는 16도트다
  const at = { x: 0.0454, y: 1 };
  const samples = pacing((k) => 400 + (k % 2), 1, at);
  expect(new Set(samples.filter(({ u }) => u >= PACE_AT).map(({ left }) => left))).toEqual(new Set([15, 16]));
  expect(jumps(samples)).toEqual([]);
  for (const { u, x, left, right } of samples) {
    expect(x, `u=${u}`).toBeGreaterThanOrEqual(-left);
    expect(x, `u=${u}`).toBeLessThanOrEqual(right);
  }
  // 실제로 양쪽 끝까지 서성인다
  const xs = samples.map(({ x }) => x);
  expect(Math.min(...xs)).toBeLessThanOrEqual(-15);
  expect(Math.max(...xs)).toBe(TUNING.thinkPaceDots);
});

it("제자리가 가운데면 방 너비가 홀수든 짝수든 같은 길을 서성이고, 왼쪽부터 간다", () => {
  for (const [scale, widths] of [
    [1, [400, 401, 402, 403]],
    [2, [800, 801, 802, 803, 804, 805]],
  ] as const) {
    const paths = widths.map((width) => pacing(() => width, scale).map(({ x }) => x));
    for (const [i, path] of paths.entries()) expect(path, `배율 ${scale}, 너비 ${widths[i]}`).toEqual(paths[0]);
    // 서성이기 시작한 뒤 처음 떠나는 쪽은 왼쪽이다
    const first = paths[0].find((x, i) => i * SAMPLE >= PACE_AT && x !== 0);
    expect(first, `배율 ${scale}`).toBeLessThan(0);
  }
});
