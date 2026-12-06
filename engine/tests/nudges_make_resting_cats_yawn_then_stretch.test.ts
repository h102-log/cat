// 스펙: specs/2026-12-06-work-rhythm.md
// A8 엔진: `nudges`가 늘면 쉬는 고양이가 하품한 뒤 기지개를 켠다
// D5 입력 틈이 5분 미만인 채 입력이 50분 이어질 때마다 `nudges`(늘기만 함)가 1 늘고, 그 값이 늘어난 `rooms` 메시지를 받으면 쉬는
//    방 고양이(A2, 동작·반응 없음)가 모두 하품(새 그림 `yawn`)한 뒤 기지개를 켠다. `nudges`는 `away`와 같이 창 단위 선택 필드
//    (0이면 뺌)다
import { expect, it } from "vitest";
import { actMs, oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, Sprite, World } from "../src/world";
import { RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const RESTING = oneShotMs("C1", FRAME_MS);
const PAUSED = RESTING + TUNING.restPauseMs + 1000;
const STRETCH_MS = actMs({ kind: "stretch", since: 0, dir: -1, strides: 0 }, FRAME_MS);
const FOUR = ["r1", "r2", "r3", "r4"];

const room = (frame: Frame, id: string) => frame.rooms.find((each) => each.runtime_id === id)!;
function catIn(frame: Frame, id: string): Sprite {
  const rect = RECTS[id];
  return frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x >= rect.x && sprite.x < rect.x + rect.w && sprite.y >= rect.y && sprite.y < rect.y + rect.h)!;
}

const stage = (): Room[] => FOUR.map((id) => ({ runtime_id: id, rect: RECTS[id] }));

/** r1·r2·r3는 쉬고 r4는 생각 중인 창. 처음 받은 nudges는 first다. 1분 쉬어 멈춘 뒤 하는 동작이 없는 첫 틱의 시각을 낸다. */
function setUp(first?: number): { w: World; t: number } {
  const w = world();
  w.setRooms(stage(), 0, [], first === undefined ? undefined : { nudges: first });
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "idle"));
  w.apply(session("c", "r3", "idle"));
  // [의도] r4는 쉬다가 r1·r2·r3가 멈춘 뒤에 생각을 시작한다
  // [이유] 처음부터 생각 중이면 60초 뒤 왼쪽 옆방 r3가 r4 쪽 벽까지 달려가 구경해, 쉬는 고양이 셋이 함께 하품하는 것을 볼 수 없다
  //        (specs/2026-12-06-neighbor-cats.md D3. 구경하는 고양이는 유휴 동작을 하지 않는다)
  w.apply(session("d", "r4", "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms.some((each) => each.act !== undefined); t += STEP);
  w.apply(session("d", "r4", "thinking"));
  return { w, t };
}

/** from부터 ms 동안 그 방 고양이의 그림을 바뀐 것만 차례로 모은다. */
function track(w: World, from: number, ms: number, ids: string[]): { order: Record<string, string[]>; frames: { t: number; frame: Frame }[] } {
  const order: Record<string, string[]> = Object.fromEntries(ids.map((id) => [id, []]));
  const frames = [];
  for (let t = from; t < from + ms; t += STEP) {
    const frame = w.frame(t, 1);
    frames.push({ t, frame });
    for (const id of ids) {
      const cat = catIn(frame, id);
      const key = `${cat.name}:${cat.frame}`;
      if (order[id].at(-1) !== key) order[id].push(key);
    }
  }
  return { order, frames };
}

const YAWN_MS = () => TUNING.yawnFrames.length * FRAME_MS.yawn;
const dedupe = (keys: string[]) => keys.filter((key, i) => key !== keys[i - 1]);

it("nudges가 늘면 쉬는 고양이가 모두 하품(yawn)한 뒤 기지개(stretch_bow)를 켜고 쉬던 그림으로 돌아간다", () => {
  const { w, t } = setUp(0);
  const still = w.frame(t, 1);
  w.setRooms(stage(), t, [], { nudges: 1 });
  const { order, frames } = track(w, t, YAWN_MS() + STRETCH_MS + 2000, ["r1", "r2", "r3", "r4"]);
  const yawn = dedupe(TUNING.yawnFrames.map((frame) => `yawn:${frame}`));
  const stretch = dedupe(TUNING.stretchFrames.map((frame) => `stretch_bow:${frame}`));
  const rest = `${catIn(still, "r1").name}:${catIn(still, "r1").frame}`;
  for (const id of ["r1", "r2", "r3"]) expect(order[id], id).toEqual([...yawn, ...stretch, `${catIn(still, id).name}:${catIn(still, id).frame}`]);
  expect(rest.startsWith("idle_loaf")).toBe(true);
  // 생각 중인 고양이는 하지 않는다
  expect(order.r4.some((key) => key.startsWith("yawn") || key.startsWith("stretch_bow"))).toBe(false);
  for (const { t: u, frame } of frames) {
    const during = u - t < YAWN_MS() + STRETCH_MS;
    for (const id of ["r1", "r2", "r3"]) expect(room(frame, id)).toMatchObject({ situation: "A2", ...(during ? { rouse: "yawn" } : {}) });
    if (!during) expect(room(frame, "r1").rouse).toBeUndefined();
  }
  // 하품은 프레임마다 250ms다
  const yawning = frames.filter(({ frame }) => catIn(frame, "r1").name === "yawn");
  expect(yawning.length * STEP).toBe(YAWN_MS());
});

it("처음 받은 값, 같은 값, 준 값에는 하품하지 않는다", () => {
  // 처음 받은 값은 0이 아니어도 늘어난 것이 아니다
  for (const first of [undefined, 3]) {
    const { w, t } = setUp();
    w.setRooms(stage(), t, [], { nudges: first ?? 0 });
    for (const { frame } of track(w, t, 4000, ["r1"]).frames) expect(catIn(frame, "r1").name, String(first)).toBe("idle_loaf");
  }
  for (const next of [3, 2]) {
    const { w, t } = setUp(3);
    w.setRooms(stage(), t, [], { nudges: next });
    for (const { frame } of track(w, t, 4000, ["r1"]).frames) expect(catIn(frame, "r1").name, String(next)).toBe("idle_loaf");
  }
  // 값을 싣지 않은 방 목록(presence 없음)은 앞 값을 그대로 둔다
  const { w, t } = setUp(3);
  w.setRooms(stage(), t);
  w.setRooms(stage(), t, [], { nudges: 3 });
  for (const { frame } of track(w, t, 4000, ["r1"]).frames) expect(catIn(frame, "r1").name).toBe("idle_loaf");
});

it("유휴 동작을 하는 고양이는 하품하지 않고, 하품하는 동안에는 새 유휴 동작을 시키지 않으며 끝난 뒤 45초를 새로 센다", () => {
  const { w, t } = setUp(0);
  w.ask("r2", "groom");
  w.frame(t + STEP, 1);
  w.setRooms(stage(), t + STEP, [], { nudges: 1 });
  const { order } = track(w, t + STEP, 3000, ["r1", "r2"]);
  expect(order.r1[0]).toMatch(/^yawn/);
  expect(order.r2.every((key) => key.startsWith("groom_paw"))).toBe(true);

  const done = t + STEP + YAWN_MS() + STRETCH_MS;
  let firstAct = Infinity;
  for (let u = t + STEP + 3000; u < done + 80_000 && firstAct === Infinity; u += STEP) {
    const frame = w.frame(u, 1);
    if (u >= done && frame.rooms.some((each) => each.act !== undefined)) firstAct = u;
  }
  expect(firstAct).toBeGreaterThanOrEqual(done + TUNING.idleGapMs[0]);
});

it("하품하다 !가 뜨면 그만둔다", () => {
  const { w, t } = setUp(0);
  w.apply(session("a", "r1", "idle", { failures: 0 }));
  w.frame(t, 1);
  w.setRooms(stage(), t, [], { nudges: 1 });
  w.frame(t, 1);
  w.apply(session("a", "r1", "idle", { failures: 1 }));
  const frame = w.frame(t + STEP, 1);
  expect(room(frame, "r1").rouse).toBeUndefined();
  expect(catIn(frame, "r1").name).toBe("idle_loaf");
  expect(frame.sprites.some((sprite) => sprite.name === "bubble_bang")).toBe(true);
  // 다른 방은 이어서 한다
  expect(room(frame, "r2").rouse).toBe("yawn");
});
