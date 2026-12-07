// 스펙: specs/2026-12-05-smooth-fall.md
// A1 `Frame.smooth`는 낙하(D4)·착지(D5)인 방 고양이가 있는 표본에서만 참이다. 쥠, 입주 상자, 그 밖의 상황, 유휴 동작,
//    방 밖 고양이만 있을 때와 플레이그라운드 타임라인의 나머지 구간에서는 거짓이다
// D1 낙하(D4)·착지(D5)하는 방 고양이가 있는 동안에는 호스트가 8fps 격자를 기다리지 않고 화면이 갱신될 때마다 표본을 뜬다
// D2 고양이의 낙하·착지만 고친다. 입주 상자의 낙하(C1)는 8fps 격자 그대로다
// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// A4 `Frame.smooth`는 낙하·착지에 더해 어슬렁, 다가가기(걸음·앞발), 달려 돌아오기, 우다다인 방 고양이가 있는 표본에서도 참이다.
//    위 A1의 "낙하·착지에서만"을 넓힌 것이다. 가로로 움직이는 쪽은 moving_cats_step_one_dot_every_screen_frame.test.ts가 본다
import { expect, it } from "vitest";
import { TIMELINE } from "../playground/timeline";
import type { At, Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { World, type Frame, type Room, type Tab } from "../src/world";
import { atlas, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (60Hz 화면)
const SCREEN = 1000 / 60;
const SCALE = 2;
// 떨어지는 동안 표본이 여럿 나오도록 세로로 긴 방
const RECT: Rect = { x: 10, y: 20, w: 400, h: 600 };
// 입주 연출(C1)이 끝난 뒤의 틱
const AFTER_BOX = oneShotMs("C1", FRAME_MS);
// 쥐는 시각과 놓는 시각
const GRAB = AFTER_BOX + 1000;
const DROP = GRAB + 1000;

const HIGH: At = { x: 0.3, y: 0.1 };
const FLOOR: At = { x: 0.3, y: 1 };

function room(extra: Partial<Room> = {}): Room {
  return { runtime_id: "r", rect: RECT, ...extra };
}

/** from부터 ms 동안 step 간격으로 뜬 표본. */
function play(w: World, from: number, ms: number, step = STEP): Frame[] {
  const out: Frame[] = [];
  for (let t = from; t < from + ms; t += step) out.push(w.frame(t, SCALE));
  return out;
}

/** 낙하(D4)나 착지(D5)인 방이 있는 표본인지. */
const falling = (frame: Frame) => frame.rooms.some((r) => r.situation === "D4" || r.situation === "D5");
const shown = (frames: Frame[]) => [...new Set(frames.flatMap((frame) => frame.rooms.map((r) => r.situation)))].sort();
/**
 * 가로로 움직이는 방 고양이가 있는 표본인지: 우다다, 어슬렁, 커서에 다가가는 걸음·앞발, 달려 돌아오기 (순간이동 스펙 A4),
 * 길어지는 생각에서 걷는 고양이(생각하는 방이 있고 walk_amble이 그려짐, specs/2026-12-06-work-rhythm.md D6).
 */
const moving = (frame: Frame) =>
  frame.rooms.some((r) => r.situation === "A5" || r.act === "amble" || r.near === "walk" || r.near === "paw" || r.dash === true) ||
  (frame.rooms.some((r) => r.ponder !== undefined) && frame.sprites.some((s) => s.name === "walk_amble"));

/** 상자에서 나온 방 하나의 고양이를 HIGH에서 쥐었다. 쥔 동안의 표본을 낸다. */
function grabbed(at: At): { w: World; held: Frame[] } {
  const w = world();
  w.setRooms([room()], 0);
  play(w, 0, GRAB);
  w.setRooms([room({ at, held: true })], GRAB);
  return { w, held: play(w, GRAB, DROP - GRAB, SCREEN) };
}

it("고양이를 위에서 놓으면 떨어져 착지를 마칠 때까지만 참이고, 쥔 동안에는 거짓이다", () => {
  const { w, held } = grabbed(HIGH);
  expect(shown(held)).toEqual(["D3"]);
  for (const frame of held) expect(frame.smooth).toBe(false);

  w.setRooms([room({ at: FLOOR })], DROP);
  const after = play(w, DROP, 3000, SCREEN);
  expect(shown(after)).toEqual(["A1", "D4", "D5"]);
  for (const frame of after) expect(frame.smooth).toBe(falling(frame));
});

// 놓인 자리는 늘 바닥이다(specs/2026-12-07-always-floor-no-gravity-menu.md D2). 바닥에서 쥐었다 놓으면 낙차가 없다
it("바닥에서 쥐었다 놓은 고양이는 그 자리에 착지하는 동안만 참이다", () => {
  const { w } = grabbed(FLOOR);
  w.setRooms([room({ at: FLOOR })], DROP);
  const after = play(w, DROP, 3000, SCREEN);
  expect(shown(after)).toEqual(["A1", "D5"]);
  for (const frame of after) expect(frame.smooth).toBe(falling(frame));
});

it("입주 상자가 떨어지는 동안에는 거짓이고, 그 뒤에도 우다다(A5)가 아니면 세션이 어떤 상태여도 거짓이다", () => {
  const phases = [undefined, "idle", "thinking", "working", "permission_wait", "permission_late"] as const;
  const flags = [{}, { zoomies: true }, { annoyed: true }, { error_loop: true }];
  for (const phase of phases) {
    for (const flag of flags) {
      const w = world();
      w.setRooms([room()], 0);
      if (phase) w.apply(session("s", "r", phase, flag));
      const frames = play(w, 0, AFTER_BOX + 3000);
      expect(shown(frames)).toContain("C1");
      for (const frame of frames) expect(frame.smooth, `${phase} ${JSON.stringify(flag)}`).toBe(frame.rooms[0].situation === "A5");
    }
  }
});

it("1분 쉬어 멈춘 고양이만 있을 때도 거짓이다", () => {
  const w = world();
  w.setRooms([room()], 0);
  const frames = play(w, 0, AFTER_BOX + TUNING.restPauseMs + 2000);
  expect(frames.at(-1)!.next).toBe(Infinity);
  for (const frame of frames) expect(frame.smooth).toBe(false);
});

it("창 하단과 탭 머리의 고양이만 움직일 때는 거짓이다", () => {
  // 이 캔버스가 덮는 WT 창
  const MINE = 7;
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  const tab: Tab = { runtime_id: "t2", rect: { x: 400, y: 0, w: 360, h: 48 }, panes: ["r9"] };
  w.setRooms(rooms("r1", "r2"), 0, [tab]);
  w.apply({ ...session("lost", null, "thinking"), stray: true, hwnd: MINE });
  w.apply(session("hidden", "r9", "working", { zoomies: true }));
  const frames = play(w, AFTER_BOX, 3000);
  // 자는 방 고양이 둘에 창 하단 고양이와 탭 머리 고양이가 더해진다
  expect(frames[0].sprites.filter((s) => s.kind === "cat").map((s) => s.name).sort()).toEqual(["chatter_alert", "sleep_curl", "sleep_curl", "zoomies_run"]);
  for (const frame of frames) expect(frame.smooth).toBe(false);
});

it("플레이그라운드 타임라인에서는 낙하·착지와 가로로 움직이는 고양이가 나오는 틱에서만 참이다", () => {
  let pick = 0;
  // 방마다 다른 팔레트가 돌아가며 배정되게 한다
  const w = world(() => (pick++ % 4) / 4);
  const frames: Frame[] = [];
  let next = 0;
  for (let t = 0; t <= TIMELINE.at(-1)!.at + 5000; t += STEP) {
    for (; next < TIMELINE.length && TIMELINE[next].at <= t; next++) {
      const step = TIMELINE[next];
      if (step.rooms) w.setRooms(step.rooms, t);
      if (step.msg) w.apply(step.msg);
      if (step.act) w.ask(step.act.room, step.act.kind);
    }
    frames.push(w.frame(t, 1));
  }
  // 낙하·착지, 쥠, 유휴 동작이 모두 나오는 타임라인이다
  expect(frames.filter(falling).length).toBeGreaterThan(0);
  expect(shown(frames)).toContain("D3");
  expect(frames.some((frame) => frame.rooms.some((r) => r.act))).toBe(true);
  expect(frames.filter(moving).length).toBeGreaterThan(0);
  for (const frame of frames) expect(frame.smooth).toBe(falling(frame) || moving(frame));
});
