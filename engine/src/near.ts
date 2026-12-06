// 커서 근접(05의 5.2.1)과 마우스 올려 두기 ♥(5.2.2), 커서 따라오기의 각본. 쉬는 방 고양이 한 마리가 자기 방의 커서에
// 언제 무엇을 하는지를 시각의 함수로 정한다. 캔버스·타이머는 모르고, World가 틱마다 부른다.
import { TUNING } from "./tuning";

/** 도트 단위의 자리. 커서는 제자리 칸의 왼쪽 위에서 잰다. */
export interface Dot {
  x: number;
  y: number;
}

/** 고양이 한 마리가 커서에 대해 아는 것. */
export interface Pointer {
  /** 이 고양이의 방에 든 커서. 방 밖이면 null이다 (`rooms` 메시지의 `cursor`) */
  cursor: Dot | null;
  /** cursor 값이 마지막으로 바뀐 시각. 나타난 때를 포함한다 */
  movedAt: number;
  /** cursor가 마지막으로 사라진 시각 */
  goneAt: number;
  /** cursor가 마지막으로 움직인 빠르기(칸/초). 나타난 커서는 0이다 */
  speed: number;
  /** 제자리 칸에서 방의 왼쪽·오른쪽 벽까지 남은 도트 수 */
  left: number;
  right: number;
  /** 고양이 칸 한 변의 도트 수 */
  cell: number;
}

// 알아챔(notice) → 바라봄(gaze) → 따라 걷기(walk) → 앞발(paw) → 지켜봄(watch) → 덮치기(pounce). 커서가 3칸 넘게 멀어지면
// 멈춰 앉기(sit), 칸 위에 가만둔 커서에는 ♥(heart). 기분이 무시면 무시(snub), 오래 놀면 드러누움(flop)
export type NearPhase = "notice" | "gaze" | "walk" | "paw" | "watch" | "pounce" | "sit" | "snub" | "flop" | "heart";

/** 반응을 시작할 때 굴린 기분: 따라오기, 바라보기만, 무시 */
export type Mood = "follow" | "look" | "snub";

/** 커서에 반응하는 고양이 한 마리의 지금 단계. */
export interface Near {
  phase: NearPhase;
  /** 이 단계가 시작된 시각. 같은 쪽으로 이어 걸을 때는 처음 걷기 시작한 시각이다 */
  since: number;
  /** 걷기(덮치기)를 시작한 자리. 걷지 않는 단계에서는 지금 자리다. 제자리에서 잰 가로 도트이고 왼쪽이 음수다 */
  from: number;
  /** 걸어갈(뛰어들) 자리. 걷지 않는 단계에서는 from과 같다 */
  to: number;
  /** 걷기를 마치면 할 일. paw는 앞발이 닿는 자리에 닿았으니 앞발·지켜봄·앉기 가운데 고르고, sit은 앉고, end는 반응을 끝낸다 */
  then: "paw" | "sit" | "end";
  /** 걷는 동안 마지막으로 커서를 겨눈 시각. 이보다 늦게 움직인 커서에만 다시 겨눈다 */
  aimedAt: number;
  /** 앞발을 뻗는(덮치는, 무시할 때는 등지는) 쪽. -1이 왼쪽이다 */
  face: -1 | 1;
  /** 이번 반응에서 앞발을 휘두른 횟수 */
  swats: number;
  /** 마지막으로 휘두르기 시작한 시각과, 휘두르기를 마쳤을 때의 커서 */
  swatAt: number;
  swatCursor: Dot | null;
  /** 이번 반응에서 ♥를 띄웠는지 */
  hearted: boolean;
  /** 이번 반응의 기분 */
  mood: Mood;
  /** 반응이 끝날 때 제자리에서 TUNING.squatMinDots 넘게 떨어져 있으면 그 자리에 눌러앉을지. 반응을 시작할 때 굴린다 */
  stay: boolean;
  /** 이번 반응에서 덮친 횟수와, 마지막으로 덮친 커서의 movedAt */
  pounces: number;
  pouncedAt: number;
  /** 덮치기에서 뛰어들기 시작하는 시각과 내려앉는 시각 */
  leapAt: number;
  landAt: number;
  /** 이번 반응에서 앞 단계들까지 걷기·앞발·덮치기로 논 시간(ms) */
  played: number;
}

/** 시각 t에 제자리에서 x도트 떨어진 데서 커서를 알아채기 시작한다. mood와 stay는 World가 굴린다. */
export function notice(t: number, x: number, mood: Mood, stay: boolean): Near {
  return {
    phase: "notice", since: t, from: x, to: x, then: "end", aimedAt: t, face: -1, swats: 0, swatAt: -Infinity, swatCursor: null, hearted: false,
    mood, stay, pounces: 0, pouncedAt: -Infinity, leapAt: t, landAt: t, played: 0,
  };
}

// [의도] 걷는 자리는 걸음마다 건너뛰지 않고 시각을 따라 1도트씩 옮긴다. 빠르기(걸음 하나의 도트 수와 시간)와 도착 시각은 그대로다.
//        덮치기는 뛰어드는 동안(pounce 2번 프레임)에만 같은 식으로 옮긴다
// [이유] 한 걸음(4도트)을 한 번에 옮기면 "뚝뚝 끊어진다"고 사용자가 했다
//        (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2). 호스트는 걷는 동안 화면이 갱신될 때마다 표본을 뜬다.
//        내림이라 도트가 넘어가는 때가 걸음 그림이 바뀌는 때(걸음마다)와 겹쳐 다시 그리는 횟수가 늘지 않는다
/** 시각 t의 가로 자리(제자리에서 잰 도트). 걷는 동안에는 TUNING.nearStepMs마다 TUNING.nearStepDots의 빠르기로 간다. */
export function here(near: Near, t: number): number {
  const span = near.to - near.from;
  if (near.phase === "walk") {
    const walked = Math.floor((Math.max(0, t - near.since) / TUNING.nearStepMs) * TUNING.nearStepDots);
    return near.from + Math.sign(span) * Math.min(Math.abs(span), walked);
  }
  if (near.phase === "pounce") {
    const flight = Math.min(1, Math.max(0, t - near.leapAt) / (near.landAt - near.leapAt));
    return near.from + Math.sign(span) * Math.floor(flight * Math.abs(span));
  }
  return near.to;
}

/** 걷기·앞발·덮치기로 노는 중인지. 제자리로 걸어 돌아가는 것은 놀이가 아니다 (specs/2026-12-06-cursor-follow.md D2) */
export function playing(near: Near): boolean {
  return (near.phase === "walk" && near.then !== "end") || near.phase === "paw" || near.phase === "pounce";
}

function arrival(near: Near): number {
  return near.since + Math.ceil(Math.abs(near.to - near.from) / TUNING.nearStepDots) * TUNING.nearStepMs;
}

function swatMs(frameMs: Record<string, number>): number {
  return TUNING.nearSwatFrames.length * frameMs.paw_swat;
}

// [의도] 커서와 지금 그려진 고양이 칸 사이의 거리는 가로·세로 가운데 큰 쪽(도트)이다. 칸 안이면 0이다
// [이유] 반응 구역이 방 전체가 되고, 행동을 이 거리(칸 단위)로 나눈다 (specs/2026-12-06-cursor-follow.md D1)
function gap(cursor: Dot, x: number, cell: number): number {
  const dx = cursor.x < x ? x - cursor.x : cursor.x >= x + cell ? cursor.x - (x + cell) + 1 : 0;
  const dy = cursor.y < 0 ? -cursor.y : cursor.y >= cell ? cursor.y - cell + 1 : 0;
  return Math.max(dx, dy);
}

// [의도] ♥를 띄우는 "칸 위"는 지금 그려진 칸에서 양쪽으로 TUNING.nearReachDots씩 안쪽이다
// [이유] ♥는 지금 그려진 칸을 기준으로 뜬다(specs/2026-12-06-cursor-follow.md A5). 다가간 고양이는 쳐든 앞발 끝(칸 앞쪽 변에서
//        nearReachDots 안쪽)이 커서에 닿게 서므로, 그 자리의 커서를 칸 위로 치면 앞발 대신 ♥가 된다
/** 커서가 x도트에 그려진 고양이 칸 위인지. */
function onCat(cursor: Dot, x: number, cell: number): boolean {
  const reach = TUNING.nearReachDots;
  return cursor.x > x + reach && cursor.x < x + cell - reach && cursor.y >= 0 && cursor.y < cell;
}

// [의도] 고양이가 덮쳐서 칸 밑에 들어온 커서는 올려 두기가 아니라서 ♥를 띄우지 않는다
// [이유] ♥는 사용자가 커서를 고양이 칸 위에 올려 두었을 때의 연출이다 (specs/2026-12-06-cursor-proximity.md D4).
//        덮치기는 커서 쪽으로 뛰어들어 커서가 칸 위에 오게 되는데, 그 커서는 사용자가 옮긴 것이 아니다
/** 칸 위에 가만둔 커서에 ♥를 띄울 수 있는지. */
function mayHeart(near: Near, p: Pointer): boolean {
  return !near.hearted && near.pouncedAt !== p.movedAt;
}

// [의도] 커서의 빠르기는 마지막으로 움직인 뒤 TUNING.nearSpeedMs[1] 안에만 쓴다. 그보다 오래 가만있은 커서는 빠르지 않다
// [이유] 초당 6칸보다 빠른 커서에는 걷지 않고 고개만 돌리고, 멈춘 커서의 빠르기는 0이다 (specs/2026-12-06-cursor-follow.md D1).
//        빠르기는 커서 값이 바뀔 때만 다시 재므로, 그대로 쓰면 빠르게 와서 멈춘 커서에 마지막 빠르기가 남아 걷기·앞발·덮치기가
//        영영 나오지 않았다
/** 시각 t에 커서가 초당 TUNING.nearFastCellsPerSec칸보다 빠르게 움직이는 중인지. */
function rushing(p: Pointer, t: number): boolean {
  return p.speed > TUNING.nearFastCellsPerSec && t - p.movedAt < TUNING.nearSpeedMs[1];
}

/** 따라 걸을 커서인지: 기분이 따라오기이고, 빠르게 움직이는 중이 아니며, 3칸 안이다. */
function follows(near: Near, p: Pointer, x: number, t: number): boolean {
  return (
    near.mood === "follow" &&
    p.cursor !== null &&
    !rushing(p, t) &&
    gap(p.cursor, x, p.cell) <= TUNING.nearFollowCells * p.cell
  );
}

/** 커서가 x도트에 그려진 칸 가운데보다 왼쪽이면 -1이다. */
function sideOf(cursor: Dot, x: number, cell: number): -1 | 1 {
  return cursor.x < x + cell / 2 ? -1 : 1;
}

function walk(near: Near, from: number, to: number, then: Near["then"], t: number): Near {
  return { ...near, phase: "walk", since: t, from, to, then, aimedAt: t };
}

// [의도] 걷는 동안 다시 겨눈 자리가 같은 쪽이면 걸음을 새로 떼지 않고 가던 걸음을 잇는다
// [이유] 1–3칸의 커서는 움직이는 동안 따라 걷고 움직일 때마다 다시 겨눈다(specs/2026-12-06-cursor-follow.md D1). 겨눌 때마다
//        걸음을 새로 떼면 walk_amble이 0번 프레임에 머물러 미끄러지듯 보인다. 이미 도착한 걸음은 그 자리에서 새로 뗀다
function toward(near: Near, x: number, to: number, then: Near["then"], t: number): Near {
  const same = near.phase === "walk" && t < arrival(near) && to !== x && Math.sign(to - x) === Math.sign(near.to - near.from);
  return same ? { ...near, to, then, aimedAt: t } : walk(near, x, to, then, t);
}

function still(near: Near, phase: NearPhase, x: number, t: number): Near {
  return { ...near, phase, since: t, from: x, to: x };
}

/** 제자리로 걸어 돌아가 반응을 끝낸다. 이미 제자리이거나, 눌러앉기로 했고 제자리에서 떨어져 있으면 곧바로 끝낸다. */
function leave(near: Near, x: number, t: number): Near | null {
  // [의도] 놀고 난 고양이가 제자리에서 TUNING.squatMinDots 넘게 떨어져 있으면 반은 그 자리에 눌러앉는다
  // [이유] 사용자가 "잠깐 눌러앉았다 돌아감"을 골랐다 (specs/2026-12-06-cursor-follow.md D3). 다음 유휴 동작 차례에 World가
  //        걸어서 제자리로 돌려보낸다
  if (x === 0 || (near.stay && Math.abs(x) > TUNING.squatMinDots)) return null;
  return walk(near, x, 0, "end", t);
}

/** 앞발이 닿는 자리(또는 벽)에 섰다: 한 칸 안의 커서에는 앞발(휘두를 만큼 휘둘렀으면 지켜봄)을, 그보다 먼 커서에는 그쪽을 보고 앉는다. */
function reached(near: Near, p: Pointer, x: number, t: number): Near {
  if (p.cursor && gap(p.cursor, x, p.cell) <= p.cell) return still(near, near.swats < TUNING.nearSwats ? "paw" : "watch", x, t);
  return still(near, "sit", x, t);
}

// [의도] 앞발 끝이 커서에 닿는 자리로 걸어간다. 커서가 몸 위쪽에 있으면 제자리에서 쳐든다. 벽에 막히면 벽까지 간다
// [이유] paw_swat은 머리가 왼쪽인 선 자세이고, 쳐든 앞발 끝은 앞쪽 칸 변에서 TUNING.nearReachDots 안쪽에 온다
//        (sprites/actions/gen_actions.py의 SWAT_HIGH). 다가가는 거리는 커서 근접 스펙 D10의 24도트가 아니라 벽까지다
//        (specs/2026-12-06-cursor-follow.md D1)
function aim(near: Near, p: Pointer, x: number, t: number): Near {
  const cursor = p.cursor!;
  const reach = TUNING.nearReachDots;
  const face = sideOf(cursor, x, p.cell);
  const over = cursor.x >= x + reach && cursor.x <= x + p.cell - reach;
  const want = face < 0 ? cursor.x - reach : cursor.x - (p.cell - reach);
  const to = over ? x : Math.max(-p.left, Math.min(p.right, want));
  if (Math.abs(to - x) >= TUNING.nearStepDots) return { ...toward(near, x, to, "paw", t), face };
  return reached({ ...near, face }, p, x, t);
}

// [의도] 따라 걷다 커서가 3칸 넘게 멀어지면 가던 쪽으로 많아야 TUNING.nearStopDots 더 가서 멈춰 앉는다
// [이유] 사용자가 "따라오다가 일정거리가 되면 안 따라오기도"를 바랐다 (specs/2026-12-06-cursor-follow.md D1)
function stop(near: Near, x: number, t: number): Near {
  const to = near.to < x ? Math.max(near.to, x - TUNING.nearStopDots) : Math.min(near.to, x + TUNING.nearStopDots);
  return Math.abs(to - x) >= TUNING.nearStepDots ? toward(near, x, to, "sit", t) : still(near, "sit", x, t);
}

// [의도] 덮치기는 웅크림 → 엉덩이 씰룩 → 뛰어듦(TUNING.pounceFrames)이고, 뛰어드는 동안 커서 쪽으로 TUNING.pounceLeapDots 옮긴다
// [이유] 한 칸 안에 0.8초 가만둔 커서에는 웅크렸다 덮친다 (specs/2026-12-06-cursor-follow.md D1·D6)
function pounce(near: Near, p: Pointer, x: number, t: number, frameMs: Record<string, number>): Near {
  const face = sideOf(p.cursor!, x, p.cell);
  const to = Math.max(-p.left, Math.min(p.right, x + face * TUNING.pounceLeapDots));
  const frames = TUNING.pounceFrames;
  return {
    ...still(near, "pounce", x, t), to, face, pounces: near.pounces + 1, pouncedAt: p.movedAt,
    leapAt: t + frames.indexOf(2) * frameMs.pounce, landAt: t + frames.length * frameMs.pounce,
  };
}

function moved(a: Dot, b: Dot | null): number {
  return b ? Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) : Infinity;
}

/** 한 번의 전이. 바뀌지 않으면 같은 객체를, 반응이 끝나면 null을 낸다. */
function once(near: Near, p: Pointer, t: number, frameMs: Record<string, number>): Near | null {
  // [의도] 한 반응에서 걷기·앞발·덮치기를 합쳐 TUNING.playMaxMs 넘게 놀면 그 자리에 드러눕는다
  // [이유] 지친 고양이는 드러눕고 60초 동안 커서에 반응하지 않는다 (specs/2026-12-06-cursor-follow.md D2)
  if (playing(near)) {
    const tired = near.since + TUNING.playMaxMs - near.played;
    if (t >= tired) return still(near, "flop", here(near, tired), tired);
  }
  const x = here(near, t);
  const cursor = p.cursor;
  const gone = cursor === null && t >= p.goneAt + TUNING.nearLeaveMs;
  const over = cursor !== null && onCat(cursor, x, p.cell);
  const distance = cursor === null ? Infinity : gap(cursor, x, p.cell);
  const fast = rushing(p, t);
  const bored = t >= p.movedAt + TUNING.nearBoredMs;
  switch (near.phase) {
    case "notice": {
      // 빨리 지나간 커서에는 아무것도 하지 않는다
      if (!cursor) return null;
      const at = near.since + TUNING.nearNoticeMs;
      if (t < at) return near;
      // [의도] 기분이 무시면 커서 반대쪽을 보고 앉는다
      // [이유] 반응을 시작할 때마다 굴린 기분의 한 갈래다 (specs/2026-12-06-cursor-follow.md D2)
      return near.mood === "snub" ? { ...still(near, "snub", x, at), face: sideOf(cursor, x, p.cell) } : still(near, "gaze", x, at);
    }
    case "snub":
      return t >= near.since + TUNING.snubMs ? leave(near, x, near.since + TUNING.snubMs) : near;
    case "flop":
      // 일어나 돌아가는 동안에는 다시 따라가지 않는다
      return t >= near.since + TUNING.flopMs ? leave({ ...near, mood: "look" }, x, near.since + TUNING.flopMs) : near;
    case "gaze":
      if (gone) return leave(near, x, t);
      if (!cursor) return near;
      if (over) {
        const heartAt = p.movedAt + TUNING.heartHoverMs;
        if (mayHeart(near, p) && t >= heartAt) return { ...near, phase: "heart", since: Math.max(near.since, heartAt) };
      } else if (follows(near, p, x, t) && t >= near.since + TUNING.nearApproachMs) {
        return aim(near, p, x, t);
      }
      return bored ? leave(near, x, t) : near;
    case "walk": {
      if (cursor && p.movedAt > near.aimedAt) {
        // 걷는 동안 커서가 움직였다: 칸 위로 왔거나 빠르면 그 자리에서 바라보고, 3칸 안이면 다시 겨누고,
        // 따라 걷다 3칸 밖으로 멀어졌으면 멈춰 앉는다
        if (over || fast) return still(near, "gaze", x, t);
        if (follows(near, p, x, t)) return aim(near, p, x, t);
        if (near.then === "paw") return stop(near, x, t);
        return { ...near, aimedAt: t };
      }
      if (gone && near.then !== "end") return leave(near, x, t);
      const arrive = arrival(near);
      if (t < arrive) return near;
      if (near.then === "paw") return reached(near, p, near.to, arrive);
      if (near.then === "sit") return still(near, "sit", near.to, arrive);
      return null;
    }
    case "paw": {
      const end = near.since + swatMs(frameMs);
      if (t < end) return near;
      return { ...near, phase: "watch", since: end, swats: near.swats + 1, swatAt: near.since, swatCursor: cursor ?? near.swatCursor };
    }
    case "pounce":
      return t >= near.landAt ? still(near, "watch", near.to, near.landAt) : near;
    case "watch":
      if (gone) return leave(near, x, t);
      if (!cursor) return near;
      if (over) return still(near, "gaze", x, t);
      if (p.movedAt > near.since) {
        if (fast) return still(near, "gaze", x, t);
        if (distance > TUNING.nearFollowCells * p.cell) return still(near, "sit", x, t);
        if (distance > p.cell) return aim(near, p, x, t);
      }
      if (near.swats < TUNING.nearSwats && moved(cursor, near.swatCursor) >= TUNING.nearReswipeDots && t >= near.swatAt + TUNING.nearReswipeMs) {
        return aim(near, p, x, t);
      }
      // [의도] 한 칸 안에 TUNING.pounceStillMs 가만둔 커서에는 덮친다. 같은 커서에는 한 번, 한 반응에 많아야 TUNING.nearPounces번이다
      // [이유] specs/2026-12-06-cursor-follow.md D1·A5
      if (distance <= p.cell && near.pounces < TUNING.nearPounces && near.pouncedAt < p.movedAt && t >= p.movedAt + TUNING.pounceStillMs) {
        return pounce(near, p, x, t, frameMs);
      }
      return bored ? leave(near, x, t) : near;
    case "sit":
      if (gone) return leave(near, x, t);
      if (!cursor) return near;
      if (over) return still(near, "gaze", x, t);
      // 앉은 고양이는 커서가 다시 3칸 안에서 움직이면 따라온다
      if (p.movedAt > near.since && follows(near, p, x, t)) return aim(near, p, x, t);
      return bored ? leave(near, x, t) : near;
    case "heart":
      return t >= near.since + TUNING.heartShowMs ? { ...still(near, "gaze", x, near.since + TUNING.heartShowMs), hearted: true } : near;
  }
}

/** 시각 t까지 단계를 넘긴다. 반응이 끝나면 near가 null이고, x는 그때(끝나면 끝난) 고양이의 가로 자리다. */
export function advance(near: Near, p: Pointer, t: number, frameMs: Record<string, number>): { near: Near | null; x: number } {
  let now: Near = near;
  // 한 틱에 넘어갈 수 있는 단계 수는 많아야 몇 개다(도착 → 앞발 등). 상한은 잘못 짠 전이가 틱을 멈추지 않게 둔다
  for (let i = 0; i < 8; i++) {
    let next = once(now, p, t, frameMs);
    if (next === now) break;
    if (!next) return { near: null, x: here(now, t) };
    // 논 시간은 놀던 단계가 끝날 때 더한다. 같은 쪽으로 이어 걷는 것은 같은 단계다
    if (playing(now) && next.since !== now.since) next = { ...next, played: now.played + (next.since - now.since) };
    now = next;
  }
  return { near: now, x: here(now, t) };
}

/**
 * 커서가 그대로이면 그림이나 단계가 t 뒤에 처음 바뀔 수 있는 시각. 멈춘 그림(바라봄, 지켜봄, 앉음)에서는 커서가 바뀌거나
 * 기다리는 시간이 끝날 때까지 미룬다. 커서가 바뀌면 World가 다시 부른다.
 */
export function nearNext(near: Near, p: Pointer, t: number, frameMs: Record<string, number>): number {
  const cursor = p.cursor;
  const leaving = cursor === null ? p.goneAt + TUNING.nearLeaveMs : Infinity;
  const bored = cursor !== null ? p.movedAt + TUNING.nearBoredMs : Infinity;
  const boundary = (ms: number, end: number) => Math.min(end, near.since + (Math.floor((t - near.since) / ms) + 1) * ms);
  const x = here(near, t);
  // 빠르게 움직이던 커서가 그대로이면 빠르지 않게 되는 때. 그때 거리대로 다시 판단한다 (rushing)
  const calm = rushing(p, t) ? p.movedAt + TUNING.nearSpeedMs[1] : Infinity;
  switch (near.phase) {
    case "notice":
      return near.since + TUNING.nearNoticeMs;
    case "snub":
      return near.since + TUNING.snubMs;
    case "flop": {
      // 꼬리를 툭 치기 시작하고 마치는 때와 일어나는 때
      const marks = TUNING.flopFlickAtMs.flatMap((ms) => [ms, ms + frameMs.flop_side]).map((ms) => near.since + ms);
      return Math.min(near.since + TUNING.flopMs, ...marks.filter((mark) => mark > t));
    }
    case "gaze": {
      if (cursor === null) return leaving;
      const over = onCat(cursor, x, p.cell);
      const heart = over && mayHeart(near, p) ? p.movedAt + TUNING.heartHoverMs : Infinity;
      const approach = over ? Infinity : follows(near, p, x, t) ? near.since + TUNING.nearApproachMs : calm;
      return Math.min(heart, approach, bored);
    }
    case "walk":
    case "pounce":
      // 걷고 뛰어드는 동안에는 자리가 표본마다 바뀔 수 있다
      return t;
    case "paw":
      return Math.min(boundary(frameMs.paw_swat, near.since + swatMs(frameMs)), near.since + TUNING.playMaxMs - near.played);
    case "watch": {
      if (cursor === null) return leaving;
      const again =
        near.swats < TUNING.nearSwats && moved(cursor, near.swatCursor) >= TUNING.nearReswipeDots ? near.swatAt + TUNING.nearReswipeMs : Infinity;
      const leap =
        gap(cursor, x, p.cell) <= p.cell && near.pounces < TUNING.nearPounces && near.pouncedAt < p.movedAt ? p.movedAt + TUNING.pounceStillMs : Infinity;
      return Math.min(again, leap, bored);
    }
    case "sit":
      return cursor === null ? leaving : Math.min(bored, p.movedAt > near.since ? calm : Infinity);
    case "heart":
      return near.since + TUNING.heartShowMs;
  }
}

/** 반응하는 고양이의 그림. 평소의 Idle 그림을 그대로 쓸 때는 null이다. x는 제자리에서 옮긴 도트 수다. */
export interface NearPose {
  name: string;
  frame: number;
  x: number;
  flip: boolean;
  /** ♥ 말풍선을 얹을지 */
  heart: boolean;
}

/** 시각 t에 그릴 모습. */
export function nearPose(near: Near, p: Pointer, t: number, frameMs: Record<string, number>, walkFrames: number): NearPose | null {
  const x = here(near, t);
  switch (near.phase) {
    case "notice":
      return null;
    case "gaze": {
      // 칸 가운데 쪽의 커서는 정면 그대로 둔다. 경계에서 좌우로 깜빡이지 않게 너비를 둔다
      if (!p.cursor) return null;
      const dx = p.cursor.x - (x + p.cell / 2);
      if (Math.abs(dx) <= TUNING.nearDeadDots) return null;
      // loaf_gaze는 0번이 왼쪽, 1번이 오른쪽을 본다
      return { name: "loaf_gaze", frame: dx < 0 ? 0 : 1, x, flip: false, heart: false };
    }
    case "walk": {
      // walk_amble, paw_swat, pounce, flop_side는 머리가 왼쪽이라 오른쪽으로 갈 때·오른쪽을 칠 때 뒤집는다
      const step = Math.floor(Math.max(0, t - near.since) / TUNING.nearStepMs);
      return { name: "walk_amble", frame: step % walkFrames, x, flip: near.to > near.from, heart: false };
    }
    case "paw": {
      const step = Math.min(Math.floor((t - near.since) / frameMs.paw_swat), TUNING.nearSwatFrames.length - 1);
      return { name: "paw_swat", frame: TUNING.nearSwatFrames[step], x, flip: near.face > 0, heart: false };
    }
    case "watch":
      return { name: "paw_swat", frame: 0, x, flip: near.face > 0, heart: false };
    case "pounce": {
      const step = Math.min(Math.floor((t - near.since) / frameMs.pounce), TUNING.pounceFrames.length - 1);
      return { name: "pounce", frame: TUNING.pounceFrames[step], x, flip: near.face > 0, heart: false };
    }
    case "sit": {
      // sit_look 1번은 오른쪽을 본다. 커서(없으면 가던 쪽)가 왼쪽이면 뒤집는다
      const left = p.cursor ? sideOf(p.cursor, x, p.cell) < 0 : near.face < 0;
      return { name: "sit_look", frame: 1, x, flip: left, heart: false };
    }
    case "snub":
      // 커서 반대쪽을 본다
      return { name: "sit_look", frame: 1, x, flip: near.face > 0, heart: false };
    case "flop": {
      // 옆으로 누운 채 TUNING.flopFlickAtMs에만 꼬리를 툭 친다
      const lying = t - near.since;
      const flick = TUNING.flopFlickAtMs.some((ms) => lying >= ms && lying < ms + frameMs.flop_side);
      return { name: "flop_side", frame: flick ? 1 : 0, x, flip: near.face > 0, heart: false };
    }
    case "heart":
      // loaf_blink 1번은 ^^로 감은 눈이다
      return { name: "loaf_blink", frame: 1, x, flip: false, heart: true };
  }
}
