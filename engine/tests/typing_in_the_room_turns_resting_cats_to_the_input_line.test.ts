// 스펙: specs/2026-12-06-work-rhythm.md
// A6 엔진: 그 방에 `typing`이 있는 동안 쉬는 고양이는 입력줄 쪽을 보고 앉고, 끝나면 하던 그림으로 돌아가며 1분 멈춤 시계를
//    다시 세지 않는다
// D2 그 분할 창에 타자를 치는 동안 쉬는 방 고양이(A2, 유휴 동작·커서 반응·달려 돌아오기 없음)는 앉아 입력줄 쪽(왼쪽)을 본다
//    (`sit_look` 1번을 뒤집음). … 마지막 키 입력 뒤 1.5초 동안 `rooms` 메시지의 그 방에 선택 필드 `typing`(거짓이면 뺌)을 싣는다.
//    타자 자세는 1분 멈춤 시계를 다시 세지 않는다
import { expect, it } from "vitest";
import { homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);

const room = (frame: Frame, id: string) => frame.rooms.find((each) => each.runtime_id === id)!;
function catIn(frame: Frame, id: string): Sprite {
  const rect = RECTS[id];
  return frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x >= rect.x && sprite.x < rect.x + rect.w && sprite.y >= rect.y && sprite.y < rect.y + rect.h)!;
}

/** r1·r2 두 방. typing에 든 방에 `typing`을 싣는다. */
function stage(...typing: string[]): Room[] {
  return ["r1", "r2"].map((id) => ({ runtime_id: id, rect: RECTS[id], ...(typing.includes(id) && { typing: true }) }));
}

/** r1·r2에 쉬는 세션을 둔 World. */
function resting(): World {
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "idle"));
  return w;
}

it("타자를 치는 방의 쉬는 고양이는 제자리에 앉아 왼쪽(입력줄 쪽)을 보고, 다른 방은 그대로다. 끝나면 하던 그림으로 돌아간다", () => {
  const w = resting();
  const twin = resting();
  for (let t = 0; t < T0; t += STEP) {
    w.frame(t, 1);
    twin.frame(t, 1);
  }
  w.setRooms(stage("r1"), T0);
  for (let t = T0; t < T0 + 1500; t += STEP) {
    const frame = w.frame(t, 1);
    const plain = twin.frame(t, 1);
    // sit_look 1번은 오른쪽을 본다. 뒤집어 왼쪽을 본다
    expect(catIn(frame, "r1")).toMatchObject({ name: "sit_look", frame: 1, flip: true, x: HOME.x, y: HOME.y });
    expect(room(frame, "r1")).toMatchObject({ situation: "A2", typing: true });
    expect(catIn(frame, "r2")).toEqual(catIn(plain, "r2"));
    expect(room(frame, "r2").typing).toBeUndefined();
  }
  w.setRooms(stage(), T0 + 1500);
  for (let t = T0 + 1500; t < T0 + 4000; t += STEP) {
    const frame = w.frame(t, 1);
    expect(frame.sprites).toEqual(twin.frame(t, 1).sprites);
    expect(room(frame, "r1").typing).toBeUndefined();
  }
});

it("1분 쉬어 멈춘 고양이는 타자를 치는 동안 입력줄 쪽을 보다가 멈춰 있던 그림으로 돌아가고, 멈춤 시계를 다시 세지 않는다", () => {
  const w = resting();
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms.some((each) => each.act !== undefined); t += STEP);
  const still = w.frame(t, 1);
  const due = still.next;
  expect(due).toBeGreaterThan(t + 5000);

  w.setRooms(stage("r1"), t);
  const typing = w.frame(t, 1);
  expect(catIn(typing, "r1")).toMatchObject({ name: "sit_look", frame: 1, flip: true });
  // 타자 자세는 다음 유휴 동작 시각을 밀지 않는다
  expect(typing.next).toBe(due);
  w.setRooms(stage(), t + 1500);
  const back = w.frame(t + 1500, 1);
  expect(back.sprites).toEqual(still.sprites);
  expect(back.next).toBe(due);
  // 그 뒤 다음 유휴 동작 때까지 그림이 바뀌지 않는다(꼬리를 다시 살랑이지 않는다)
  for (let u = t + 1500 + STEP; u < due; u += STEP) expect(w.frame(u, 1).changed).toBe(false);
});

it("쉬지 않는 고양이(생각 중), 유휴 동작을 하는 고양이는 타자를 쳐도 하던 그림 그대로다", () => {
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("a", "r1", "thinking"));
  w.apply(session("b", "r2", "idle"));
  for (let t = 0; t < T0; t += STEP) w.frame(t, 1);
  w.ask("r2", "groom");
  w.frame(T0, 1);
  w.setRooms(stage("r1", "r2"), T0);
  for (let t = T0 + STEP; t < T0 + 1500; t += STEP) {
    const frame = w.frame(t, 1);
    expect(catIn(frame, "r1").name).toBe("chatter_alert");
    expect(catIn(frame, "r2").name).toBe("groom_paw");
    expect(room(frame, "r2").act).toBe("groom");
  }
});

it("타자를 치는 동안에는 유휴 동작 차례가 와도 그 방 고양이에게 동작을 시키지 않고 지켜보기를 잇는다", () => {
  const w = resting();
  for (let t = 0; t < T0; t += STEP) w.frame(t, 1);
  w.setRooms(stage("r1", "r2"), T0);
  const end = T0 + TUNING.idleGapMs[1] + 5000;
  for (let t = T0; t < end; t += STEP) {
    const frame = w.frame(t, 1);
    for (const id of ["r1", "r2"]) {
      expect(room(frame, id).act).toBeUndefined();
      expect(catIn(frame, id)).toMatchObject({ name: "sit_look", frame: 1, flip: true });
    }
  }
});
