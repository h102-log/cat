// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A15 플레이그라운드에서 무대의 고양이나 더한 것을 우클릭하면 오버레이와 같은 항목의 메뉴가 뜨고(추가는 자리가 남을 때만, 삭제는
//     더한 것 위에서만, 전체삭제는 더한 것이 있을 때만 켜짐), 충돌 단추의 각본이 더한 고양이를 컵에 부딪히게 한다
//     (엔진 쪽: 메뉴의 순수 로직과 각본. 화면의 메뉴 DOM과 단추는 playground/main.ts가 맡는다)
// D1 (답) 메뉴는 고양이 추가 / 상자 추가 / 컵 추가 / 장난감 쥐 추가 / 삭제 / 전체삭제
// D2 (답) 메뉴는 고양이(와 더한 것) 칸 위의 우클릭에서만 뜬다
// D3 (답) 세션 고양이는 지울 수 없다. 전체삭제는 우클릭한 분할 창의 것만 지운다
import { expect, it } from "vitest";
import { chosen, extraAt, fits, gripOf, MENU, menuItems } from "../playground/extras";
import { BUMP_ROOM, bumpScript, SCRIPT_EXTRA, TIMELINE, type Step } from "../playground/timeline";
import type { Extra } from "../src/guest";
import { BUMP_ARTS } from "../src/situation";
import { SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, world } from "./fixtures";
import { AFTER_BOX, play, RECT, room, ROOM, settle, stateOf, STEP } from "./guests";

const enabled = (extras: Extra[], target: number | null, rect = RECT, scale = 1) =>
  Object.fromEntries(menuItems(atlas, extras, target, rect, scale).map((item) => [item.id, item.enabled]));
const ADDS = { "add:cat": true, "add:box": true, "add:cup": true, "add:toy_mouse": true };

it("메뉴 항목은 고양이·상자·컵·장난감 쥐 추가, 삭제, 전체삭제 순서다", () => {
  expect(MENU.map((item) => item.label)).toEqual(["고양이 추가", "상자 추가", "컵 추가", "장난감 쥐 추가", "삭제", "전체삭제"]);
  expect(menuItems(atlas, [], null, RECT, 1).map((item) => item.label)).toEqual(MENU.map((item) => item.label));
});

it("방 고양이 위에서는 추가만 켜지고, 더한 것이 있으면 전체삭제도 켜진다. 삭제는 더한 것 위에서만 켜진다", () => {
  expect(enabled([], null)).toEqual({ ...ADDS, remove: false, clear: false });
  const one = chosen(atlas, [], "add:cup", null, 100, RECT, 1);
  expect(one.length).toBe(1);
  expect(enabled(one, null)).toEqual({ ...ADDS, remove: false, clear: true });
  expect(enabled(one, one[0].id)).toEqual({ ...ADDS, remove: true, clear: true });
});

it("추가는 방마다 TUNING.extrasMax개까지이고, 몸이 다 들어갈 너비가 남을 때만 켜진다", () => {
  let extras: Extra[] = [];
  for (let n = 0; n < TUNING.extrasMax; n++) extras = chosen(atlas, extras, "add:cup", null, 100 + n, RECT, 1);
  expect(extras.length).toBe(TUNING.extrasMax);
  expect(new Set(extras.map((extra) => extra.id)).size).toBe(TUNING.extrasMax);
  expect(enabled(extras, null)).toMatchObject({ "add:cat": false, "add:cup": false, clear: true });
  // 꺼진 항목을 골라도 늘지 않는다
  expect(chosen(atlas, extras, "add:cup", null, 100, RECT, 1)).toBe(extras);
  // 너비: 배율 2의 방(200도트)에는 방 고양이(40) + 틈(8) + 고양이 셋(120)까지 들어가고 넷째 고양이(40)는 안 된다. 컵(9)은 된다
  let cats: Extra[] = [];
  for (let n = 0; n < 3; n++) cats = chosen(atlas, cats, "add:cat", null, 100, RECT, 2);
  expect(cats.length).toBe(3);
  expect(fits(atlas, cats, "cat", RECT, 2)).toBe(false);
  expect(fits(atlas, cats, "cup", RECT, 2)).toBe(true);
  expect(enabled(cats, null, RECT, 2)).toMatchObject({ "add:cat": false, "add:box": true, "add:cup": true, "add:toy_mouse": true });
});

it("삭제는 우클릭한 것만, 전체삭제는 그 방의 것을 모두 지운다", () => {
  let extras: Extra[] = [];
  for (const id of ["add:cat", "add:box", "add:cup"] as const) extras = chosen(atlas, extras, id, null, 150, RECT, 1);
  const [cat, box, cup] = extras;
  expect(extras.map((extra) => extra.kind)).toEqual(["cat", "box", "cup"]);
  expect(chosen(atlas, extras, "remove", box.id, 0, RECT, 1)).toEqual([cat, cup]);
  // 지운 뒤에 더해도 번호가 겹치지 않는다
  const again = chosen(atlas, [cat, cup], "add:box", null, 150, RECT, 1);
  expect(new Set(again.map((extra) => extra.id)).size).toBe(3);
  expect(chosen(atlas, extras, "clear", null, 0, RECT, 1)).toEqual([]);
});

for (const scale of [1, 2]) {
  it(`배율 ${scale}: 더한 것은 우클릭한 가로 자리의 바닥에 놓이고, 놓인 것을 누르면 그것이 잡힌다(밀린 뒤에도)`, () => {
    const w = world();
    w.setRooms([room()], 0);
    play(w, 0, AFTER_BOX + STEP, scale);
    const size = atlas.cell * scale;
    // 방 왼쪽에 컵, 그 위에 겹쳐 상자, 오른쪽 벽 밖을 눌러 고양이(벽 안으로 들어온다)
    let extras = chosen(atlas, [], "add:cup", null, RECT.x + 80, RECT, scale);
    extras = chosen(atlas, extras, "add:box", null, RECT.x + 84, RECT, scale);
    extras = chosen(atlas, extras, "add:cat", null, RECT.x + RECT.w + 50, RECT, scale);
    for (const extra of extras) {
      expect(extra.at.y).toBe(1);
      expect(extra.at.x).toBeGreaterThanOrEqual(0);
      expect(extra.at.x).toBeLessThanOrEqual(1);
    }
    w.setRooms([room(extras)], AFTER_BOX + STEP);
    const { frame } = settle(w, AFTER_BOX + STEP, scale);
    // 그려진 몸의 가운데를 누르면 그것이 잡힌다
    for (const extra of extras) {
      const state = stateOf(frame, extra.id);
      const px = RECT.x + (state.x! + state.w / 2) * scale;
      const py = RECT.y + RECT.h - 8 * scale;
      expect(extraAt(atlas, extras, ROOM, frame.spots, RECT, scale, px, py), `${extra.kind}`).toBe(extra.id);
      const grip = gripOf(atlas, extra, ROOM, frame.spots, RECT, scale);
      expect(grip.y + grip.h).toBe(RECT.y + RECT.h);
      // 소품의 잡히는 칸은 한 변이 16도트보다 작지 않다
      expect(grip.w).toBeGreaterThanOrEqual(16 * scale);
      expect(grip.h).toBeGreaterThanOrEqual(16 * scale);
      if (extra.kind === "cat") expect(grip).toMatchObject({ w: size, h: size });
    }
    // 컵과 상자는 겹쳐 더했으므로 적어도 하나는 놓인 자리에서 밀렸다
    expect(frame.spots.some((spot) => spot.extra !== undefined)).toBe(true);
    // 빈 데(방 위쪽)는 아무것도 아니다
    expect(extraAt(atlas, extras, ROOM, frame.spots, RECT, scale, RECT.x + 80, RECT.y + 10)).toBeNull();
    // 고양이는 벽 안에 있다
    const cat = stateOf(frame, extras[2].id);
    expect(cat.x! + cat.w).toBeLessThanOrEqual(Math.floor(RECT.w / scale));
  });
}

/** 타임라인을 끝까지 재생한 World와 그 시각, 마지막 방 목록. */
function afterTimeline(): { w: World; t: number; rooms: Room[] } {
  let pick = 0;
  const w = world(() => (pick++ % 4) / 4);
  let next = 0;
  let t = 0;
  let rooms: Room[] = [];
  for (; next < TIMELINE.length; t += 1000 / SHARED_FPS) {
    for (; next < TIMELINE.length && TIMELINE[next].at <= t; next++) {
      const step = TIMELINE[next];
      if (step.rooms) w.setRooms((rooms = step.rooms), t);
      if (step.msg) w.apply(step.msg);
      if (step.act) w.ask(step.act.room, step.act.kind);
    }
    w.frame(t, 1);
  }
  return { w, t, rooms };
}

it("충돌 단추의 각본: r4에 고양이와 컵이 떨어지고, 달려간 고양이가 컵에 부딪혀 충돌 동작을 하며 컵이 밀려난다", () => {
  const { w, t: start, rooms } = afterTimeline();
  const script: Step[] = bumpScript(start);
  expect(script.map((step) => step.at - start)).toEqual([0, 1500]);
  const at = (frame: Frame) => frame.rooms.find((each) => each.runtime_id === BUMP_ROOM)!;
  const guest = (frame: Frame, id: number) => at(frame).extras!.find((each) => each.id === id)!;
  let cupAt: number | undefined;
  let art: string | undefined;
  let knocked = false;
  for (let t = start; t < start + 8000; t += STEP) {
    for (; script.length > 0 && script[0].at <= t; ) {
      const step = script.shift()!;
      // main.ts처럼: 각본의 것을 그 방의 extras로 넘기고, 시킨 동작을 엔진에 넘긴다
      if (step.guests) w.setRooms(rooms.map((each) => (each.runtime_id === step.guests!.room ? { ...each, extras: step.guests!.extras } : each)), t);
      if (step.tell) w.tell(step.tell.room, step.tell.extra, step.tell.kind, step.tell.dir);
    }
    const frame = w.frame(t, 1);
    const cat = guest(frame, SCRIPT_EXTRA);
    const cup = guest(frame, SCRIPT_EXTRA + 1);
    if (t < start + 1500 && cup.x !== undefined) cupAt = cup.x;
    if (cat.bump) art ??= cat.bump;
    if (cupAt !== undefined && cup.x === cupAt + TUNING.knockDots) knocked = true;
  }
  expect(cupAt).toBeDefined();
  expect(BUMP_ARTS).toContain(art);
  expect(knocked).toBe(true);
});
