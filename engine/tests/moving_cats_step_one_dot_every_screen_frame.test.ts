// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// A4 `Frame.smooth`는 낙하·착지에 더해 어슬렁, 다가가기(걸음·앞발), 달려 돌아오기, 우다다인 방 고양이가 있는 표본에서 참이고,
//    그 밖(멈춘 고양이, 제자리 유휴 동작, 바라봄·지켜봄·♥, 생각·작업, 방 밖 고양이)에서는 거짓이다
// A5 144Hz로 표본을 뜨면 어슬렁·다가가기·우다다의 고양이는 이어진 두 표본 사이에 가로로 1도트 넘게 움직이지 않는다
// A7 쉬는 고양이 4마리의 30분을 호스트처럼(smooth인 동안은 144Hz, 아니면 8fps 격자) 세어도 그림이 바뀌는 횟수가
//    평균 초당 0.5회 이하다(유휴 동작 스펙 D6의 상한)
// D2 고양이가 가로로 움직이는 동안에는 호스트가 화면이 갱신될 때마다 표본을 뜨고, 자리는 시각의 연속 함수를 1도트 단위로 낸다.
//    걸음 그림의 프레임 시간은 그대로다
// (2026-12-06) D2의 "화면이 갱신될 때마다"는 specs/2026-12-06-smooth-walk-leftovers.md D1이 "초당 30번까지"로 바꿨다. 호스트의 간격은
//    moving_cats_are_drawn_thirty_times_a_second.test.ts가 지키고, 이 파일은 표본을 아무리 촘촘히 떠도 자리가 1도트 단위로
//    이어지는 것과 `smooth`가 참인 때를 그대로 지킨다
// (2026-12-06) specs/2026-12-06-cursor-follow.md D1·D3이 가로로 움직이는 동작에 덮치기(`pounce`)와 눌러앉았던 고양이의 걸어 돌아가기
//    (`homing`)를 더하고, 다가가는 거리의 24도트 상한을 없앴다. 그래서 `moving`에 둘을 더하고, 커서 반응의 단계와 걸음·앞발의
//    프레임 차례를 고쳤다
// (2026-12-06) specs/2026-12-06-neighbor-cats.md D2가 쉬는 고양이끼리의 짝 동작을 더해, 쉬는 창에도 분할선 쪽 벽까지 달려가고
//    (`pair: "run"`) 달려 돌아오는(`dash`) 고양이가 생긴다. 달리는 동안은 smooth이므로 `moving`에 더하고(D6 "달리는 동안만 초당
//    30번까지"), 달리기는 A5의 한 표본 1도트 대상(어슬렁·다가가기·우다다)이 아니라 1도트 검사에서 뺀다. 이웃 달리기는 엔진이 초당
//    TUNING.neighborRunFps번으로 묶어 그려, A7의 횟수는 표본을 촘촘히 떠도 늘지 않는다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, RoomState, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면)
const SCREEN = 1000 / 144;
const RESTING = oneShotMs("C1", FRAME_MS);
const PAUSED = RESTING + TUNING.restPauseMs + 1000;
const FOUR = ["r1", "r2", "r3", "r4"];

/** 시드가 같으면 같은 수열을 내는 난수(mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 스펙 A4가 참이라고 한 방인지: 낙하·착지, 우다다, 어슬렁, 다가가는 걸음·앞발, 달려 돌아오기. 2026-12-09에 더한 자리 옮기기도
 * 어슬렁처럼 걷는다 (specs/2026-12-09-livelier-resting-and-working-cats.md D5)
 */
function moving(room: RoomState): boolean {
  return (
    room.situation === "D4" || room.situation === "D5" || room.situation === "A5" ||
    room.act === "amble" || room.act === "roam" || room.near === "walk" || room.near === "paw" || room.dash === true ||
    room.near === "pounce" || room.homing === true ||
    room.pair === "run" || room.watch === "run"
  );
}

/**
 * 오버레이 호스트처럼 표본을 뜬다: smooth인 동안은 화면이 갱신될 때마다, 아니면 8fps 격자의 틱마다.
 * (호스트는 next 전의 틱을 건너뛰지만 그 틱에서는 그림이 바뀌지 않으므로 바뀐 횟수는 같다)
 * late를 주면 격자 틱이 실제 타이머처럼 그만큼(ms) 늦게 온다.
 */
function host(
  w: World, from: number, until: number, scale: number, each: (frame: Frame, t: number) => void, late: () => number = () => 0,
): void {
  let t = from;
  while (t < until) {
    const frame = w.frame(t, scale);
    each(frame, t);
    const tick = (Math.floor(t / STEP) + 1) * STEP + late();
    t = frame.smooth ? Math.min(t + SCREEN, tick) : tick;
  }
}

function resting(ids: string[], dice: () => number): World {
  const w = world(() => 0, dice);
  w.setRooms(rooms(...ids), 0);
  ids.forEach((room, i) => w.apply(session(`s${i}`, room, "idle")));
  return w;
}

it("A4·A5: 쉬는 고양이 4마리 20분 — 어슬렁하는 동안만 smooth이고, 걷는 고양이는 한 표본에 1도트 넘게 움직이지 않는다", () => {
  for (const scale of [1, 2]) {
    const w = resting(FOUR, seeded(21 + scale));
    const acts = new Set<string>();
    const last = new Map<string, number>();
    const ran = new Set<string>();
    let smooth = 0;
    host(w, 0, 20 * 60_000, scale, (frame, t) => {
      expect(frame.smooth).toBe(frame.rooms.some(moving));
      // 입주 상자가 떨어지는 동안에는 고양이가 보이지 않는다
      if (t < RESTING) return;
      if (frame.smooth) smooth++;
      for (const room of frame.rooms) if (room.act) acts.add(room.act);
      // 방마다 고양이 한 마리다. 그린 순서가 방 순서와 같다
      const cats = frame.sprites.filter((sprite) => sprite.kind === "cat");
      expect(cats.length).toBe(4);
      cats.forEach((cat, i) => {
        const id = frame.rooms[i].runtime_id;
        const before = last.get(id);
        // 도트 단위로만 옮기고, 한 표본에 1도트를 넘지 않는다. 짝 동작하러 달려가거나 달려 돌아오는 고양이는 이 표본과 다음 표본
        // (벽·제자리에 닿은 표본)을 빼고 본다
        const running = frame.rooms[i].pair === "run" || frame.rooms[i].dash === true;
        if (before !== undefined && !running && !ran.has(id)) expect(Math.abs(cat.x - before)).toBeLessThanOrEqual(scale);
        if (running) ran.add(id);
        else ran.delete(id);
        expect(Math.abs(cat.x - homeOf(RECTS[id], { x: 0.5, y: 1 }, atlas.cell * scale).x) % scale).toBe(0);
        last.set(id, cat.x);
      });
    });
    // 걷기와 제자리 동작이 모두 나온 20분이다
    expect(acts).toContain("amble");
    expect(acts.size).toBeGreaterThan(2);
    expect(smooth).toBeGreaterThan(100);
  }
});

it("A4·A5: 커서에 반응하는 동안 — 걸음과 앞발에서만 smooth이고, 다가가고 돌아가는 고양이는 한 표본에 1도트 넘게 움직이지 않는다", () => {
  const cursor: Dot = { x: -20, y: 24 };
  const stage = (dot: Dot | null): Room[] => [{ runtime_id: "r1", rect: RECTS.r1, ...(dot && { cursor: dot }) }];
  const w = world();
  w.setRooms(stage(null), 0);
  w.apply(session("a", "r1", "idle"));
  host(w, 0, PAUSED, 1, () => {});
  const phases = new Set<string>();
  let x: number | undefined;
  const each = (frame: Frame): void => {
    expect(frame.smooth).toBe(frame.rooms.some(moving));
    const cat = frame.sprites.find((sprite) => sprite.kind === "cat")!;
    if (x !== undefined) expect(Math.abs(cat.x - x)).toBeLessThanOrEqual(1);
    x = cat.x;
    if (frame.rooms[0].near) phases.add(frame.rooms[0].near);
  };
  // 칸 왼쪽에 커서를 두면 바라보고, 다가가 앞발을 휘두르고 덮친 뒤 지켜보다가, 커서가 떠나면 걸어 돌아간다
  w.setRooms(stage(cursor), PAUSED);
  host(w, PAUSED, PAUSED + 2800, 1, each);
  w.setRooms(stage(null), PAUSED + 2800);
  host(w, PAUSED + 2800, PAUSED + 6000, 1, each);
  expect([...phases].sort()).toEqual(["gaze", "notice", "paw", "pounce", "walk", "watch"]);
  expect(x).toBe(homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell).x);

  // 칸 위에 가만둔 커서: 바라봄과 ♥ 동안에는 smooth가 아니다
  const hover = new Set<string>();
  w.setRooms(stage({ x: 20, y: 24 }), PAUSED + 6000);
  host(w, PAUSED + 6000, PAUSED + 10_000, 1, (frame) => {
    expect(frame.smooth).toBe(false);
    if (frame.rooms[0].near) hover.add(frame.rooms[0].near);
  });
  expect(hover).toContain("heart");
});

it("D2: 격자 틱이 늦게 와도, 화면이 갱신될 때마다 뜨는 표본에서는 다가가는 걸음과 앞발의 프레임이 건너뛰지 않고 제 시간만큼 이어진다", () => {
  // 격자에서만 표본을 뜨던 때에는 틱이 몇 ms 늦는 것만으로 한 프레임이 250ms 이어지고 다음 프레임을 건너뛰었다
  // (specs/2026-12-06-cursor-proximity.md R3)
  const cursor: Dot = { x: -20, y: 24 };
  const stage = (dot: Dot | null): Room[] => [{ runtime_id: "r1", rect: RECTS.r1, ...(dot && { cursor: dot }) }];
  for (const seed of [1, 2, 3]) {
    const dice = seeded(seed);
    const late = (): number => 1 + dice() * 8;
    const w = world();
    w.setRooms(stage(null), 0);
    w.apply(session("a", "r1", "idle"));
    host(w, 0, PAUSED, 1, () => {}, late);
    // 같은 그림(동작·프레임)이 이어진 구간들
    const runs: { name: string; frame: number; ms: number }[] = [];
    let now: { name: string; frame: number; since: number } | undefined;
    const each = (frame: Frame, t: number): void => {
      const cat = frame.sprites.find((sprite) => sprite.kind === "cat")!;
      if (now && now.name === cat.name && now.frame === cat.frame) return;
      if (now) runs.push({ name: now.name, frame: now.frame, ms: t - now.since });
      now = { name: cat.name, frame: cat.frame, since: t };
    };
    w.setRooms(stage(cursor), PAUSED + 3);
    host(w, PAUSED + 3, PAUSED + 2800, 1, each, late);
    w.setRooms(stage(null), PAUSED + 2800);
    host(w, PAUSED + 2800, PAUSED + 6000, 1, each, late);

    // 앞발 끝이 커서에 닿는 26도트를 일곱 걸음에 가고, 덮치며 8도트 더 간 34도트를 아홉 걸음에 돌아온다.
    // 걸음마다 다음 프레임이고 한 표본 간격 안에서 제 시간이다
    const walk = runs.filter((run) => run.name === "walk_amble");
    expect(walk.map((run) => run.frame)).toEqual([0, 1, 2, 3, 0, 1, 2, 0, 1, 2, 3, 0, 1, 2, 3, 0]);
    for (const run of walk) expect(Math.abs(run.ms - TUNING.nearStepMs)).toBeLessThanOrEqual(SCREEN);
    // 앞발은 정해 둔 프레임을 차례로 다 보이고 제 시간이다. 곧바로 덮치고, 내려앉은 뒤 든 앞발(0번)로 지켜본다
    const paw = runs.filter((run) => run.name === "paw_swat");
    expect(paw.map((run) => run.frame)).toEqual([...TUNING.nearSwatFrames, 0]);
    for (const run of paw.slice(0, -1)) expect(Math.abs(run.ms - FRAME_MS.paw_swat)).toBeLessThanOrEqual(SCREEN);
  }
});

it("A4·A5: 우다다하는 방 고양이는 smooth이고 한 표본에 1도트 넘게 움직이지 않는다. 생각·작업 중인 방과 방 밖의 우다다는 smooth가 아니다", () => {
  for (const scale of [1, 2]) {
    const w = world();
    w.setRooms(rooms("r1", "r2"), 0);
    w.apply(session("a", "r1", "working", { zoomies: true }));
    w.apply(session("b", "r2", "thinking"));
    let x: number | undefined;
    let turns = 0;
    let flip: boolean | undefined;
    host(w, RESTING, RESTING + 12_000, scale, (frame) => {
      expect(frame.smooth).toBe(true);
      const cat = frame.sprites.find((sprite) => sprite.name === "zoomies_run")!;
      if (x !== undefined) expect(Math.abs(cat.x - x)).toBeLessThanOrEqual(scale);
      if (flip !== undefined && flip !== cat.flip) turns++;
      x = cat.x;
      flip = cat.flip;
    });
    // 제자리 양옆의 끝에서 돌아설 때도 건너뛰지 않는다
    expect(turns).toBeGreaterThanOrEqual(2);
  }

  const quiet = world();
  quiet.setRooms(rooms("r1", "r2"), 0);
  quiet.apply(session("a", "r1", "working"));
  quiet.apply(session("b", "r2", "thinking"));
  host(quiet, RESTING, RESTING + 3000, 1, (frame) => expect(frame.smooth).toBe(false));
});

it("A7: 쉬는 고양이 4마리 30분을 호스트처럼 세어도 그림이 바뀌는 횟수는 평균 초당 1.5회 이하다", () => {
  const minutes = 30;
  for (const [scale, seed] of [[1, 7], [2, 8], [2, 9]]) {
    const w = resting(FOUR, seeded(seed));
    let changes = 0;
    let ambles = 0;
    let walking = false;
    host(w, 0, minutes * 60_000, scale, (frame) => {
      if (frame.changed) changes++;
      const now = frame.rooms.some((room) => room.act === "amble");
      if (now && !walking) ambles++;
      walking = now;
    });
    // 어슬렁이 섞인 30분이어야 걷는 동안의 다시 그리기를 센 것이다
    expect(ambles).toBeGreaterThan(1);
    // 걷는 동안에는 도트마다 다시 그려 어슬렁 한 번이 8×걸음 수+3회다. [바꿈 2026-12-09] 상한은 초당 1.5회다(이전 0.5회,
    // specs/2026-12-09-livelier-resting-and-working-cats.md D1, 답). 시드 1–24로 재면 평균이 배율 1에서 1.13(가장 큰 시드 1.39), 배율 2에서
    // 0.97(1.19)이다(neighbor_cats_keep_the_idle_redraw_budget.test.ts). 그 전에는 0.48·0.43이었고 어슬렁이 잦은 시드가 0.5를 넘었다
    expect(changes / (minutes * 60)).toBeLessThanOrEqual(1.5);
  }
});
