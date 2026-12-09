// 쉬는 고양이와 일하는 고양이가 얼마나 다양하게 움직이는지 재는 도구 (specs/2026-12-09-livelier-resting-and-working-cats.md의
// 지표 1·2). 엔진의 공개 API(World, Frame)만 써서, 고치기 전의 엔진에도 그대로 돌릴 수 있다.
import { paced, sampleClock } from "../overlay/route";
import { homeOf } from "../src/rooms";
import { SHARED_FPS } from "../src/timing";
import type { Frame, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 화면 갱신 알림의 간격 (144Hz 화면)
const VSYNC = 1000 / 144;

/** 시드가 같으면 같은 수열을 내는 난수(mulberry32). 다른 테스트의 seeded()와 같다. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** [시각(ms), 할 일]. 호스트가 그 시각 뒤 첫 틱에 하고 곧바로 표본을 뜬다(브로커 메시지가 와서 다시 그리는 것을 흉내 냄). */
export type Input = [number, () => void];

/**
 * 오버레이 웹뷰 호스트(engine/overlay/main.ts)처럼 표본을 뜬다. 8fps 격자 틱에 깨어나되 앞 표본의 next 전 틱은 건너뛰고,
 * smooth인 동안은 화면 갱신(144Hz)마다 깨어나 앞 표본의 pace만큼 지났을 때만 뜬다(specs/2026-12-06-smooth-walk-leftovers.md D1·D3).
 */
export function overlayHost(w: World, from: number, until: number, scale: number, each: (frame: Frame, t: number) => void, inputs: Input[] = []): void {
  let latest = -Infinity;
  let sampledAt = -Infinity;
  let pace = 0;
  let next = from;
  let tickAt = Math.ceil(from / STEP) * STEP;
  let refreshAt = Infinity;
  let i = 0;
  for (;;) {
    const byTick = tickAt <= refreshAt;
    const now = byTick ? tickAt : refreshAt;
    if (now >= until) return;
    let poked = false;
    for (; i < inputs.length && inputs[i][0] <= now; i++) {
      inputs[i][1]();
      poked = true;
    }
    if (byTick && !poked && now < next) {
      // next 전의 틱은 건너뛴다. 그 전에 올 입력이 있으면 그 시각의 틱까지만
      const wake = Math.min(next, i < inputs.length ? inputs[i][0] : Infinity);
      if (wake === Infinity) return;
      tickAt = Math.max(tickAt + STEP, Math.ceil(wake / STEP) * STEP);
      continue;
    }
    if (!poked && !paced(now - sampledAt, pace)) {
      if (byTick) tickAt += STEP;
      else refreshAt += VSYNC;
      continue;
    }
    latest = sampleClock(byTick ? tickAt : undefined, now, latest);
    const frame = w.frame(latest, scale);
    each(frame, latest);
    sampledAt = now;
    pace = frame.pace;
    next = frame.next;
    tickAt = (Math.floor(now / STEP) + 1) * STEP;
    refreshAt = frame.smooth ? (Math.floor(now / VSYNC) + 1) * VSYNC : Infinity;
  }
}

/**
 * 예산 테스트(neighbor_cats_keep_the_idle_redraw_budget.test.ts)의 호스트: smooth인 동안은 144Hz, 아니면 8fps 격자의 틱마다 뜬다.
 * pace를 지키지 않아 오버레이보다 많이 센다.
 */
export function screenHost(w: World, until: number, scale: number, each: (frame: Frame, t: number) => void): void {
  for (let t = 0; t < until; ) {
    const frame = w.frame(t, scale);
    each(frame, t);
    const tick = (Math.floor(t / STEP) + 1) * STEP;
    t = frame.smooth ? Math.min(t + VSYNC, tick) : tick;
  }
}

/** 쉬는 고양이 ids 마리가 있는 창의 minutes분을 예산 테스트의 호스트로 세어 초당 다시 그리기 횟수를 낸다. */
export function screenRate(ids: string[], seed: number, scale: number, minutes = 30): number {
  const w = world(() => 0, seeded(seed));
  w.setRooms(rooms(...ids), 0);
  ids.forEach((room, i) => w.apply(session(`s${i}`, room, "idle")));
  let changes = 0;
  screenHost(w, minutes * 60_000, scale, (frame) => {
    if (frame.changed) changes++;
  });
  return changes / (minutes * 60);
}

/** 방 고양이 한 마리의 그림: 동작 이름·프레임·뒤집기와 제자리에서 떨어진 가로 도트. */
interface Look {
  pose: string;
  dx: number;
}

/** 표본의 방마다 그 방 고양이(방 사각형에 든 첫 고양이 스프라이트)의 그림을 찾는다. */
function looks(frame: Frame, ids: string[], scale: number): (Look | null)[] {
  return ids.map((id) => {
    const rect = RECTS[id];
    const sprite = frame.sprites.find((each) => each.kind === "cat" && each.x / scale >= rect.x && each.x / scale < rect.x + rect.w);
    if (!sprite) return null;
    const home = homeOf(rect, { x: 0.5, y: 1 }, atlas.cell);
    return { pose: `${sprite.name}:${sprite.frame}:${sprite.flip ? "L" : "R"}`, dx: Math.round(sprite.x / scale - home.x) };
  });
}

/** 머무는 자세·자리로 셀 만큼 그림이 그대로였던 시간(ms) */
const HOLD = 3000;

/** 쉬는 창 하나의 30분 측정값 */
export interface RestReport {
  /** 그림이 바뀐 횟수를 초로 나눈 값 */
  rate: number;
  /** 그림이 한 번도 바뀌지 않은 1초 구간의 비율 */
  still: number;
  /** 가장 길게 그림이 바뀌지 않은 시간(초) */
  longest: number;
  /** 나온 유휴 동작 종류(rooms[].act)의 수 */
  kinds: number;
  /** HOLD(3초) 넘게 멈춰 있던 방 고양이 그림(동작:프레임:뒤집기)의 가짓수. 동작 도중의 짧은 멈춤(눈길 1초 등)은 세지 않는다 */
  poses: number;
  /** HOLD(3초) 넘게 멈춰 있던 방 고양이 자리(제자리에서 떨어진 도트)의 가짓수 */
  spots: number;
  /** 창의 차례(유휴 동작·짝 동작·오르기·걸어 돌아가기) 순서에서 같은 것이 잇따라 나온 가장 긴 횟수 */
  repeats: number;
  /** 차례 수 */
  turns: number;
}

/** 쉬는 고양이 ids 마리가 있는 창의 minutes분을 오버레이처럼 재 본다. */
export function measureRest(ids: string[], seed: number, scale: number, minutes = 30): RestReport {
  const w = world(() => 0, seeded(seed));
  w.setRooms(rooms(...ids), 0);
  ids.forEach((room, i) => w.apply(session(`s${i}`, room, "idle")));
  const until = minutes * 60_000;
  let changes = 0;
  const bins = new Set<number>();
  let lastChange = 0;
  let longest = 0;
  const kinds = new Set<string>();
  const poses = new Set<string>();
  const spots = new Set<number>();
  const order: string[] = [];
  let doing: (string | null)[] = ids.map(() => null);
  let shown: (Look | null)[] = ids.map(() => null);
  let since = 0;
  const settle = (t: number) => {
    // 바뀌기 전까지 HOLD 넘게 그대로였던 그림을 센다
    if (t - since < HOLD) return;
    for (const look of shown) {
      if (!look) continue;
      poses.add(look.pose);
      spots.add(look.dx);
    }
  };
  overlayHost(w, 0, until, scale, (frame, t) => {
    // 방마다 지금 하는 차례: 유휴 동작이면 그 종류, 짝 동작·오르기·걸어 돌아가기면 그 이름
    const now = frame.rooms.map((room) => room.act ?? (room.pair ? "pair" : null) ?? (room.climb ? "climb" : null) ?? (room.homing ? "homing" : null));
    let paired = doing.includes("pair");
    now.forEach((kind, i) => {
      if (!kind || kind === doing[i]) return;
      if (frame.rooms[i].act) kinds.add(kind);
      // 짝 동작은 두 방이 같이 하므로 창의 차례 하나로 센다
      if (kind === "pair") {
        if (paired) return;
        paired = true;
      }
      order.push(kind);
    });
    doing = now;
    if (!frame.changed) return;
    changes++;
    bins.add(Math.floor(t / 1000));
    longest = Math.max(longest, t - lastChange);
    lastChange = t;
    settle(t);
    shown = looks(frame, ids, scale);
    since = t;
  });
  settle(until);
  longest = Math.max(longest, until - lastChange);
  let repeats = order.length > 0 ? 1 : 0;
  for (let i = 1, run = 1; i < order.length; i++) {
    run = order[i] === order[i - 1] ? run + 1 : 1;
    repeats = Math.max(repeats, run);
  }
  return {
    rate: changes / (minutes * 60),
    still: 1 - bins.size / (minutes * 60),
    longest: longest / 1000,
    kinds: kinds.size,
    poses: poses.size,
    spots: spots.size,
    repeats,
    turns: order.length,
  };
}

/**
 * 도구를 연달아 부르는 턴 하나의 각본: 생각 사이사이에 읽기·셸·편집을 섞은 142초. 시각(ms)과 그때 보낼 세션 모습.
 * 읽기·편집은 1–2초(도구 여러 개를 한 묶음으로 부르는 경우), 셸은 30·40초(빌드·테스트)로 둔다
 */
export const TOOL_TURN: [number, "thinking" | "working" | "idle", ("read" | "edit" | "shell")?][] = [
  [0, "thinking"],
  [8_000, "working", "read"],
  [9_500, "thinking"],
  [15_500, "working", "shell"],
  [45_500, "thinking"],
  [52_500, "working", "edit"],
  [53_500, "thinking"],
  [58_500, "working", "read"],
  [60_500, "thinking"],
  [69_500, "working", "edit"],
  [71_000, "thinking"],
  [77_000, "working", "shell"],
  [117_000, "thinking"],
  [125_000, "working", "edit"],
  [126_000, "thinking"],
  [133_000, "working", "read"],
  [134_000, "thinking"],
  [142_000, "idle"],
];

/** 도구 많은 턴에서 나온 그림(고양이·소품·말풍선의 이름:프레임:뒤집기)의 가짓수와, 턴 동안 그림이 바뀐 횟수. */
export function measureToolTurn(scale = 1): { pictures: number; cat: number; changes: number } {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s0", "r1", "idle", { prompts: 0, turns: 0 }));
  // 쉬기 시작한 첫 1분이 지나 멈춘 고양이에게 프롬프트가 온다
  const start = 90_000;
  const inputs: [number, () => void][] = TOOL_TURN.map(([at, phase, tool]) => [
    start + at,
    () => w.apply(session("s0", "r1", phase, phase === "idle" ? { prompts: 1, turns: 1, turn_ms: at } : { prompts: 1, turns: 0, ...(tool ? { tool } : {}) })),
  ]);
  const end = start + TOOL_TURN.at(-1)![0] + 3000;
  const pictures = new Set<string>();
  const cat = new Set<string>();
  let changes = 0;
  overlayHost(w, 0, end, scale, (frame, t) => {
    if (t < start) return;
    if (frame.changed) changes++;
    for (const sprite of frame.sprites) {
      const key = `${sprite.name}:${sprite.frame}:${sprite.flip ? "L" : "R"}`;
      pictures.add(key);
      if (sprite.kind === "cat") cat.add(key);
    }
  }, inputs);
  return { pictures: pictures.size, cat: cat.size, changes };
}
