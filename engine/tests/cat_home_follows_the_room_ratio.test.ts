// 스펙: specs/2026-12-05-cat-drag.md
// A1 `at`이 없는 방의 고양이는 지금과 같은 픽셀에, `at`을 준 방의 고양이와 소품은 `rect + floor((방 − 칸) × at)`에 그려진다
// D4 자리는 방의 여유(방 − 칸)에 대한 가로·세로 비율(0–1)이고, 처음 기본값은 지금과 같은 아랫변 가운데(0.5, 1)다
// 사례 표(home-cases.json)는 overlay/tests/cat_cell_matches_the_engine_home.rs도 읽는다. Rust가 계산하는 히트 박스가
// 엔진이 그리는 칸과 같은 픽셀이어야 잡은 고양이가 튀지 않는다(D5)
import { expect, it } from "vitest";
import { scaleFor } from "../overlay/route";
import { HOME_AT, homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { atlas, RECTS, rooms, session, world } from "./fixtures";
import cases from "./home-cases.json";

// 입주 연출(C1)이 끝난 뒤의 시각
const AFTER_BOX = oneShotMs("C1", FRAME_MS) + 1;

it("처음 기본 자리는 아랫변 가운데(0.5, 1)다", () => {
  expect(HOME_AT).toEqual({ x: 0.5, y: 1 });
});

it.each(cases.homes)("사례 표: $note", ({ rect, at, size, home }) => {
  expect(homeOf(rect, at ?? HOME_AT, size)).toEqual(home);
});

it.each(cases.scales)("사례 표: 화면 DPI $dpi의 배율은 $scale이다", ({ dpi, scale }) => {
  expect(scaleFor(dpi / 96)).toBe(scale);
});

for (const scale of [1, 2]) {
  it(`배율 ${scale}: at이 없는 방의 고양이는 지금처럼 아랫변 가운데에 선다`, () => {
    const w = world();
    w.setRooms(rooms("r2"), 0);
    const size = atlas.cell * scale;
    const rect = RECTS.r2;
    const cat = w.frame(AFTER_BOX, scale).sprites.find((s) => s.kind === "cat")!;
    expect(cat).toMatchObject({ x: rect.x + Math.floor((rect.w - size) / 2), y: rect.y + rect.h - size });
  });
}

it("at을 준 방의 고양이와 말풍선은 여유에 비율을 곱한 자리로 함께 옮겨진다", () => {
  const scale = 2;
  const size = atlas.cell * scale;
  const rect = RECTS.r2;
  const at = { x: 0.25, y: 0.5 };
  const [base, moved] = [world(), world()];
  base.setRooms(rooms("r2"), 0);
  moved.setRooms([{ runtime_id: "r2", rect, at }], 0);
  for (const w of [base, moved]) w.apply(session("s", "r2", "thinking"));

  const from = homeOf(rect, HOME_AT, size);
  const to = { x: rect.x + Math.floor((rect.w - size) * 0.25), y: rect.y + Math.floor((rect.h - size) * 0.5) };
  const before = base.frame(AFTER_BOX, scale).sprites;
  const after = moved.frame(AFTER_BOX, scale).sprites;
  expect(before.map((s) => s.kind).sort()).toEqual(["cat", "prop"]);
  expect(after.find((s) => s.kind === "cat")).toMatchObject({ x: to.x, y: to.y });
  expect(after).toEqual(before.map((s) => ({ ...s, x: s.x - from.x + to.x, y: s.y - from.y + to.y })));
});

it("한 방의 자리만 바꾸면 다른 방의 그림은 그대로다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2"), 0);
  const before = w.frame(AFTER_BOX, 1).sprites;
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, at: { x: 0, y: 0 } }, ...rooms("r2")], AFTER_BOX);
  const after = w.frame(AFTER_BOX, 1).sprites;
  expect(after).toHaveLength(2);
  expect(after[0]).toMatchObject({ x: RECTS.r1.x, y: RECTS.r1.y });
  expect(after[1]).toEqual(before[1]);
});

it("at이 빠진 방 목록이 오면 기본 자리로 돌아간다", () => {
  const w = world();
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, at: { x: 0, y: 0 } }], 0);
  expect(w.frame(AFTER_BOX, 1).sprites[0]).toMatchObject({ x: 0, y: 0 });
  w.setRooms(rooms("r1"), AFTER_BOX);
  const home = homeOf(RECTS.r1, HOME_AT, atlas.cell);
  expect(w.frame(AFTER_BOX, 1).sprites[0]).toMatchObject(home);
});
