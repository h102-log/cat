// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// A8 `pets`가 늘어난 방 목록을 받으면 그 방 고양이의 몸 그림(동작·프레임)의 `bubble_heart` 자리에 ♥를 1.5초 띄운다.
//    수면·생각·작업·권한 대기·우다다·옆방 구경·유휴 동작 어느 때든 띄우고 그동안 다른 말풍선은 없다.
//    쉬는 고양이는 `loaf_blink` 1번 프레임이다. 처음 보는 방과 값이 그대로인 방 목록에는 띄우지 않는다
// D3 클릭 ♥는 모든 방 고양이가 답한다. 하던 동작 위에 `bubble_heart`를 1.5초 얹고 상황은 바꾸지 않는다
// D5 클릭 횟수는 `rooms` 메시지의 선택 필드 `pets`로 오고, 엔진은 그 값이 늘어난 방 목록을 받았을 때만 ♥를 띄운다
// (2026-12-06) specs/2026-12-06-work-variety.md D2·D4로 작업(A4)의 도구 그림과 짜증(B1)의 벽 두들기기가 생겨 장면에 더했다.
//    벽 두들기기 장면은 T0 + 0.5초에 벽으로 달려가기 시작하고, ♥가 달리는 동안과 두들기는 동안에 걸치게 달리는 도중에 클릭한다
// (2026-12-07) specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2로 벽까지 달려가는 데 거리만큼(약 1.8초) 걸려
//    그 장면의 클릭 시각을 그만큼 늦췄다
import { expect, it } from "vitest";
import { oneShotMs, runMs, type IdleAct } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, SessionMessage, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 입주 연출(C1)이 끝나고 한참 뒤의 시각
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const PET_AT = T0 + 500;
// 벽 두들기기 장면의 클릭 시각: 벽에 닿기 ♥ 반쯤 앞(격자 틱에 맞춤). 벽까지는 제자리에서 (400 - 48) / 2 = 176도트다
const WALL_PET_AT = PET_AT + Math.floor((runMs((RECTS.r1.w - atlas.cell) / 2) - TUNING.heartShowMs / 2) / STEP) * STEP;
const HEART_W = atlas.props.bubble_heart[0].length;

/** r1의 클릭 횟수가 pets인 방 목록. r2는 r1의 오른쪽 방이다. */
function stage(pets?: number): Room[] {
  return [{ runtime_id: "r1", rect: RECTS.r1, ...(pets !== undefined && { pets }) }, { runtime_id: "r2", rect: RECTS.r2 }];
}

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
// r1 고양이의 것들. 벽 가까이 달리는 고양이의 말풍선은 방 밖으로 조금 나가므로(상황 스펙 R6) 옆방 고양이의 왼쪽까지를 r1 쪽으로 친다
const R1_SIDE = RECTS.r2.x + 80;
const inR1 = (frame: Frame) => frame.sprites.filter((sprite) => sprite.x < R1_SIDE);
const catOf = (frame: Frame) => inR1(frame).find((sprite) => sprite.kind === "cat")!;
const bubbles = (frame: Frame) => inR1(frame).filter((sprite) => sprite.name.startsWith("bubble_"));
const others = (frame: Frame) => inR1(frame).filter((sprite) => sprite.kind !== "cat" && !sprite.name.startsWith("bubble_"));

/** 몸 그림 cat의 `bubble_heart` 자리. 뒤집힌 고양이는 칸 안에서 좌우를 바꾼다. */
function heartSpot(cat: Sprite, scale: number): { x: number; y: number; flip: boolean } {
  const [ax, ay] = atlas.anchors[cat.name].bubble_heart[cat.frame];
  return { x: cat.x + (cat.flip ? atlas.cell - ax - HEART_W : ax) * scale, y: cat.y + ay * scale, flip: cat.flip };
}

interface Scene {
  label: string;
  /** 방을 놓은 뒤 보내는 메시지들 */
  messages: SessionMessage[];
  situation: string;
  /** 쉬는 고양이에게 T0에 시키는 유휴 동작 */
  act?: IdleAct;
  /** ♥가 떠 있는 동안 벽까지 달려가다 두들기는지(`RoomState.wall`) */
  wall?: true;
}

const SCENES: Scene[] = [
  { label: "수면(A1)", messages: [], situation: "A1" },
  { label: "쉼(A2)", messages: [session("a", "r1", "idle")], situation: "A2" },
  { label: "생각(A3)", messages: [session("a", "r1", "thinking")], situation: "A3" },
  { label: "작업(A4)", messages: [session("a", "r1", "working")], situation: "A4" },
  { label: "우다다(A5)", messages: [session("a", "r1", "working", { zoomies: true })], situation: "A5" },
  { label: "권한 대기(A6)", messages: [session("a", "r1", "permission_wait")], situation: "A6" },
  { label: "권한 지연(A7)", messages: [session("a", "r1", "permission_late")], situation: "A7" },
  { label: "Error 루프(A9)", messages: [session("a", "r1", "working", { error_loop: true })], situation: "A9" },
  { label: "옆방이 시끄러움(B1)", messages: [session("a", "r1", "idle", { annoyed: true })], situation: "B1" },
  { label: "옆방 구경(B2)", messages: [session("a", "r1", "idle"), session("b", "r2", "permission_late")], situation: "B2" },
  { label: "옆방 구경(B3)", messages: [session("a", "r1", "idle"), session("b", "r2", "working", { error_loop: true })], situation: "B3" },
  ...(["read", "web", "shell"] as const).map((tool) => ({ label: `작업 ${tool}(A4)`, messages: [session("a", "r1", "working", { tool })], situation: "A4" })),
  {
    label: "옆방 쪽 벽 두들기기(B1)",
    messages: [session("a", "r1", "idle", { annoyed: true }), session("b", "r2", "working", { zoomies: true })],
    situation: "B1",
    wall: true,
  },
  ...(["amble", "groom", "stretch", "blink", "gaze", "look"] as const).map((act) => ({
    label: `유휴 동작 ${act}`,
    messages: [session("a", "r1", "idle")],
    situation: "A2",
    act,
  })),
];

/** 장면을 차려 T0까지 돌린 World. */
function staged(scene: Scene, scale: number): World {
  const w = world();
  w.setRooms(stage(), 0);
  for (const message of scene.messages) w.apply(message);
  for (let t = 0; t < T0; t += STEP) w.frame(t, scale);
  if (scene.act) w.ask("r1", scene.act);
  return w;
}

for (const scene of SCENES) {
  for (const scale of scene.situation === "A5" ? [1, 3] : [1]) {
    it(`${scene.label}, 배율 ${scale}: 클릭하면 하던 동작 위에 ♥만 1.5초 뜨고 상황은 그대로다`, () => {
      // 같은 장면을 둘 차려 하나만 클릭한다. 몸 그림은 클릭하지 않은 쪽과 같아야 한다
      const plain = staged(scene, scale);
      const petted = staged(scene, scale);
      let shown = 0;
      let last = 0;
      const walls = new Set<string | undefined>();
      const petAt = scene.wall ? WALL_PET_AT : PET_AT;
      for (let t = T0; t < petAt + 4000; t += STEP) {
        if (t === petAt) petted.setRooms(stage(1), t);
        const want = plain.frame(t, scale);
        const got = petted.frame(t, scale);
        expect(r1(got)).toEqual(r1(want));
        expect(r1(got).situation).toBe(scene.situation);
        const hearts = bubbles(got).filter((sprite) => sprite.name === "bubble_heart");
        if (t < petAt) {
          expect(got.sprites).toEqual(want.sprites);
          continue;
        }
        if (hearts.length === 0) {
          // ♥가 걷힌 뒤에는 클릭하지 않은 쪽과 같은 그림이다
          expect(got.sprites).toEqual(want.sprites);
          continue;
        }
        shown++;
        last = t;
        walls.add(r1(got).wall);
        // 쉬는 고양이(`idle_loaf`)는 눈을 감고, 그 밖에는 하던 그림 그대로다
        const body = catOf(want);
        const expected = body.name === "idle_loaf" ? { ...body, name: "loaf_blink", frame: 1 } : body;
        expect(catOf(got)).toEqual(expected);
        // 말풍선은 ♥ 하나뿐이고 몸 그림의 자리에 있다. 컵·먼지 같은 소품은 그대로다
        expect(bubbles(got).map((sprite) => sprite.name)).toEqual(["bubble_heart"]);
        expect(hearts[0]).toMatchObject(heartSpot(expected, scale));
        expect(others(got)).toEqual(others(want));
      }
      // 클릭을 받은 표본부터 이어서 1.5초 뜬다
      expect(last - petAt).toBe((shown - 1) * STEP);
      expect(shown * STEP).toBeGreaterThanOrEqual(TUNING.heartShowMs - STEP);
      expect(shown * STEP).toBeLessThanOrEqual(TUNING.heartShowMs + STEP);
      expect(walls).toEqual(new Set(scene.wall ? ["run", "bang"] : [undefined]));
    });
  }
}

it("♥가 떠 있는 동안에는 `...`도 `!`도 그리지 않고, 걷히면 `...`이 돌아온다", () => {
  const w = staged({ label: "", messages: [session("a", "r1", "thinking")], situation: "A3" }, 1);
  expect(bubbles(w.frame(T0, 1)).map((sprite) => sprite.name)).toEqual(["bubble_dots"]);
  w.setRooms(stage(1), PET_AT);
  w.apply(session("a", "r1", "thinking", { failures: 1 }));
  for (let t = PET_AT; t < PET_AT + TUNING.heartShowMs - STEP; t += STEP) {
    expect(bubbles(w.frame(t, 1)).map((sprite) => sprite.name)).toEqual(["bubble_heart"]);
  }
  expect(bubbles(w.frame(PET_AT + TUNING.heartShowMs + 2000, 1)).map((sprite) => sprite.name)).toEqual(["bubble_dots"]);
});

it("1분 쉬어 멈춘 고양이는 ♥가 걷히면 멈춰 있던 그림으로 돌아가고 next가 ♥가 걷히는 시각을 넘지 않는다", () => {
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("a", "r1", "idle"));
  // 유휴 동작이 섞이지 않게, 쉬기 시작하고 1분이 지나 멈춘 직후를 본다(다음 유휴 동작은 45초 뒤에야 온다)
  const paused = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 2000;
  let still: Frame | undefined;
  for (let t = 0; t <= paused; t += STEP) still = w.frame(t, 1);
  expect(r1(still!).act).toBeUndefined();
  expect(still!.changed).toBe(false);
  w.setRooms(stage(1), paused + STEP);
  const during = w.frame(paused + STEP, 1);
  expect(during.changed).toBe(true);
  expect(catOf(during)).toMatchObject({ name: "loaf_blink", frame: 1 });
  expect(during.next).toBeLessThanOrEqual(paused + STEP + TUNING.heartShowMs);
  let after: Frame | undefined;
  for (let t = paused + 2 * STEP; t < paused + STEP + TUNING.heartShowMs + 1000; t += STEP) after = w.frame(t, 1);
  expect(after!.sprites).toEqual(still!.sprites);
  expect(after!.changed).toBe(false);
});

it("처음 보는 방의 `pets`와 값이 그대로인 방 목록에는 띄우지 않고, 늘 때마다 띄운다", () => {
  const w = world();
  // 오버레이를 다시 이은 엔진은 이미 클릭 횟수가 쌓인 방 목록을 받는다
  w.setRooms(stage(5), 0);
  w.apply(session("a", "r1", "idle"));
  const hearts = (from: number, until: number): number => {
    let n = 0;
    for (let t = from; t < until; t += STEP) n += bubbles(w.frame(t, 1)).filter((sprite) => sprite.name === "bubble_heart").length;
    return n;
  };
  expect(hearts(0, T0)).toBe(0);
  // 사각형만 바뀌었거나 그대로인 방 목록
  w.setRooms(stage(5), T0);
  w.setRooms([{ runtime_id: "r1", rect: { ...RECTS.r1, w: RECTS.r1.w - 10 }, pets: 5 }, { runtime_id: "r2", rect: RECTS.r2 }], T0 + STEP);
  expect(hearts(T0, T0 + 3000)).toBe(0);
  // 탭을 바꿔 방이 사라졌다 같은 값으로 돌아와도 띄우지 않는다
  w.setRooms([], T0 + 3000);
  w.setRooms(stage(5), T0 + 4000);
  expect(hearts(T0 + 4000, T0 + 7000)).toBe(0);
  w.setRooms(stage(6), T0 + 7000);
  expect(hearts(T0 + 7000, T0 + 10_000)).toBeGreaterThan(0);
  w.setRooms(stage(6), T0 + 10_000);
  expect(hearts(T0 + 10_000, T0 + 13_000)).toBe(0);
  w.setRooms(stage(7), T0 + 13_000);
  expect(hearts(T0 + 13_000, T0 + 16_000)).toBeGreaterThan(0);
});

it("`pets`가 없는 방 목록(옛 오버레이, 녹화)에는 띄우지 않는다", () => {
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("a", "r1", "idle"));
  for (let t = 0; t < T0 + 3000; t += STEP) {
    if (t === T0) w.setRooms(stage(), t);
    expect(bubbles(w.frame(t, 1)).filter((sprite) => sprite.name === "bubble_heart")).toEqual([]);
  }
});
