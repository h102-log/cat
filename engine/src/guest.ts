// 사용자가 우클릭 메뉴로 방에 더한 고양이·소품(손님). 세션과 상관없이 방 바닥에 살고, 서로와 세션 고양이에 겹치지 않게 서며,
// 달리다 닿으면 부딪힌다. 무엇이 어느 방에 있는지는 오버레이(추적 스레드)가 정해 방 목록의 `extras`로 보내고, 바닥에서의 자리와
// 연기는 여기서 정한다 (specs/2026-12-07-add-remove-objects-collision.md)
import type { SceneAtlas } from "./atlas";
import { between, hash } from "./dice";
import { ahead, arrange, pile, reach, type Body } from "./floor";
import { frameAt } from "./player";
import { homeOf, type At, type Rect } from "./rooms";
import { beside, bumpParts, BUMP_ARTS, fallMs, type BumpArt, type Part } from "./situation";
import { TUNING } from "./tuning";
import type { Sprite } from "./world";

/** 더할 수 있는 것의 종류. */
export type ExtraKind = "cat" | "box" | "cup" | "toy_mouse";
export const EXTRA_KINDS: ExtraKind[] = ["cat", "box", "cup", "toy_mouse"];
/** 소품 종류가 쓰는 아틀라스의 소품 그림. */
export const EXTRA_PROPS: Record<Exclude<ExtraKind, "cat">, string> = { box: "box_closed", cup: "cup", toy_mouse: "toy_mouse" };

/**
 * 방 목록의 `extras` 항목 하나: 사용자가 그 방에 더한 것. at은 고양이 칸 크기의 칸이 놓인 자리(방 고양이의 `at`과 같은 식)이고
 * 소품은 그 칸의 바닥 가운데에 그린다. 엔진은 처음 놓일 때와 쥐었다 놓을 때에만 at을 가로 자리로 받아들이고, 그 뒤 바닥에서
 * 밀리거나 걸어간 자리는 `spots`로 되돌려 보낸다.
 */
export interface Extra {
  /** 그 방 안에서 겹치지 않는 번호 */
  id: number;
  kind: ExtraKind;
  at: At;
  /** 사용자가 쥐고 끄는 중인지. 거짓이면 브로커가 보내지 않는다 */
  held?: boolean;
  /** 사용자가 클릭한(끌지 않고 뗀) 횟수. 0이면 브로커가 보내지 않는다 */
  pets?: number;
}

/** 더한 고양이가 일정 시간마다 고르는 동작. */
export type GuestActKind = keyof typeof TUNING.guestActWeights;
export const GUEST_ACTS = Object.keys(TUNING.guestActWeights) as GuestActKind[];

/** 제자리에서 하는 동작의 한 단계. 그림은 단계가 넘어갈 때만 바뀐다. */
interface Step {
  name: string;
  frame: number;
  ms: number;
  flip: boolean;
}

type GuestAct =
  /** 걷기: from에서 dir 쪽으로 dots 도트를 어슬렁 빠르기로 걷고 그 자리에 머문다 */
  | { kind: "amble"; since: number; from: number; dir: -1 | 1; dots: number }
  /**
   * 우다다: until까지 달린다. leg는 지금 달리는 구간(떠난 자리·쪽·떠난 시각), hit은 이번 우다다에서 이미 부딪힌 몸들, pushing은 이
   * 구간에서 덜 달려와 닿아 밀고 있는 몸, stuck은 한 도트도 못 가고 잇달아 돌아선 횟수다
   */
  | { kind: "zoom"; until: number; leg: { from: number; dir: -1 | 1; since: number }; hit: string[]; pushing?: string; stuck: number }
  | { kind: Exclude<GuestActKind, "amble" | "zoom">; since: number; steps: Step[] };

interface Guest {
  id: number;
  kind: ExtraKind;
  /** 고양이의 품종. 소품은 빈 문자열이다 */
  palette: string;
  at: At;
  held: boolean;
  /** 바닥에서의 몸 왼쪽 끝. 방의 왼쪽 벽에서 잰 도트이고, 아직 바닥에 닿지 않았으면 null이다 */
  x: number | null;
  /** 공중에 있으면 떨어지기 시작한 시각과 자리(쥐였던 자리. 방 위쪽 끝에서 떨어지는 새 손님은 null) */
  fall: { since: number; from: At | null } | null;
  /** 바닥에 닿은 시각. 없으면 -Infinity다 */
  landedAt: number;
  act: GuestAct | null;
  /** 다음 동작을 고를 시각. 아직 정하지 않았으면 null이다 */
  nextAt: number | null;
  /** 충돌 동작. dir은 달려가던(또는 밀려난) 쪽이다 */
  bump: { since: number; art: BumpArt; dir: -1 | 1 } | null;
  /** 부딪혀 밀려나는 중이면 갈 자리 */
  goal: number | null;
  pets: number;
  heartAt: number;
  /** 지금까지 고른 무작위 값의 수. 무작위 값의 씨앗에 더한다 */
  turns: number;
}

/** 방 하나의 손님들. */
export interface Lodge {
  guests: Map<number, Guest>;
  /** 마지막으로 step()을 부른 시각과, 그때 비켜서는 중인 몸이 있었는지 */
  last: number;
  sliding: boolean;
  /** tell()로 시킨 동작. 다음 step()에서 시작한다 */
  told: Map<number, { kind: GuestActKind; dir?: -1 | 1 }>;
}

export function lodge(): Lodge {
  return { guests: new Map(), last: -Infinity, sliding: false, told: new Map() };
}

/** 손님 하나의 지금 모습. 테스트와 플레이그라운드가 본다. */
export interface GuestState {
  id: number;
  kind: ExtraKind;
  /** 바닥에서의 몸 왼쪽 끝과 너비(방의 왼쪽 벽에서 잰 도트). 손에 있거나 떨어지는 중이면 x가 없다 */
  x?: number;
  w: number;
  /** 손에 있는지(held), 떨어지는 중인지(fall) */
  air?: "held" | "fall";
  act?: GuestActKind;
  bump?: BumpArt;
}

/** step()이 낸 것. */
export interface GuestFrame {
  /** 세션 고양이보다 먼저 그릴 것(바닥의 손님)과 나중에 그릴 것(손에 있거나 떨어지는 손님) */
  under: Sprite[];
  over: Sprite[];
  /** 처음 놓인 자리(at)를 떠난 손님의 가로 자리(도트). 호스트가 `spots`로 보낸다 */
  spots: { extra: number; x: number }[];
  /** 입력이 없으면 이 시각 전에는 그림이 같다 */
  next: number;
  /** 가로로 움직이는 손님이 있는지, 떨어지거나 착지하는 손님이 있는지 (Frame.smooth·pace) */
  moving: boolean;
  falling: boolean;
  states: GuestState[];
}

/** 세션 고양이의 몸 이름. 손님은 번호가 이름이다. */
export const RESIDENT = "resident";

const widthOf = (atlas: SceneAtlas, kind: ExtraKind) => (kind === "cat" ? TUNING.bodyDots : atlas.props[EXTRA_PROPS[kind]][0].length);
/** 칸의 왼쪽 끝에서 몸의 왼쪽 끝까지(도트). 몸은 칸의 가로 가운데다 */
const insetOf = (atlas: SceneAtlas, kind: ExtraKind) => Math.floor((atlas.cell - widthOf(atlas, kind)) / 2);
/** 벽에서 띄울 틈. 고양이는 칸이 방 밖으로 나가지 않아야 하고, 소품은 벽에 붙는다 */
const padOf = (atlas: SceneAtlas, kind: ExtraKind) => (kind === "cat" ? insetOf(atlas, kind) : 0);

/** 세션 고양이의 몸: 칸의 왼쪽 끝이 방의 왼쪽 벽에서 cell 도트일 때의 자리와 너비. */
export function residentBody(atlas: SceneAtlas, cell: number): { x: number; w: number } {
  return { x: cell + insetOf(atlas, "cat"), w: TUNING.bodyDots };
}

const onFloor = (guest: Guest): guest is Guest & { x: number } => !guest.held && !guest.fall && guest.x !== null;

function bodyOf(atlas: SceneAtlas, guest: Guest & { x: number }): Body {
  return { key: String(guest.id), x: guest.x, want: guest.x, w: widthOf(atlas, guest.kind), rank: 2, pad: padOf(atlas, guest.kind) };
}

/** 바닥에 있는 손님들의 몸. */
export function floorBodies(lodge: Lodge, atlas: SceneAtlas): Body[] {
  return [...lodge.guests.values()].filter(onFloor).map((guest) => bodyOf(atlas, guest));
}

// [의도] 세션 고양이가 걸어갈 수 있는 데는 그쪽에 놓인 손님들을 벽까지 밀어붙인 곳까지다. 그 줄의 너비를 낸다
// [이유] 걷는 고양이는 앞의 것을 줄줄이 밀고 그 줄이 벽에 닿으면 더 가지 못한다 (specs/2026-12-07-add-remove-objects-collision.md D6)
/** 가운데가 mid(방의 왼쪽 벽에서 잰 도트)의 왼쪽·오른쪽에 있는 바닥 손님들을 그쪽 벽에 붙여 세우는 데 드는 너비. */
export function piles(lodge: Lodge, atlas: SceneAtlas, mid: number): { left: number; right: number } {
  const bodies = floorBodies(lodge, atlas).sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2));
  const left = bodies.filter((body) => body.x + body.w / 2 < mid);
  const right = bodies.filter((body) => body.x + body.w / 2 >= mid);
  return { left: pile(left, left[0]), right: pile(right, right[right.length - 1]) };
}

// [의도] 방 목록의 `extras`를 받아 그 방의 손님을 맞춘다. 목록에 없는 손님은 곧바로 사라지고, 처음 보는 손님은 방 위쪽 끝에서 그
//        가로 자리의 바닥으로 떨어진다. 쥐인 손님은 하던 것을 그만두고, 놓이면 쥐였던 자리에서 바닥으로 떨어진다. 클릭 ♥는 보이던
//        방에서 클릭 횟수가 늘었을 때만 띄운다
// [이유] 사용자가 우클릭 메뉴의 "추가·삭제·전체삭제"를 바랐다(specs/2026-12-07-add-remove-objects-collision.md D1·D4). 쥠 → 낙하 →
//        착지와 클릭 ♥는 방 고양이의 규칙을 그대로 쓴다(specs/2026-12-05-cat-gravity.md D3·D9,
//        specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D5). 품종은 방과 번호의 해시로 고른다
/** 방 room의 손님을 방 목록의 extras에 맞춘다. seen은 그 방이 앞 방 목록에도 보였는지, breeds는 더한 고양이가 받을 수 있는 품종이다. */
export function sync(lodge: Lodge, extras: Extra[], t: number, seen: boolean, breeds: string[], room: string): void {
  const listed = extras.filter((extra) => EXTRA_KINDS.includes(extra.kind) && Number.isFinite(extra.id) && extra.at);
  const ids = new Set(listed.map((extra) => extra.id));
  for (const id of [...lodge.guests.keys()]) if (!ids.has(id)) lodge.guests.delete(id);
  for (const id of [...lodge.told.keys()]) if (!ids.has(id)) lodge.told.delete(id);
  for (const { id, kind, at, held = false, pets = 0 } of listed) {
    const guest = lodge.guests.get(id);
    if (!guest || guest.kind !== kind) {
      const palette = kind === "cat" ? breeds[Math.floor(hash(`${room}:${id}`) * breeds.length)] : "";
      lodge.guests.set(id, {
        id, kind, palette, at, held, x: null, fall: held ? null : { since: t, from: null }, landedAt: -Infinity, act: null, nextAt: null,
        bump: null, goal: null, pets, heartAt: -Infinity, turns: 0,
      });
      continue;
    }
    if (seen && pets > guest.pets) guest.heartAt = t;
    guest.pets = pets;
    if (held && !guest.held) {
      guest.act = null;
      guest.bump = null;
      guest.goal = null;
      guest.fall = null;
      guest.nextAt = null;
      guest.x = null;
    }
    if (!held && guest.held) guest.fall = { since: t, from: guest.at };
    guest.at = at;
    guest.held = held;
  }
}

/** 방의 손님 고양이 id에게 동작 kind를 시킨다. 다음 step()에서 시작하고, 바닥에 없는 손님과 소품은 하지 않는다. */
export function tell(lodge: Lodge, id: number, kind: GuestActKind, dir?: -1 | 1): void {
  lodge.told.set(id, { kind, dir });
}

// [의도] 달려온 고양이에게 부딪힌 손님은 달려온 쪽으로 TUNING.knockDots 밀려나고, 고양이면 하던 것을 그만두고 충돌 동작도 한다
// [이유] specs/2026-12-07-add-remove-objects-collision.md D8 "부딪힌 쪽이 추가한 고양이면 같이 충돌 동작을 하고 밀려나고, 소품이면
//        밀려나기만". 두 그림 가운데 무엇을 할지는 난수(방·번호·횟수의 해시)다(D9)
/** 방 room의 손님 key가 dir 쪽으로 달려온 몸에 시각 t에 부딪혔다. */
export function strike(lodge: Lodge, key: string, dir: -1 | 1, t: number, room: string): void {
  const guest = lodge.guests.get(Number(key));
  if (!guest || !onFloor(guest)) return;
  guest.goal = guest.x + dir * TUNING.knockDots;
  if (guest.kind !== "cat") return;
  guest.act = null;
  guest.nextAt = null;
  guest.bump = { since: t, art: artOf(roller(room, guest)("bump")), dir };
}

/** 0 이상 1 미만의 수 roll로 고른 충돌 그림. */
export const artOf = (roll: number): BumpArt => BUMP_ARTS[Math.min(BUMP_ARTS.length - 1, Math.floor(roll * BUMP_ARTS.length))];

/** 손님 하나의 무작위 값. 방·번호·지금까지 고른 횟수·쓰임새의 해시이고, 부를 때마다 횟수가 는다. */
function roller(room: string, guest: Guest): (salt: string) => number {
  const turn = guest.turns++;
  return (salt) => hash(`${room}:${guest.id}:${turn}:${salt}`);
}

/** 이어지는 같은 그림의 단계를 하나로 합친다. 그림이 바뀌지 않는 때에 호스트를 깨우지 않는다. */
function merged(steps: Step[]): Step[] {
  const out: Step[] = [];
  for (const step of steps) {
    const last = out[out.length - 1];
    if (last && last.name === step.name && last.frame === step.frame && last.flip === step.flip) last.ms += step.ms;
    else out.push({ ...step });
  }
  return out;
}

// [의도] 더한 고양이의 제자리 동작은 있는 그림을 단계로 늘어놓은 것이다. 벽·짝·소품이 필요한 그림과 충돌 동작은 쓰지 않는다
// [이유] 사용자가 "전부 랜덤 동작. 세션에 따른 연기를 안하는 대신 그냥 일정 시간마다 랜덤 동작"을 골랐다
//        (specs/2026-12-07-add-remove-objects-collision.md D10). 단계의 순서와 길이는 방 고양이의 같은 동작(유휴 동작, 리듬, 커서 반응)에서
//        가져왔다. 머리가 왼쪽인 그림(기지개·앞발·덮치기·드러눕기)은 dir이 오른쪽이면 뒤집는다
function stepsOf(kind: Exclude<GuestActKind, "amble" | "zoom">, dir: -1 | 1, atlas: SceneAtlas, frameMs: Record<string, number>): Step[] {
  const one = (name: string, frame: number, ms = frameMs[name], flip = false): Step => ({ name, frame, ms, flip });
  const loop = (name: string, count: number) => Array.from({ length: count }, (_, i) => one(name, i % atlas.actions[name].frames));
  const turned = (name: string, frames: number[]) => frames.map((frame) => one(name, frame, frameMs[name], dir > 0));
  switch (kind) {
    case "blink":
      return TUNING.blinkFrames.map((frame) => one("loaf_blink", frame));
    case "gaze":
      return [one("loaf_gaze", 0, TUNING.gazeHoldMs), one("loaf_gaze", 1, TUNING.gazeHoldMs)];
    case "look":
      // 오른쪽 → 정면 → 왼쪽 → 정면
      return [1, 0, 1, 0].map((frame, i) => one("sit_look", frame, TUNING.lookStepMs, i === 2));
    case "groom":
      return loop("groom_paw", 2 * TUNING.groomLicks);
    case "stretch":
      return turned("stretch_bow", TUNING.stretchFrames);
    case "yawn":
      return TUNING.yawnFrames.map((frame) => one("yawn", frame));
    case "knead":
      return loop("knead_sit", TUNING.guestLoops.knead);
    case "sniff":
      return loop("sniff_floor", TUNING.guestLoops.sniff);
    case "look_up":
      return loop("look_up", TUNING.guestLoops.look_up);
    case "tail_up":
      return TUNING.tailUpFrames.map((frame) => one("sit_tail_up", frame));
    case "perk":
      return TUNING.perkFrames.map((frame) => one("perk_up", frame));
    case "doze":
      return loop("loaf_doze", TUNING.guestLoops.doze);
    case "sleep":
      return loop("sleep_curl", TUNING.guestLoops.sleep);
    case "hiss":
      return loop("annoyed_hiss", TUNING.guestLoops.hiss);
    case "chatter":
      return loop("chatter_alert", TUNING.guestLoops.chatter);
    case "swat":
      return turned("paw_swat", Array.from({ length: TUNING.guestSwats }, () => TUNING.nearSwatFrames).flat());
    case "pounce":
      return turned("pounce", TUNING.pounceFrames);
    case "flop":
      return turned("flop_side", TUNING.guestFlopFrames);
  }
}

const total = (steps: Step[]) => steps.reduce((sum, step) => sum + step.ms, 0);

/** 단계로 된 동작이 시작한 지 ms 뒤의 단계와, 그 단계가 끝나는 때(시작에서 잰 ms). */
function stepAt(steps: Step[], ms: number): { step: Step; ends: number } {
  let ends = 0;
  for (const step of steps) {
    ends += step.ms;
    if (ms < ends) return { step, ends };
  }
  return { step: steps[steps.length - 1], ends };
}

/** step()에 넘기는 방 하나의 지금. */
export interface Stage {
  atlas: SceneAtlas;
  frameMs: Record<string, number>;
  /** 방의 이름. 무작위 값의 씨앗이다 */
  room: string;
  rect: Rect;
  scale: number;
  t: number;
  /** 바닥에 있는 세션 고양이의 몸(방의 왼쪽 벽에서 잰 도트). 바닥에 없으면(쥠·낙하, 글자 줄 위) null이다 */
  resident: { x: number; w: number } | null;
  /** 자리 비움인지. 그동안 더한 고양이는 새 동작을 시작하지 않는다 */
  absent: boolean;
}

/** from에서 to 쪽으로 많아야 by만큼 간 자리. */
const toward = (from: number, to: number, by: number) => from + Math.sign(to - from) * Math.min(Math.abs(to - from), by);

// 화면 갱신·격자 표본 사이로 보는 가장 긴 간격(ms). 이보다 오래 쉰 뒤의 첫 표본에서는 비켜서기를 시작만 한다
const SAMPLE_GAP_MS = 250;

// [의도] 표본마다: 떨어진 손님을 바닥에 내려놓고, 더한 고양이의 동작을 넘기거나 새로 고르고, 바닥의 몸들을 겹치지 않게 세운(floor.ts의
//        arrange) 뒤 그릴 것을 낸다. 스스로 움직이는 몸(걷기, 우다다, 부딪혀 밀려남)은 가려는 자리로 곧바로 가고, 그 밖의 몸은 세워진
//        자리로 TUNING.shoveDotsPerSec의 빠르기로 비켜선다. 달리는 고양이가 TUNING.bumpRunDots 넘게 달려와 다른 몸에 닿으면 그 자리에
//        멈춰 충돌 동작을 하고 반대쪽으로 다시 달린다(그 몸은 이번 우다다에서 벽처럼 돌아서는 곳이다). 덜 달려와 닿으면 걷듯이 밀고
//        가다가 그 줄이 벽이나 세션 고양이에 막히면 돌아선다
// [이유] 사용자가 "추가된 객체끼리 중첩이 안되고 충돌이 적용되도록", "기본적으로 옆으로 밀려 나란히 적용하지만 우다다다 같은 달리기
//        모션중에 충돌시에만 충돌한 모션"을 골랐다 (specs/2026-12-07-add-remove-objects-collision.md D5·D6·D8). 더한 고양이는 동작
//        사이에 한 그림으로 가만있어 다시 그리지 않는다(웹뷰는 그림을 바꿀 때마다 비용이 든다, specs/2026-12-04-overlay-idle-cpu.md)
/** 방 하나의 손님들을 시각 stage.t로 넘기고 그릴 것을 낸다. */
export function step(lodge: Lodge, stage: Stage): GuestFrame {
  const { atlas, frameMs, room, rect, scale, t } = stage;
  const size = atlas.cell * scale;
  const width = Math.floor(rect.w / scale);
  const floorY = homeOf(rect, { x: 0, y: 1 }, size).y;
  /** 자리 at에 놓인 칸의 왼쪽 끝(방의 왼쪽 벽에서 잰 도트) */
  const cellAt = (at: At) => Math.floor((homeOf(rect, at, size).x - rect.x) / scale);
  /** 떨어지기 시작한 높이(도트). 새 손님은 칸의 윗변이 방 위쪽 끝에 닿은 데서 떨어진다 */
  const dropOf = (from: At | null) => Math.max(0, Math.floor((floorY - (from ? homeOf(rect, from, size).y : rect.y)) / scale));
  const landMs = TUNING.landFrames.length * frameMs.land_squash;

  const dt = t - lodge.last;
  // 한 표본에 비켜설 수 있는 거리. 오래 쉰 호스트(가려진 창)에서는 하던 비켜서기를 한 번에 마친다
  const slide = !(dt > 0) ? 0 : dt <= SAMPLE_GAP_MS ? Math.ceil((TUNING.shoveDotsPerSec * dt) / 1000) : lodge.sliding ? Infinity : 0;
  lodge.last = t;

  for (const guest of lodge.guests.values()) {
    if (guest.held || !guest.fall) continue;
    const landsAt = guest.fall.since + fallMs(dropOf(guest.fall.from));
    if (t < landsAt) continue;
    guest.x = cellAt(guest.at) + insetOf(atlas, guest.kind);
    guest.landedAt = landsAt;
    guest.fall = null;
    guest.nextAt = null;
  }

  const floor = [...lodge.guests.values()].filter(onFloor);
  const bodies: Body[] = floor.map((guest) => bodyOf(atlas, guest));
  if (stage.resident) bodies.push({ key: RESIDENT, x: stage.resident.x, want: stage.resident.x, w: stage.resident.w, rank: 0 });
  const bodyFor = new Map(bodies.map((body) => [body.key, body]));
  /** 왼쪽 끝이 x인 몸 guest가 dir 쪽으로 밀지 않고 갈 수 있는 끝(벽 또는 가장 먼저 닿는 몸)과 그 몸 */
  const stopOf = (guest: Guest & { x: number }, dir: -1 | 1) => {
    const w = widthOf(atlas, guest.kind);
    const wall = dir > 0 ? width - padOf(atlas, guest.kind) - w : padOf(atlas, guest.kind);
    const hit = ahead(bodies, guest.x, w, dir, String(guest.id));
    const blocked = hit !== undefined && (hit.at - wall) * dir < 0;
    const at = blocked ? hit.at : wall;
    // 이미 겹쳐 있거나 벽 밖이면 지금 자리에서 멈춘다(뒤로 건너뛰지 않는다)
    return { at: (at - guest.x) * dir < 0 ? guest.x : at, other: blocked ? hit.body : null };
  };
  const dotMs = frameMs.walk_amble / TUNING.ambleStepDots;
  /** 우다다하는 고양이가 자리 at에서 돌아선다. 한 도트도 못 가고 잇달아 돌아서면(양쪽이 다 막힘) 그만둔다 */
  const turn = (guest: Guest, act: Extract<GuestAct, { kind: "zoom" }>, at: number) => {
    act.stuck = Math.abs(at - act.leg.from) < 1 ? act.stuck + 1 : 0;
    act.leg = { from: at, dir: act.leg.dir < 0 ? 1 : -1, since: t };
    act.pushing = undefined;
    if (act.stuck >= 2) guest.act = null;
  };

  /** 동작 kind를 지금 시작하게 짠다. 걷기·우다다는 갈 데가 없으면 null이다. forced면 갈 데를 따지지 않는다 */
  const cast = (guest: Guest & { x: number }, kind: GuestActKind, roll: (salt: string) => number, forced?: -1 | 1): GuestAct | null => {
    const w = widthOf(atlas, guest.kind);
    const key = String(guest.id);
    let dir: -1 | 1 = forced ?? (roll("dir") < 0.5 ? -1 : 1);
    if (kind === "amble") {
      const can = (side: -1 | 1) => reach(bodies, guest.x, w, side, width, key, padOf(atlas, guest.kind));
      const [fewest, most] = TUNING.ambleStrides;
      if (forced === undefined && can(dir) < fewest * TUNING.ambleStepDots) dir = dir < 0 ? 1 : -1;
      if (forced === undefined && can(dir) < fewest * TUNING.ambleStepDots) return null;
      return { kind, since: t, from: guest.x, dir, dots: Math.min(can(dir), between(fewest, most, roll("strides")) * TUNING.ambleStepDots) };
    }
    if (kind === "zoom") {
      const free = (side: -1 | 1) => Math.abs(stopOf(guest, side).at - guest.x);
      // 더 멀리 달릴 수 있는 쪽부터 간다
      if (forced === undefined && free(dir) < free(dir < 0 ? 1 : -1)) dir = dir < 0 ? 1 : -1;
      if (forced === undefined && free(dir) < TUNING.bumpRunDots) return null;
      return { kind, until: t + TUNING.guestZoomMs, leg: { from: guest.x, dir, since: t }, hit: [], stuck: 0 };
    }
    return { kind, since: t, steps: merged(stepsOf(kind, dir, atlas, frameMs)) };
  };

  // 1) 더한 고양이의 동작을 넘긴다: 끝난 충돌 동작·제자리 동작·우다다를 치우고, 시킨 동작이나 때가 된 새 동작을 시작한다
  for (const guest of floor) {
    if (guest.kind !== "cat") continue;
    if (guest.bump && t >= guest.bump.since + TUNING.bumpMs) guest.bump = null;
    const { act } = guest;
    if (act && act.kind !== "amble" && act.kind !== "zoom" && t >= act.since + total(act.steps)) guest.act = null;
    if (act?.kind === "zoom" && !guest.bump && t >= act.until) guest.act = null;
    const told = lodge.told.get(guest.id);
    if (told) {
      lodge.told.delete(guest.id);
      guest.bump = null;
      guest.goal = null;
      guest.act = cast(guest, told.kind, roller(room, guest), told.dir);
      guest.nextAt = null;
      continue;
    }
    if (guest.act || guest.bump || t < guest.landedAt + landMs) continue;
    if (stage.absent) {
      // 자리 비움 동안에는 새 동작을 시작하지 않는다. 돌아오면 간격을 새로 센다
      guest.nextAt = null;
    } else if (guest.nextAt !== null && t >= guest.nextAt) {
      const roll = roller(room, guest);
      // 갈 데가 없는 걷기·우다다는 빼고 비중대로 고른다
      const casts = new Map<GuestActKind, GuestAct | null>();
      const able = GUEST_ACTS.filter((kind) => {
        if (kind !== "amble" && kind !== "zoom") return true;
        casts.set(kind, cast(guest, kind, roll));
        return casts.get(kind) !== null;
      });
      let pick = roll("kind") * able.reduce((sum, kind) => sum + TUNING.guestActWeights[kind], 0);
      const kind = able.find((each) => (pick -= TUNING.guestActWeights[each]) < 0) ?? able[able.length - 1];
      guest.act = casts.get(kind) ?? cast(guest, kind, roll);
      guest.nextAt = null;
    }
  }

  // 2) 스스로 움직이는 몸이 이번에 가려는 자리를 정한다. 달리는 고양이는 닿는 데서 멈춰 부딪히거나 돌아선다
  const struck = new Map<string, -1 | 1>();
  for (const guest of floor) {
    const body = bodyFor.get(String(guest.id))!;
    if (struck.has(body.key)) continue;
    const { act } = guest;
    if (act?.kind === "amble") {
      body.want = act.from + act.dir * Math.min(act.dots, Math.floor(Math.max(0, t - act.since) / dotMs));
      body.rank = 1;
    } else if (act?.kind === "zoom" && !guest.bump) {
      const { leg } = act;
      const run = Math.floor((Math.max(0, t - leg.since) * TUNING.zoomiesDotsPerSec) / 1000);
      const stop = stopOf(guest, leg.dir);
      body.rank = 1;
      body.want = leg.from + leg.dir * run;
      if ((body.want - stop.at) * leg.dir < 0) continue;
      // 벽이나 다른 몸에 닿았다
      const other = stop.other;
      const fresh = other !== null && !act.hit.includes(other.key);
      if (fresh && other.key !== act.pushing && Math.abs(stop.at - leg.from) >= TUNING.bumpRunDots) {
        body.want = stop.at;
        guest.bump = { since: t, art: artOf(roller(room, guest)("bump")), dir: leg.dir };
        act.hit.push(other.key);
        act.leg = { from: stop.at, dir: leg.dir < 0 ? 1 : -1, since: t + TUNING.bumpMs };
        act.pushing = undefined;
        act.stuck = 0;
        act.until += TUNING.bumpMs;
        struck.set(other.key, leg.dir);
      } else if (fresh && other.rank !== 0) {
        // 덜 달려와 닿은 몸은 걷듯이 민다. 그 줄이 막히면 아래에서 돌아선다
        act.pushing = other.key;
      } else {
        // 벽, 붙어 있던 세션 고양이, 이번 우다다에서 이미 부딪힌 몸: 돌아선다
        body.want = stop.at;
        turn(guest, act, stop.at);
      }
    } else if (guest.goal !== null) {
      body.want = toward(guest.x, guest.goal, slide);
      body.rank = 1;
    }
  }
  for (const [key, dir] of struck) {
    strike(lodge, key, dir, t, room);
    const body = bodyFor.get(key)!;
    if (key !== RESIDENT) {
      // 부딪힌 몸은 이번 표본에는 제자리에 있고 다음 표본부터 밀려난다
      body.want = body.x;
      body.rank = 2;
    }
  }

  // 3) 겹치지 않게 세운다
  const placed = arrange(bodies, width);
  let sliding = false;
  for (const guest of floor) {
    const body = bodyFor.get(String(guest.id))!;
    const to = placed.get(body.key)!;
    if (body.rank !== 1) {
      guest.x = toward(guest.x, to, slide);
      if (guest.x !== to) sliding = true;
      continue;
    }
    guest.x = to;
    const { act } = guest;
    if (act?.kind === "amble") {
      // 다 걸었거나 벽·세션 고양이에 막혔으면 그 자리에 머문다
      if (to !== body.want || Math.abs(to - act.from) >= act.dots) guest.act = null;
    } else if (act?.kind === "zoom" && !guest.bump) {
      // 밀던 줄이 벽이나 세션 고양이에 막혔으면(또는 밀려 어긋났으면) 지금 자리에서 돌아선다
      if (to !== body.want) turn(guest, act, to);
    } else if (guest.goal !== null && (to === guest.goal || to !== body.want)) {
      guest.goal = null;
    }
  }
  lodge.sliding = sliding;

  // 4) 그릴 것과 다음에 그림이 바뀔 때
  const out: GuestFrame = { under: [], over: [], spots: [], next: Infinity, moving: sliding, falling: false, states: [] };
  if (sliding) out.next = t;
  const [soonest, latest] = TUNING.guestGapMs;
  for (const guest of [...lodge.guests.values()].sort((a, b) => a.id - b.id)) {
    const { id, kind } = guest;
    const w = widthOf(atlas, kind);
    const inset = insetOf(atlas, kind);
    const state: GuestState = { id, kind, w };
    out.states.push(state);
    const air = guest.held ? "held" : guest.fall ? "fall" : undefined;
    // 칸의 왼쪽 위(캔버스 픽셀)
    let cellX = rect.x + ((guest.x ?? 0) - inset) * scale;
    let cellY = floorY;
    if (guest.held) {
      ({ x: cellX, y: cellY } = homeOf(rect, guest.at, size));
      state.air = "held";
    } else if (guest.fall) {
      // 놓인 높이에서 바닥까지 등가속으로 떨어진다. 가로는 놓인 자리 그대로다
      const drop = dropOf(guest.fall.from);
      const fallen = (TUNING.fallDotsPerSec2 / 2) * (Math.max(0, t - guest.fall.since) / 1000) ** 2;
      cellX = rect.x + cellAt(guest.at) * scale;
      cellY = floorY - Math.max(0, Math.round(drop - fallen)) * scale;
      state.air = "fall";
      out.falling = true;
      out.next = t;
    } else {
      state.x = guest.x!;
      const moved = guest.x! - inset - cellAt(guest.at);
      if (moved !== 0) out.spots.push({ extra: id, x: moved });
      if (guest.goal !== null) {
        out.moving = true;
        out.next = t;
      }
    }
    const put = (part: Part): Sprite => ({ ...part, palette: part.kind === "cat" ? guest.palette : "", x: cellX + part.x * scale, y: cellY + part.y * scale });
    const sprites = air ? out.over : out.under;
    if (kind !== "cat") {
      const name = EXTRA_PROPS[kind];
      sprites.push(put({ kind: "prop", name, frame: 0, x: inset, y: atlas.floor - atlas.props[name].length, flip: false }));
      continue;
    }
    const loop = (name: string) => {
      out.next = Math.min(out.next, (Math.floor(t / frameMs[name]) + 1) * frameMs[name]);
      return frameAt(atlas.actions[name].frames, frameMs[name], t);
    };
    const cat = (name: string, frame: number, flip = false): Part[] => [{ kind: "cat", name, frame, x: 0, y: 0, flip }];
    let parts: Part[];
    const { act } = guest;
    if (guest.held) {
      parts = cat("held_dangle", loop("held_dangle"));
    } else if (guest.fall) {
      parts = cat("fall_flail", loop("fall_flail"));
    } else if (guest.bump) {
      parts = bumpParts(atlas, frameMs, { art: guest.bump.art, since: guest.bump.since, x: 0, dir: guest.bump.dir }, t);
      const ms = frameMs[guest.bump.art];
      const beat = Math.floor(Math.max(0, t - guest.bump.since) / ms) + 1;
      out.next = Math.min(out.next, guest.bump.since + Math.min(beat * ms, TUNING.bumpMs));
      state.bump = guest.bump.art;
    } else if (t < guest.landedAt + landMs) {
      const beat = Math.floor((t - guest.landedAt) / frameMs.land_squash);
      parts = cat("land_squash", TUNING.landFrames[beat]);
      out.falling = true;
      out.next = Math.min(out.next, guest.landedAt + (beat + 1) * frameMs.land_squash);
    } else if (act?.kind === "amble") {
      // walk_amble과 zoomies_run은 머리가 왼쪽이라 오른쪽으로 갈 때 뒤집는다
      parts = cat("walk_amble", frameAt(atlas.actions.walk_amble.frames, frameMs.walk_amble, t - act.since), act.dir > 0);
      out.moving = true;
      out.next = t;
    } else if (act?.kind === "zoom") {
      parts = cat("zoomies_run", frameAt(atlas.actions.zoomies_run.frames, frameMs.zoomies_run, t), act.leg.dir > 0);
      out.moving = true;
      out.next = t;
    } else if (act) {
      const { step: now, ends } = stepAt(act.steps, t - act.since);
      parts = cat(now.name, now.frame, now.flip);
      out.next = Math.min(out.next, act.since + ends);
    } else {
      // 동작 사이에는 식빵 자세 한 그림으로 가만있다. 다음 동작까지의 간격은 여기서 센다
      parts = cat("idle_loaf", 0);
      if (!stage.absent) {
        guest.nextAt ??= t + soonest + roller(room, guest)("gap") * (latest - soonest);
        out.next = Math.min(out.next, guest.nextAt);
      }
    }
    if (act) state.act = act.kind;
    // 클릭 ♥는 하던 그림 위에 얹고, 식빵 자세로 쉬는 고양이는 눈도 감는다 (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D3)
    if (t < guest.heartAt + TUNING.heartShowMs) {
      const body = parts[0];
      const petted = body.name === "idle_loaf" ? { ...body, name: "loaf_blink", frame: 1 } : body;
      parts = [petted, ...parts.slice(1), beside(atlas, "bubble_heart", petted.name, petted.frame, petted.x, petted.y, petted.flip)];
      out.next = Math.min(out.next, guest.heartAt + TUNING.heartShowMs);
    }
    sprites.push(...parts.map(put));
  }
  return out;
}
