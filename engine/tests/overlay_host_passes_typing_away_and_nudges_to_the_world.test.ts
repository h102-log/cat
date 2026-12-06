// 스펙: specs/2026-12-06-work-rhythm.md
// A6·A7·A8의 호스트 쪽: 오버레이 호스트는 자기 창 `rooms` 메시지의 방 `typing`과 창 단위 `away`·`nudges`를 그대로 엔진에 넘긴다.
//    스냅숏의 자기 창 항목도 같다
// D2 … 마지막 키 입력 뒤 1.5초 동안 `rooms` 메시지의 그 방에 선택 필드 `typing`(거짓이면 뺌)을 싣는다
// D4 … 오버레이는 PC 전체의 값을 `rooms` 메시지의 창 단위 선택 필드 `away`(거짓이면 뺌)로 모든 창에 싣는다
// D5 … `nudges`는 `away`와 같이 창 단위 선택 필드(0이면 뺌)다
import { expect, it } from "vitest";
import { route, type RoomsMessage } from "../overlay/route";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { rooms, session, world } from "./fixtures";

const MINE = 7;
const OTHER = 8;
const STEP = 1000 / SHARED_FPS;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;

const r1Cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat")!;
const mine = (extra: Partial<RoomsMessage> = {}): RoomsMessage => ({ type: "rooms", window: MINE, rooms: rooms("r1"), ...extra });

/** 자기 창에 쉬는 고양이 한 마리를 둔 World. 1분 쉬어 멈춘 뒤 하는 동작이 없는 첫 틱의 시각을 낸다. */
function resting(first: RoomsMessage = mine()): { w: World; t: number } {
  const w = world();
  route(w, first, MINE, 0);
  route(w, session("s1", "r1", "idle"), MINE, 0);
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms.some((room) => room.act !== undefined); t += STEP);
  return { w, t };
}

it("방의 typing을 넘긴다. 다른 창의 rooms는 버린다", () => {
  const { w, t } = resting();
  route(w, { type: "rooms", window: OTHER, rooms: [{ ...rooms("r1")[0], typing: true }] }, MINE, t);
  expect(r1Cat(w.frame(t, 1)).name).toBe("idle_loaf");
  route(w, mine({ rooms: [{ ...rooms("r1")[0], typing: true }] }), MINE, t);
  expect(r1Cat(w.frame(t, 1))).toMatchObject({ name: "sit_look", frame: 1, flip: true });
  // 거짓이면 빠진다
  route(w, mine(), MINE, t + 1500);
  expect(r1Cat(w.frame(t + 1500, 1)).name).toBe("idle_loaf");
});

it("창 단위 away를 넘기고, 빠지면 풀린다", () => {
  const { w, t } = resting();
  route(w, { type: "rooms", window: OTHER, rooms: rooms("r1"), away: true }, MINE, t);
  expect(r1Cat(w.frame(t, 1)).name).toBe("idle_loaf");
  route(w, mine({ away: true }), MINE, t);
  expect(r1Cat(w.frame(t, 1)).name).toBe("loaf_doze");
  route(w, mine(), MINE, t + 60_000);
  expect(r1Cat(w.frame(t + 60_000, 1)).name).toBe("stretch_bow");
});

it("창 단위 nudges가 늘면 하품한다. 빠진 값은 0이다", () => {
  const { w, t } = resting(mine({ nudges: 2 }));
  route(w, { type: "rooms", window: OTHER, rooms: rooms("r1"), nudges: 3 }, MINE, t);
  expect(r1Cat(w.frame(t, 1)).name).toBe("idle_loaf");
  route(w, mine({ nudges: 3 }), MINE, t);
  expect(r1Cat(w.frame(t, 1)).name).toBe("yawn");

  // 0이면 브로커가 빼므로, 빠진 뒤 1이 오면 늘어난 것이다
  const fresh = resting();
  route(fresh.w, mine({ nudges: 1 }), MINE, fresh.t);
  expect(r1Cat(fresh.w.frame(fresh.t, 1)).name).toBe("yawn");
});

it("스냅숏의 자기 창 항목에서도 away·nudges를 읽고, 자기 창이 없는 스냅숏은 앞 값을 지우지 않는다", () => {
  const { w, t } = resting(mine({ nudges: 4 }));
  const snapshot = (entries: RoomsMessage[]) => ({ type: "snapshot" as const, sessions: [session("s1", "r1", "idle")], rooms: entries });
  // 자기 창이 없는 스냅숏 뒤에 같은 값이 와도 늘어난 것이 아니다
  route(w, snapshot([{ type: "rooms", window: OTHER, rooms: rooms("r3"), nudges: 9 }]), MINE, t);
  route(w, mine({ nudges: 4 }), MINE, t);
  expect(r1Cat(w.frame(t, 1)).name).not.toBe("yawn");
  route(w, snapshot([mine({ away: true, nudges: 4 })]), MINE, t + 5000);
  expect(r1Cat(w.frame(t + 5000, 1)).name).toBe("loaf_doze");
});
