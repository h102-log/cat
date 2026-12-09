// 스펙: specs/2026-12-06-work-variety.md
// A4 엔진: `subagents`만큼(많아야 3) 새끼가 엄마 품종으로 엄마 제자리 둘레 ±40도트(벽 안)에 그려지고, 수가 줄면 사라지며,
//    엄마 그림이 멈춘 상황에서는 새끼 때문에 다시 그리지 않는다. 새끼는 `spots`와 잡히는 칸에 들지 않는다
// A6 비용: 쉬는 고양이 4마리 30분 테스트(평균 초당 0.5회 이하)가 그대로 통과한다 (idle_cats_act_now_and_then_one_at_a_time.test.ts.
//    여기서는 Idle에 서브에이전트가 실려 와도 다시 그리기가 늘지 않는 것을 본다)
// D3 새끼는 엄마 제자리 높이에서 8fps 격자로 걷다 앉다 하고, 엄마 그림이 바뀌는 틱에만 움직이며, 엄마 그림이 멈춘 상황에서는 앉아
//    있다. 엄마가 쥠·낙하·착지·입주 상자(C1·C2) 중이면 그리지 않는다. 무작위는 dice가 아니라 세션 id·새끼 번호·시각 구간의 해시다
import { describe, expect, it } from "vitest";
import { HOME_AT, homeOf } from "../src/rooms";
import { oneShotMs, type Phase, type SessionView } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { World, type Frame, type Room, type Sprite, type Tab } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const SCALE = 2;
const SIZE = atlas.cell * SCALE;
// 입주 연출(C1)이 끝난 뒤의 틱
const AFTER_BOX = oneShotMs("C1", FRAME_MS);

type Flags = Parameters<typeof session>[3];

const isKitten = (sprite: Sprite) => sprite.name.startsWith("kitten_");
const kittensOf = (frame: Frame) => frame.sprites.filter(isKitten);
const motherOf = (frame: Frame) => frame.sprites.filter((sprite) => !isKitten(sprite));

/** from부터 ms 동안 step 간격으로 뜬 표본. */
function play(w: World, from: number, ms: number, step = STEP): { t: number; frame: Frame }[] {
  const out: { t: number; frame: Frame }[] = [];
  for (let t = from; t < from + ms; t += step) out.push({ t, frame: w.frame(t, SCALE) });
  return out;
}

/** 0 이상 1 미만의 수를 차례로 내는 재현 가능한 난수(선형 합동). */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** 다른 것은 같고 세션 메시지의 서브에이전트 수만 다른 두 World. 하나는 새끼가 있고 하나는 없다. */
function twins(dice = seeded(1), twinDice = seeded(1)) {
  const kits = world(() => 0, dice);
  const none = world(() => 0, twinDice);
  return {
    kits,
    none,
    setRooms(list: Room[], t: number) {
      kits.setRooms(list, t);
      none.setRooms(list, t);
    },
    apply(id: string, room: string, phase: Phase, flags: Flags, subagents: number) {
      kits.apply(session(id, room, phase, { ...flags, subagents }));
      none.apply(session(id, room, phase, flags));
    },
    frame(t: number) {
      return { kits: kits.frame(t, SCALE), none: none.frame(t, SCALE) };
    },
  };
}

it("서브에이전트 수만큼, 많아야 세 마리가 엄마와 같은 품종으로 그려지고 RoomState.kittens에 실린다", () => {
  for (const [subagents, drawn] of [[1, 1], [2, 2], [3, 3], [5, 3]]) {
    // 첫 품종이 아닌 품종을 받는 엄마
    const w = world(() => 0.5);
    w.setRooms(rooms("r1"), 0);
    w.apply(session("s", "r1", "working", { subagents }));
    const frame = play(w, 0, AFTER_BOX + 3000).at(-1)!.frame;
    const kittens = kittensOf(frame);
    expect(kittens.length).toBe(drawn);
    expect(frame.rooms[0].kittens).toBe(drawn);
    const mother = frame.sprites.find((sprite) => sprite.name === "knead_sit")!;
    expect(mother.palette).not.toBe(Object.keys(atlas.palettes)[0]);
    for (const kitten of kittens) {
      expect(kitten.kind).toBe("cat");
      expect(kitten.palette).toBe(mother.palette);
    }
  }
});

// [의도] 그리는 순서는 장난감 쥐 → 엄마 → 새끼다(새끼가 엄마를 덮는다). 예전 단언 "쥐 → 새끼 → 엄마"를 바꿨다
// [이유] 엄마 뒤에 그리면 엄마 제자리 가까이(가로 ±30도트 안팎)의 새끼가 엄마 몸에 거의 가려, 검토에서 새끼가 1/3의 시간 동안
//        보이지 않았고 엄마가 멈춘 상황(셸 상자 등)이면 그대로 굳었다(검토 결함 4). specs/2026-12-06-work-variety.md D3의
//        "그 수만큼 작은 고양이가 나타나"가 보이게 하려는 것이다. 새끼는 칸의 21–42줄이라 엄마 얼굴과 말풍선은 가리지 않는다(아래 테스트)
it("새끼는 장난감 쥐와 엄마 다음에 그린다(새끼가 엄마를 덮는다)", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "thinking", { prompts: 1, turns: 0 }));
  play(w, 0, AFTER_BOX + 1000);
  // 2분 넘게 걸린 턴이 끝나 장난감 쥐를 둔다. 서브에이전트가 남은 채 Idle로 오는 일은 브로커에 없지만 엔진은 subagents만 본다
  w.apply(session("s", "r1", "idle", { prompts: 1, turns: 1, turn_ms: TUNING.toyTurnMs, subagents: 2 }));
  const { sprites } = w.frame(AFTER_BOX + 1000, SCALE);
  const toy = sprites.findIndex((sprite) => sprite.name === "toy_mouse");
  const kittens = sprites.flatMap((sprite, i) => (isKitten(sprite) ? [i] : []));
  const mother = sprites.findIndex((sprite) => sprite.kind === "cat" && !isKitten(sprite));
  expect(toy).toBeGreaterThanOrEqual(0);
  expect(mother).toBeGreaterThan(toy);
  expect(kittens.length).toBe(2);
  for (const i of kittens) expect(i).toBeGreaterThan(mother);
});

/** 칸 격자에서 보이는(투명 `.`이 아닌) 도트가 있는 맨 윗줄과 맨 아랫줄. */
function rowsOf(grid: string[]): [number, number] {
  const rows = grid.flatMap((row, y) => (/[^.]/.test(row) ? [y] : []));
  return [rows[0], rows.at(-1)!];
}

it("엄마 다음에 그려 엄마를 덮는 새끼는 엄마의 말풍선(! 💢 ... ♥)과 줄이 겹치지 않는다", () => {
  // 새끼가 걷는 상황마다 엄마 머리 위에 말풍선을 띄운다. 엄마가 뛰어오르는 A9는 말풍선이 더 위다
  const plan: [string, Phase, Flags][] = [
    ["생각 중의 ...", "thinking", {}],
    ["킁킁의 !", "working", { tool: "read", failures: 1 }],
    ["위 보기의 !", "working", { tool: "web", failures: 2 }],
    ["꾹꾹이의 !", "working", { failures: 3 }],
    ["셸 상자의 !", "working", { tool: "shell", failures: 4 }],
    ["우다다의 !", "working", { zoomies: true, failures: 5 }],
    ["Error 루프의 !", "working", { error_loop: true }],
    ["하악질의 💢", "idle", { annoyed: true }],
  ];
  const bubbles = new Set<string>();
  for (const [label, phase, flags] of plan) {
    const w = world();
    w.setRooms(rooms("r1"), 0);
    w.apply(session("s", "r1", "working", { subagents: 3 }));
    play(w, 0, AFTER_BOX + 3000);
    w.apply(session("s", "r1", phase, { ...flags, subagents: 3 }));
    const ticks = play(w, AFTER_BOX + 3000, 3000);
    // 클릭 ♥는 엄마가 무엇을 하든 그 그림 위에 뜬다
    w.setRooms([{ ...rooms("r1")[0], pets: 1 }], AFTER_BOX + 6000);
    ticks.push(...play(w, AFTER_BOX + 6000, 1000));
    let seen = 0;
    for (const { frame } of ticks) {
      const kittens = kittensOf(frame);
      expect(kittens.length, label).toBe(3);
      for (const bubble of frame.sprites.filter((sprite) => sprite.name.startsWith("bubble_"))) {
        bubbles.add(bubble.name);
        seen++;
        const [, bottom] = rowsOf(atlas.props[bubble.name]);
        for (const kitten of kittens) {
          const [top] = rowsOf(atlas.grids[kitten.name][kitten.frame]);
          expect(bubble.y + (bottom + 1) * SCALE, label).toBeLessThanOrEqual(kitten.y + top * SCALE);
        }
      }
    }
    expect(seen, label).toBeGreaterThan(0);
  }
  expect([...bubbles].sort()).toEqual(["bubble_anger", "bubble_bang", "bubble_dots", "bubble_heart"]);
});

describe("새끼는 엄마 제자리 둘레 ±40도트, 방 벽 안, 엄마 제자리 높이에서 걷다 앉다 하고 걷는 쪽을 본다", () => {
  const cases: [string, Room][] = [
    ["방 가운데의 엄마", { runtime_id: "r1", rect: RECTS.r1 }],
    ["왼쪽 벽에 붙은 엄마", { runtime_id: "r1", rect: RECTS.r1, at: { x: 0, y: 1 } }],
    ["오른쪽 벽 가까이 공중에 놓인 엄마", { runtime_id: "r1", rect: RECTS.r1, at: { x: 0.95, y: 0.3 } }],
    ["칸보다 조금 넓은 방", { runtime_id: "r1", rect: { x: 50, y: 30, w: SIZE + 30, h: 200 } }],
  ];
  for (const [label, room] of cases) {
    it(label, () => {
      const w = world();
      w.setRooms([room], 0);
      w.apply(session("s", "r1", "working", { subagents: 3 }));
      const home = homeOf(room.rect, room.at ?? HOME_AT, SIZE);
      const ticks = play(w, AFTER_BOX, 120_000);
      const xs = new Set<number>();
      let walks = 0;
      ticks.forEach(({ frame }, i) => {
        const kittens = kittensOf(frame);
        expect(kittens.length).toBe(3);
        kittens.forEach((kitten, n) => {
          expect(Math.abs(kitten.x - home.x)).toBeLessThanOrEqual(TUNING.kittenRangeDots * SCALE);
          expect(kitten.x).toBeGreaterThanOrEqual(Math.min(home.x, room.rect.x));
          expect(kitten.x + SIZE).toBeLessThanOrEqual(Math.max(home.x + SIZE, room.rect.x + room.rect.w));
          expect(kitten.y).toBe(home.y);
          xs.add(kitten.x);
          if (i === 0) return;
          // kitten_walk는 머리가 왼쪽이다. 오른쪽으로 가면 뒤집고, 왼쪽으로 가면 그대로다
          const dx = kitten.x - kittensOf(ticks[i - 1].frame)[n].x;
          if (dx !== 0) {
            walks++;
            expect(kitten.name).toBe("kitten_walk");
            expect(kitten.flip).toBe(dx > 0);
          }
        });
      });
      // 정말 걷는다
      expect(walks).toBeGreaterThan(10);
      expect(xs.size).toBeGreaterThan(3);
      expect(ticks.some(({ frame }) => kittensOf(frame).some((kitten) => kitten.name === "kitten_sit"))).toBe(true);
    });
  }
});

it("엄마 그림이 125ms마다 바뀌는 동안 새끼는 어슬렁 빠르기(초당 16도트)로 걷는다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "working", { subagents: 1 }));
  const ticks = play(w, AFTER_BOX, 60_000);
  for (let i = 1; i < ticks.length; i++) {
    const [before] = kittensOf(ticks[i - 1].frame);
    const [after] = kittensOf(ticks[i].frame);
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(TUNING.kittenStepDots * SCALE);
  }
  // 걷는 표본에서는 한 틱에 kittenStepDots씩 간다(가는 곳에 닿는 마지막 걸음만 짧을 수 있다)
  const steps = ticks.slice(1).map(({ frame }, i) => Math.abs(kittensOf(frame)[0].x - kittensOf(ticks[i].frame)[0].x)).filter((dx) => dx > 0);
  expect(steps.filter((dx) => dx === TUNING.kittenStepDots * SCALE).length).toBeGreaterThan(steps.length / 2);
  // [의도] 걷는 그림이 보인 격자 표본마다 앞 표본에서 정확히 한 걸음을 왔고(가는 곳에 닿는 마지막 걸음만 짧고 그 다음 표본은 앉는다),
  //        걷는 그림이 보인 시간으로 나눈 거리가 초당 16도트(한 걸음 kittenStepDots를 FRAME_MS.kitten_walk마다)다
  // [이유] 위 두 단언은 걸음이 격자 두 칸에 한 번으로 줄어도(걷는 그림으로 제자리에 선 표본이 낌) 통과해, 제목의 빠르기를 재지
  //        않았다(검토 결함 6). specs/2026-12-06-work-variety.md D3 "8fps 격자로 걷다 앉다"
  // [바꿈 2026-12-09] 같은 도구가 12초 넘게 이어지면 엄마가 꾹꾹이(125ms)와 앞발 핥기(groom_paw, 250ms)를 번갈아 그린다
  //   (specs/2026-12-09-livelier-resting-and-working-cats.md D8). 제목의 "엄마 그림이 125ms마다 바뀌는 동안"은 꾹꾹이인 표본이다
  const kneading = (i: number) => [i - 1, i, i + 1].every((j) => motherOf(ticks[j].frame).some((sprite) => sprite.name === "knead_sit"));
  const stride = TUNING.kittenStepDots * SCALE;
  let walking = 0;
  let dots = 0;
  for (let i = 1; i < ticks.length - 1; i++) {
    const [now] = kittensOf(ticks[i].frame);
    if (now.name !== "kitten_walk" || !kneading(i)) continue;
    const dx = Math.abs(now.x - kittensOf(ticks[i - 1].frame)[0].x);
    walking++;
    dots += dx / SCALE;
    if (dx === stride) continue;
    expect(dx).toBeGreaterThan(0);
    expect(dx).toBeLessThan(stride);
    expect(kittensOf(ticks[i + 1].frame)[0].name).toBe("kitten_sit");
  }
  expect(walking).toBeGreaterThan(50);
  const perSecond = dots / ((walking * FRAME_MS.kitten_walk) / 1000);
  expect(perSecond).toBeLessThanOrEqual((TUNING.kittenStepDots * 1000) / FRAME_MS.kitten_walk);
  expect(perSecond).toBeGreaterThan(0.9 * ((TUNING.kittenStepDots * 1000) / FRAME_MS.kitten_walk));
});

/** 새끼 그림의 머리(귀) 가운데 열: 보이는 맨 윗줄(두 귀 끝)의 가운데. 뒤집은 그림이면 칸 안에서 좌우를 바꾼 열이다. */
function headColumn(kitten: Sprite): number {
  const grid = atlas.grids[kitten.name][kitten.frame];
  const ears = [...grid[rowsOf(grid)[0]]].flatMap((dot, x) => (dot === "." ? [] : [x]));
  const middle = (ears[0] + ears.at(-1)!) / 2;
  return kitten.flip ? atlas.cell - 1 - middle : middle;
}

it("걷던 새끼가 앉거나 앉았던 새끼가 같은 쪽으로 걸을 때 머리가 한 걸음 넘게 튀지 않는다(오른쪽으로 걷다 앉으면 앉기도 뒤집는다)", () => {
  // [의도] 연속 표본에서 kitten_walk와 kitten_sit이 바뀔 때 머리(귀) 가운데의 화면 자리가 많아야 한 걸음(kittenStepDots) 움직인다.
  //        앉았던 새끼가 앉기 전과 반대쪽으로 걷기 시작하는 표본(돌아섬)은 뺀다. 돌아서면 머리가 칸의 다른 쪽으로 가는 것은 어른의
  //        어슬렁이 돌아설 때와 같다
  // [이유] kitten_walk(머리가 왼쪽, 9–29열)는 오른쪽으로 걸을 때 뒤집어 머리가 18–38열인데 kitten_sit을 뒤집지 않으면 앉는 순간
  //        머리가 9–10도트 왼쪽으로 튀고, 앉았다 다시 오른쪽으로 걸으면 오른쪽으로 튀었다(검토 결함 5)
  const w = world(() => 0.5);
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "working", { subagents: 3 }));
  const ticks = play(w, AFTER_BOX, 120_000);
  const turns = new Set<string>();
  for (let i = 1; i < ticks.length; i++) {
    const before = kittensOf(ticks[i - 1].frame);
    kittensOf(ticks[i].frame).forEach((kitten, n) => {
      const was = before[n];
      if (was.name === kitten.name) return;
      turns.add(`${was.name}(${was.flip}) → ${kitten.name}(${kitten.flip})`);
      if (kitten.name === "kitten_walk" && kitten.flip !== was.flip) return;
      const head = (sprite: Sprite) => sprite.x / SCALE + headColumn(sprite);
      expect(Math.abs(head(kitten) - head(was)), `${was.name}(${was.flip}) → ${kitten.name}(${kitten.flip})`).toBeLessThanOrEqual(TUNING.kittenStepDots);
    });
  }
  // 오른쪽·왼쪽으로 걷다 앉고, 앉았다 같은 쪽으로 다시 걷는 경우가 모두 나온다
  for (const flip of [true, false]) {
    expect(turns).toContain(`kitten_walk(${flip}) → kitten_sit(${flip})`);
    expect(turns).toContain(`kitten_sit(${flip}) → kitten_walk(${flip})`);
  }
});

it("엄마가 우다다로 초당 30번 그려져도 새끼는 격자 한 칸(125ms)에 많아야 한 걸음, 어슬렁 빠르기를 넘지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "working", { subagents: 3, zoomies: true }));
  play(w, 0, AFTER_BOX);
  const ticks = play(w, AFTER_BOX, 20_000, 1000 / TUNING.moveFps);
  // 엄마는 거의 모든 표본에서 바뀐다
  expect(ticks.filter(({ frame }) => frame.changed).length).toBeGreaterThan(ticks.length * 0.8);
  const steps = new Map<string, number>();
  let walked = 0;
  for (let i = 1; i < ticks.length; i++) {
    kittensOf(ticks[i].frame).forEach((kitten, n) => {
      if (kitten.x === kittensOf(ticks[i - 1].frame)[n].x) return;
      walked++;
      const slot = `${n} ${Math.floor(ticks[i].t / FRAME_MS.kitten_walk)}`;
      steps.set(slot, (steps.get(slot) ?? 0) + 1);
    });
  }
  expect(walked).toBeGreaterThan(20);
  expect(Math.max(...steps.values())).toBe(1);
});

it("엄마가 멈춘 채 방이 좁아지면 새끼도 새 벽 안, ±40도트 안에 그린다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "working", { subagents: 3 }));
  // 셸 상자로 멈추기 전에 걷던 새끼들이 넓게 흩어지도록 오래 둔다
  play(w, 0, AFTER_BOX + 60_000);
  let t = AFTER_BOX + 60_000;
  w.apply(session("s", "r1", "working", { subagents: 3, tool: "shell" }));
  play(w, t, 1000);
  t += 1000;
  // 분할선을 옮겨 방만 좁아진다(새 방이 없어 `?`도 없다). 엄마 칸에서 양쪽 벽까지 12도트씩 남는다
  const rect = { ...RECTS.r1, w: SIZE + 2 * 12 * SCALE };
  w.setRooms([{ runtime_id: "r1", rect }], t);
  const home = homeOf(rect, HOME_AT, SIZE);
  const narrow = play(w, t, 3000);
  expect(narrow.every(({ frame }) => frame.rooms[0].situation === "A4")).toBe(true);
  for (const { frame } of narrow) {
    expect(kittensOf(frame).length).toBe(3);
    for (const kitten of kittensOf(frame)) {
      expect(kitten.x).toBeGreaterThanOrEqual(rect.x);
      expect(kitten.x + SIZE).toBeLessThanOrEqual(rect.x + rect.w);
      expect(Math.abs(kitten.x - home.x)).toBeLessThanOrEqual(12 * SCALE);
    }
  }
});

it("수가 줄면 번호가 큰 새끼부터 사라지고 남은 새끼는 그 자리에 있으며, 0이면 모두 사라진다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "working", { subagents: 3 }));
  const t = AFTER_BOX + 10_000;
  play(w, 0, t);
  const before = kittensOf(w.frame(t, SCALE));
  expect(before.length).toBe(3);
  w.apply(session("s", "r1", "working", { subagents: 1 }));
  const one = w.frame(t, SCALE);
  expect(kittensOf(one)).toEqual(before.slice(0, 1));
  expect(one.rooms[0].kittens).toBe(1);
  w.apply(session("s", "r1", "working", { subagents: 0 }));
  const none = w.frame(t + STEP, SCALE);
  expect(kittensOf(none)).toEqual([]);
  expect(none.rooms[0].kittens).toBeUndefined();
  // 세션이 없어도 없다
  w.apply({ type: "removed", session_id: "s" });
  expect(kittensOf(w.frame(t + 2 * STEP, SCALE))).toEqual([]);
});

describe("엄마 그림이 멈춘 상황에서 새끼는 앉아 그대로 있고, 다시 그리는 표본은 새끼가 없을 때와 같다", () => {
  // 앞서 일하는 동안 걷던 새끼가 아래 상황으로 바뀐다. still은 그 상황이 그려지는 표본이다
  const cases: { label: string; phase: Phase; flags?: Flags; still: (room: Frame["rooms"][number]) => boolean; neighbor?: boolean }[] = [
    { label: "셸 상자(A4, shell)", phase: "working", flags: { tool: "shell" }, still: (room) => room.situation === "A4" },
    { label: "권한 대기(A6)", phase: "permission_wait", still: (room) => room.situation === "A6" },
    { label: "권한 지연(A7)", phase: "permission_late", still: (room) => room.situation === "A7" },
    { label: "옆방 컵 낙하 구경(B2)", phase: "working", still: (room) => room.situation === "B2", neighbor: true },
    { label: "길어지는 생각의 졸기(A3, 40초 뒤)", phase: "thinking", still: (room) => room.ponder === "doze" },
  ];
  for (const { label, phase, flags = {}, still, neighbor } of cases) {
    it(label, () => {
      const pair = twins();
      pair.setRooms(rooms("r1", "r2"), 0);
      pair.apply("s", "r1", "working", {}, 3);
      const start = AFTER_BOX + 5000;
      for (let t = 0; t < start; t += STEP) pair.frame(t);
      pair.apply("s", "r1", phase, flags, 3);
      if (neighbor) pair.apply("o", "r2", "permission_late", {}, 0);
      let held: Sprite[] | null = null;
      let stills = 0;
      for (let t = start; t < start + 70_000; t += STEP) {
        const { kits, none } = pair.frame(t);
        // 엄마와 그 밖의 그림은 새끼가 없을 때와 같고, 다시 그리는 표본도 같다
        expect(motherOf(kits)).toEqual(none.sprites);
        expect(kits.changed).toBe(none.changed);
        const room = kits.rooms.find((r) => r.runtime_id === "r1")!;
        if (!still(room)) continue;
        stills++;
        const kittens = kittensOf(kits);
        expect(kittens.length).toBe(3);
        for (const kitten of kittens) expect(kitten.name).toBe("kitten_sit");
        held ??= kittens;
        expect(kittens).toEqual(held);
      }
      expect(stills).toBeGreaterThan(100);
    });
  }
});

it("엄마 그림이 두 표본 사이에 그대로면 새끼도 그대로이고 순간이동하지 않는다(표본 간격이 고르지 않아도)", () => {
  const plan: [number, Phase, Flags][] = [
    [0, "thinking", {}],
    [3000, "working", { tool: "read" }],
    [6000, "working", { tool: "shell" }],
    [9000, "working", {}],
    [12_000, "permission_wait", {}],
    [15_000, "permission_late", {}],
    [20_000, "working", { tool: "web" }],
    [23_000, "thinking", {}],
    [70_000, "working", { zoomies: true }],
    [76_000, "working", { tool: "edit" }],
  ];
  const pair = twins();
  pair.setRooms(rooms("r1"), 0);
  pair.apply("s", "r1", "working", {}, 3);
  for (let t = 0; t < AFTER_BOX; t += STEP) pair.frame(t);
  // 8fps 격자의 틱 사이에 화면 갱신 표본(초당 30번)이나 입력으로 깬 표본이 끼어든다
  const extra = seeded(3);
  const times: number[] = [];
  for (let t = AFTER_BOX; t < AFTER_BOX + 85_000; t += STEP) {
    times.push(t);
    for (let k = Math.floor(extra() * 4); k > 0; k--) times.push(t + extra() * STEP);
  }
  times.sort((a, b) => a - b);
  let next = 0;
  let last: Frame | null = null;
  let walked = 0;
  for (const t of times) {
    for (; next < plan.length && AFTER_BOX + plan[next][0] <= t; next++) pair.apply("s", "r1", plan[next][1], plan[next][2], 3);
    const { kits, none } = pair.frame(t);
    expect(motherOf(kits)).toEqual(none.sprites);
    expect(kits.changed).toBe(none.changed);
    const kittens = kittensOf(kits);
    expect(kittens.length).toBe(3);
    if (last) {
      const before = kittensOf(last);
      if (JSON.stringify(motherOf(last)) === JSON.stringify(motherOf(kits))) expect(kittens).toEqual(before);
      kittens.forEach((kitten, n) => {
        const dx = Math.abs(kitten.x - before[n].x);
        expect(dx).toBeLessThanOrEqual(TUNING.kittenStepDots * SCALE);
        if (dx > 0) walked++;
      });
    }
    last = kits;
  }
  expect(walked).toBeGreaterThan(50);
});

it("Idle 세션은 서브에이전트가 없으면 새끼가 없고, 실려 와도 앉아 있어 쉬는 고양이의 다시 그리기가 늘지 않는다", () => {
  // 브로커는 서브에이전트가 도는 세션을 Idle로 보내지 않지만 엔진은 subagents만 본다(D3). 유휴 동작(dice)도 그대로 나온다
  const pair = twins(seeded(5), seeded(5));
  pair.setRooms(rooms("r1"), 0);
  pair.apply("s", "r1", "idle", {}, 2);
  let held: Sprite[] | null = null;
  let acted = false;
  for (let t = 0; t < 3 * 60_000; t += STEP) {
    const { kits, none } = pair.frame(t);
    expect(kittensOf(none)).toEqual([]);
    expect(motherOf(kits)).toEqual(none.sprites);
    expect(kits.changed).toBe(none.changed);
    if (kits.rooms[0].act) acted = true;
    if (kits.rooms[0].situation !== "A2") continue;
    for (const kitten of kittensOf(kits)) expect(kitten.name).toBe("kitten_sit");
    held ??= kittensOf(kits);
    expect(kittensOf(kits)).toEqual(held);
  }
  expect(held?.length).toBe(2);
  // 1분 멈춤 뒤의 유휴 동작(어슬렁 포함)도 새끼 때문에 달라지지 않는다
  expect(acted).toBe(true);
});

it("새끼는 spots에 들지 않는다: 엄마가 제자리면 비어 있고, 우다다로 떠나 있으면 엄마 자리만 있다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s", "r1", "working", { subagents: 3 }));
  const working = play(w, AFTER_BOX, 20_000);
  expect(working.some(({ frame }) => kittensOf(frame).some((kitten) => kitten.x !== homeOf(RECTS.r1, HOME_AT, SIZE).x))).toBe(true);
  for (const { frame } of working) expect(frame.spots).toEqual([]);

  w.apply(session("s", "r1", "working", { subagents: 3, zoomies: true }));
  const home = homeOf(RECTS.r1, HOME_AT, SIZE);
  const running = play(w, AFTER_BOX + 20_000, 5000);
  expect(running.some(({ frame }) => frame.spots.length > 0)).toBe(true);
  for (const { frame } of running) {
    expect(frame.spots.length).toBeLessThanOrEqual(1);
    const body = frame.sprites.find((sprite) => sprite.name === "zoomies_run")!;
    expect(body.x).toBe(home.x + (frame.spots[0]?.x ?? 0) * SCALE);
  }
});

it("엄마가 입주 상자·?·쥠·낙하·착지 중이면 새끼를 그리지 않고, 끝나면 그리던 자리에서 잇는다", () => {
  const w = world();
  w.apply(session("s", "r1", "working", { subagents: 2 }));
  w.setRooms(rooms("r1"), 0);
  const situations = (ticks: { frame: Frame }[]) => new Set(ticks.map(({ frame }) => frame.rooms.find((r) => r.runtime_id === "r1")!.situation));
  const hidden = (ticks: { frame: Frame }[]) => {
    for (const { frame } of ticks) {
      const room = frame.rooms.find((r) => r.runtime_id === "r1")!;
      const off = ["C1", "C2", "D3", "D4", "D5"].includes(room.situation);
      expect(kittensOf(frame).length).toBe(off ? 0 : 2);
      expect(room.kittens).toBe(off ? undefined : 2);
    }
  };
  const box = play(w, 0, AFTER_BOX + 2000);
  expect(situations(box)).toEqual(new Set(["C1", "A4"]));
  hidden(box);

  // 분할로 좁아짐(C2)
  let t = AFTER_BOX + 2000;
  const narrow: Room[] = [{ runtime_id: "r1", rect: { ...RECTS.r1, w: 200 } }, { runtime_id: "r9", rect: { ...RECTS.r1, x: 206, w: 194 } }];
  w.setRooms(narrow, t);
  const look = play(w, t, oneShotMs("C2", FRAME_MS) + 1000);
  expect(situations(look).has("C2")).toBe(true);
  hidden(look);

  // 쥐었다(D3) 공중에서 놓으면 떨어져(D4) 착지한다(D5). 숨은 동안 새끼는 움직이지 않고, 엄마가 다시 일하는 첫 표본에서 쥐기 전의
  // 자리로부터 많아야 한 걸음 잇는다
  t += oneShotMs("C2", FRAME_MS) + 1000;
  const before = kittensOf(w.frame(t, SCALE));
  w.setRooms([{ ...narrow[0], at: { x: 0.5, y: 0.2 }, held: true }, narrow[1]], t);
  const grab = play(w, t, 1000);
  t += 1000;
  w.setRooms([{ ...narrow[0], at: HOME_AT }, narrow[1]], t);
  const fall = play(w, t, 2000);
  expect([...situations([...grab, ...fall])].sort()).toEqual(["A4", "D3", "D4", "D5"]);
  hidden([...grab, ...fall]);
  const back = kittensOf(fall.find(({ frame }) => frame.rooms[0].situation === "A4")!.frame);
  expect(back.length).toBe(before.length);
  back.forEach((kitten, n) => expect(Math.abs(kitten.x - before[n].x)).toBeLessThanOrEqual(TUNING.kittenStepDots * SCALE));
});

it("같은 입력이면 같은 그림이고, 표본을 더 자주 떠도 격자 틱의 새끼는 같으며, 세션이 다르면 다른 길을 걷는다", () => {
  const make = (id: string) => {
    const w = world();
    w.setRooms(rooms("r1"), 0);
    w.apply(session(id, "r1", "working", { subagents: 3 }));
    return w;
  };
  const [a, b, dense, other] = [make("s"), make("s"), make("s"), make("t")];
  let differs = false;
  for (let t = 0; t < AFTER_BOX + 40_000; t += STEP) {
    if (t === AFTER_BOX + 20_000) {
      // 엄마 그림이 250ms마다 바뀌는 바닥 킁킁으로
      for (const w of [a, b, dense]) w.apply(session("s", "r1", "working", { subagents: 3, tool: "read" }));
      other.apply(session("t", "r1", "working", { subagents: 3, tool: "read" }));
    }
    const fa = a.frame(t, SCALE);
    expect(b.frame(t, SCALE)).toEqual(fa);
    // 격자 틱 사이에 표본을 셋 더 뜬다(화면 갱신에 맞춰 초당 30번 뜨는 호스트)
    const fd = dense.frame(t, SCALE);
    for (const extra of [31, 62, 93]) dense.frame(t + extra, SCALE);
    expect(kittensOf(fd)).toEqual(kittensOf(fa));
    if (JSON.stringify(kittensOf(other.frame(t, SCALE))) !== JSON.stringify(kittensOf(fa))) differs = true;
  }
  expect(differs).toBe(true);
});

it("창 하단·탭 머리의 고양이에는 새끼가 없다", () => {
  const MINE = 7;
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  const tab: Tab = { runtime_id: "t2", rect: { x: 400, y: 0, w: 360, h: 48 }, panes: ["r9"] };
  w.setRooms(rooms("r1"), 0, [tab]);
  const lost: SessionView = { ...session("lost", null, "working", { subagents: 3 }), stray: true, hwnd: MINE };
  w.apply({ ...lost, type: "session" });
  w.apply(session("hidden", "r9", "working", { subagents: 3 }));
  for (const { frame } of play(w, AFTER_BOX, 5000)) {
    expect(kittensOf(frame)).toEqual([]);
    expect(frame.sprites.filter((sprite) => sprite.kind === "cat").length).toBe(3);
  }
});
