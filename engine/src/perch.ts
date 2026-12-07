// 글자 캣타워: 쉬는 방 고양이가 터미널의 글자 줄 윗변을 발판 삼아 건너뛰어 올라가 눌러앉는다. 여기서는 글자 줄 사각형에서
// 설 수 있는 자리와 건너뛰는 길, 한 순간의 모습만 낸다. 누가 언제 오르고 내려오는지는 World가 정한다
// (specs/2026-12-07-text-cat-tower.md). 엔진은 터미널을 모른다. 글자 줄은 호스트가 방 기준 픽셀 사각형으로 넘기고 내용은 받지 않는다.
import { stepped } from "./neighbors";
import { TUNING } from "./tuning";

/** 글자 줄 하나의 사각형. 방 사각형의 왼쪽 위에서 잰 캔버스 픽셀이다. */
export interface Ledge {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 제자리에서 잰 도트 단위의 글자 줄. x는 제자리 칸의 왼쪽 변에서 줄의 왼쪽 끝까지(왼쪽이 음수), lift는 바닥(제자리에 선 고양이의
 * 발 높이)에서 줄 윗변까지 위로 잰 높이, w·h는 줄의 너비와 높이(윗변에서 아래로)다.
 */
export interface Shelf {
  x: number;
  lift: number;
  w: number;
  h: number;
}

/** 고양이 칸이 있는 자리. x는 제자리에서 잰 가로 도트(왼쪽이 음수), lift는 바닥에서 위로 잰 도트다. */
export interface Perch {
  x: number;
  lift: number;
}

/** 방의 벽. lo·hi는 제자리에서 잰 고양이 칸의 왼쪽·오른쪽 끝 자리, top은 칸의 윗변이 방 위쪽 끝에 닿는 높이다. 모두 도트다. */
export interface Walls {
  lo: number;
  hi: number;
  top: number;
}

/** 바닥의 제자리. */
export const FLOOR: Perch = { x: 0, lift: 0 };

/**
 * 방 기준 픽셀의 글자 줄들을 제자리 기준 도트로 바꾼다. dx는 방의 왼쪽 변에서 제자리 칸의 왼쪽 변까지, feet는 방의 위쪽 변에서
 * 제자리에 선 고양이의 발 높이까지의 픽셀이고 scale은 도트 하나의 픽셀 수다.
 */
export function shelvesOf(ledges: Ledge[], dx: number, feet: number, scale: number): Shelf[] {
  return ledges.map((ledge) => ({
    x: Math.round((ledge.x - dx) / scale),
    lift: Math.round((feet - ledge.y) / scale),
    w: Math.floor(ledge.w / scale),
    h: Math.max(1, Math.round(ledge.h / scale)),
  }));
}

/** 칸이 x에 있을 때 발이 닿는 가로 범위 [왼쪽, 오른쪽). 칸 가운데의 TUNING.perchFootDots다. */
function feetOf(x: number, cell: number): [number, number] {
  const from = x + Math.floor((cell - TUNING.perchFootDots) / 2);
  return [from, from + TUNING.perchFootDots];
}

/** 자리 at의 발밑 전체를 윗변으로 받치는 글자 줄. 없으면 undefined다. */
export function under(at: Perch, shelves: Shelf[], cell: number): Shelf | undefined {
  const [from, to] = feetOf(at.x, cell);
  return shelves.find((shelf) => shelf.lift === at.lift && shelf.x <= from && to <= shelf.x + shelf.w);
}

// [의도] 자리 at에 앉은 고양이의 몸 상자(칸 가운데 TUNING.perchBodyDots, 발 위)가 글자 줄들과 겹치는 넓이를 몸 상자 넓이로 나눈다.
//        이 값으로 자리를 막지는 않고, 길을 고를 때 덜 가리는 자리를 먼저 고르는 데에만 쓴다(route)
// [이유] 사용자가 본 플러그인은 "글자는 피해서" 눈을 그렸다. 줄 윗변에 서면 몸은 그 윗줄들 자리에 온다. 처음에는 30%를 넘게
//        가리는 자리에 서지 못하게 했는데, 실제 화면(실험 11의 표본)은 줄이 한 줄 건너 하나씩 이어져 설 자리가 거의 남지 않았다.
//        그래서 막지 않고 순서만 정한다 (specs/2026-12-07-text-cat-tower.md D4). 발밑의 줄은 발 높이 아래라 겹치지 않는다
/** 자리 at의 고양이 몸이 가리는 글자의 비율(0–1). */
export function cover(at: Perch, shelves: Shelf[], cell: number): number {
  const [wide, tall] = TUNING.perchBodyDots;
  const left = at.x + Math.floor((cell - wide) / 2);
  let hidden = 0;
  for (const shelf of shelves) {
    const across = Math.min(left + wide, shelf.x + shelf.w) - Math.max(left, shelf.x);
    const up = Math.min(at.lift + tall, shelf.lift) - Math.max(at.lift, shelf.lift - shelf.h);
    if (across > 0 && up > 0) hidden += across * up;
  }
  return hidden / (wide * tall);
}

// [의도] 설 수 있는 자리는 셋을 다 채워야 한다: 칸이 방 안이고, 바닥에서 TUNING.perchMinLiftDots 이상 높고, 발밑 전체를 받치는
//        글자 줄 윗변이 그 높이에 있다. 몸이 윗줄 글자를 가리는지는 보지 않는다(cover의 주석)
// [이유] specs/2026-12-07-text-cat-tower.md D4. 바닥과 높이가 거의 같은 줄(입력줄 아래의 상태 줄 등)은 올라간 티가 나지 않아 뺀다.
//        올라앉은 뒤에도 표본마다 같은 조건을 보아, 화면이 밀리거나(스크롤) 방이 좁아져 조건이 깨지면 내려온다
/** 자리 at이 글자 줄 shelves 위에 설 수 있는 자리인지. */
export function stands(at: Perch, shelves: Shelf[], walls: Walls, cell: number): boolean {
  if (at.x < walls.lo || at.x > walls.hi || at.lift > walls.top || at.lift < TUNING.perchMinLiftDots) return false;
  return under(at, shelves, cell) !== undefined;
}

/** from에서 to로 한 번에 건너뛸 수 있는지. 가로·오르기·내리기의 거리가 TUNING.perchReachDots 안이어야 한다. */
export function reaches(from: Perch, to: Perch): boolean {
  const { across, up, down } = TUNING.perchReachDots;
  const rise = to.lift - from.lift;
  return Math.abs(to.x - from.x) <= across && rise <= up && -rise <= down;
}

/** from에서 한 번에 건너뛰어 설 수 있는 자리들과, 그 자리를 받치는 줄, 거기서 몸이 가리는 글자의 비율. skip의 줄은 뺀다. */
function landings(from: Perch, shelves: Shelf[], walls: Walls, cell: number, skip: Set<Shelf>): { to: Perch; shelf: Shelf; hidden: number }[] {
  const { across } = TUNING.perchReachDots;
  const inset = Math.floor((cell - TUNING.perchFootDots) / 2);
  const found: { to: Perch; shelf: Shelf; hidden: number }[] = [];
  for (const shelf of shelves) {
    if (skip.has(shelf)) continue;
    // 발밑 전체가 이 줄 위에 오는 칸 자리의 범위를 방 안으로 자른 것
    const lo = Math.max(walls.lo, shelf.x - inset);
    const hi = Math.min(walls.hi, shelf.x + shelf.w - inset - TUNING.perchFootDots);
    if (lo > hi) continue;
    const within = (x: number) => Math.max(lo, Math.min(hi, Math.round(x)));
    // 가장 가까운 자리와 닿는 범위의 양 끝·가운데를 견준다. 줄 위의 모든 자리를 보지 않아도 덜 가리는 자리를 고르기에 넉넉하다
    const xs = new Set([0, -1, 1, -0.5, 0.5].map((part) => within(from.x + part * across)));
    for (const x of xs) {
      const to = { x, lift: shelf.lift };
      if (!reaches(from, to) || !stands(to, shelves, walls, cell)) continue;
      found.push({ to, shelf, hidden: cover(to, shelves, cell) });
    }
  }
  return found;
}

// [의도] 길은 TUNING.perchHops 안에서 굴린 횟수만큼 건너뛴다. 뛸 때마다 지금 자리에서 닿는 자리 가운데 지금보다 높은 자리들을
//        먼저 보고(없으면 닿는 자리 모두), 그 가운데 글자를 가장 덜 가리는 자리들에서 하나를 굴려 고른다. 이번 길에서 이미 밟은
//        줄과 지금 선 줄로는 가지 않는다. 닿는 자리가 없으면 거기서 멈춘다
// [이유] 사용자가 "글자를 캣 타워 마냥 밟으면서 여기저기 이동"을 바랐고 "올라가서 눌러앉기"를 골랐다
//        (specs/2026-12-07-text-cat-tower.md D2·D4·D5). 같은 줄 위에서 옆으로만 옮기는 것은 건너뛰기로 보이지 않는다. 높은 자리를
//        먼저 보지 않으면 덜 가리는 자리만 좇아, 실제 화면에서는 한 번 올랐다가 곧바로 입력줄 위의 낮은 줄로 내려앉았다
/**
 * from(바닥의 제자리나 올라앉은 자리)에서 글자 줄을 건너뛰어 갈 자리들을 차례로 낸다. 갈 데가 없으면 빈 목록이다.
 * roll은 0 이상 1 미만의 수를 돌려준다.
 */
export function route(from: Perch, shelves: Shelf[], walls: Walls, cell: number, roll: () => number): Perch[] {
  const [fewest, most] = TUNING.perchHops;
  const hops = fewest + Math.floor(roll() * (most - fewest + 1));
  const stops: Perch[] = [];
  const stood = under(from, shelves, cell);
  const used = new Set<Shelf>(stood ? [stood] : []);
  let at = from;
  for (let hop = 0; hop < hops; hop++) {
    const options = landings(at, shelves, walls, cell, used);
    if (options.length === 0) break;
    const higher = options.filter((option) => option.to.lift > at.lift);
    const pool = higher.length > 0 ? higher : options;
    const least = Math.min(...pool.map((option) => option.hidden));
    const best = pool.filter((option) => option.hidden === least);
    const pick = best[Math.floor(roll() * best.length)];
    stops.push(pick.to);
    used.add(pick.shelf);
    at = pick.to;
  }
  return stops;
}

/** 한 번의 건너뛰기. ms는 공중에 있는 시간이다. */
export interface Hop {
  from: Perch;
  to: Perch;
  ms: number;
}

/** 글자 줄을 건너뛰어 오르는 길 하나. */
export interface Climb {
  /** 첫 웅크림을 시작한 시각(ms) */
  since: number;
  hops: Hop[];
  /** 뛰는 동안 넘지 않을 높이(방의 위쪽 끝, 도트) */
  cap: number;
}

/** from에서 to까지 건너뛰는 시간(ms). 빠르기는 TUNING.leapDotsPerSec이고 TUNING.leapMs 안으로 자른다. */
export function leapMs(from: Perch, to: Perch): number {
  const [shortest, longest] = TUNING.leapMs;
  const far = Math.hypot(to.x - from.x, to.lift - from.lift);
  return Math.max(shortest, Math.min(longest, (far / TUNING.leapDotsPerSec) * 1000));
}

/** from에서 stops를 차례로 건너뛰는 길. 시각 t에 첫 웅크림을 시작한다. */
export function climbOf(from: Perch, stops: Perch[], t: number, cap: number): Climb {
  const hops = stops.map((to, index) => {
    const start = index === 0 ? from : stops[index - 1];
    return { from: start, to, ms: leapMs(start, to) };
  });
  return { since: t, hops, cap };
}

// [의도] 건너뛰는 자리는 가로로는 고르게 가고, 높이는 두 자리를 잇는 직선 위로 포물선만큼 솟는다. 솟는 높이는 오를 때 오르는
//        높이의 반(적어도 TUNING.leapArcDots), 내릴 때 TUNING.leapArcDots다
// [이유] 오를 때 반만큼 솟아야 줄보다 조금 높이 떴다가 위에서 내려앉는다(직선으로 가면 줄을 밑에서 뚫고 올라온다). 방 위쪽 끝은
//        넘지 않게 자른다. 수치는 시작값이다 (specs/2026-12-07-text-cat-tower.md D5)
/** from에서 to로 건너뛰는 동안의 자리. u는 뛴 시간의 비율(0–1), cap은 넘지 않을 높이다. */
export function leapAt(from: Perch, to: Perch, u: number, cap = Infinity): Perch {
  const part = Math.max(0, Math.min(1, u));
  const rise = to.lift - from.lift;
  const arc = Math.max(TUNING.leapArcDots, rise / 2);
  const lift = from.lift + rise * part + 4 * arc * part * (1 - part);
  return { x: Math.round(from.x + (to.x - from.x) * part), lift: Math.max(0, Math.round(Math.min(Math.max(cap, from.lift, to.lift), lift))) };
}

/** 한 번 건너뛰기 전에 웅크리는 시간(ms). */
const crouchMs = (frameMs: Record<string, number>) => TUNING.leapCrouchFrames.length * frameMs.pounce;
/** 마지막 줄에 내려앉는 시간(ms). */
const landMs = (frameMs: Record<string, number>) => TUNING.landFrames.length * frameMs.land_squash;

/** 길 하나를 다 오르는 데 걸리는 시간(ms). 건너뛸 때마다 웅크렸다 뛰고, 마지막 줄에서만 내려앉는 그림을 한다. */
export function climbMs(climb: Climb, frameMs: Record<string, number>): number {
  return climb.hops.reduce((sum, hop) => sum + crouchMs(frameMs) + hop.ms, 0) + landMs(frameMs);
}

/** 오르는 고양이의 한 순간. */
export interface ClimbPose {
  name: string;
  frame: number;
  x: number;
  lift: number;
  flip: boolean;
  /** 지금 건너뛰는(또는 뛰려고 웅크린) 줄의 번호. 0부터다 */
  hop: number;
}

// [의도] 건너뛰기 한 번은 웅크림(pounce의 TUNING.leapCrouchFrames) → 뜀(pounce 2번)이고, 마지막 줄에 닿으면 착지 그림
//        (land_squash의 TUNING.landFrames)을 한 번 한다. 뛰는 동안의 자리와 그림은 초당 TUNING.neighborRunFps번만 바꾼다
// [이유] 새 그림 없이 있는 그림(덮치기·착지)으로 만든다(specs/2026-12-07-text-cat-tower.md D5). 초당 30번으로 그리면 한 차례의
//        다시 그리기가 어슬렁보다 늘어, 이웃 달려가기처럼 묶는다(specs/2026-12-06-neighbor-cats.md D6, neighbors.ts의 stepped).
//        pounce는 머리가 왼쪽이라 오른쪽으로 뛸 때 뒤집는다
/** 시각 t에 길 climb을 오르는 고양이의 모습. 다 오른 뒤(t ≥ since + climbMs)에는 마지막 자리의 착지 끝 그림이다. */
export function climbPose(climb: Climb, t: number, frameMs: Record<string, number>): ClimbPose {
  const crouch = crouchMs(frameMs);
  let at = climb.since;
  for (const [index, hop] of climb.hops.entries()) {
    const flip = hop.to.x > hop.from.x;
    if (t < at + crouch) {
      const step = Math.max(0, Math.floor((t - at) / frameMs.pounce));
      return { name: "pounce", frame: TUNING.leapCrouchFrames[step], ...hop.from, flip, hop: index };
    }
    at += crouch;
    if (t < at + hop.ms) return { name: "pounce", frame: 2, ...leapAt(hop.from, hop.to, (stepped(at, t) - at) / hop.ms, climb.cap), flip, hop: index };
    at += hop.ms;
  }
  const last = climb.hops[climb.hops.length - 1];
  const step = Math.min(TUNING.landFrames.length - 1, Math.max(0, Math.floor((t - at) / frameMs.land_squash)));
  return { name: "land_squash", frame: TUNING.landFrames[step], ...last.to, flip: false, hop: climb.hops.length - 1 };
}

/** 시각 t에 아직 닿지 않은 자리들. 오르는 동안 그 가운데 하나라도 설 수 없게 되면 World가 그만두게 한다. */
export function ahead(climb: Climb, t: number, frameMs: Record<string, number>): Perch[] {
  const { hop } = climbPose(climb, t, frameMs);
  return climb.hops.slice(hop).map(({ to }) => to);
}

// [의도] 글자 줄 위에 있던 고양이는 있던 자리에서 바닥으로 한 번 뛰어내린다. 건너뛰기 한 번과 같은 규칙이다: 가로로는 제자리 쪽으로
//        TUNING.perchReachDots.across까지만 가고, 빠르기와 걸리는 시간은 leapMs다. 제자리가 그보다 멀면 내려선 자리에서 여느 떠나
//        있던 고양이처럼 달려 돌아온다(World의 settle)
// [이유] 처음에는 제자리까지 "우다다의 빠르기로 길어야 0.5초"에 한 번에 뛰었다(순간이동 없애기 스펙 D1의 0.5초 상한을 높이에도
//        지킨 것). 그 상한 때문에 먼 거리를 더 빨리 달리던 것을 사용자가 "급가속"이라 해 없앴으므로
//        (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2), 먼 제자리까지 0.5초에 뛰면 같은 급가속이 남는다. 뛰는 것은
//        건너뛰기의 가로 거리까지만 하고 나머지는 늘 같은 빠르기로 달린다 (specs/2026-12-07-text-cat-tower.md D6)
/**
 * from에서 뛰어내려 닿는 바닥의 가로 자리(제자리에서 잰 도트). 제자리 쪽으로 TUNING.perchReachDots.across까지 가고, 제자리가 그
 * 안이면 제자리(0)다. lo·hi는 제자리에서 잰 방의 왼쪽·오른쪽 벽이고 닿는 자리는 그 안으로 자른다.
 */
export function landingOf(from: Perch, lo: number, hi: number): number {
  const toward = from.x - Math.sign(from.x) * Math.min(Math.abs(from.x), TUNING.perchReachDots.across);
  // + 0은 -0을 0으로 바꾼다
  return Math.max(lo, Math.min(hi, toward)) + 0;
}

/** from에서 바닥의 가로 자리 to로 뛰어내리는 시간(ms). 건너뛰기 한 번과 같다(leapMs). */
export function descentMs(from: Perch, to: number): number {
  return leapMs(from, { x: to, lift: 0 });
}
