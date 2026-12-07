// 스펙: specs/2026-12-06-neighbor-cats.md
// A6 플레이그라운드에서 짝 동작(코 인사·앞발 톡)과 바쁜 이웃 구경을 일으켜 본다
//    (엔진 쪽: 단추가 재생하는 각본이 타임라인 뒤의 아래쪽 r3·r4에서 짝 동작과 구경을 낸다. 화면의 단추와 방 이름 글자는
//     playground/main.ts가 맡는다)
// D1 제자리 높이 차이가 칸 한 변 이내여야 짝이다. 타임라인 끝에서 r3 고양이는 위쪽에 놓아 둔 채라, 짝 동작 각본은 먼저 바닥에 내려놓는다
// D3 이웃 방의 세션이 60초 넘게 쉬지 않으면 옆방의 쉬는 고양이가 구경하고, 이웃이 쉬면 달려 돌아온다
import { expect, it } from "vitest";
import { busyScript, NEIGHBOR_ROOMS, pairScript, TIMELINE, type Step } from "../playground/timeline";
import { SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, RoomState, World } from "../src/world";
import { world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const { west, east } = NEIGHBOR_ROOMS;

const roomOf = (frame: Frame, id: string): RoomState => frame.rooms.find((room) => room.runtime_id === id)!;
const settled = (room: RoomState) => room.situation === "A2" && !room.act && !room.near && !room.dash && !room.stay && !room.homing && !room.pair && !room.watch;

/** from부터 r3·r4 고양이가 모두 제자리에서 아무것도 하지 않는 첫 틱까지 돌린다. 그 틱의 시각을 낸다. */
function settle(w: World, from: number): number {
  for (let t = from; t < from + 120_000; t += STEP) {
    const frame = w.frame(t, 1);
    if (settled(roomOf(frame, west)) && settled(roomOf(frame, east))) return t;
  }
  throw new Error("2분 안에 r3·r4 고양이가 제자리에서 쉬지 않는다");
}

/** 타임라인을 끝까지 재생한 뒤 r3·r4 고양이가 모두 제자리에서 아무것도 하지 않는 첫 틱까지 돌린다. */
function afterTimeline(): { w: World; t: number } {
  let pick = 0;
  const w = world(() => (pick++ % 4) / 4);
  let next = 0;
  let t = 0;
  for (; next < TIMELINE.length; t += STEP) {
    for (; next < TIMELINE.length && TIMELINE[next].at <= t; next++) {
      const step = TIMELINE[next];
      if (step.rooms) w.setRooms(step.rooms, t);
      if (step.msg) w.apply(step.msg);
      if (step.act) w.ask(step.act.room, step.act.kind);
    }
    w.frame(t, 1);
  }
  return { w, t: settle(w, t) };
}

/** 각본을 재생하며 r3·r4의 방 상태를 표본마다 모은다. main.ts처럼 방 목록·메시지·시킬 동작을 넘긴다. */
function play(w: World, from: number, steps: Step[], ms: number): { t: number; frame: Frame }[] {
  const seen = [];
  let next = 0;
  for (let t = from; t < from + ms; t += STEP) {
    for (; next < steps.length && steps[next].at <= t; next++) {
      const step = steps[next];
      if (step.rooms) w.setRooms(step.rooms, t);
      if (step.msg) w.apply(step.msg);
      if (step.act) w.ask(step.act.room, step.act.kind);
    }
    seen.push({ t, frame: w.frame(t, 1) });
  }
  return seen;
}

/** 방 상태의 짝 동작·구경 단계가 바뀐 차례. */
const stages = (seen: { frame: Frame }[], id: string, of: "pair" | "watch") =>
  seen.map(({ frame }) => roomOf(frame, id)[of] ?? "-").filter((stage, i, all) => stage !== all[i - 1]);

it("이웃 각본은 시간 순서이고 단계마다 설명이 있다", () => {
  for (const steps of [pairScript(1000, "boop", false), pairScript(1000, "tap", true), busyScript(1000)]) {
    steps.forEach((step, i) => {
      expect(step.label).not.toBe("");
      if (i > 0) expect(step.at).toBeGreaterThanOrEqual(steps[i - 1].at);
    });
  }
});

it("A6: 짝 동작 단추 — r3 고양이를 바닥에 내려놓은 뒤 r3·r4가 코 인사를 하고, 이어서 앞발 톡을 한다", () => {
  const { w, t } = afterTimeline();
  const boop = play(w, t, pairScript(t, "boop", false), 8000);
  expect(stages(boop, west, "pair")).toEqual(["-", "run", "boop", "-"]);
  expect(stages(boop, east, "pair")).toEqual(["-", "run", "boop", "-"]);
  // 마주 보고 코를 맞댄다: 왼쪽 방(r3) 고양이는 그대로, 오른쪽 방(r4) 고양이는 뒤집는다.
  // [의도] 둘 다 벽에 닿은 표본을 본다
  // [이유] 달리기가 늘 초당 96도트라(specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2) 벽에 더 가까이 놓아 둔 r3(x 0.7)이
  //        먼저 닿아 제 그림의 첫 프레임으로 r4를 기다린다(specs/2026-12-06-neighbor-cats.md D2의 "둘 다 닿은 때부터")
  const both = (frame: Frame, stage: string) => roomOf(frame, west).pair === stage && roomOf(frame, east).pair === stage;
  const nose = boop.find(({ frame }) => both(frame, "boop"))!.frame;
  const noses = nose.sprites.filter((sprite) => sprite.name === "nose_boop");
  expect(noses.map((sprite) => sprite.flip).sort()).toEqual([false, true]);

  // 짝 동작 동안 지난 유휴 동작 차례가 끝난 뒤에 누른다
  const u = settle(w, boop.at(-1)!.t + STEP);
  // 달려가기·앞발 톡 2초·달려 돌아오기. 방 너비 420px에서 벽까지 186도트라 한쪽에 약 1.9초다
  // (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2, 늘 초당 96도트)
  const tap = play(w, u, pairScript(u, "tap", true), 7000);
  expect(stages(tap, west, "pair")).toEqual(["run", "tap", "-"]);
  const paw = tap.find(({ frame }) => both(frame, "tap"))!.frame;
  expect(paw.sprites.some((sprite) => sprite.name === "paw_tap" && !sprite.flip)).toBe(true);
  expect(paw.sprites.some((sprite) => sprite.name === "sit_look" && sprite.flip)).toBe(true);
});

it("A6: 바쁜 이웃 단추 — r3이 60초 넘게 생각하면 r4가 r3 쪽 벽에서 구경하고, r3이 Stop하면 달려 돌아온다", () => {
  const { w, t } = afterTimeline();
  const steps = busyScript(t);
  const seen = play(w, t, steps, steps.at(-1)!.at - t + 2000);
  expect(stages(seen, east, "watch")).toEqual(["-", "run", "sit", "-"]);
  const started = seen.find(({ frame }) => roomOf(frame, east).watch !== undefined)!;
  expect(started.t).toBeGreaterThanOrEqual(t + TUNING.watchBusyMs);
  const back = seen.find(({ t: u, frame }) => u > started.t && roomOf(frame, east).watch === undefined)!;
  expect(back.t).toBeGreaterThanOrEqual(steps.at(-1)!.at);
  expect(roomOf(back.frame, east).dash).toBe(true);
});
