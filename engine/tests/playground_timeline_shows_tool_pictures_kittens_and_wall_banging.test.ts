// 스펙: specs/2026-12-06-work-variety.md
// A7 플레이그라운드 타임라인에 도구 갈래·새끼·좌우 이웃 벽 두들기기 단계가 있어 위 연출을 본다
// D2 조용한 작업(A4)의 그림을 `tool`로 고른다(읽기 킁킁, 편집 꾹꾹이, 셸 상자, 웹 위 보기)
// D3 서브에이전트 수만큼(많아야 3) 새끼가 엄마 방에 나타나고 수가 줄면 사라진다
// D4 B1 고양이는 좌우로 맞닿은 시끄러운 옆방 쪽 벽까지 달려가 두들기고, 위아래 이웃만 시끄러우면 제자리에서 하악질한다
import { expect, it } from "vitest";
import { TIMELINE } from "../playground/timeline";
import type { Rect } from "../src/rooms";
import { SHARED_FPS } from "../src/timing";
import type { Frame, Room, RoomState, Sprite } from "../src/world";
import { world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;

/** 타임라인을 공유 타이머 간격으로 끝까지 재생하며 표본마다 그 시각에 보이는 방 목록과 함께 적는다. */
function replay(): { t: number; frame: Frame; stage: Room[] }[] {
  let pick = 0;
  // 방마다 다른 팔레트가 돌아가며 배정되게 한다
  const w = world(() => (pick++ % 4) / 4);
  const log: { t: number; frame: Frame; stage: Room[] }[] = [];
  let stage: Room[] = [];
  let next = 0;
  for (let t = 0; t <= TIMELINE.at(-1)!.at + 5000; t += STEP) {
    for (; next < TIMELINE.length && TIMELINE[next].at <= t; next++) {
      const step = TIMELINE[next];
      if (step.rooms) {
        stage = step.rooms;
        w.setRooms(step.rooms, t);
      }
      if (step.msg) w.apply(step.msg);
      if (step.act) w.ask(step.act.room, step.act.kind);
    }
    log.push({ t, frame: w.frame(t, 1), stage });
  }
  return log;
}

const log = replay();
const of = (rooms: RoomState[], id: string) => rooms.find((room) => room.runtime_id === id);
const inside = (sprite: Sprite, rect: Rect) => sprite.x >= rect.x && sprite.x < rect.x + rect.w && sprite.y >= rect.y && sprite.y < rect.y + rect.h;
/** 그 표본에서 방 id 안에 그린 것. */
function drawnIn(entry: (typeof log)[number], id: string): Sprite[] {
  const rect = entry.stage.find((room) => room.runtime_id === id)?.rect;
  return rect ? entry.frame.sprites.filter((sprite) => inside(sprite, rect)) : [];
}
/** 이어서 같은 값을 하나로 줄인 차례. */
const runs = <T>(values: T[]) => values.filter((value, i) => i === 0 || value !== values[i - 1]);

it("타임라인 단계의 시각이 엄격히 늘어나 화면이 단계마다 설명을 보인다", () => {
  // [의도] 같은 시각에 단계가 둘 있으면 안 된다
  // [이유] 화면(main.ts tick)은 한 틱에 넘어간 단계의 설명을 차례로 덮어써 마지막 것만 보인다. 47초·53초에 단계가 둘씩 있어
  //        r1의 "제자리 하악질"·"Idle" 설명이 보이지 않았다(검토 결함 7)
  TIMELINE.forEach((step, i) => {
    if (i > 0) expect(step.at, step.label).toBeGreaterThan(TIMELINE[i - 1].at);
  });
});

it("도구 갈래의 네 그림이 조용한 작업(A4)에서 나온다: 킁킁, 꾹꾹이, 상자(떨어지지 않음), 위 보기", () => {
  const pictures = new Set<string>();
  for (const entry of log) {
    for (const room of entry.frame.rooms) {
      if (room.situation !== "A4" || room.dash) continue;
      const drawn = drawnIn(entry, room.runtime_id);
      const body = drawn.find((sprite) => sprite.kind === "cat" && !sprite.name.startsWith("kitten_"))!;
      pictures.add(body.name);
      if (body.name === "box_peek") {
        expect(body.frame).toBe(1);
        expect(drawn.map((sprite) => sprite.name)).toContain("box_open");
        expect(drawn.map((sprite) => sprite.name)).not.toContain("box_closed");
      }
    }
  }
  expect([...pictures].sort()).toEqual(["box_peek", "knead_sit", "look_up", "sniff_floor"]);
});

it("단발 오류의 `!`는 웹 도구의 위 보기 그림 위에 뜬다", () => {
  const banged = log.filter((entry) => drawnIn(entry, "r2").some((sprite) => sprite.name === "bubble_bang"));
  expect(banged.length).toBeGreaterThan(0);
  expect(drawnIn(banged[0], "r2").find((sprite) => sprite.kind === "cat")!.name).toBe("look_up");
});

it("서브에이전트 단계의 r1에 새끼가 1 → 3 → 1마리로 나타났다 모두 사라지고, 새끼는 r1 안에 엄마 품종으로 그린다", () => {
  const counts = runs(log.map((entry) => of(entry.frame.rooms, "r1")?.kittens ?? 0));
  expect(counts).toEqual([0, 1, 3, 1, 0]);
  for (const entry of log) {
    const kittens = entry.frame.sprites.filter((sprite) => sprite.name.startsWith("kitten_"));
    if (kittens.length === 0) continue;
    const r1 = entry.stage.find((room) => room.runtime_id === "r1")!.rect;
    for (const kitten of kittens) {
      expect(inside(kitten, r1)).toBe(true);
      expect(kitten.palette).toBe(of(entry.frame.rooms, "r1")!.palette);
    }
  }
  // 새끼가 걷는다
  expect(log.some((entry) => entry.frame.sprites.some((sprite) => sprite.name === "kitten_walk"))).toBe(true);
});

it("왼쪽 옆방 r3이 우다다인 동안 짜증 난 r4는 벽까지 달려가 두들기고, 위아래로만 맞닿은 r1은 제자리에서 하악질한다", () => {
  const r4 = log.flatMap((entry) => {
    const room = of(entry.frame.rooms, "r4");
    return room?.situation === "B1" ? [{ entry, room }] : [];
  });
  expect(r4.length).toBeGreaterThan(0);
  // 하악질 → 벽까지 달려감 → 벽 두들김 → (r3 우다다가 꺼져) 달려 돌아와 하악질
  expect(runs(r4.map(({ room }) => room.wall ?? (room.dash ? "dash" : "hiss")))).toEqual(["hiss", "run", "bang", "dash", "hiss"]);
  const banging = r4.filter(({ room }) => room.wall === "bang");
  // 2.5초쯤 두들긴다(47.5초에 짜증, 하악질 1.5초와 달려가기 약 1.9초 뒤 53.5초에 r3의 우다다가 꺼질 때까지. 달리기는 늘 초당 96도트다:
  // specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2)
  expect(banging.length * STEP).toBeGreaterThanOrEqual(2000);
  for (const { entry } of banging) {
    const body = drawnIn(entry, "r4").find((sprite) => sprite.kind === "cat")!;
    const rect = entry.stage.find((room) => room.runtime_id === "r4")!.rect;
    // 왼쪽 벽에서 뒤집어 그린다. 칸의 왼쪽 변이 벽에 닿는다
    expect(body.name).toBe("wall_bang");
    expect(body.flip).toBe(true);
    expect(body.x).toBe(rect.x);
    expect(drawnIn(entry, "r4").map((sprite) => sprite.name)).toContain("bubble_anger");
  }
  // r1도 같은 때 짜증이지만 시끄러운 r3은 아래쪽 이웃이다
  const r1 = log.flatMap((entry) => (of(entry.frame.rooms, "r1")?.situation === "B1" ? [of(entry.frame.rooms, "r1")!] : []));
  expect(r1.length).toBeGreaterThan(0);
  for (const room of r1) expect(room.wall).toBeUndefined();
});
