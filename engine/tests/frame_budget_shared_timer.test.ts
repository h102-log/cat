// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A10 공유 타이머 fps는 6–12다. 수면·Idle 고양이만 있으면 1초 동안 그릴 목록이 2번 넘게 바뀌지 않고,
//     같은 상황의 두 고양이는 같은 표본에서 같은 프레임이다
// D8 `timing.ts`의 `idle_loaf`·`sleep_curl`은 500–1000ms(1–2fps), 공유 타이머는 플레이그라운드에 하나(6–12fps)다
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const START = oneShotMs("C1", FRAME_MS);

it("공유 타이머는 6–12fps이고 대기·수면 동작은 1–2fps다", () => {
  expect(SHARED_FPS).toBeGreaterThanOrEqual(6);
  expect(SHARED_FPS).toBeLessThanOrEqual(12);
  for (const action of ["idle_loaf", "sleep_curl"]) {
    expect(FRAME_MS[action]).toBeGreaterThanOrEqual(500);
    expect(FRAME_MS[action]).toBeLessThanOrEqual(1000);
  }
});

it("수면·Idle 고양이만 있으면 어느 1초 동안에도 그릴 목록이 2번 넘게 바뀌지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2", "r3", "r4"), 0);
  // 스냅숏으로 들어온 Idle은 턴 완료 깜빡임(E1)을 만들지 않는다
  w.apply({ type: "snapshot", sessions: [session("a", "r1", "idle"), session("b", "r4", "idle")] });
  w.frame(START, 1);

  const changed: boolean[] = [];
  for (let k = 1; k <= SHARED_FPS * 20; k++) {
    const frame = w.frame(START + k * STEP, 1);
    expect(frame.rooms.map((r) => r.situation)).toEqual(["A2", "A1", "A1", "A2"]);
    changed.push(frame.changed);
  }
  expect(changed.some(Boolean)).toBe(true);
  for (let from = 0; from + SHARED_FPS <= changed.length; from++) {
    const inOneSecond = changed.slice(from, from + SHARED_FPS).filter(Boolean).length;
    expect(inOneSecond).toBeLessThanOrEqual(2);
  }
});

it("그릴 것이 그대로면 changed는 false이고 목록은 직전과 같다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  const first = w.frame(START, 1);
  const again = w.frame(START, 1);
  expect(first.changed).toBe(true);
  expect(again.changed).toBe(false);
  expect(again.sprites).toEqual(first.sprites);
});

it("같은 상황의 두 고양이는 상황에 들어간 시각이 달라도 같은 표본에서 같은 프레임이다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r4"), 0);
  w.apply(session("a", "r1", "thinking"));
  w.frame(START, 1);
  // r4의 세션은 한참 뒤, 프레임 중간에 Thinking으로 들어간다
  const late = START + 5 * STEP + 40;
  let joined = false;
  const framesSeen = new Set<number>();
  // 생각한 지 10초가 되면 서성이기 시작하므로(specs/2026-12-06-work-rhythm.md D6) 그 전까지 본다
  for (let k = 1; k < SHARED_FPS * 10; k++) {
    const t = START + k * STEP;
    if (!joined && t >= late) {
      w.apply(session("b", "r4", "thinking"));
      joined = true;
    }
    const cats = w.frame(t, 1).sprites.filter((s) => s.kind === "cat");
    if (joined) {
      expect(cats.map((c) => c.name)).toEqual(["chatter_alert", "chatter_alert"]);
      expect(cats[0].frame).toBe(cats[1].frame);
      framesSeen.add(cats[0].frame);
    }
  }
  expect(framesSeen.size).toBeGreaterThan(1);
});
