// 커서 근접(05의 5.2.1)과 마우스 올려 두기 ♥(5.2.2)의 각본. 쉬는 방 고양이 한 마리가 자기 구역의 커서에
// 언제 무엇을 하는지를 시각의 함수로 정한다. 캔버스·타이머는 모르고, World가 틱마다 부른다.
import { TUNING } from "./tuning";

/** 도트 단위의 자리. 커서는 제자리 칸의 왼쪽 위에서 잰다. */
export interface Dot {
  x: number;
  y: number;
}

/** 고양이 한 마리가 커서에 대해 아는 것. */
export interface Pointer {
  /** 이 고양이의 구역에 든 커서. 구역 밖이면 null이다 (`rooms` 메시지의 `cursor`) */
  cursor: Dot | null;
  /** cursor 값이 마지막으로 바뀐 시각. 나타난 때를 포함한다 */
  movedAt: number;
  /** cursor가 마지막으로 사라진 시각 */
  goneAt: number;
  /** 제자리 칸에서 방의 왼쪽·오른쪽 벽까지 남은 도트 수 */
  left: number;
  right: number;
  /** 고양이 칸 한 변의 도트 수 */
  cell: number;
}

// 알아챔(notice) → 바라봄(gaze) → 다가감(walk) → 앞발(paw) → 지켜봄(watch). 칸 위에 가만둔 커서에는 ♥(heart)
export type NearPhase = "notice" | "gaze" | "walk" | "paw" | "watch" | "heart";

/** 커서에 반응하는 고양이 한 마리의 지금 단계. */
export interface Near {
  phase: NearPhase;
  /** 이 단계가 시작된 시각 */
  since: number;
  /** 걷기 시작한 자리. 걷지 않는 단계에서는 지금 자리다. 제자리에서 잰 가로 도트이고 왼쪽이 음수다 */
  from: number;
  /** 걸어갈 자리. 걷지 않는 단계에서는 from과 같다 */
  to: number;
  /** 걷기를 마치면 할 일 */
  then: "paw" | "gaze" | "end";
  /** 앞발을 뻗는 쪽. -1이 왼쪽이다 */
  face: -1 | 1;
  /** 이번 반응에서 앞발을 휘두른 횟수 */
  swats: number;
  /** 마지막으로 휘두르기 시작한 시각과, 휘두르기를 마쳤을 때의 커서 */
  swatAt: number;
  swatCursor: Dot | null;
  /** 이번 반응에서 ♥를 띄웠는지 */
  hearted: boolean;
}

/** 시각 t에 커서를 알아채기 시작한다. */
export function notice(t: number): Near {
  return { phase: "notice", since: t, from: 0, to: 0, then: "end", face: -1, swats: 0, swatAt: -Infinity, swatCursor: null, hearted: false };
}

// [의도] 걷는 자리는 걸음마다 건너뛰지 않고 시각을 따라 1도트씩 옮긴다. 빠르기(걸음 하나의 도트 수와 시간)와 도착 시각은 그대로다
// [이유] 한 걸음(4도트)을 한 번에 옮기면 "뚝뚝 끊어진다"고 사용자가 했다
//        (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2). 호스트는 걷는 동안 화면이 갱신될 때마다 표본을 뜬다.
//        내림이라 도트가 넘어가는 때가 걸음 그림이 바뀌는 때(걸음마다)와 겹쳐 다시 그리는 횟수가 늘지 않는다
/** 시각 t의 가로 자리(제자리에서 잰 도트). 걷는 동안에는 TUNING.nearStepMs마다 TUNING.nearStepDots의 빠르기로 간다. */
export function here(near: Near, t: number): number {
  if (near.phase !== "walk") return near.to;
  const span = near.to - near.from;
  const walked = Math.floor((Math.max(0, t - near.since) / TUNING.nearStepMs) * TUNING.nearStepDots);
  return near.from + Math.sign(span) * Math.min(Math.abs(span), walked);
}

function arrival(near: Near): number {
  return near.since + Math.ceil(Math.abs(near.to - near.from) / TUNING.nearStepDots) * TUNING.nearStepMs;
}

function swatMs(frameMs: Record<string, number>): number {
  return TUNING.nearSwatFrames.length * frameMs.paw_swat;
}

/** 커서가 고양이 칸(= 마우스로 잡히는 제자리 칸) 위인지. */
function onCell(cursor: Dot, cell: number): boolean {
  return cursor.x >= 0 && cursor.x < cell && cursor.y >= 0 && cursor.y < cell;
}

function walk(near: Near, from: number, to: number, then: Near["then"], t: number): Near {
  return { ...near, phase: "walk", since: t, from, to, then };
}

function gaze(near: Near, t: number): Near {
  return { ...near, phase: "gaze", since: t, from: 0, to: 0 };
}

/** 제자리로 걸어 돌아가 반응을 끝낸다. 이미 제자리면 곧바로 끝낸다. */
function leave(near: Near, x: number, t: number): Near | null {
  return x === 0 ? null : walk(near, x, 0, "end", t);
}

// [의도] 앞발 끝이 커서에 닿는 자리로 걸어가 휘두른다. 커서가 몸 위쪽에 있으면 제자리에서 쳐든다
// [이유] paw_swat은 머리가 왼쪽인 선 자세이고, 쳐든 앞발 끝은 앞쪽 칸 변에서 TUNING.nearReachDots 안쪽에 온다
//        (sprites/actions/gen_actions.py의 SWAT_HIGH). 다가가는 거리는 반 칸까지다(스펙 D10)
function aim(near: Near, p: Pointer, x: number, t: number): Near {
  const cursor = p.cursor!;
  const reach = TUNING.nearReachDots;
  const face: -1 | 1 = cursor.x < x + p.cell / 2 ? -1 : 1;
  const over = cursor.x >= x + reach && cursor.x <= x + p.cell - reach;
  const want = face < 0 ? cursor.x - reach : cursor.x - (p.cell - reach);
  const to = over ? x : Math.max(-Math.min(p.left, TUNING.nearMaxDots), Math.min(Math.min(p.right, TUNING.nearMaxDots), want));
  if (Math.abs(to - x) >= TUNING.nearStepDots) return { ...walk(near, x, to, "paw", t), face };
  return { ...near, phase: "paw", since: t, from: x, to: x, face };
}

function moved(a: Dot, b: Dot | null): number {
  return b ? Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) : Infinity;
}

/** 한 번의 전이. 바뀌지 않으면 같은 객체를, 반응이 끝나면 null을 낸다. */
function once(near: Near, p: Pointer, t: number, frameMs: Record<string, number>): Near | null {
  const x = here(near, t);
  const cursor = p.cursor;
  const gone = cursor === null && t >= p.goneAt + TUNING.nearLeaveMs;
  const home = cursor !== null && onCell(cursor, p.cell);
  switch (near.phase) {
    case "notice":
      // 빨리 지나간 커서에는 아무것도 하지 않는다
      if (!cursor) return null;
      return t >= near.since + TUNING.nearNoticeMs ? gaze(near, near.since + TUNING.nearNoticeMs) : near;
    case "gaze":
      // 바라봄은 늘 제자리에서 한다
      if (gone) return null;
      if (!cursor) return near;
      if (home) {
        const heartAt = p.movedAt + TUNING.heartHoverMs;
        if (!near.hearted && t >= heartAt) return { ...near, phase: "heart", since: Math.max(near.since, heartAt) };
      } else if (near.swats < TUNING.nearSwats && t >= near.since + TUNING.nearApproachMs) {
        return aim(near, p, x, t);
      }
      return t >= p.movedAt + TUNING.nearBoredMs ? null : near;
    case "walk": {
      if (cursor && p.movedAt > near.since) {
        // 걷는 동안 커서가 움직였다: 칸 위로 왔으면 제자리로 가서 보고, 칸 밖이면 다시 겨눈다
        if (home) {
          if (near.then !== "gaze") return x === 0 ? gaze(near, t) : walk(near, x, 0, "gaze", t);
        } else if (near.swats < TUNING.nearSwats) {
          const aimed = aim(near, p, x, t);
          if (aimed.phase === "paw" || near.then !== "paw" || Math.abs(aimed.to - near.to) >= TUNING.nearStepDots) return aimed;
        }
      }
      if (gone && near.then !== "end") return leave(near, x, t);
      const arrive = arrival(near);
      if (t < arrive) return near;
      if (near.then === "paw") return { ...near, phase: "paw", since: arrive, from: near.to };
      if (near.then === "gaze") return gaze(near, arrive);
      return null;
    }
    case "paw": {
      const end = near.since + swatMs(frameMs);
      if (t < end) return near;
      return { ...near, phase: "watch", since: end, swats: near.swats + 1, swatAt: near.since, swatCursor: cursor ?? near.swatCursor };
    }
    case "watch":
      if (gone) return leave(near, x, t);
      if (!cursor) return near;
      if (home) return x === 0 ? gaze(near, t) : walk(near, x, 0, "gaze", t);
      if (near.swats < TUNING.nearSwats && moved(cursor, near.swatCursor) >= TUNING.nearReswipeDots && t >= near.swatAt + TUNING.nearReswipeMs) {
        return aim(near, p, x, t);
      }
      return t >= p.movedAt + TUNING.nearBoredMs ? leave(near, x, t) : near;
    case "heart":
      return t >= near.since + TUNING.heartShowMs ? { ...gaze(near, near.since + TUNING.heartShowMs), hearted: true } : near;
  }
}

/** 시각 t까지 단계를 넘긴다. 반응이 끝나면 null이다. */
export function advance(near: Near, p: Pointer, t: number, frameMs: Record<string, number>): Near | null {
  let now: Near | null = near;
  // 한 틱에 넘어갈 수 있는 단계 수는 많아야 몇 개다(도착 → 앞발 등). 상한은 잘못 짠 전이가 틱을 멈추지 않게 둔다
  for (let i = 0; i < 8 && now; i++) {
    const next: Near | null = once(now, p, t, frameMs);
    if (next === now) break;
    now = next;
  }
  return now;
}

/**
 * 커서가 그대로이면 그림이나 단계가 t 뒤에 처음 바뀔 수 있는 시각. 멈춘 그림(바라봄, 지켜봄)에서는 커서가 바뀌거나
 * 기다리는 시간이 끝날 때까지 Infinity에 가깝게 미룬다. 커서가 바뀌면 World가 다시 부른다.
 */
export function nearNext(near: Near, p: Pointer, t: number, frameMs: Record<string, number>): number {
  const cursor = p.cursor;
  const leaving = cursor === null ? p.goneAt + TUNING.nearLeaveMs : Infinity;
  const bored = cursor !== null ? p.movedAt + TUNING.nearBoredMs : Infinity;
  const boundary = (ms: number, end: number) => Math.min(end, near.since + (Math.floor((t - near.since) / ms) + 1) * ms);
  switch (near.phase) {
    case "notice":
      return near.since + TUNING.nearNoticeMs;
    case "gaze": {
      if (cursor === null) return leaving;
      const home = onCell(cursor, p.cell);
      const heart = home && !near.hearted ? p.movedAt + TUNING.heartHoverMs : Infinity;
      const approach = !home && near.swats < TUNING.nearSwats ? near.since + TUNING.nearApproachMs : Infinity;
      return Math.min(heart, approach, bored);
    }
    case "walk":
      // 걷는 동안에는 자리가 표본마다 바뀔 수 있다
      return t;
    case "paw":
      return boundary(frameMs.paw_swat, near.since + swatMs(frameMs));
    case "watch": {
      const again =
        cursor !== null && near.swats < TUNING.nearSwats && moved(cursor, near.swatCursor) >= TUNING.nearReswipeDots
          ? near.swatAt + TUNING.nearReswipeMs
          : Infinity;
      return Math.min(leaving, again, bored);
    }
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
      const dx = p.cursor.x - p.cell / 2;
      if (Math.abs(dx) <= TUNING.nearDeadDots) return null;
      // loaf_gaze는 0번이 왼쪽, 1번이 오른쪽을 본다
      return { name: "loaf_gaze", frame: dx < 0 ? 0 : 1, x, flip: false, heart: false };
    }
    case "walk": {
      // walk_amble과 paw_swat은 머리가 왼쪽이라 오른쪽으로 갈 때·오른쪽을 칠 때 뒤집는다
      const step = Math.floor(Math.max(0, t - near.since) / TUNING.nearStepMs);
      return { name: "walk_amble", frame: step % walkFrames, x, flip: near.to > near.from, heart: false };
    }
    case "paw": {
      const step = Math.min(Math.floor((t - near.since) / frameMs.paw_swat), TUNING.nearSwatFrames.length - 1);
      return { name: "paw_swat", frame: TUNING.nearSwatFrames[step], x, flip: near.face > 0, heart: false };
    }
    case "watch":
      return { name: "paw_swat", frame: 0, x, flip: near.face > 0, heart: false };
    case "heart":
      // loaf_blink 1번은 ^^로 감은 눈이다
      return { name: "loaf_blink", frame: 1, x, flip: false, heart: true };
  }
}
