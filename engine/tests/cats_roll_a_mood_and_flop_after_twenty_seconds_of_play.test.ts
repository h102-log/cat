// 스펙: specs/2026-12-06-cursor-follow.md
// A6 엔진: 기분 굴림이 따라오기·바라보기만·무시를 비중대로 고르고, 바라보기만은 걷지 않으며, 무시는 커서 반대쪽을 보고 앉았다
//    돌아온다. 오래 놀지 않은 고양이는 따라오기 비중이 오르고, 20초 넘게 논 고양이는 드러누워 60초 동안 반응하지 않는다
// D2 반응을 시작할 때마다 기분을 굴린다(유휴 동작의 난수 `dice`). 비중은 따라오기 6 · 바라보기만 2.5 · 무시 1.5이고, 마지막으로 논
//    뒤 5분마다 따라오기에 1을 더한다(많아야 3). 한 반응에서 걷기·앞발·덮치기를 합쳐 20초 넘게 놀면 지쳐 드러눕고 60초 동안 커서에
//    반응하지 않는다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { HOME_AT, homeOf, type Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const CELL = atlas.cell;
const WIDE: Rect = { x: 0, y: 0, w: 1000, h: 240 };
const HOME = homeOf(WIDE, HOME_AT, CELL);
const PLAY = ["walk", "paw", "pounce"];

const catOf = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat")!;
const roomOf = (frame: Frame) => frame.rooms[0];
const awayOf = (frame: Frame) => catOf(frame).x - HOME.x;

function stage(cursor: Dot | null): Room[] {
  return [{ runtime_id: "r1", rect: WIDE, ...(cursor && { cursor }) }];
}

/** 굴림 값을 바꿀 수 있는 World. roll.value를 바꾸면 그다음 굴림부터 그 값이다. */
function rolling(): { w: World; roll: { value: number } } {
  const roll = { value: 0 };
  return { w: world(() => 0, () => roll.value), roll };
}

function rested(w: World): number {
  w.setRooms(stage(null), 0);
  w.apply(session("a", "r1", "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; roomOf(w.frame(t, 1)).act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

/** from 뒤에서 유휴 동작이 끝난 첫 틱. 다음 유휴 동작까지 45초 넘게 남는다. */
function afterAct(w: World, from: number): number {
  let t = from;
  for (; roomOf(w.frame(t, 1)).act === undefined; t += STEP) if (t > from + 200_000) throw new Error("유휴 동작이 오지 않는다");
  for (; roomOf(w.frame(t, 1)).act !== undefined; t += STEP) if (t > from + 300_000) throw new Error("유휴 동작이 끝나지 않는다");
  return t;
}

/** t에 커서를 cursor에 두고, 그 첫 표본에서만 굴림이 value다. */
function point(w: World, roll: { value: number }, value: number, cursor: Dot, t: number): Frame {
  w.setRooms(stage(cursor), t);
  roll.value = value;
  const frame = w.frame(t, 1);
  roll.value = 0;
  return frame;
}

function run(w: World, from: number, until: number): { t: number; frame: Frame }[] {
  const out = [];
  for (let t = from; t < until; t += STEP) out.push({ t, frame: w.frame(t, 1) });
  return out;
}

const weights = TUNING.moodWeights;
/** 따라오기에 bonus를 더했을 때 굴림이 따라오기가 되는 몫(0–1)의 끝. */
const followShare = (bonus: number) => (weights.follow + bonus) / (weights.follow + bonus + weights.look + weights.snub);
const lookEnd = (weights.follow + weights.look) / (weights.follow + weights.look + weights.snub);

it("기분 굴림은 따라오기 6 · 바라보기만 2.5 · 무시 1.5의 비중이다", () => {
  expect(weights).toEqual({ follow: 6, look: 2.5, snub: 1.5 });
  const cases: [number, string][] = [
    [0, "follow"],
    [followShare(0) - 0.01, "follow"],
    [followShare(0) + 0.01, "look"],
    [lookEnd - 0.01, "look"],
    [lookEnd + 0.01, "snub"],
    [0.99, "snub"],
  ];
  for (const [value, mood] of cases) {
    const { w, roll } = rolling();
    const t0 = rested(w);
    point(w, roll, value, { x: -60, y: 24 }, t0);
    const ticks = run(w, t0 + STEP, t0 + 3000);
    const names = new Set(ticks.map(({ frame }) => catOf(frame).name));
    const phases = new Set(ticks.map(({ frame }) => roomOf(frame).near));
    if (mood === "follow") {
      expect(names, `${value}`).toContain("walk_amble");
    } else if (mood === "look") {
      // 바라보기만은 걷지 않는다
      expect(names, `${value}`).toContain("loaf_gaze");
      for (const name of ["walk_amble", "paw_swat", "pounce", "sit_look"]) expect(names, `${value}`).not.toContain(name);
      for (const { frame } of ticks) expect(awayOf(frame)).toBe(0);
    } else {
      expect(phases, `${value}`).toContain("snub");
      for (const name of ["walk_amble", "paw_swat", "pounce", "loaf_gaze"]) expect(names, `${value}`).not.toContain(name);
    }
  }
});

it("무시: 커서 반대쪽을 보고 1.5초쯤 앉았다가 제자리의 쉬던 그림으로 돌아온다", () => {
  for (const [cursor, flip] of [[{ x: -60, y: 24 }, false], [{ x: 120, y: 24 }, true]] as const) {
    const { w, roll } = rolling();
    const t0 = rested(w);
    const before = catOf(w.frame(t0, 1));
    point(w, roll, 0.99, cursor, t0);
    const ticks = run(w, t0 + STEP, t0 + 5000);
    const sitting = ticks.filter(({ frame }) => catOf(frame).name === "sit_look");
    expect(sitting.length).toBeGreaterThan(0);
    // sit_look 1번은 오른쪽을 본다. 왼쪽 커서에는 오른쪽을, 오른쪽 커서에는 뒤집어 왼쪽을 본다
    for (const { frame } of sitting) {
      expect(catOf(frame)).toMatchObject({ frame: 1, flip, x: HOME.x });
      expect(roomOf(frame).near).toBe("snub");
    }
    const span = sitting[sitting.length - 1].t - sitting[0].t + STEP;
    expect(Math.abs(span - TUNING.snubMs)).toBeLessThanOrEqual(STEP);
    const last = ticks[ticks.length - 1].frame;
    expect(catOf(last)).toEqual(before);
    expect(roomOf(last).near).toBeUndefined();
  }
});

it("마지막으로 논 뒤 5분이 지난 고양이는 따라오기 비중이 1 오르고, 방금 논 고양이는 그대로다", () => {
  const value = followShare(1) - 0.005;
  expect(value).toBeGreaterThan(followShare(0));

  // 5분 넘게 놀지 않은 고양이: 따라온다
  const idle = rolling();
  const late = afterAct(idle.w, rested(idle.w) + TUNING.moodBoostMs);
  point(idle.w, idle.roll, value, { x: -60, y: 24 }, late);
  expect(run(idle.w, late + STEP, late + 3000).some(({ frame }) => catOf(frame).name === "walk_amble")).toBe(true);

  // 방금 논 고양이: 같은 굴림에 바라보기만 한다
  const played = rolling();
  const t0 = rested(played.w);
  point(played.w, played.roll, 0, { x: -60, y: 24 }, t0);
  let t = t0 + STEP;
  for (; roomOf(played.w.frame(t, 1)).near !== undefined; t += STEP) if (t > t0 + 30_000) throw new Error("반응이 끝나지 않는다");
  const soon = afterAct(played.w, t);
  expect(soon - t0).toBeLessThan(TUNING.moodBoostMs);
  point(played.w, played.roll, value, { x: -64, y: 28 }, soon);
  const ticks = run(played.w, soon + STEP, soon + 3000);
  expect(ticks.some(({ frame }) => roomOf(frame).near === "gaze")).toBe(true);
  expect(ticks.some(({ frame }) => catOf(frame).name === "walk_amble")).toBe(false);
});

it("따라오기에 더하는 값은 많아야 3이다", () => {
  const { w, roll } = rolling();
  // 30분 동안 놀지 않았다. 상한이 없으면 6을 더했을 것이다
  const t1 = afterAct(w, rested(w) + 30 * 60_000);
  point(w, roll, followShare(3) + 0.005, { x: -60, y: 24 }, t1);
  expect(followShare(6)).toBeGreaterThan(followShare(3) + 0.005);
  let ticks = run(w, t1 + STEP, t1 + 3000);
  expect(ticks.some(({ frame }) => catOf(frame).name === "walk_amble")).toBe(false);
  let t = t1 + 3000;
  for (; roomOf(w.frame(t, 1)).near !== undefined; t += STEP) if (t > t1 + 30_000) throw new Error("반응이 끝나지 않는다");
  // 바라보기만은 논 것이 아니다. 다음 반응에서 상한까지 더한 비중으로 굴린다
  const t2 = afterAct(w, t);
  point(w, roll, followShare(3) - 0.005, { x: -64, y: 28 }, t2);
  ticks = run(w, t2 + STEP, t2 + 3000);
  expect(ticks.some(({ frame }) => catOf(frame).name === "walk_amble")).toBe(true);
});

it("걷기·앞발·덮치기를 합쳐 20초 넘게 논 고양이는 드러눕고, 60초 동안 커서에 반응하지 않으며 꼬리는 몇 번만 친다", () => {
  const { w } = rolling();
  const t0 = rested(w);
  let x = 0;
  let dir = -1;
  let playing = 0;
  let t = t0;
  let flopAt: number | undefined;
  /** 고양이의 지금 자리 옆(1–3칸)에서 틱마다 조금씩 움직이는 커서. 벽 가까이 가면 반대쪽으로 옮긴다 */
  const tease = (n: number): Dot => {
    if (x <= -400) dir = 1;
    if (x >= 400) dir = -1;
    const at = dir < 0 ? x - 60 : x + CELL + 60;
    return { x: Math.floor(at / 4) * 4, y: 24 + 4 * (n % 2) };
  };
  for (let n = 0; flopAt === undefined; n++, t += STEP) {
    if (t > t0 + 90_000) throw new Error("90초 동안 드러눕지 않는다");
    w.setRooms(stage(tease(n)), t);
    const frame = w.frame(t, 1);
    const phase = roomOf(frame).near;
    expect(phase).toBeDefined();
    if (phase === "flop") flopAt = t;
    else if (PLAY.includes(phase!)) playing += STEP;
    x = awayOf(frame);
  }
  // 논 시간이 20초를 넘은 표본에서 드러눕는다
  expect(playing).toBeGreaterThanOrEqual(TUNING.playMaxMs - STEP);
  expect(playing).toBeLessThanOrEqual(TUNING.playMaxMs + STEP);

  // 드러누운 60초 동안은 커서를 계속 움직여도 반응하지 않는다
  const lying: Frame[] = [];
  for (let n = 0; t < flopAt! + TUNING.flopMs; n++, t += STEP) {
    w.setRooms(stage(tease(n)), t);
    lying.push(w.frame(t, 1));
  }
  for (const frame of lying) {
    expect(roomOf(frame).near).toBe("flop");
    expect(catOf(frame).name).toBe("flop_side");
    expect(awayOf(frame)).toBe(x);
  }
  const flicks = lying.filter((frame, i) => catOf(frame).frame === 1 && (i === 0 || catOf(lying[i - 1]).frame !== 1));
  expect(flicks.length).toBeGreaterThan(0);
  expect(flicks.length).toBeLessThanOrEqual(TUNING.flopFlickAtMs.length);

  // 60초가 지나면 일어나 돌아가고, 그 뒤 움직이는 커서에는 다시 반응한다
  let again = false;
  for (let n = 0; t < flopAt! + TUNING.flopMs + 30_000 && !again; n++, t += STEP) {
    w.setRooms(stage(tease(n)), t);
    const frame = w.frame(t, 1);
    expect(roomOf(frame).near).not.toBe("flop");
    x = awayOf(frame);
    again = roomOf(frame).near === "notice";
  }
  expect(again).toBe(true);
});

it("드러누운 고양이의 반응이 세션 상태 변화·방 숨김·쥠으로 끊겨도, 드러누운 때부터 60초 동안은 커서에 반응하지 않는다", () => {
  for (const cut of ["세션 상태", "방 숨김", "쥠"] as const) {
    const { w } = rolling();
    const t0 = rested(w);
    let x = 0;
    let dir = -1;
    let t = t0;
    let flopAt: number | undefined;
    // 위 테스트처럼 고양이 옆(1–3칸)에서 틱마다 조금씩 움직이는 커서로 드러누울 때까지 놀린다
    for (let n = 0; flopAt === undefined; n++, t += STEP) {
      if (t > t0 + 90_000) throw new Error("90초 동안 드러눕지 않는다");
      if (x <= -400) dir = 1;
      if (x >= 400) dir = -1;
      const at = dir < 0 ? x - 60 : x + CELL + 60;
      w.setRooms(stage({ x: Math.floor(at / 4) * 4, y: 24 + 4 * (n % 2) }), t);
      const frame = w.frame(t, 1);
      if (roomOf(frame).near === "flop") flopAt = t;
      x = awayOf(frame);
    }
    for (const end = t + 2000; t < end; t += STEP) w.frame(t, 1);
    // 드러누운 지 2초 뒤에 끊고 1–3초 뒤에 쉬는 모습으로 돌아온다
    if (cut === "세션 상태") {
      w.apply(session("a", "r1", "thinking"));
      for (const end = t + 3000; t < end; t += STEP) expect(roomOf(w.frame(t, 1)).near).toBeUndefined();
      w.apply(session("a", "r1", "idle"));
    } else if (cut === "방 숨김") {
      w.setRooms([], t);
      for (const end = t + 1000; t < end; t += STEP) w.frame(t, 1);
      w.setRooms(stage(null), t);
    } else {
      w.setRooms([{ ...stage(null)[0], held: true }], t);
      for (const end = t + 1000; t < end; t += STEP) expect(roomOf(w.frame(t, 1)).near).toBeUndefined();
      w.setRooms(stage(null), t);
    }
    for (const end = t + 1000; t < end; t += STEP) w.frame(t, 1);
    // 드러누운 지 60초가 될 때까지 제자리 옆(1–3칸)에서 커서를 계속 움직여도 반응하지 않는다
    for (let n = 0; t < flopAt! + TUNING.flopMs; n++, t += STEP) {
      w.setRooms(stage({ x: -60 - 4 * (n % 2), y: 24 }), t);
      const frame = w.frame(t, 1);
      expect(roomOf(frame).near, `${cut} ${t - flopAt!}ms`).toBeUndefined();
    }
    // 60초가 지나면 움직이는 커서에 다시 반응한다. 그때 하던 유휴 동작이 있으면 마친 뒤에 반응한다
    let again = false;
    for (let n = 0; t < flopAt! + TUNING.flopMs + 15_000 && !again; n++, t += STEP) {
      w.setRooms(stage({ x: -60 - 4 * (n % 2), y: 24 }), t);
      again = roomOf(w.frame(t, 1)).near !== undefined;
    }
    expect(again, cut).toBe(true);
  }
});
