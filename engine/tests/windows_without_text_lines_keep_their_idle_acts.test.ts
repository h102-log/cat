// 스펙: specs/2026-12-07-text-cat-tower.md
// A8 글자 줄이 없는 창(플러그인이 없음, 전체 화면 레이아웃이 아님, 빈 화면)의 유휴 동작은 전과 같다. 유휴 동작의 난수를 더 굴리지
//    않아 같은 시드의 그림이 그대로다. 글자 줄은 있지만 설 자리가 없는 창에서도 유휴 동작은 이어진다
// D2 올라가기는 그 차례에 고른 고양이의 방에 글자 줄이 있을 때만 굴린다
import { expect, it } from "vitest";
import type { Ledge } from "../src/perch";
import type { Frame, World } from "../src/world";
import { rooms, session, world } from "./fixtures";
import { fixed, host, seeded, STAIRS } from "./tower";

const FOUR = ["r1", "r2", "r3", "r4"];
const MINUTES = 10;

/** 쉬는 세션 넷을 둔 2×2 창. ledges를 주면 세션마다 그 글자 줄을 둔다. */
function resting(seed: number, ledges?: Ledge[]): World {
  const w = world(() => 0, seeded(seed));
  w.setRooms(rooms(...FOUR), 0);
  FOUR.forEach((room, i) => {
    w.apply(session(`s${i}`, room, "idle"));
    if (ledges) w.setLedges(`s${i}`, fixed(ledges));
  });
  return w;
}

interface Run {
  /** 그림이 바뀐 표본마다의 시각과 그릴 목록 */
  drawn: string[];
  /** 유휴 동작을 시작한 횟수 */
  acts: number;
  climbs: number;
}

/** 10분 동안 호스트처럼 표본을 뜬다. clearAt을 주면 그 시각이 지난 첫 표본 뒤에 모든 세션의 글자 줄을 지운다. */
function run(w: World, clearAt = Infinity): Run {
  const drawn: string[] = [];
  let acts = 0;
  let climbs = 0;
  let acting = false;
  let climbing = false;
  host(w, 0, MINUTES * 60_000, 1, (frame: Frame, t) => {
    if (frame.changed) drawn.push(`${t} ${JSON.stringify(frame.sprites)}`);
    if (t >= clearAt) {
      FOUR.forEach((_, i) => w.setLedges(`s${i}`, null));
      clearAt = Infinity;
    }
    const act = frame.rooms.some((room) => room.act !== undefined);
    if (act && !acting) acts++;
    acting = act;
    const climb = frame.rooms.some((room) => room.climb);
    if (climb && !climbing) climbs++;
    climbing = climb;
  });
  return { drawn, acts, climbs };
}

for (const seed of [1, 2, 3]) {
  it(`A8·D2: 글자 줄을 주지 않은 창과 빈 글자 줄을 준 창의 10분은 그림이 같다 (시드 ${seed})`, () => {
    const plain = run(resting(seed));
    const empty = run(resting(seed, []));
    expect(plain.acts).toBeGreaterThan(3);
    expect(empty.climbs).toBe(0);
    expect(empty.drawn).toEqual(plain.drawn);
  });
}

it("A8: 글자 줄을 줬다가 지운 창은 그 뒤로 글자 줄이 없던 창과 같은 난수 차례를 쓴다", () => {
  // 첫 유휴 동작 차례(쉬기 시작하고 45초 뒤)보다 앞선 30초에 지운다
  const plain = run(resting(5));
  const cleared = run(resting(5, STAIRS), 30_000);
  expect(cleared.climbs).toBe(0);
  expect(cleared.drawn).toEqual(plain.drawn);
});

it("A8: 글자 줄은 있지만 설 자리가 없으면(바닥에 붙은 줄, 발보다 좁은 줄) 오르지 않고 유휴 동작을 잇는다", () => {
  // 입력줄처럼 바닥에서 24도트보다 낮은 줄과, 발 너비(24도트)보다 좁은 줄
  const low: Ledge[] = [
    { x: 0, y: 225, w: 400, h: 12 },
    { x: 190, y: 150, w: 20, h: 16 },
  ];
  const { acts, climbs } = run(resting(1, low));
  expect(climbs).toBe(0);
  expect(acts).toBeGreaterThan(3);
});

it("대조: 설 수 있는 글자 줄이 있는 창에서는 10분 안에 올라간다", () => {
  expect(run(resting(1, STAIRS)).climbs).toBeGreaterThan(0);
});
