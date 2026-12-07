// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A7 더한 고양이는 15–30초마다 동작 하나를 하고 그 사이에는 그림이 바뀌지 않는다. 자리 비움 동안에는 새 동작을 시작하지 않는다.
//    벽·짝·소품이 필요한 그림과 충돌 그림은 고르지 않는다
// D10 (답) "전부 랜덤 동작. 세션에 따른 연기를 안하는 대신 그냥 일정 시간마다 랜덤 동작"
import { expect, it } from "vitest";
import { GUEST_ACTS, type GuestActKind } from "../src/guest";
import { BUMP_ARTS } from "../src/situation";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { atlas, session, world } from "./fixtures";
import { AFTER_BOX, cellAt, clashes, floorOf, INSET, outside, play, put, RECT, room, settle, stateOf, STEP, widthIn } from "./guests";

const HOME = cellAt({ x: 0.5, y: 1 }) + INSET;
const WIDTH = widthIn(RECT, 1);
// 더한 고양이가 쓰는 그림. 벽·짝·소품이 필요한 그림(wall_bang, nose_boop, paw_tap, box_peek, paw_push)과 새끼 그림은 없다
const ALLOWED = [
  "idle_loaf", "loaf_blink", "loaf_gaze", "sit_look", "groom_paw", "stretch_bow", "yawn", "knead_sit", "sniff_floor", "look_up", "sit_tail_up",
  "perk_up", "loaf_doze", "sleep_curl", "annoyed_hiss", "chatter_alert", "paw_swat", "pounce", "flop_side", "walk_amble", "zoomies_run",
];

/** 세션 없는 방(방 고양이는 제자리에서 잔다)에 손님을 두고 자리를 잡게 한다. id는 방의 이름(난수의 씨앗)이다. */
function lodged(extras: Parameters<typeof room>[0], id = "r"): { w: World; t: number } {
  const w = world();
  w.setRooms([{ ...room(), runtime_id: id }], 0);
  play(w, 0, AFTER_BOX + STEP);
  w.setRooms([{ ...room(extras), runtime_id: id }], AFTER_BOX + STEP);
  return { w, t: settle(w, AFTER_BOX + STEP).t };
}

/** 그릴 목록에서 방 고양이(자는 그림, 제자리)를 뺀 고양이 그림들. */
const guestCats = (frame: Frame) => frame.sprites.filter((each) => each.kind === "cat" && !(each.name === "sleep_curl" && each.x === RECT.x + HOME - INSET));

it("동작 사이는 15–30초이고, 그 사이에는 식빵 자세 한 그림으로 가만있어 호스트를 깨우지 않는다", () => {
  const { w, t: start } = lodged([put(1, "cat", 40)]);
  const gaps: number[] = [];
  const kinds = new Set<string>();
  let idleSince: number | undefined;
  let before: { key: string; next: number; act?: GuestActKind } | undefined;
  for (let t = start + 1000; t < start + 30 * 60_000; t += STEP) {
    const frame = w.frame(t, 1);
    const state = stateOf(frame, 1);
    const key = JSON.stringify(guestCats(frame));
    if (state.act === undefined) {
      idleSince ??= t;
      // 동작 사이: 식빵 자세 0번 프레임 한 장
      expect(guestCats(frame).map(({ name, frame: at }) => `${name}:${at}`)).toEqual(["idle_loaf:0"]);
      // 가만있는 동안에는 다음 동작 때까지 다시 부르지 않아도 된다
      if (before?.act === undefined && before) expect(key).toBe(before.key);
      expect(frame.smooth).toBe(false);
    } else {
      kinds.add(state.act);
      if (before?.act === undefined && idleSince !== undefined) gaps.push(t - idleSince);
      idleSince = undefined;
    }
    // Frame.next 전에는 그림이 같다
    if (before && t < before.next) expect(key, `t=${t}`).toBe(before.key);
    before = { key, next: frame.next, act: state.act };
  }
  // 30분이면 수십 번이다
  expect(gaps.length).toBeGreaterThan(40);
  const [soonest, latest] = TUNING.guestGapMs;
  for (const gap of gaps.slice(1)) {
    expect(gap).toBeGreaterThanOrEqual(soonest);
    // 격자 한 틱만큼은 늦을 수 있다
    expect(gap).toBeLessThanOrEqual(latest + STEP);
  }
  // 여러 가지를 한다
  expect(kinds.size).toBeGreaterThan(8);
  for (const kind of kinds) expect(GUEST_ACTS).toContain(kind);
});

it("가만있는 더한 고양이의 Frame.next는 다음 동작 시각이다: 그때까지 격자 틱을 건너뛰어도 된다", () => {
  const { w, t: start } = lodged([put(1, "cat", 40), put(2, "box", 300)]);
  // 방 고양이(잠)가 1분 뒤 멈추고 나면 방에서 바뀌는 것은 더한 고양이뿐이다
  let t = start + TUNING.restPauseMs + 2000;
  let frame = w.frame(t, 1);
  for (; stateOf(frame, 1).act !== undefined; t += STEP) frame = w.frame(t, 1);
  frame = w.frame(t, 1);
  expect(frame.next - t).toBeGreaterThan(1000);
  expect(frame.next - t).toBeLessThanOrEqual(TUNING.guestGapMs[1]);
  // 그 시각에 깨어난 호스트는 새 동작을 본다
  const woke = w.frame(frame.next, 1);
  expect(stateOf(woke, 1).act).toBeDefined();
});

it("고르는 그림은 정해진 것뿐이고, 충돌 그림은 부딪힐 때만 나온다. 걷고 달려도 방 안에서 겹치지 않는다", () => {
  const names = new Set<string>();
  const kinds = new Set<string>();
  for (let n = 0; n < 6; n++) {
    const id = `lodge-${n}`;
    const { w, t: start } = lodged([put(1, "cat", 30), put(2, "cat", 250), put(3, "cup", 120), put(4, "toy_mouse", 330)], id);
    for (let t = start + STEP; t < start + 20 * 60_000; t += STEP) {
      const frame = w.frame(t, 1);
      const bumping = frame.rooms[0].extras!.some((each) => each.bump !== undefined);
      for (const sprite of guestCats(frame)) {
        if ((BUMP_ARTS as string[]).includes(sprite.name)) expect(bumping, `${id} t=${t}`).toBe(true);
        else names.add(sprite.name);
      }
      for (const each of frame.rooms[0].extras!) if (each.act) kinds.add(each.act);
      const floor = floorOf(frame, HOME);
      expect(outside(floor, WIDTH), `${id} t=${t}`).toEqual([]);
      // 가만있을 때는 겹치지 않는다
      if (!frame.smooth) expect(clashes(floor), `${id} t=${t}`).toEqual([]);
      // 방 고양이는 손님이 무엇을 하든 그대로 잔다
      expect(frame.rooms[0].situation).toBe("A1");
    }
  }
  for (const name of names) expect(ALLOWED, name).toContain(name);
  // 여섯 방 20분이면 모든 동작이 한 번은 나온다
  expect([...kinds].sort()).toEqual([...GUEST_ACTS].sort());
  for (const name of names) expect(atlas.actions[name]).toBeDefined();
});

it("자리 비움 동안에는 새 동작을 시작하지 않고, 돌아오면 다시 15–30초를 센다", () => {
  const { w, t: start } = lodged([put(1, "cat", 40)]);
  // 하던 동작이 없을 때 자리 비움이 시작된다
  let t = start + 1000;
  for (; stateOf(w.frame(t, 1), 1).act !== undefined; t += STEP);
  const rooms = [room([put(1, "cat", 40)])];
  w.setRooms(rooms, t, [], { away: true });
  const away = play(w, t, 10 * 60_000);
  for (const { frame } of away) {
    expect(stateOf(frame, 1).act).toBeUndefined();
    expect(guestCats(frame).map(({ name, frame: at }) => `${name}:${at}`)).toEqual(["idle_loaf:0"]);
  }
  // 돌아온 뒤
  const back = away.at(-1)!.t + STEP;
  w.setRooms(rooms, back, [], { away: false });
  const log = play(w, back, 40_000);
  const first = log.find(({ frame }) => stateOf(frame, 1).act !== undefined)!;
  expect(first).toBeDefined();
  expect(first.t - back).toBeGreaterThanOrEqual(TUNING.guestGapMs[0]);
  expect(first.t - back).toBeLessThanOrEqual(TUNING.guestGapMs[1] + STEP);
});

it("세션이 무엇을 하든 더한 고양이는 제 동작만 한다(세션 연기를 하지 않는다)", () => {
  const w = world();
  w.setRooms([room([put(1, "cat", 40)])], 0);
  w.apply(session("s", "r", "permission_wait"));
  const log = play(w, 0, 14_000);
  // 방 고양이는 권한 대기(A6)를 그리고, 더한 고양이는 떨어져 착지한 뒤 식빵 자세다
  const end = log.at(-1)!.frame;
  expect(end.rooms[0].situation).toBe("A6");
  expect(stateOf(end, 1)).toMatchObject({ x: 40 });
  expect(end.sprites.filter((each) => each.kind === "cat").map((each) => each.name)).toContain("idle_loaf");
});
