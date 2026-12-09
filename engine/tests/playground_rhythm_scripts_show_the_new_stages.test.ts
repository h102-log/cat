// 스펙: specs/2026-12-06-work-rhythm.md
// A11 플레이그라운드에서 타자·자리 비움·조르기를 흉내 내는 단추와 긴 생각을 보는 각본으로 위 연출을 본다
//     (엔진 쪽: 단추가 재생하는 각본이 타임라인 뒤의 r4에서 프롬프트 받기·서성임·조는 생각·꼬리 세우기·장난감 쥐를 차례로 낸다.
//      타자·자리 비움·조르기 단추는 방 목록의 값만 바꾸므로 tests/typing_*·away_*·nudges_*가 그 연출을 본다)
// 스펙: specs/2026-12-09-livelier-resting-and-working-cats.md
// 플레이그라운드의 도구 많은 턴 단추로 셸 상자의 주기(D7), 오래 이어진 도구의 변주(D8), 턴 동안 쌓이는 생각(D9)을 본다
//     (엔진 쪽: 그 단추가 재생하는 각본이 r4에서 상자를 내밀었다 들이고, 12초 넘은 셸에서 상자를 돌리며, 10초가 안 되는 생각 구간들이
//      쌓여 서성임과 조는 생각을 낸다)
import { expect, it } from "vitest";
import { RHYTHM_ROOM, STAGE, TIMELINE, TOOL_TURN, toolTurnScript, turnScript, type Step } from "../playground/timeline";
import { SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { RoomState, Sprite, World } from "../src/world";
import { atlas, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;

/** 타임라인을 끝까지 재생한 뒤 r4 고양이가 제자리에서 아무것도 하지 않는 첫 틱까지 돌린다. */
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
  for (const end = t + 120_000; t < end; t += STEP) {
    const r4 = w.frame(t, 1).rooms.find((room) => room.runtime_id === RHYTHM_ROOM)!;
    if (r4.situation === "A2" && !r4.act && !r4.near && !r4.dash && !r4.stay && !r4.homing) return { w, t };
  }
  throw new Error("타임라인 뒤 2분 안에 r4 고양이가 제자리에서 쉬지 않는다");
}

/** 각본을 재생하며 r4의 방 상태를 표본마다 모은다. */
function play(w: World, from: number, steps: Step[], ms: number): RoomState[] {
  const seen: RoomState[] = [];
  let next = 0;
  for (let t = from; t < from + ms; t += STEP) {
    for (; next < steps.length && steps[next].at <= t; next++) if (steps[next].msg) w.apply(steps[next].msg!);
    seen.push(w.frame(t, 1).rooms.find((room) => room.runtime_id === RHYTHM_ROOM)!);
  }
  return seen;
}

const stages = (seen: RoomState[]) =>
  seen.map((room) => `${room.situation}${room.ponder ? ` ${room.ponder}` : ""}${room.toy ? " 쥐" : ""}`).filter((key, i, all) => key !== all[i - 1]);

it("각본은 시간 순서이고 단계마다 설명이 있다", () => {
  for (const steps of [
    turnScript(1000, null, 50_000, 130_000),
    turnScript(1000, { prompts: 2, turns: 2 }, 3000, 3000),
    toolTurnScript(1000, null),
    toolTurnScript(1000, { prompts: 2, turns: 2 }),
  ]) {
    steps.forEach((step, i) => {
      expect(step.label).not.toBe("");
      if (i > 0) expect(step.at).toBeGreaterThanOrEqual(steps[i - 1].at);
    });
  }
});

it("긴 생각 각본: 프롬프트 받기 → 생각 → 서성임 → 조는 생각 → 꼬리 세우기와 장난감 쥐. 이어서 프롬프트 받기 각본은 쥐를 치운다", () => {
  const { w, t } = afterTimeline();
  const long = turnScript(t, null, 50_000, 130_000);
  expect(stages(play(w, t, long, 55_000))).toEqual(["E2", "A3", "A3 pace", "A3 doze", "E1 쥐", "A2 쥐"]);
  const short = turnScript(t + 55_000, { prompts: 1, turns: 1 }, 3000, 3000);
  expect(stages(play(w, t + 55_000, short, 6000))).toEqual(["E2", "A3", "E1", "A2"]);
});

/** 각본을 재생하며 r4의 방 상태와 r4 고양이의 그림을 표본마다 모은다. */
function watch(w: World, from: number, steps: Step[], ms: number): { t: number; room: RoomState; cat: Sprite }[] {
  const seen: { t: number; room: RoomState; cat: Sprite }[] = [];
  let next = 0;
  for (let t = from; t < from + ms; t += STEP) {
    for (; next < steps.length && steps[next].at <= t; next++) if (steps[next].msg) w.apply(steps[next].msg!);
    const frame = w.frame(t, 1);
    const room = frame.rooms.find((one) => one.runtime_id === RHYTHM_ROOM)!;
    // r4는 아래 오른쪽 방이다
    const cats = frame.sprites.filter((sprite) => sprite.kind === "cat" && sprite.palette === room.palette && sprite.y > STAGE.height / 2 && sprite.x > STAGE.width / 2 - atlas.cell);
    expect(cats).toHaveLength(1);
    seen.push({ t: t - from, room, cat: cats[0] });
  }
  return seen;
}

it("도구 많은 턴 각본: 10초가 안 되는 생각 구간들이 쌓여 서성임과 조는 생각이 나오고, 셸 동안 상자에서 내다봤다 들어가며 12초가 넘으면 상자를 돌린다", () => {
  const { w, t } = afterTimeline();
  const steps = toolTurnScript(t, null);
  const end = TOOL_TURN.at(-1)![0];
  const seen = watch(w, t, steps, end + 3000);

  // 생각 구간은 하나도 서성이기 시작하는 시간(10초)에 이르지 않는다. 서성임·조는 생각은 턴 동안 쌓인 생각에서만 나온다
  const thinking = TOOL_TURN.flatMap(([at, phase], i) => (phase === "thinking" ? [TOOL_TURN[i + 1][0] - at] : []));
  expect(Math.max(...thinking)).toBeLessThan(TUNING.thinkPaceMs);
  expect(stages(seen.map((one) => one.room))).toEqual([
    "E2", "A3", "A4", "A3", "A3 pace", "A4", "A3 pace", "A4", "A3 pace", "A4", "A3 pace", "A4", "A3 pace", "A3 doze",
    "A4", "A3 doze", "A4", "A3 doze", "A4", "A3 doze", "E1 쥐", "A2 쥐",
  ]);

  // 셸 두 번(30초, 40초)
  const shells = TOOL_TURN.flatMap(([at, , tool], i) => (tool === "shell" ? [[at, TOOL_TURN[i + 1][0]]] : []));
  expect(shells).toHaveLength(2);
  for (const [from, to] of shells) {
    // 제자리로 달려 돌아온 뒤부터 상자 그림이다
    const box = seen.filter((one) => one.t >= from && one.t < to && one.cat.name === "box_peek");
    expect(box.length).toBeGreaterThan(0);
    const early = box.filter((one) => one.t - from < TUNING.toolLongMs);
    const late = box.filter((one) => one.t - from >= TUNING.toolLongMs);
    // 처음 12초는 상자를 돌리지 않고 내다봤다 들어가기만 되풀이한다
    expect(new Set(early.map((one) => one.cat.frame))).toEqual(new Set([0, 1]));
    expect(new Set(early.map((one) => one.cat.flip))).toEqual(new Set([false]));
    // 그 뒤로는 6초씩 번갈아 상자를 돌린다
    expect(new Set(late.map((one) => one.cat.flip))).toEqual(new Set([false, true]));
    expect(new Set(late.map((one) => one.cat.frame))).toEqual(new Set([0, 1]));
  }
});
