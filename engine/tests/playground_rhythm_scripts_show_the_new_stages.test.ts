// 스펙: specs/2026-12-06-work-rhythm.md
// A11 플레이그라운드에서 타자·자리 비움·조르기를 흉내 내는 단추와 긴 생각을 보는 각본으로 위 연출을 본다
//     (엔진 쪽: 단추가 재생하는 각본이 타임라인 뒤의 r4에서 프롬프트 받기·서성임·조는 생각·꼬리 세우기·장난감 쥐를 차례로 낸다.
//      타자·자리 비움·조르기 단추는 방 목록의 값만 바꾸므로 tests/typing_*·away_*·nudges_*가 그 연출을 본다)
import { expect, it } from "vitest";
import { RHYTHM_ROOM, TIMELINE, turnScript, type Step } from "../playground/timeline";
import { SHARED_FPS } from "../src/timing";
import type { RoomState, World } from "../src/world";
import { world } from "./fixtures";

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
  for (const steps of [turnScript(1000, null, 50_000, 130_000), turnScript(1000, { prompts: 2, turns: 2 }, 3000, 3000)]) {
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
