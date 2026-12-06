// 스펙: specs/2026-12-06-cursor-follow.md
// A9 엔진·호스트: 제자리를 떠난 방 고양이가 있으면 `spots`를 100ms에 많아야 한 번 보내고, 모두 제자리로 돌아오면 빈 목록을 한 번
//    보낸다
// D4 웹뷰 호스트가 제자리를 떠난 방 고양이의 가로 자리(도트)를 ws로 브로커에 보낸다(`{"type":"spots","window":…,"rooms":[{"runtime_id","x"}]}`,
//    창마다 목록 통째로, 바뀌면 100ms에 많아야 한 번). 따라오기뿐 아니라 어슬렁·우다다·달려 돌아오기에도 쓴다
import { expect, it } from "vitest";
import { spotsSender, type SpotsMessage } from "../overlay/route";
import type { Dot } from "../src/near";
import { HOME_AT, homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME = homeOf(RECTS.r1, HOME_AT, atlas.cell);
const SPOTS_MS = 100;

const r1Cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;
const awayOf = (frame: Frame) => r1Cat(frame).x - HOME.x;

function stage(extra: Partial<Room> = {}): Room[] {
  return [{ runtime_id: "r1", rect: RECTS.r1, ...extra }, { runtime_id: "r2", rect: RECTS.r2 }];
}

function rested(w: World): number {
  w.setRooms(stage(), 0);
  w.apply(session("a", "r1", "idle"));
  // [의도] r2에는 세션을 두지 않는다(잔다). 그래야 r1만 쉬는 고양이다
  // [이유] 전에는 생각 중인 세션을 두었는데, 좌우 옆방이 60초 넘게 쉬지 않으면 쉬는 r1이 그 벽까지 달려가 구경하게 되어
  //        이 테스트가 보는 제자리의 r1이 없어진다 (specs/2026-12-06-neighbor-cats.md D3)
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms.some((each) => each.act !== undefined); t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

it("Frame.spots는 제자리를 떠나 그려진 방 고양이의 지금 가로 자리(도트)이고, 제자리의 고양이와 손에 든 고양이는 싣지 않는다", () => {
  const w = world();
  const t0 = rested(w);
  expect(w.frame(t0, 1).spots).toEqual([]);
  // 커서를 따라 떠났다 돌아오는 동안
  const cursor: Dot = { x: -100, y: 24 };
  w.setRooms(stage({ cursor }), t0);
  let away = 0;
  for (let t = t0; t < t0 + 6000; t += STEP) {
    const frame = w.frame(t, 1);
    const x = awayOf(frame);
    expect(frame.spots).toEqual(x === 0 ? [] : [{ runtime_id: "r1", x }]);
    if (x !== 0) away++;
  }
  expect(away).toBeGreaterThan(10);
  // 어슬렁하는 동안
  const amble = world();
  const free = rested(amble);
  amble.ask("r1", "amble");
  let ambled = 0;
  for (let t = free; t < free + 6000; t += STEP) {
    const frame = amble.frame(t, 1);
    const x = awayOf(frame);
    expect(frame.spots).toEqual(x === 0 ? [] : [{ runtime_id: "r1", x }]);
    if (x !== 0) ambled++;
  }
  expect(ambled).toBeGreaterThan(5);
  // 떠나 있다가 쥐이면 그 표본부터 싣지 않는다
  const held = world();
  const t1 = rested(held);
  held.setRooms(stage({ cursor }), t1);
  let t = t1;
  for (; awayOf(held.frame(t, 1)) === 0; t += STEP) if (t > t1 + 5000) throw new Error("떠나지 않는다");
  held.setRooms(stage({ cursor, held: true }), t + STEP);
  expect(held.frame(t + STEP, 1).spots).toEqual([]);
});

it("호스트는 spots가 바뀐 때만, 100ms에 많아야 한 번 보내고, 모두 제자리로 돌아오면 빈 목록을 한 번 보낸다", () => {
  const sender = spotsSender(7);
  const msg = (rooms: { runtime_id: string; x: number }[]): SpotsMessage => ({ type: "spots", window: 7, rooms });
  // 처음부터 모두 제자리면 보내지 않는다
  expect(sender.offer([], 0)).toEqual({});
  expect(sender.offer([{ runtime_id: "r1", x: -4 }], 10)).toEqual({ send: msg([{ runtime_id: "r1", x: -4 }]) });
  // 100ms가 차지 않았으면 보내지 않고, 다시 볼 때를 알려 준다
  expect(sender.offer([{ runtime_id: "r1", x: -5 }], 50)).toEqual({ retry: 10 + SPOTS_MS });
  expect(sender.offer([{ runtime_id: "r1", x: -6 }], 10 + SPOTS_MS)).toEqual({ send: msg([{ runtime_id: "r1", x: -6 }]) });
  // 그대로면 보내지 않는다
  expect(sender.offer([{ runtime_id: "r1", x: -6 }], 400)).toEqual({});
  // 다른 방이 떠나도 목록을 통째로 보낸다
  expect(sender.offer([{ runtime_id: "r1", x: -6 }, { runtime_id: "r2", x: 3 }], 500)).toEqual({
    send: msg([{ runtime_id: "r1", x: -6 }, { runtime_id: "r2", x: 3 }]),
  });
  // 모두 제자리로 돌아오면 빈 목록을 한 번 보낸다
  expect(sender.offer([], 650)).toEqual({ send: msg([]) });
  expect(sender.offer([], 900)).toEqual({});
});

it("연결이 다시 붙으면 다음 표본에서 지금 목록을 다시 보낸다. 제자리면 보내지 않는다", () => {
  const sender = spotsSender(3);
  expect(sender.offer([{ runtime_id: "r1", x: 8 }], 0).send).toBeDefined();
  sender.reset();
  expect(sender.offer([{ runtime_id: "r1", x: 8 }], 20)).toEqual({ send: { type: "spots", window: 3, rooms: [{ runtime_id: "r1", x: 8 }] } });
  sender.reset();
  expect(sender.offer([], 500)).toEqual({});
});

it("World를 표본하며 보내면: 보낸 메시지 사이는 100ms 이상이고, 떠난 자리를 실은 메시지가 있으며, 마지막은 빈 목록이다", () => {
  const w = world();
  const t0 = rested(w);
  w.setRooms(stage({ cursor: { x: -100, y: 24 } }), t0);
  const sender = spotsSender(1);
  const sent: { t: number; msg: SpotsMessage }[] = [];
  // 호스트처럼 smooth이면 30fps, 아니면 8fps 격자로 뜨고, 다시 볼 때를 알려 주면 그때도 뜬다
  let retry = Infinity;
  for (let t = t0; t < t0 + 15_000; ) {
    const frame = w.frame(t, 1);
    const { send, retry: again } = sender.offer(frame.spots, t);
    if (send) sent.push({ t, msg: send });
    if (again !== undefined) retry = again;
    const tick = (Math.floor(t / STEP) + 1) * STEP;
    const next = Math.min(frame.smooth ? t + 1000 / TUNING.moveFps : tick, retry > t ? retry : tick);
    t = next;
  }
  expect(sent.length).toBeGreaterThan(2);
  for (let i = 1; i < sent.length; i++) expect(sent[i].t - sent[i - 1].t).toBeGreaterThanOrEqual(SPOTS_MS);
  expect(sent.some(({ msg }) => msg.rooms.length === 1 && msg.rooms[0].x < 0)).toBe(true);
  expect(sent[sent.length - 1].msg.rooms).toEqual([]);
  expect(sent.filter(({ msg }) => msg.rooms.length === 0).length).toBe(1);
});
