// 방 목록과 브로커 메시지를 받아, 어느 순간에 무엇을 어디에 그릴지 낸다. 타이머와 캔버스는 호스트가 맡는다.
import type { SceneAtlas } from "./atlas";
import { between, hash } from "./dice";
import { ahead as touched } from "./floor";
import {
  artOf, floorBodies, lodge, piles, residentBody, RESIDENT, step as stepGuests, strike, sync, tell, type Extra, type GuestActKind, type GuestState,
  type Lodge,
} from "./guest";
import { HOME_AT, homeOf, touching, wallSide, type At, type Rect } from "./rooms";
import { advance, here, nearNext, nearPose, notice, playing, type Dot, type Mood, type Near, type NearPhase, type NearPose, type Pointer } from "./near";
import { duetPose, PAIR_KINDS, running, runTo, stepped, watchPose, type Duet, type PairKind, type Watch } from "./neighbors";
import {
  ahead, climbMs, climbOf, climbPose, descentMs, FLOOR, landingOf, leapAt, route, shelvesOf, stands, type Climb, type Ledge, type Perch, type Shelf, type Walls,
} from "./perch";
import { frameAt } from "./player";
import {
  actMs, baseSituation, changesAt, clockFor, fallMs, IDLE_ACTS, MAY_BANG, mostUrgent, muse, oneShotMs, ownSituation, paceEnds, pose, roamTo, runMs,
  zoomiesAt, zoomiesEnds,
  type Act, type Bump, type BumpArt, type Hold, type IdleAct, type Muse, type PaceEnds, type SessionView, type Situation, type Wall, type ZoomEnds,
} from "./situation";
import { TUNING } from "./tuning";

/** 분할 창 하나. 4단계에서는 오버레이의 UIA 추적이 넘긴다. */
export interface Room {
  runtime_id: string;
  rect: Rect;
  /** 방 안의 고양이 자리. 처음 기본 자리(HOME_AT)면 브로커가 보내지 않는다 */
  at?: At;
  /** 사용자가 고양이를 마우스로 쥐고 끄는 중인지. 거짓이면 브로커가 보내지 않는다 */
  held?: boolean;
  /**
   * 이 방(분할 창 전체)에 든 마우스 커서. 제자리 칸의 왼쪽 위에서 잰 도트이고(음수일 수 있다) 오버레이가 4도트 단위로 내려
   * 보낸다. 방 밖이면 브로커가 보내지 않는다 (specs/2026-12-06-cursor-proximity.md D7, specs/2026-12-06-cursor-follow.md D1)
   */
  cursor?: Dot;
  /**
   * 사용자가 이 방 고양이를 클릭한(끌지 않고 뗀) 횟수. 오버레이가 띄운 뒤부터 세고 0이면 브로커가 보내지 않는다.
   * 이 값이 늘어난 방 목록을 받았을 때만 ♥를 띄운다 (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D5)
   */
  pets?: number;
  /**
   * 사용자가 이 분할 창에 타자를 치는 중인지. 마지막 키 입력 뒤 1.5초 동안 오버레이가 싣고 거짓이면 브로커가 보내지 않는다
   * (specs/2026-12-06-work-rhythm.md D2)
   */
  typing?: boolean;
  /**
   * 사용자가 우클릭 메뉴로 이 방에 더한 고양이·소품. 없으면 브로커가 보내지 않는다. 목록에서 빠진 것은 곧바로 사라진다
   * (specs/2026-12-07-add-remove-objects-collision.md D1·D4)
   */
  extras?: Extra[];
}

/**
 * 방 목록과 함께 오는 창 단위 값(`rooms` 메시지의 `away`·`nudges`). 오버레이가 PC 전체의 입력으로 정해 모든 창에 싣는다
 * (specs/2026-12-06-work-rhythm.md D4·D5).
 */
export interface Presence {
  /** PC 입력이 5분 없었는지. 거짓이면 브로커가 보내지 않는다 */
  away?: boolean;
  /** 쉬지 않고 입력이 50분 이어진 횟수. 늘기만 하고 0이면 브로커가 보내지 않는다 */
  nudges?: number;
}

/** 가려진 탭 하나. rect는 탭 머리의 사각형이고 panes는 그 탭에서 본 분할 창들이다 (`broker/README.md`). */
export interface Tab {
  runtime_id: string;
  rect: Rect;
  panes: string[];
}

/**
 * 브로커의 `session` 메시지. 엔진은 SessionView의 값(서브에이전트 수 `subagents`는 새끼 고양이에)만 읽고 나머지(tag, noise, heard,
 * pid …)는 보지 않는다.
 */
export interface SessionMessage extends SessionView {
  type: "session";
  [extra: string]: unknown;
}

/** 브로커가 WebSocket으로 보내는 메시지 (`broker/README.md`). */
export type BrokerMessage =
  | { type: "snapshot"; sessions: SessionView[] }
  | SessionMessage
  | { type: "removed"; session_id: string };

/** 그릴 것 하나. x, y는 캔버스 픽셀이고 뒤집어도 같은 자리에 그린다. */
export interface Sprite {
  kind: "cat" | "prop";
  /** 동작 이름 또는 소품 이름 */
  name: string;
  frame: number;
  /** 고양이의 품종. 소품은 빈 문자열이다 */
  palette: string;
  x: number;
  y: number;
  flip: boolean;
  /** 도트 하나의 캔버스 픽셀 수. 탭 머리의 고양이에만 있고, 없으면 frame()에 넘긴 배율이다 */
  scale?: number;
}

export interface RoomState {
  runtime_id: string;
  situation: Situation;
  palette: string;
  /** 지금 하는 유휴 동작. 하지 않으면 없다. 그동안에도 situation은 A2다 */
  act?: IdleAct;
  /** 커서에 반응하는 단계. 반응하지 않으면 없다. 그동안에도 situation은 A2다 */
  near?: NearPhase;
  /** 제자리로 달려 돌아오는 중인지. 그동안 situation은 이미 새 상황이고 그 그림은 도착한 뒤에 나온다. 아니면 없다 */
  dash?: true;
  /** 놀고 난 뒤 제자리를 떠난 데 눌러앉아 있는지. 아니면 없다 (specs/2026-12-06-cursor-follow.md D3) */
  stay?: true;
  /** 눌러앉았던 고양이가 유휴 동작 차례에 걸어서 제자리로 돌아가는 중인지. 그동안에도 situation은 A2다. 아니면 없다 */
  homing?: true;
  /** 다른 방에 든 커서 쪽을 보고 있는지(눈길). 아니면 없다 (같은 스펙 D5) */
  glance?: true;
  /** 타자를 치는 방의 쉬는 고양이가 입력줄 쪽을 보고 있는지. 아니면 없다 (specs/2026-12-06-work-rhythm.md D2) */
  typing?: true;
  /** 자리 비움 동안 쉬는 고양이가 졸고 있는지. 아니면 없다 (같은 스펙 D4) */
  doze?: true;
  /** 자리 비움에서 깨어 기지개를 켜는 중(wake)인지, 조르기에 하품하는 중(yawn)인지. 그동안에도 situation은 A2다 (같은 스펙 D4·D5) */
  rouse?: Rouse["kind"];
  /** 길어지는 생각의 단계. 처음 10초에는 없고 그동안에도 situation은 A3다 (같은 스펙 D6) */
  ponder?: Muse["stage"];
  /** 그 방의 세션이 2분 넘게 걸린 턴을 마쳐 장난감 쥐가 놓여 있는지. 아니면 없다 (같은 스펙 D3) */
  toy?: true;
  /**
   * 옆방 소음 짜증(B1) 고양이가 시끄러운 옆방 쪽 벽까지 달려가는 중(run)인지, 벽을 두들기는 중(bang)인지. 그동안에도 situation은
   * B1이다. 아니면 없다 (specs/2026-12-06-work-variety.md D4)
   */
  wall?: "run" | "bang";
  /** 그 방에 그린 새끼 고양이 수(세션의 서브에이전트 수, 많아야 TUNING.kittenMax). 그리지 않으면 없다 (같은 스펙 D3) */
  kittens?: number;
  /**
   * 좌우로 맞닿은 옆방의 쉬는 고양이와 짝 동작을 하는 중이면, 분할선 쪽 벽까지 달려가는 중(run)인지 코 인사(boop)·앞발 톡(tap)을
   * 하는 중인지(먼저 닿아 짝을 기다리는 동안과, 앞발 톡을 받는 고양이도 그 종류다). 그동안에도 situation은 A2다. 다 하고 제자리로
   * 달려 돌아오는 동안은 dash다. 아니면 없다 (specs/2026-12-06-neighbor-cats.md D1·D2)
   */
  pair?: "run" | PairKind;
  /**
   * 오래 일하는 좌우 옆방을 구경하러 그쪽 벽까지 달려가는 중(run)인지, 벽에 붙어 앉아 구경하는 중(sit)인지. 그동안에도 situation은
   * A2다. 아니면 없다 (같은 스펙 D3)
   */
  watch?: "run" | "sit";
  /**
   * 글자 줄 위에 올라앉아 있는지. 그동안에도 situation은 A2다. 글자 줄을 건너뛰어 오르는 동안은 climb이고, 뛰어내리는 동안은
   * dash다. 아니면 없다 (specs/2026-12-07-text-cat-tower.md D5)
   */
  perch?: true;
  /** 글자 줄을 건너뛰어 오르는 중인지(웅크림·뜀·착지). 그동안에도 situation은 A2다. 아니면 없다 (같은 스펙 D5) */
  climb?: true;
  /**
   * 우다다하던 방 고양이가 다른 몸에 부딪혀 하는 충돌 동작의 그림. 그동안에도 situation은 A5다. 아니면 없다
   * (specs/2026-12-07-add-remove-objects-collision.md D8·D9)
   */
  bump?: BumpArt;
  /** 그 방에 더한 고양이·소품의 지금 모습(번호순). 없으면 없다 (같은 스펙 D4) */
  extras?: GuestState[];
}

/**
 * 제자리를 떠나 그려진 방 고양이의 지금 자리. x는 제자리에서 잰 가로 도트이고 왼쪽이 음수다 (specs/2026-12-06-cursor-follow.md D4).
 * y는 바닥(제자리의 높이)에서 위로 잰 도트이고, 글자 줄 위에 있거나 건너뛰거나 뛰어내리는 동안에만 있다(0이면 뺌.
 * specs/2026-12-07-text-cat-tower.md D8)
 */
export interface Spot {
  runtime_id: string;
  x: number;
  y?: number;
  /**
   * 방 고양이가 아니라 그 방에 더한 고양이·소품이면 그 번호. 그때 x는 그것이 놓인 자리(`extras`의 `at`)에서 잰 가로 도트다
   * (specs/2026-12-07-add-remove-objects-collision.md D11)
   */
  extra?: number;
}

export interface Frame {
  sprites: Sprite[];
  /** 지금 보이는 방과 그 방에 그린 상황 */
  rooms: RoomState[];
  /** sprites가 직전 frame() 때와 다른지. 같으면 다시 그리지 않아도 된다 */
  changed: boolean;
  /**
   * 입력(apply·setRooms)이 없으면 이 시각 전에는 frame()이 같은 그릴 목록을 낸다. t 이하이면 다음 틱에 다시 불러야 하고,
   * Infinity면 입력이 올 때까지 부르지 않아도 된다. 호스트가 공유 타이머의 틱을 건너뛰는 데 쓴다
   */
  next: number;
  /**
   * 낙하(D4)·착지(D5)하거나 가로로 움직이는(우다다, 어슬렁, 커서에 다가가는 걸음·앞발·덮치기, 달려·걸어 돌아오기, 생각하며 걷기,
   * 짜증 나 벽까지 달려가기, 짝 동작·구경하러 벽까지 달려가기, 글자 줄을 건너뛰어 오르기) 방 고양이가 있는지.
   * 참인 동안 호스트는 공유 타이머의 격자를 기다리지 않고 화면이 갱신될 때 frame()을 부른다
   */
  smooth: boolean;
  /**
   * smooth인 동안 호스트가 이 표본과 다음 표본 사이에 둘 가장 짧은 간격(ms). 가로로 움직이는 고양이만 있으면
   * 1000 / TUNING.moveFps이고, 낙하·착지하는 고양이가 있으면 0(화면이 갱신될 때마다)이다. smooth가 아니면 0이다
   */
  pace: number;
  /**
   * 제자리를 떠나 그려진 방 고양이들(손에 있는 고양이는 빼고)과, 놓인 자리를 떠난 더한 고양이·소품들. 호스트가 브로커에 `spots`로
   * 보내 마우스로 잡히는 칸을 그림에 맞춘다 (specs/2026-12-06-cursor-follow.md D4, specs/2026-12-07-add-remove-objects-collision.md D11)
   */
  spots: Spot[];
}

interface Cat {
  palette: string;
  /** 지금 보이는 방의 사각형. 방이 사라진 동안은 null이다 */
  rect: Rect | null;
  /** 방 안의 자리와, 사용자가 쥐고 있는지. 마지막으로 받은 방 목록의 값이다 */
  at: At;
  held: boolean;
  /** 쥐였다 놓인 시각. 없으면 -Infinity다 */
  droppedAt: number;
  /** 그때 떨어지기 시작한 자리(마지막으로 쥐였던 자리). 놓인 적이 없으면 null이다 */
  fallFrom: At | null;
  /** 한 번만 재생하는 연출이 시작된 시각. 없으면 -Infinity다 */
  bornAt: number;
  shrunkAt: number;
  blinkAt: number;
  shown: Situation;
  since: number;
  /** 쉬는 고양이가 멈추기까지를 세기 시작한 시각과, 그때의 상황·방 사각형·자리·세션 메시지(`clockFor`) */
  still: Still;
  /** 지금 하는 유휴 동작. 방이 보이고 상황이 Idle(A2)인 동안에만 있다 */
  act: Act | null;
  /**
   * 동작을 마친 뒤 식빵 자세 대신 머무는 자세. 상황이 Idle(A2)이고 `!`가 없는 동안에만 있고, 다음 동작·커서 반응·함께 하는 연출·
   * 짝 동작·구경·글자 줄 건너뛰기·걸어·달려 돌아오기가 시작되면 지운다 (specs/2026-12-09-livelier-resting-and-working-cats.md D6)
   */
  hold: Hold | null;
  /** 방에 든 커서와, 그 값이 마지막으로 바뀐 시각, 마지막으로 사라진 시각, 마지막으로 움직인 빠르기(칸/초) (방 목록의 `cursor`) */
  cursor: Dot | null;
  movedAt: number;
  goneAt: number;
  speed: number;
  /** 커서에 반응하는 단계. 방이 보이고 상황이 Idle(A2)인 동안에만 있다 */
  near: Near | null;
  /** 이미 반응했거나 반응하지 않기로 한 커서의 movedAt. 놓아 둔 커서에 다시 반응하지 않게 한다 */
  nearSeen: number;
  /** 지쳐 드러누운 고양이가 다시 커서에 반응할 수 있는 시각. 드러누운 적이 없으면 -Infinity다 */
  restUntil: number;
  /** 지금 있는 가로 자리. 제자리에서 잰 도트이고 왼쪽이 음수다. 마지막으로 그린 몸의 자리이고, 움직임을 끝까지 마치면 0이다 */
  away: number;
  /**
   * 제자리로 달려 돌아오는 중이면 떠난 자리(도트), 달리기 시작한 시각, 걸리는 시간(ms). stepped는 짝 동작·구경을 마치거나 그만두고
   * 돌아오는 것이라 이웃 달리기처럼 묶어 그리는지다(neighbors.ts의 stepped). lift는 글자 줄 위에서 뛰어내리는 것이면 떠난 높이(도트)이고,
   * 그때 to는 닿을 바닥의 가로 자리(도트)다. 제자리가 아니면 닿은 뒤에 거기서 달려 돌아온다(perch.ts의 landingOf)
   */
  dash: { from: number; since: number; ms: number; stepped?: true; lift?: number; to?: number } | null;
  /**
   * 지금 그리는 우다다(A5)의 시작 시각(그 A5의 since)과, 시작한 자리(도트)와 오갈 두 끝(`zoomiesEnds`). 우다다를 시작하는 표본에
   * 정한다. 떠나 있던 고양이는 있던 자리에서 달리기 시작한다. 우다다를 한 적이 없으면 null이다
   */
  zoom: { since: number; from: number; ends: ZoomEnds; start?: number } | null;
  /**
   * 우다다하다 다른 몸에 부딪혀 하는 충돌 동작. 그 우다다(A5)가 이어지는 동안 TUNING.bumpMs만 있다. run은 지금 달리는 쪽과 그쪽으로
   * 달리기 시작한 자리(도트)이고 얼마나 달려와 닿았는지를 재는 데 쓴다. bumps는 지금까지 부딪힌 횟수(충돌 그림을 고르는 씨앗)다
   * (specs/2026-12-07-add-remove-objects-collision.md D8·D9)
   */
  bump: Bump | null;
  run: { dir: number; from: number; pushing?: string } | null;
  bumps: number;
  /** 사용자가 이 방에 더한 고양이·소품들 (같은 스펙 D4) */
  lodge: Lodge;
  /** 다음 우다다가 두 끝까지 같은 거리일 때 오른쪽부터 갈지. 우다다를 시작할 때마다 이번에 먼저 간 쪽의 반대로 바꾼다 */
  zoomRight: boolean;
  /** 놀고 난 뒤 눌러앉은 자리(도트). 아니면 null이다 */
  stay: number | null;
  /** 눌러앉았던 자리에서 걸어서 제자리로 돌아가는 중이면 떠난 자리(도트)와 걷기 시작한 시각 */
  homing: { from: number; since: number } | null;
  /** 마지막으로 걷기·앞발·덮치기로 논 시각. 처음에는 고양이가 생긴 시각이다 */
  playedAt: number;
  /** 마지막으로 받은 방 목록의 클릭 횟수와, 클릭 ♥를 띄우기 시작한 시각. 없으면 -Infinity다 */
  pets: number;
  heartAt: number;
  /** 마지막으로 받은 방 목록의 `typing` */
  typing: boolean;
  /** 지난 표본에 졸던 그림(자리 비움)으로 그렸는지. 자리 비움이 풀릴 때 깨울 고양이를 고른다 */
  dozing: boolean;
  /** 함께 깨는 연출(자리 비움에서 돌아옴, 조르기). 방이 보이고 상황이 Idle(A2)인 동안에만 있다 */
  rouse: Rouse | null;
  /** 프롬프트 받기(E2)를 시작한 시각과 그 가로 자리(제자리에서 잰 도트). 시각은 없으면 -Infinity다 */
  perkAt: number;
  perkX: number;
  /**
   * 길어지는 생각에서 서성이기(또는 곧바로 졸기) 시작한 A3 구간의 시작 시각과, 그때 정한 두 끝(`paceEnds`), 그때 그려져 있던 가로
   * 자리(from). 서성인 적이 없으면 null이다
   */
  pace: { since: number; ends: PaceEnds; from: number } | null;
  /**
   * 그 턴 동안 생각(A3)으로 그려진 시간. 세션·프롬프트 횟수와, 끝난 A3 구간들의 길이 합(before), 지금 A3 구간의 시작 시각(since,
   * A3가 아니면 null). 세션이 없거나 쉬면 null이다 (specs/2026-12-09-livelier-resting-and-working-cats.md D9)
   */
  ponder: { session: string; prompts: number; before: number; since: number | null } | null;
  /** 조용한 작업(A4)으로 그려지는 도구 갈래와 그 갈래가 이어지기 시작한 시각. A4가 아니면 null이다 (같은 스펙 D8) */
  tool: { kind: string; since: number } | null;
  /** 짜증(B1) 고양이가 시끄러운 옆방 쪽 벽까지 달려가는 길. 달려가기 시작할 때 정하고, 달려가거나 두들기는 동안에만 있다 */
  wall: Wall | null;
  /** 그 방 세션의 서브에이전트만큼 나타난 새끼 고양이들. 서브에이전트가 없거나 세션이 없으면 null이다 */
  brood: Brood | null;
  /** 좌우로 맞닿은 옆방 고양이와 하는 짝 동작. 벽까지 달려가 동작을 마칠 때까지만 있다 (specs/2026-12-06-neighbor-cats.md D1·D2) */
  duet: Duet | null;
  /** 오래 일하는 좌우 옆방을 구경하는 길. 그 벽까지 달려가거나 앉아 구경하는 동안에만 있다 (같은 스펙 D3) */
  watch: Watch | null;
  /** 글자 줄 위에 올라앉은 자리. 방이 보이고 상황이 Idle(A2)인 동안에만 있다 (specs/2026-12-07-text-cat-tower.md D5) */
  perch: Perch | null;
  /** 글자 줄을 건너뛰어 오르는 길. 첫 웅크림부터 마지막 줄에 내려앉을 때까지만 있고, 그동안 perch는 null이다 */
  climb: Climb | null;
  /**
   * 지금 있는 높이. 바닥(제자리의 높이)에서 위로 잰 도트이고 마지막으로 그린 몸의 높이다. 글자 줄 위에 있거나 건너뛰거나
   * 뛰어내리는 동안에만 0이 아니다
   */
  lift: number;
  /** 이 방의 글자 줄(제자리에서 잰 도트)과, 그것을 계산한 때의 값들(글자 줄의 판·방 사각형·제자리·배율). 글자 줄이 없으면 null이다 */
  tower: { key: string; shelves: Shelf[] } | null;
}

/** 엄마 방에 나타난 새끼 고양이 하나 (specs/2026-12-06-work-variety.md D3). */
interface Kitten {
  /** 지금 자리와 걸어가는 곳. 엄마의 제자리 칸에서 잰 가로 도트이고 왼쪽이 음수다. 둘이 같으면 앉아 있다 */
  x: number;
  to: number;
  /** 가는 곳에 닿은 뒤 앉아 있을 걸음 수 */
  sit: number;
  /** 지금까지 내디딘 걸음 수. 걸음 그림의 프레임과 무작위 값을 여기서 고른다 */
  steps: number;
  /** 나타난 격자 칸의 번호. 무작위 값의 씨앗에 더한다 */
  born: number;
  /** 마지막 걸음에 움직였는지와, 마지막으로 걸은 쪽(-1 왼쪽, 1 오른쪽. 앉은 그림도 이쪽을 보고, 걷기 전에는 -1이다) */
  walked: boolean;
  dir: number;
}

/** 엄마 한 마리의 새끼들. */
interface Brood {
  /** 엄마의 세션. 세션이 바뀌면(/clear) 새끼를 새로 들인다 */
  session: string;
  kittens: Kitten[];
  /** 지난 표본에 그린 엄마 그림(그릴 목록의 JSON). 이것과 다른 표본에서만 새끼가 움직인다 */
  seen: string;
  /** 새끼가 마지막으로 걸음을 내디딘 격자 칸의 번호 */
  slot: number;
  /** 엄마 그림이 마지막으로 바뀐 표본에서 엄마가 멈춘 상황이었는지. 그동안 새끼는 앉아 있다 */
  calm: boolean;
}

// [의도] 엄마가 쥠·낙하·착지·입주 상자·`?` 중이면 새끼를 그리지 않는다. 엄마 그림이 멈추거나 느린 상황(대기, 권한 대기·지연,
//        옆방 구경)에서는 새끼가 앉아 있는다. 셸 상자와 조는 생각은 상황이 아니라 그림으로 가려 frame()에서 더한다
// [이유] specs/2026-12-06-work-variety.md D3. 엄마 그림이 멈춘 동안 새끼가 걸으면 새끼 때문에 다시 그리게 된다
const NO_KITTENS: Situation[] = ["C1", "C2", "D3", "D4", "D5"];
const KITTENS_SIT: Situation[] = ["A2", "A6", "A7", "B2", "B3"];

// [의도] 새끼는 범위 안 아무 데나 골라 걸어가(한 걸음에 TUNING.kittenStepDots) 닿으면 TUNING.kittenSitSteps만큼 앉아 있고, 다시
//        고른다. 지금 자리가 뽑히면 한 번 더 앉는다. 범위가 좁아졌으면 자리와 가는 곳을 그 안으로 자른다
// [이유] 사용자가 "그 수만큼 작은 고양이가 나타나 돌아다니다가"(아이디어 3-3)를 골랐다. 엄마 제자리 둘레 ±40도트(벽 안)를
//        걷다 앉다 하는 것은 가정이다 (specs/2026-12-06-work-variety.md D3)
/** 새끼 하나가 한 걸음을 내디딘다. lo·hi는 다닐 수 있는 범위, roll은 이 걸음의 무작위 값(0 이상 1 미만)이다. */
function stride(kitten: Kitten, lo: number, hi: number, roll: (salt: string) => number): void {
  kitten.steps += 1;
  kitten.walked = false;
  kitten.x = Math.max(lo, Math.min(hi, kitten.x));
  kitten.to = Math.max(lo, Math.min(hi, kitten.to));
  if (kitten.x === kitten.to) {
    if (kitten.sit > 0) {
      kitten.sit -= 1;
      return;
    }
    const [fewest, most] = TUNING.kittenSitSteps;
    kitten.to = between(lo, hi, roll("to"));
    kitten.sit = between(fewest, most, roll("sit"));
    if (kitten.to === kitten.x) return;
  }
  kitten.dir = Math.sign(kitten.to - kitten.x);
  kitten.x += kitten.dir * Math.min(TUNING.kittenStepDots, Math.abs(kitten.to - kitten.x));
  kitten.walked = true;
}

/** 쉬는 고양이들이 함께 하는 연출. 자리 비움에서 돌아오면 기지개 뒤 커서 쪽 보기(wake), 조르기에는 하품 뒤 기지개(yawn)다. */
interface Rouse {
  kind: "wake" | "yawn";
  since: number;
  /** 기지개가 보는 쪽. -1이 왼쪽이다 */
  dir: -1 | 1;
}

const yawnMs = (frameMs: Record<string, number>) => TUNING.yawnFrames.length * frameMs.yawn;
const stretchMs = (frameMs: Record<string, number>) => TUNING.stretchFrames.length * frameMs.stretch_bow;

/** 함께 하는 연출의 길이(ms). 기지개는 유휴 동작의 기지개와 같은 길이다. */
function rouseMs(rouse: Rouse, frameMs: Record<string, number>): number {
  return stretchMs(frameMs) + (rouse.kind === "wake" ? TUNING.wakeLookMs : yawnMs(frameMs));
}

// [의도] 자리 비움에서 돌아오면 기지개를 켠 뒤 커서 쪽(side, 없으면 정면)을 1초 보고, 조르기에는 하품한 뒤 기지개를 켠다.
//        모두 쉬던 가로 자리(rest)에서 한다
// [이유] 사용자가 "깨어나 기지개를 켜고 커서 쪽을 봅니다"(아이디어 2-3)와 "하품하며 기지개를 켭니다"(아이디어 2-4)를 골랐다
//        (specs/2026-12-06-work-rhythm.md D4·D5). stretch_bow는 머리가 왼쪽이고 sit_look 1번은 오른쪽을 본다
/** 함께 하는 연출의 시각 t의 모습. side는 커서 쪽(-1 왼쪽, 1 오른쪽, 0 정면)이다. */
function rousePose(rouse: Rouse, t: number, frameMs: Record<string, number>, rest: number, side: number): NearPose {
  let u = Math.max(0, t - rouse.since);
  if (rouse.kind === "yawn") {
    if (u < yawnMs(frameMs)) return { name: "yawn", frame: TUNING.yawnFrames[Math.floor(u / frameMs.yawn)], x: rest, flip: false, heart: false };
    u -= yawnMs(frameMs);
  }
  if (u < stretchMs(frameMs)) {
    return { name: "stretch_bow", frame: TUNING.stretchFrames[Math.floor(u / frameMs.stretch_bow)], x: rest, flip: rouse.dir > 0, heart: false };
  }
  return { name: "sit_look", frame: side === 0 ? 0 : 1, x: rest, flip: side < 0, heart: false };
}

/** 방 밖(방들의 아래쪽, 탭 머리)에 선 고양이가 지금 연기하는 상황과 그 시작 시각. */
interface Standing {
  shown: Situation;
  since: number;
  still: Still;
}

// [의도] 상황·방 사각형·그 세션의 메시지 가운데 하나라도 바뀌면 쉬던 고양이가 다시 움직인다
// [이유] 사용자가 고른 규칙이다(specs/2026-12-04-overlay-idle-cpu.md D5). 브로커는 상태가 바뀔 때만 세션 메시지를 보내므로
//        새 메시지 객체는 그 세션에 무언가 일어났다는 뜻이다. 방 고양이는 사용자가 쥐거나 끌어 자리가 바뀌어도
//        다시 움직인다 (specs/2026-12-05-cat-drag.md D7)
interface Still {
  since: number;
  key: string;
  view: SessionView | undefined;
}

/** 지금 모습(key, view)이 앞과 다르면 시각 t부터 다시 센다. 쉬기 시작한 시각을 낸다. */
function restSince(still: Still, key: string, view: SessionView | undefined, t: number): number {
  if (key !== still.key || view !== still.view) {
    still.since = t;
    still.key = key;
    still.view = view;
  }
  return still.since;
}

function fresh(t: number): Still {
  return { since: t, key: "", view: undefined };
}

// 좁아졌을 때 두리번거려도 되는 기본 상황 (스펙 D4)
const MAY_LOOK_AROUND: Situation[] = ["A2", "A3", "A4", "B2", "B3"];
// 사용자의 손에 있는 동안의 상황: 쥠, 낙하, 착지. 고양이의 자리는 손이 정한다
const IN_HAND: Situation[] = ["D3", "D4", "D5"];
// 프롬프트 받기(E2)를 그리는 기본 상황 (specs/2026-12-06-work-rhythm.md D1)
const MAY_PERK: Situation[] = ["A2", "A3", "A4", "A5"];
// 제자리를 떠나 있어도 서 있는 자리에서 E2를 하는 앞 표본의 상황: 생각하며 서성이거나 걸어 돌아가던 A3, 우다다하던 A5, 벌떡 일어나던 E2
const PERK_IN_PLACE: Situation[] = ["A3", "A5", "E2"];

/** frame()이 방 고양이 하나에 대해 먼저 정해 두는 것. 유휴 동작을 시킬 때는 모든 방의 상황을 알아야 한다. */
interface Staged {
  id: string;
  cat: Cat;
  shown: Situation;
  bang: boolean;
  /** 제자리의 고양이 칸에서 방의 왼쪽·오른쪽 벽까지 남은 도트 수 */
  left: number;
  right: number;
  /** 방의 사각형과 제자리 칸의 위쪽 변(캔버스 픽셀). 짝과 이웃을 고를 때 쓴다 */
  rect: Rect;
  homeY: number;
  /** 그 방의 세션을 쉬지 않는 phase로 처음 본 시각. 세션이 없거나 쉬면 null이다 (specs/2026-12-06-neighbor-cats.md D3) */
  busy: number | null;
  /** 그 방의 글자 줄(제자리에서 잰 도트)과 벽. 쉬지 않는 방과 글자 줄을 받지 못한 방은 빈 목록이다 (specs/2026-12-07-text-cat-tower.md) */
  shelves: Shelf[];
  walls: Walls;
}

/** ask()로 시킬 수 있는 것: 유휴 동작, 짝 동작, 글자 줄 건너뛰기. */
export type Asked = IdleAct | PairKind | "climb";

/** 시킬 수 있는 동작이 짝 동작인지. */
const isPair = (kind: Asked): kind is PairKind => (PAIR_KINDS as string[]).includes(kind);

// 글자 줄이 없는 방의 빈 목록
const NO_SHELVES: Shelf[] = [];

/** 벽까지 dots 도트가 남았을 때 어슬렁으로 걸을 수 있는 걸음 수. */
const stridesIn = (dots: number) => Math.floor(dots / TUNING.ambleStepDots);

/** 눌러앉았던 자리 from(도트)에서 어슬렁 빠르기로 걸어 제자리에 닿기까지의 시간(ms). 마지막 걸음은 제자리에 서서 마친다. */
const homeMs = (from: number, frameMs: Record<string, number>) => Math.ceil(Math.abs(from) / TUNING.ambleStepDots) * frameMs.walk_amble;

// [의도] 눌러앉았던 고양이는 어슬렁(walk_amble 한 프레임에 TUNING.ambleStepDots)의 빠르기로 시각을 따라 1도트씩 걸어 돌아간다
// [이유] specs/2026-12-06-cursor-follow.md D3의 "어슬렁 빠르기로 걸어서". 1도트씩은 어슬렁과 같은 까닭이다
//        (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2)
/** 걸어서 제자리로 돌아가는 고양이의 시각 t의 모습. walk_amble은 머리가 왼쪽이라 오른쪽으로 걸을 때 뒤집는다. */
function homeWalk(homing: { from: number; since: number }, t: number, frameMs: Record<string, number>, frames: number): NearPose {
  const beat = Math.max(0, t - homing.since) / frameMs.walk_amble;
  const x = Math.sign(homing.from) * Math.max(0, Math.abs(homing.from) - Math.floor(beat * TUNING.ambleStepDots));
  return { name: "walk_amble", frame: Math.floor(beat) % frames, x, flip: homing.from < 0, heart: false };
}

export class World {
  // [의도] 사라진 방의 고양이를 지우지 않는다
  // [이유] 탭을 바꾸면 분할 창이 UIA에서 사라졌다가 같은 RuntimeId로 돌아온다(CLAUDE.md "실험으로 확인된 구현 제약").
  //        지우면 돌아올 때 다른 품종이 상자를 타고 다시 입주한다 (03 문서 5.1 "새 창 분할")
  private cats = new Map<string, Cat>();
  // [의도] 단발 오류(A8)의 `!`는 방이 아니라 세션에 달아 둔다. bang은 아직 그리지 않은 실패, bangAt은 `!`를 띄우기 시작한 시각이다
  // [이유] 방에 달면 /clear로 그 방의 세션이 바뀐 뒤에도 남는다. 실패 13–45ms 뒤에 오는 PostToolBatch의 메시지가
  //        세션을 통째로 바꾸므로(broker/tests/fixtures/subagent-failures-clear-kill.jsonl) 두 값은 다음 메시지로 넘긴다
  // [의도] 프롬프트 받기(E2)와 장난감 쥐도 세션에 달아 둔다. perk는 아직 그리지 않은 프롬프트, toy는 2분 넘게 걸린 턴을 마친 뒤
  //        다음 프롬프트 전까지이고, toyAt은 쥐를 놓은 고양이 자리다
  // [이유] `failures`와 같이 늘기만 하는 횟수가 늘어난 메시지에만 반응한다 (specs/2026-12-06-work-rhythm.md D1·D3)
  // [의도] busy는 그 세션을 쉬지 않는 phase로 처음 본 표본의 시각이고, 쉬는 메시지를 받으면 지운다. 쉬지 않는 phase끼리 바뀌어도
  //        (생각 중 → 도구 실행 → 권한 대기) 그대로다
  // [이유] 오래 일하는 옆방을 60초 뒤에 구경한다 (specs/2026-12-06-neighbor-cats.md D3 "엔진이 그 세션을 쉬지 않는 phase로 처음 본
  //        때부터 센다"). 메시지에는 시각이 없어 그 뒤 첫 frame()의 시각으로 둔다
  private sessions = new Map<
    string,
    { view: SessionView; blink: boolean; bang: boolean; bangAt: number; perk: boolean; toy: boolean; toyAt: At | null; busy: number | null }
  >();
  private tabs: Tab[] = [];
  // [의도] 방과 짝짓지 못한 세션(stray)은 방들의 아래쪽에, 가려진 탭의 세션은 그 탭 머리에 한 마리로 보인다
  // [이유] 짝짓기는 제목 표식(handshake)으로만 하고 실패하면 엉뚱한 방에 붙이지 않기로, 가려진 탭은 탭마다 한 마리로
  //        사용자가 정했다 (specs/2026-12-04-wt-overlay-degradation.md D1·D3). 자리와 배율은 시작값이다 (같은 스펙 D6·D7)
  private strays = new Map<string, Standing & { palette: string; slot: number }>();
  private heads = new Map<string, Standing>();
  // [의도] 유휴 동작은 창(World)마다 한 번에 한 마리만 한다. idleDue는 다음 동작을 시킬 시각이고, 쉬는 방 고양이가 없거나
  //        누가 동작하는 동안에는 null이다
  // [이유] 웹뷰가 다시 그리는 비용은 넓이·마릿수와 무관해(초당 1회에 약 1%) 고양이마다가 아니라 창 단위로 세어야
  //        고양이가 늘어도 유휴 CPU가 같다. 사용자가 "창마다 평균 1분에 한 번"을 골랐다 (specs/2026-12-05-idle-acts.md D1·D6)
  private idleDue: number | null = null;
  // [의도] 차례를 하나 마친 뒤의 다음 차례는 짧은 간격(TUNING.idleChainGapMs)으로 오고, 쉬기 시작했을 때와 커서 반응·자리 비움·조르기·
  //        구경 뒤의 첫 차례는 지금처럼 TUNING.idleGapMs다. idleChain은 마지막으로 잡을 간격이 짧은 쪽인지이고, lastAct는 그 창이 마지막으로
  //        시킨 혼자 하는 동작이다(다음 차례에 같은 종류를 고르지 않는다)
  // [이유] 사용자가 "한 동작만 하거나 가만히 있다"고 해 쉬는 고양이 4마리 30분 평균 초당 1.5회 안에서 동작을 늘리기로 했다
  //        (specs/2026-12-09-livelier-resting-and-working-cats.md D1·D2, 유휴 동작 스펙 D1·D6을 바꿈). 반응이 끝난 뒤 45–75초를 새로 세는
  //        것(커서 근접 스펙 D6)과 깨어남·조르기 뒤의 간격은 그대로 두어야 해서 두 단으로 나눴다
  private idleChain = false;
  private lastAct: IdleAct | null = null;
  // [의도] 그 창의 바로 앞 차례가 짝 동작이었는지. 짝 동작도 잇따라 하지 않는다. 굴림은 그대로 굴리고 결과만 쓰지 않는다
  // [이유] 같은 두 마리가 10–20초 만에 다시 분할선으로 달려가면 "한 동작만 한다"로 보인다(2×2 30분 시드 1–24에서 두 번 잇따름 16번,
  //        세 번 2번). 굴리는 차례가 그대로라 짝이 잇따르지 않은 창의 동작은 전과 같다 (specs/2026-12-09-livelier-resting-and-working-cats.md D3)
  private lastPair = false;
  /** ask()로 시킨 유휴 동작이나 짝 동작, 글자 줄 건너뛰기. 다음 frame()에서 시작한다 */
  private asked = new Map<string, Asked>();
  // [의도] 세션마다 글자 줄을 내는 함수를 받아 둔다. 방 사각형이 바뀌면 엔진이 그 함수를 다시 불러 새 사각형의 글자 줄을 받는다.
  //        stamp는 받을 때마다 오르는 판 번호다
  // [이유] 글자 줄은 터미널 셀 단위로 오고 방 사각형·배율로 픽셀이 된다. 엔진은 터미널을 모르므로 그 계산은 호스트의 함수가 하고,
  //        호스트는 세션과 방의 짝을 기억하지 않아도 된다 (specs/2026-12-07-text-cat-tower.md D3)
  private ledges = new Map<string, { of: (rect: Rect) => Ledge[]; stamp: number }>();
  private stamp = 0;
  // [의도] 커서가 마지막으로 든 방과, 그 커서의 캔버스 가로 자리(px). 다른 쉬는 방 고양이의 눈길(D5)에 쓴다
  // [이유] 오버레이에 창 단위 값을 더하지 않고, 커서가 든 방의 `cursor`와 제자리로 엔진이 계산한다
  //        (specs/2026-12-06-cursor-follow.md D5). 커서가 창을 떠난 뒤 1초 동안은 마지막 자리를 본다
  private eye: { id: string; x: number } | null = null;
  // [의도] 창 단위 값: 자리 비움(absent)과 조르기 횟수(nudges). 처음 받은 조르기 횟수는 기준으로만 둔다. woke·nudged는 다음
  //        frame()에서 쉬는 고양이들에게 기지개·하품을 시킬지다
  // [이유] 오버레이가 PC 전체의 입력으로 정해 `rooms` 메시지에 싣는다. 조르기는 그 값이 늘어난 메시지에만 반응한다
  //        (specs/2026-12-06-work-rhythm.md D4·D5)
  private absent = false;
  private nudges: number | null = null;
  private woke = false;
  private nudged = false;
  private last = "[]";

  /**
   * rng는 0 이상 1 미만의 수를 돌려준다. 새 고양이의 품종을 고르는 데 쓴다.
   * terminal은 이 캔버스가 덮는 WT 창의 핸들이다. 주지 않으면 stray 세션을 그리지 않는다.
   * dice도 0 이상 1 미만의 수를 돌려준다. 유휴 동작의 때·고양이·종류·방향·거리를 고르는 데 쓰고, 주지 않으면 rng다.
   * 품종을 차례로 돌려 주는 호스트(플레이그라운드)의 순서가 유휴 동작 때문에 밀리지 않게 따로 받는다.
   */
  constructor(
    private atlas: SceneAtlas,
    private frameMs: Record<string, number>,
    private rng: () => number,
    private terminal?: number,
    private dice: () => number = rng,
  ) {}

  /** 처음 보는 방의 고양이. 입주 상자와 첫 상황은 부르는 쪽이 정한다. */
  private newcomer(t: number, rect: Rect | null, at: At, held: boolean, pets = 0): Cat {
    return {
      palette: this.pickBreed(), rect, at, held, droppedAt: -Infinity, fallFrom: null, bornAt: -Infinity, shrunkAt: -Infinity, blinkAt: -Infinity,
      shown: "A1", since: t, still: fresh(t), act: null, hold: null, cursor: null, movedAt: -Infinity, goneAt: -Infinity, speed: 0, near: null, nearSeen: -Infinity,
      restUntil: -Infinity, away: 0, dash: null, zoom: null, zoomRight: false, stay: null, homing: null, playedAt: t, pets, heartAt: -Infinity,
      typing: false, dozing: false, rouse: null, perkAt: -Infinity, perkX: 0, pace: null, ponder: null, tool: null, wall: null, brood: null, duet: null, watch: null,
      perch: null, climb: null, lift: 0, tower: null, bump: null, run: null, bumps: 0, lodge: lodge(),
    };
  }

  private pickBreed(): string {
    const breeds = Object.keys(this.atlas.palettes);
    return breeds[Math.floor(this.rng() * breeds.length)];
  }

  /**
   * 지금 보이는 방 전체와 가려진 탭을 알린다. 목록에 없는 방은 그리지 않는다.
   * presence는 같은 `rooms` 메시지의 창 단위 값이다. 주지 않으면 앞 값을 그대로 둔다.
   */
  setRooms(rooms: Room[], t: number, tabs: Tab[] = [], presence?: Presence): void {
    this.tabs = tabs;
    if (presence) {
      const away = presence.away ?? false;
      // 자리 비움이 풀리면 다음 frame()에서 졸던 고양이를 깨운다. 그 전에 다시 자리를 비우면 깨우지 않는다
      this.woke = away ? false : this.woke || this.absent;
      this.absent = away;
      const nudges = presence.nudges ?? 0;
      if (this.nudges !== null && nudges > this.nudges) this.nudged = true;
      this.nudges = nudges;
    }
    const hasNew = rooms.some((room) => !this.cats.has(room.runtime_id));
    const seen = new Set(rooms.map((room) => room.runtime_id));
    for (const [id, cat] of this.cats) {
      if (!seen.has(id)) {
        cat.rect = null;
        cat.act = null;
        cat.near = null;
        cat.cursor = null;
        // 보이지 않는 동안의 걸음은 본 적이 없다. 돌아오면 제자리에 있다
        cat.dash = null;
        cat.away = 0;
        cat.stay = null;
        cat.homing = null;
        cat.wall = null;
        // 짝 동작의 짝은 다음 frame()에서 짝이 보이지 않는 것을 보고 그만둔다
        cat.duet = null;
        cat.watch = null;
        cat.typing = false;
        cat.dozing = false;
        cat.rouse = null;
        // 글자 줄 위에 있던 고양이도 돌아오면 바닥의 제자리에 있다
        cat.perch = null;
        cat.climb = null;
        cat.lift = 0;
        cat.tower = null;
        cat.bump = null;
        cat.run = null;
        // 머물던 자세도 그만둔다. 돌아온 고양이는 제자리의 식빵 자세다 (specs/2026-12-09-livelier-resting-and-working-cats.md D6)
        cat.hold = null;
      }
    }
    const breeds = Object.keys(this.atlas.palettes);
    // [의도] 더한 고양이의 품종은 그 방 고양이의 품종을 뺀 것에서 고른다(품종이 하나뿐이면 그대로)
    // [이유] 세션 상태를 보여 주는 것은 방 고양이뿐이다. 같은 품종이 나란히 있으면 어느 쪽이 세션 고양이인지 가릴 수 없다
    //        (specs/2026-12-07-add-remove-objects-collision.md D10. 플레이그라운드에서 검은 고양이 둘이 나란히 앉아 알아챘다)
    const others = (own: string) => (breeds.length > 1 ? breeds.filter((breed) => breed !== own) : breeds);
    for (const { runtime_id, rect, at = HOME_AT, held = false, cursor = null, pets = 0, typing = false, extras = [] } of rooms) {
      const cat = this.cats.get(runtime_id);
      if (!cat) {
        const born = { ...this.newcomer(t, rect, at, held, pets), bornAt: t, shown: "C1" as const, typing };
        sync(born.lodge, extras, t, false, others(born.palette), runtime_id);
        this.cats.set(runtime_id, born);
        continue;
      }
      // 더한 고양이·소품을 목록에 맞춘다. 사라졌다 돌아온 방의 클릭 횟수는 치지 않는다(방 고양이의 클릭 ♥와 같다)
      sync(cat.lodge, extras, t, cat.rect !== null, others(cat.palette), runtime_id);
      cat.typing = typing;
      // [의도] 클릭 ♥는 보이던 방의 클릭 횟수가 늘었을 때만 띄운다. 처음 보는 방, 사라졌다 돌아온 방, 같은 값에는 띄우지 않는다
      // [이유] 방 목록은 상태라서 다른 방의 변화로도 다시 오고, 다시 붙은 엔진은 이미 쌓인 횟수를 받는다 (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D5)
      if (cat.rect && pets > cat.pets) cat.heartAt = t;
      cat.pets = pets;
      // 커서는 값이 바뀐 때만 센다. 같은 값이 다시 오면(다른 방의 변화로 온 방 목록) 움직인 것이 아니다
      if (cursor?.x !== cat.cursor?.x || cursor?.y !== cat.cursor?.y) {
        if (cursor) {
          // [의도] 커서의 빠르기는 앞 값에서 옮긴 거리(가로·세로 가운데 큰 쪽)를 그 사이 시간(TUNING.nearSpeedMs로 자름)으로 나눠
          //        칸/초로 잰다. 방에 막 든 커서는 0이다
          // [이유] 초당 6칸보다 빠른 커서에는 걷지 않고 고개만 돌린다 (specs/2026-12-06-cursor-follow.md D1)
          const [shortest, longest] = TUNING.nearSpeedMs;
          const ms = Math.max(shortest, Math.min(longest, t - cat.movedAt));
          const dots = cat.cursor ? Math.max(Math.abs(cursor.x - cat.cursor.x), Math.abs(cursor.y - cat.cursor.y)) : 0;
          cat.speed = (dots / this.atlas.cell / ms) * 1000;
          cat.movedAt = t;
        } else {
          cat.goneAt = t;
        }
        cat.cursor = cursor;
      }
      // 새 방이 생기면서 좁아졌으면 분할된 것이다. 분할선만 옮긴 것은 치지 않는다
      if (hasNew && cat.rect && (rect.w < cat.rect.w || rect.h < cat.rect.h)) cat.shrunkAt = t;
      // [의도] 쥐였다 놓인 고양이는 마지막으로 쥐였던 자리에서 새 자리까지 떨어진 뒤 착지한다. 두 자리의 높이가 같으면 착지만 한다
      // [이유] 사용자가 "놓으면 떨어지기"를 고르는 메뉴를 없애고 "항상 바닥에 위치함"을 골랐다
      //        (specs/2026-12-07-always-floor-no-gravity-menu.md D1·D2). 떨어질 자리(가로는 놓은 그대로, 세로는 바닥)는 오버레이의
      //        추적 스레드가 정해 `at`으로 보내고 그 사이만 엔진이 그린다(specs/2026-12-05-cat-gravity.md D9). 엔진은 바닥이
      //        어디인지 모른다. 사라졌다 돌아온 방은 그동안의 일을 본 적이 없으므로 치지 않는다
      if (cat.rect && !held && cat.held) {
        cat.droppedAt = t;
        cat.fallFrom = cat.at;
      }
      cat.rect = rect;
      cat.at = at;
      cat.held = held;
    }
  }

  apply(msg: BrokerMessage): void {
    if (msg.type === "snapshot") {
      // [의도] 스냅숏은 쥐를 새로 두지 않지만, 앞에 놓인 쥐는 그 세션의 프롬프트 횟수가 늘지 않았으면 놓인 자리 그대로 잇는다
      // [이유] 쥐는 그 세션의 `prompts`가 늘 때까지 둔다(specs/2026-12-06-work-rhythm.md D3). 브로커가 밀린 구독자를 끊어 ws가
      //        다시 붙으면 같은 값의 스냅숏이 오는데, 그때 지우면 다음 턴까지 돌아오지 않는다
      const before = this.sessions;
      this.sessions = new Map(
        msg.sessions.map((view) => {
          const old = before.get(view.session_id);
          const prompted = typeof view.prompts === "number" && typeof old?.view.prompts === "number" && view.prompts > old.view.prompts;
          const toy = old?.toy === true && !prompted;
          // 앞에서도 쉬지 않던 세션은 처음 본 시각을 잇는다. 스냅숏으로 처음 받은 세션은 받은 뒤 첫 frame()부터 센다
          const busy = view.phase !== "idle" ? (old?.busy ?? null) : null;
          return [view.session_id, { view, blink: false, bang: false, bangAt: -Infinity, perk: false, toy, toyAt: toy ? old.toyAt : null, busy }];
        }),
      );
      // 스냅숏에 없는 세션의 글자 줄은 버린다
      for (const id of [...this.ledges.keys()]) if (!this.sessions.has(id)) this.ledges.delete(id);
    } else if (msg.type === "session") {
      const before = this.sessions.get(msg.session_id);
      // 턴이 끝나 Idle로 돌아온 세션은 Idle로 처음 그려질 때 한 번 꼬리를 세운다(E1). 처음 보는 세션과 스냅숏은 하지 않는다
      const blink = msg.phase === "idle" && before !== undefined && (before.blink || before.view.phase !== "idle");
      // 실패 횟수가 늘어난 메시지에서만 `!`를 띄운다. 처음 보는 세션과 스냅숏, 값이 없는 메시지는 띄우지 않는다
      const failed = typeof msg.failures === "number" && typeof before?.view.failures === "number" && msg.failures > before.view.failures;
      // 프롬프트 횟수가 늘어난 메시지에서만 프롬프트 받기(E2)를 한다. 처음 보는 세션과 스냅숏, 값이 없는 메시지는 하지 않는다
      const prompted = typeof msg.prompts === "number" && typeof before?.view.prompts === "number" && msg.prompts > before.view.prompts;
      // [의도] 턴 횟수가 늘어난 메시지의 마지막 턴이 TUNING.toyTurnMs 이상이면 장난감 쥐를 두고, 프롬프트 횟수가 늘면 치운다
      // [이유] "2분 넘게 걸린 작업이 끝났을 때는 장난감 쥐를 물어다 입력줄 옆에 두고"(아이디어 2-2), 다음 프롬프트까지 둔다
      //        (specs/2026-12-06-work-rhythm.md D3). Esc 중단은 브로커가 턴으로 세지 않는다
      const turned = typeof msg.turns === "number" && typeof before?.view.turns === "number" && msg.turns > before.view.turns;
      const toy = !prompted && ((before?.toy ?? false) || (turned && (msg.turn_ms ?? 0) >= TUNING.toyTurnMs));
      this.sessions.set(msg.session_id, {
        view: msg, blink, bang: (before?.bang ?? false) || failed, bangAt: before?.bangAt ?? -Infinity,
        perk: (before?.perk ?? false) || prompted, toy, toyAt: toy ? (before?.toyAt ?? null) : null,
        busy: msg.phase !== "idle" ? (before?.busy ?? null) : null,
      });
    } else {
      this.sessions.delete(msg.session_id);
      this.ledges.delete(msg.session_id);
    }
  }

  // [의도] 세션의 글자 줄을 받는다. 엔진은 다음 frame()부터 그 세션이 쉬는 방에서 이 줄들을 발판으로 쓰고, 올라앉은 고양이의
  //        발밑 줄이 새 값에 없으면 내려오게 한다. null이면 그 세션의 글자 줄을 지운다
  // [이유] 글자 줄의 모양은 Claude Code 플러그인이 보내고 브로커가 ws로 넘긴다. 내용은 오지 않는다
  //        (specs/2026-12-07-text-cat-tower.md D1·D3). 세션이 사라지면(removed, 스냅숏에 없음) 엔진이 지운다
  /**
   * 세션 session_id의 화면에 있는 글자 줄을 알린다. of는 그 세션이 도는 방의 사각형(캔버스 픽셀)을 받아, 방의 왼쪽 위에서 잰
   * 픽셀 사각형들을 낸다. 방 사각형이 바뀌면 다시 불린다.
   */
  setLedges(session_id: string, of: ((rect: Rect) => Ledge[]) | null): void {
    if (of) this.ledges.set(session_id, { of, stamp: ++this.stamp });
    else this.ledges.delete(session_id);
  }

  /**
   * 방 runtime_id의 고양이에게 유휴 동작 kind를 시킨다. 다음 frame()에서 시작하고, 하던 고양이(짝 동작 포함)가 있으면 그만둔다.
   * 그때 그 고양이가 Idle(A2)이 아니거나 걸을 틈이 없는 방의 어슬렁이면 하지 않는다. 플레이그라운드가 동작을 보이려고 쓴다.
   * kind가 짝 동작(boop 코 인사, tap 앞발 톡)이면 그 고양이와 짝(좌우로 맞닿은 방의 쉬는 고양이, 제자리 높이 차이가 칸 한 변 이내)이
   * 함께 하고, 앞발 톡은 시킨 고양이가 앞발을 내민다. 짝이 없으면 하지 않는다 (specs/2026-12-06-neighbor-cats.md D1·D2).
   * kind가 climb이면 그 방의 글자 줄을 건너뛰어 올라가 눌러앉고, 이미 올라앉은 고양이는 다른 줄로 건너뛴다. 갈 줄이 없으면 하지
   * 않는다 (specs/2026-12-07-text-cat-tower.md D5).
   */
  ask(runtime_id: string, kind: Asked): void {
    this.asked.set(runtime_id, kind);
  }

  /**
   * 방 runtime_id에 더한 고양이 extra에게 동작 kind를 시킨다(dir은 -1 왼쪽, 1 오른쪽). 다음 frame()에서 시작하고, 바닥에 없거나
   * 고양이가 아니면 하지 않는다. 플레이그라운드가 충돌을 보이려고 쓴다 (specs/2026-12-07-add-remove-objects-collision.md D10)
   */
  tell(runtime_id: string, extra: number, kind: GuestActKind, dir?: -1 | 1): void {
    const cat = this.cats.get(runtime_id);
    if (cat) tell(cat.lodge, extra, kind, dir);
  }

  /**
   * 유휴 동작 하나를 시각 t에 시작하게 짠다. 어느 쪽으로도 가장 적은 걸음 수만큼 틈이 없는 방의 어슬렁·자리 옮기기는 null이다.
   * 끝난 뒤 머물 자세도 여기서 고른다.
   */
  private cast(kind: IdleAct, { cat, left, right }: Staged, t: number): Act | null {
    let dir: -1 | 1 = this.dice() < 0.5 ? -1 : 1;
    let act: Act;
    if (kind !== "amble" && kind !== "roam") act = { kind, since: t, dir, strides: 0 };
    else {
      // 글자 줄 위에서는 걸을 데가 없다
      if (cat.perch) return null;
      const [fewest, most] = TUNING.ambleStrides;
      const fits = (side: -1 | 1) => stridesIn(side < 0 ? left : right);
      if (fits(dir) < fewest) dir = dir < 0 ? 1 : -1;
      if (fits(dir) < fewest) return null;
      act = { kind, since: t, dir, strides: Math.min(fits(dir), fewest + Math.floor(this.dice() * (most - fewest + 1))) };
    }
    // [의도] TUNING.holdChance의 비율로, 동작을 마친 뒤 다음 차례까지 식빵 자세 대신 그 동작에 어울리는 자세로 머문다. 비율은 큰 쪽
    //        끝에서 잘라 난수가 늘 작은 값인 테스트는 전처럼 식빵 자세로 돌아간다
    // [이유] 사용자가 "늘 같은 자세로 서 있다"고 해 동작 뒤의 쉬는 자세를 다양하게 하기로 했다
    //        (specs/2026-12-09-livelier-resting-and-working-cats.md D6). 자세는 그림 한 장이라 머무는 동안 다시 그리지 않는다
    if (this.dice() >= 1 - TUNING.holdChance) act.then = this.holdAfter(kind, act.dir);
    return act;
  }

  // [의도] 머무는 자세는 하던 동작에서 이어진다. 눈길은 한쪽을 본 식빵, 깜빡임은 눈 감은 식빵, 드러눕기는 누운 채, 앞발·덮치기는
  //        그쪽을 보고 앉음, 그 밖(어슬렁·그루밍·기지개·두리번·하품)은 앉아서 정면이나 한쪽을 봄이다. 자리 옮기기는 앉음·옆보기·
  //        누움·온 쪽을 보는 식빵 가운데 하나다. sit_look 1번과 loaf_gaze 1번은 오른쪽을, flop_side는 머리가 왼쪽이다
  // [이유] specs/2026-12-09-livelier-resting-and-working-cats.md D6. 상태를 알리는 그림(꾹꾹이·킁킁·상자·졸기)은 쓰지 않는다(같은 스펙 D4)
  /** 동작 kind(보는 쪽 dir)를 마친 고양이가 머물 자세. */
  private holdAfter(kind: IdleAct, dir: -1 | 1): Hold {
    const sit = (side: number): Hold => (side === 0 ? { name: "sit_look", frame: 0, flip: false } : { name: "sit_look", frame: 1, flip: side < 0 });
    const lie: Hold = { name: "flop_side", frame: 0, flip: dir > 0 };
    const roll = this.dice();
    switch (kind) {
      case "gaze":
        return { name: "loaf_gaze", frame: roll < 0.5 ? 0 : 1, flip: false };
      case "blink":
        return { name: "loaf_blink", frame: 1, flip: false };
      case "flop":
        return lie;
      case "swat":
      case "pounce":
        return sit(dir);
      case "roam":
        if (roll < 0.25) return sit(0);
        if (roll < 0.5) return sit(dir);
        if (roll < 0.75) return lie;
        return { name: "loaf_gaze", frame: dir < 0 ? 1 : 0, flip: false };
      default:
        return sit(roll < 1 / 3 ? 0 : roll < 2 / 3 ? -1 : 1);
    }
  }

  /** 고양이가 글자 줄을 건너뛰어 오를 길. 지금 자리(바닥의 제자리나 올라앉은 자리)에서 갈 줄이 없으면 null이다. */
  private ascend({ cat, shelves, walls }: Staged, t: number): Climb | null {
    const from = cat.perch ?? FLOOR;
    const stops = route(from, shelves, walls, this.atlas.cell, () => this.dice());
    return stops.length > 0 ? climbOf(from, stops, t, walls.top) : null;
  }

  // [의도] 올라앉았거나 오르던 고양이가 그것을 그만둔다. 하던 제자리 동작·커서 바라보기·함께 하는 연출도 그만둔다. 그 뒤에는
  //        있던 자리에서 바닥으로 뛰어내린다(settle)
  // [이유] 발밑 줄이 사라졌는데 하던 동작을 이으면 뛰어내린 뒤 제자리에서 남은 동작을 하거나, 바라보던 자리(줄 위의 가로 자리)의
  //        바닥에 그려져 순간이동한다 (specs/2026-12-07-text-cat-tower.md D6)
  private unseat(cat: Cat): void {
    cat.perch = null;
    cat.climb = null;
    cat.act = null;
    cat.rouse = null;
    if (cat.near) cat.nearSeen = cat.movedAt;
    cat.near = null;
  }

  /** 방 rect에 있는 고양이 cat의 세션 session_id의 글자 줄을 제자리(칸의 왼쪽 위가 homeX, homeY)에서 잰 도트로 낸다. */
  private towerOf(cat: Cat, session_id: string, rect: Rect, homeX: number, homeY: number, scale: number): Shelf[] {
    const source = this.ledges.get(session_id);
    if (!source) {
      cat.tower = null;
      return NO_SHELVES;
    }
    // 글자 줄의 판, 방 사각형, 제자리, 배율이 그대로면 다시 계산하지 않는다
    const key = `${source.stamp} ${rect.x} ${rect.y} ${rect.w} ${rect.h} ${homeX} ${homeY} ${scale}`;
    if (cat.tower?.key !== key) {
      cat.tower = { key, shelves: shelvesOf(source.of(rect), homeX - rect.x, homeY + this.atlas.floor * scale - rect.y, scale) };
    }
    return cat.tower.shelves;
  }

  /**
   * 짝 동작을 하던 고양이와 구경하던 고양이가 그만둔다. 있던 자리를 지금 방의 벽 안으로 자른 데서 시각 t부터 제자리로 달려 돌아온다.
   * 빠르기는 달려 돌아오기(settle)와 같고(상한 없음, specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2), 그리는 횟수는 벽까지
   * 달려간 것과 같이 묶는다 (specs/2026-12-06-neighbor-cats.md D6)
   */
  private quit({ cat, left, right }: Staged, t: number): void {
    cat.duet = null;
    cat.watch = null;
    cat.away = Math.max(Math.min(0, -left), Math.min(Math.max(0, right), cat.away));
    if (cat.away === 0) return;
    cat.dash = { from: cat.away, since: t, ms: runMs(cat.away), stepped: true };
  }

  /** 반응하지 않은 커서가 이 고양이의 방에 있어 react()가 곧 반응을 시작할지. */
  private wantsCursor(cat: Cat, t: number): boolean {
    return cat.cursor !== null && cat.movedAt > cat.nearSeen && t - cat.movedAt < TUNING.nearBoredMs && t >= cat.restUntil;
  }

  /** ready 가운데 짝이 될 수 있는 두 마리들(왼쪽 방, 오른쪽 방). 좌우로 맞닿은 방이고 제자리 높이 차이가 칸 한 변(size px) 이내다. */
  private couples(ready: Staged[], size: number): [Staged, Staged][] {
    return ready.flatMap((west) =>
      ready
        .filter((east) => wallSide(west.rect, east.rect, TUNING.neighborGapPx) === 1 && Math.abs(west.homeY - east.homeY) <= size)
        .map((east): [Staged, Staged] => [west, east]),
    );
  }

  // [의도] 짝 동작은 두 고양이가 같은 표본에 함께 시작한다. 왼쪽 방 고양이는 오른쪽 벽, 오른쪽 방 고양이는 왼쪽 벽으로 달려가고,
  //        둘 다 닿은 때(늦게 닿는 쪽)부터 TUNING.pairMs 동안 한다. 앞발 톡은 tapper가 앞발을 내밀고 짝은 그쪽을 보고 앉는다
  // [이유] specs/2026-12-06-neighbor-cats.md D2. 달려가는 빠르기는 달려 돌아오기·벽 두들기기와 같고 걸리는 시간의 상한은 없다
  //        (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2)
  /** 짝 [west, east]에게 짝 동작 kind를 시각 t에 시작하게 한다. */
  private pairUp([west, east]: [Staged, Staged], kind: PairKind, tapper: string | null, t: number): void {
    const run = ({ cat, left, right }: Staged, side: -1 | 1) => runTo(side, cat.away, side < 0 ? Math.min(0, -left) : Math.max(0, right), t);
    const toRight = run(west, 1);
    const toLeft = run(east, -1);
    const actAt = t + Math.max(toRight.ms, toLeft.ms);
    const endAt = actAt + TUNING.pairMs;
    const role = (id: string) => (kind === "boop" ? "boop" : id === tapper ? "tap" : "look");
    west.cat.duet = { role: role(west.id), mate: east.id, run: toRight, actAt, endAt };
    east.cat.duet = { role: role(east.id), mate: west.id, run: toLeft, actAt, endAt };
    west.cat.hold = null;
    east.cat.hold = null;
  }

  // [의도] 이웃 고양이끼리 하는 것을 잇거나 그만두게 하고, 오래 일하는 옆방의 구경을 시작한다. 짝 동작은 다 했거나(endAt), 둘 가운데
  //        하나라도 쉬지 않게 되거나(세션 상태 변화, 옆방 구경, 쥠, `!`), 타자를 치거나, 그 방에 커서가 들어오거나 움직이거나, 짝이
  //        보이지 않거나 그쪽 벽의 이웃이 아니게 되면 둘 다 그만둔다. 구경은 그 방이 쉬거나(세션이 없어짐 포함) 그쪽 벽의 이웃이 아니게
  //        되거나, 구경하는 고양이에게 같은 것들이 오면 그만둔다. 그만둔 고양이는 있던 자리를 지금 방의 벽 안으로 자른 데서 제자리로
  //        달려 돌아온다(settle)
  // [이유] specs/2026-12-06-neighbor-cats.md D2·D3 "둘 가운데 하나라도 세션 상태가 바뀌거나 쥐이거나 커서·타자·`!`가 오면 둘 다 그 자리에서
  //        그만두고 달려 돌아온다", "이웃이 쉬게 되면 달려 돌아온다". 커서는 그 고양이가 반응할 수 있을 때만 친다(드러누운 뒤 60초는
  //        반응하지 않으므로 끊지 않는다. 끊으면 달려 돌아온 뒤 곧바로 다시 가기를 되풀이한다)
  private neighbors(staged: Staged[], t: number): void {
    const gap = TUNING.neighborGapPx;
    const keeps = (one: Staged | undefined, since: number) =>
      one !== undefined && one.shown === "A2" && !one.bang && !one.cat.typing && !(one.cat.movedAt > since && t >= one.cat.restUntil);
    for (const one of staged) {
      const duet = one.cat.duet;
      if (!duet) continue;
      const mate = staged.find((other) => other.id === duet.mate);
      const paired = mate !== undefined && mate.cat.duet?.mate === one.id && wallSide(one.rect, mate.rect, gap) === duet.run.side;
      // 두 고양이는 같은 것을 보므로 한 표본에 함께 그만둔다. 먼저 그만둔 쪽의 짝은 paired가 거짓이 된다
      if (t < duet.endAt && paired && keeps(one, duet.run.since) && keeps(mate, duet.run.since)) continue;
      this.quit(one, t);
    }
    // [의도] 구경하던 방이 쉬어도 같은 쪽 벽에 맞닿아 오래 바쁜 다른 방이 있으면 그 방으로 바꿔 벽에 머문다. 자리 비움이 시작되면
    //        구경을 그만두고 달려 돌아와 존다
    // [이유] 벽 두들기기(specs/2026-12-06-work-variety.md D4)처럼 쪽 단위로 이어야 키 큰 방 옆에 쌓인 두 방에서 헛걸음하지 않는다
    //        (specs/2026-12-06-neighbor-cats.md D2·D3). 자리 비움 동안 쉬는 고양이는 존다(specs/2026-12-06-work-rhythm.md D4, 답)
    for (const one of staged) {
      const watch = one.cat.watch;
      if (!watch) continue;
      const there = (room: Staged | undefined): room is Staged =>
        room !== undefined && room.busy !== null && wallSide(one.rect, room.rect, gap) === watch.run.side;
      let busy = there(staged.find((other) => other.id === watch.room));
      if (!busy) {
        const other = staged.find((room) => there(room) && t >= room.busy! + TUNING.watchBusyMs);
        if (other) {
          one.cat.watch = { ...watch, room: other.id };
          busy = true;
        }
      }
      if (!busy || this.absent || !keeps(one, watch.run.since)) this.quit(one, t);
    }
    // [의도] 좌우로 맞닿은 옆방의 세션이 쉬지 않은 지 TUNING.watchBusyMs가 되면, 그 옆방의 쉬는 고양이(D1의 쉬는 조건, 높이는 보지
    //        않음)가 그쪽 벽까지 달려가 앉는다. 양쪽이 다 그러면 먼저 바빠진 쪽(같으면 왼쪽)이고, 시작할 때 한 번 정한다. 반응할 커서가
    //        있으면 커서에 먼저 반응하고, 그만둔 뒤 달려 돌아오는 동안에는 새로 가지 않아 제자리에 닿은 다음에 이웃이 아직 바쁘면 다시 간다
    // [이유] specs/2026-12-06-neighbor-cats.md D3. 위아래 이웃(D4)은 wallSide가 0이다. 자리 비움 동안 쉬는 고양이는 졸고(D1의 "졸기
    //        없음"), 돌아온 표본의 졸던 고양이는 기지개가 먼저다(specs/2026-12-06-work-rhythm.md D4, 답. 그 표본에는 absent가 이미 거짓이고
    //        dozing은 아직 참이다). 수면·창 하단·탭 머리 고양이는 staged에 A2로 오지 않는다
    if (this.absent) return;
    for (const one of staged) {
      const { cat } = one;
      if (one.shown !== "A2" || one.bang || cat.away !== 0 || cat.dash || cat.homing || cat.rouse || cat.typing || cat.dozing) continue;
      if (cat.act || cat.near || cat.duet || cat.watch || cat.stay !== null || this.wantsCursor(cat, t)) continue;
      // 글자 줄 위에 있거나 건너뛰는 고양이는 구경하러 내려오지 않는다 (specs/2026-12-07-text-cat-tower.md D7, 가정)
      if (cat.perch || cat.climb || cat.lift !== 0) continue;
      let best: { room: Staged; side: -1 | 1; busy: number } | null = null;
      for (const room of staged) {
        const side = wallSide(one.rect, room.rect, gap);
        if (side === 0 || room.busy === null || t < room.busy + TUNING.watchBusyMs) continue;
        if (!best || room.busy < best.busy || (room.busy === best.busy && side < best.side)) best = { room, side, busy: room.busy };
      }
      if (!best) continue;
      const to = best.side < 0 ? Math.min(0, -one.left) : Math.max(0, one.right);
      cat.watch = { room: best.room.id, run: runTo(best.side, cat.away, to, t) };
      cat.hold = null;
    }
  }

  /**
   * 하던 유휴 동작을 잇거나 그만두게 하고, 때가 되면 쉬는 고양이 한 마리(짝이 있으면 비율대로 짝 두 마리)에게 새로 시킨다.
   * size는 고양이 칸 한 변의 캔버스 픽셀 수다.
   */
  private direct(staged: Staged[], t: number, size: number): void {
    this.neighbors(staged, t);
    // `!`가 뜬 고양이는 하지 않는다. 유휴 동작의 그림에는 `!`의 자리가 없다
    const resting = staged.filter(({ shown, bang }) => shown === "A2" && !bang);
    // 새 동작은 제자리에 있는 고양이에게만 시킨다. 달려 돌아오는 고양이는 도착한 뒤에 한다. 걸어 돌아가는 고양이는 마지막 걸음에서
    // 제자리에 서 있어도 아직 그 차례의 동작 중이다
    // [의도] 타자를 치는 방의 쉬는 고양이에게는 새 유휴 동작을 시키지 않는다. 하던 동작은 마친 뒤에 지켜본다
    // [이유] 지켜보는 도중 유휴 동작이 끼어들어 지켜보기가 끊겼다(실제 창, specs/2026-12-06-work-rhythm.md D2)
    // 짝 동작을 하거나 바쁜 이웃을 구경하는 고양이도 새 동작을 하지 않는다 (specs/2026-12-06-neighbor-cats.md D3). 칸보다 좁은 방에서는
    // 벽에 닿아도 제자리라 away만으로는 가르지 못한다
    // 글자 줄 위에 올라앉은 고양이는 그 자리에서 새 동작을 한다. 건너뛰는 중이거나 뛰어내리는 고양이는 다 한 뒤에 한다
    // (specs/2026-12-07-text-cat-tower.md D5)
    const ready = resting.filter(
      ({ cat }) =>
        (cat.perch !== null || (cat.away === 0 && cat.lift === 0)) &&
        !cat.climb && !cat.dash && !cat.homing && !cat.rouse && !cat.typing && !cat.duet && !cat.watch,
    );
    for (const { cat } of staged) {
      if (!cat.homing) continue;
      if (t >= cat.homing.since + homeMs(cat.homing.from, this.frameMs)) {
        cat.homing = null;
        cat.away = 0;
      } else if (!resting.some((other) => other.cat === cat)) {
        // 걸어 돌아가다 세션 상태가 바뀌었거나 `!`·옆방 구경이 되었으면 있던 자리에서 달려 돌아온다 (settle)
        cat.homing = null;
      }
    }
    for (const { cat, left, right } of staged) {
      if (!cat.act) continue;
      if (t >= cat.act.since + actMs(cat.act, this.frameMs)) {
        // 끝까지 한 동작은 제자리에서 끝난다. 글자 줄 위에서 한 동작은 그 줄 위에서 끝난다
        // [의도] 자리 옮기기는 걸어간 자리에서 끝나 그 자리에 눌러앉는다. 그 뒤는 놀고 난 뒤 눌러앉은 고양이와 같다
        // [이유] specs/2026-12-09-livelier-resting-and-working-cats.md D5. 다음 차례에 걸어서 돌아가고(아래 squatter), 상태가 바뀌거나
        //        `!`가 뜨면 달려 돌아온다(settle, specs/2026-12-06-cursor-follow.md D3)
        if (cat.act.kind === "roam" && !cat.perch) {
          const to = roamTo(cat.act, left, right);
          cat.away = to;
          cat.stay = to === 0 ? null : to;
        } else if (!cat.perch) cat.away = 0;
        // 끝까지 한 동작만 고른 자세로 머문다 (D6)
        cat.hold = cat.act.then ?? null;
        cat.act = null;
      } else if (!resting.some((other) => other.cat === cat)) {
        // [의도] 세션 상태가 바뀌었거나 옆방을 구경하거나 쥐였으면 하던 동작을 끝까지 하지 않고 그만둔다
        // [이유] 상태 표시가 유휴 동작 때문에 늦어지면 안 된다 (specs/2026-12-05-idle-acts.md D4). 걷다 만 고양이는
        //        있던 자리에서 달려 돌아온다 (settle)
        cat.act = null;
      }
    }
    for (const { cat } of staged) {
      if (!cat.climb) continue;
      if (t >= cat.climb.since + climbMs(cat.climb, this.frameMs)) {
        // 다 오르면 마지막 줄에 눌러앉는다
        cat.perch = cat.climb.hops[cat.climb.hops.length - 1].to;
        cat.climb = null;
      } else if (!resting.some((other) => other.cat === cat)) {
        // 세션 상태가 바뀌었거나 `!`·옆방 구경·쥠이 되면 오르다 말고 있던 자리에서 뛰어내린다 (settle)
        cat.climb = null;
      }
    }
    for (const { cat } of staged) {
      // 함께 하는 연출도 끝까지 했거나, 세션 상태가 바뀌었거나 `!`·옆방 구경·쥠이 되면 그만둔다
      if (cat.rouse && (t >= cat.rouse.since + rouseMs(cat.rouse, this.frameMs) || !resting.some((other) => other.cat === cat))) cat.rouse = null;
    }
    for (const [id, kind] of this.asked) {
      const actor = ready.find((other) => other.id === id);
      // 글자 줄 건너뛰기는 그 고양이가 갈 줄이 있을 때만 한다
      const climb = actor && kind === "climb" ? this.ascend(actor, t) : null;
      // 짝 동작은 시킨 고양이가 든 짝이 있을 때만 한다. 커서에 반응하는 고양이와 글자 줄 위의 고양이는 짝이 되지 않는다
      const couple =
        actor && isPair(kind) ? this.couples(ready.filter(({ cat }) => !cat.near && !cat.perch), size).find((two) => two.includes(actor)) : undefined;
      const act = actor && kind !== "climb" && !isPair(kind) ? this.cast(kind, actor, t) : null;
      if (!act && !couple && !climb) continue;
      // [의도] 시킨 동작을 시작하면 하던 유휴 동작과 걸어 돌아가기, 짝 동작을 그만둔다. 걷다 만 고양이는 있던 자리에서 달려 돌아온다 (settle)
      // [이유] 유휴 동작은 창마다 한 번에 한 마리만 하고(specs/2026-12-05-idle-acts.md D1), 눌러앉았던 고양이가 걸어 돌아가는 것은
      //        그 차례의 동작이다 (specs/2026-12-06-cursor-follow.md D3). 짝 동작은 그 차례 하나다 (specs/2026-12-06-neighbor-cats.md D1)
      for (const one of staged) {
        one.cat.act = null;
        one.cat.homing = null;
        if (one.cat.duet) this.quit(one, t);
      }
      if (climb) this.embark(actor!.cat, climb);
      else if (act) this.begin(actor!.cat, act);
      else this.pairUp(couple!, kind as PairKind, kind === "tap" ? id : null, t);
    }
    this.asked.clear();

    // [의도] 자리 비움이 풀리면 졸던 쉬는 고양이가 모두 기지개를 켜고, 조르기 횟수가 늘면 쉬는 고양이가 모두 하품한 뒤 기지개를
    //        켠다. 동작·커서 반응·달려·걸어 돌아오기 중인 고양이는 하지 않는다. 끝나면 다음 유휴 동작까지의 간격을 새로 센다
    // [이유] 여러 마리가 함께 하는 것은 "창마다 한 마리"(specs/2026-12-05-idle-acts.md D1)와 다르지만 돌아올 때·50분에 한 번뿐이라
    //        유휴 CPU에 들지 않는다 (specs/2026-12-06-work-rhythm.md D4·D5)
    let roused = false;
    for (const kind of ["wake", "yawn"] as const) {
      if (kind === "wake" ? !this.woke || this.absent : !this.nudged) continue;
      for (const { cat } of resting) {
        if (cat.act || cat.near || cat.dash || cat.homing || cat.rouse || cat.duet || cat.watch || cat.climb || (kind === "wake" && !cat.dozing)) continue;
        cat.rouse = { kind, since: t, dir: this.dice() < 0.5 ? -1 : 1 };
        cat.hold = null;
        roused = true;
      }
    }
    this.woke = false;
    this.nudged = false;
    if (roused) {
      this.idleDue = null;
      this.idleChain = false;
    }

    if (this.absent) {
      // [의도] 자리 비움 동안에는 새 유휴 동작을 시키지 않는다(눌러앉은 고양이의 걸어 돌아가기 포함). 돌아오면 간격을 새로 센다
      // [이유] specs/2026-12-06-work-rhythm.md D4. 졸기는 1분 멈춤 시계를 다시 세지 않으므로 그 뒤로는 다시 그리지 않는다
      this.idleDue = null;
      this.idleChain = false;
    } else if (resting.every(({ cat }) => cat.watch)) {
      // 쉬는 고양이가 다시 생기면 그때부터 간격을 새로 센다. 방금 일을 마친 고양이가 곧바로 돌아다니지 않는다.
      // 바쁜 이웃을 구경하는 고양이는 유휴 동작을 하지 않으므로 세지 않는다. 구경을 마치면 그때부터 센다 (specs/2026-12-06-neighbor-cats.md D3)
      this.idleDue = null;
      this.idleChain = false;
    } else if (!staged.some(({ cat }) => cat.act || cat.near || cat.homing || cat.rouse || cat.duet || cat.climb)) {
      // [의도] 그 창의 다음 유휴 동작 차례에는 눌러앉은 고양이가 먼저 어슬렁 빠르기로 걸어서 제자리로 돌아간다. 그것이 그 차례의 동작이다
      // [이유] 사용자가 "잠깐 눌러앉았다 돌아감"을 골랐다 (specs/2026-12-06-cursor-follow.md D3)
      const squatter = resting.find(({ cat }) => cat.stay !== null && !cat.dash);
      if (this.idleDue === null) {
        // [의도] 짝 동작·구경을 마치거나 그만두고 달려 돌아오는 고양이가 있으면 간격은 다 돌아오는 시각부터 센다. 그래도 시각은
        //        지금 잡는다
        // [이유] 짝 동작은 둘 다 제자리에 달려 돌아와서 끝난다(specs/2026-12-06-neighbor-cats.md D2, specs/2026-12-05-idle-acts.md A3의
        //        "한 동작이 끝난 뒤 다음 동작까지 45초 이상"). 돌아온 뒤로 미뤄 잡으면, 돌아온 표본에 모든 고양이가 멈춰 next가
        //        무한대가 되어 next에만 깨어나는 오버레이 호스트에서 유휴 동작이 다시 오지 않았다(실제 창)
        const back = Math.max(t, ...staged.map(({ cat }) => (cat.dash?.stepped ? cat.dash.since + cat.dash.ms : t)));
        // 차례를 마친 뒤면 짧은 간격, 쉬기 시작했거나 반응·자리 비움·조르기·구경 뒤의 첫 차례면 긴 간격이다 (D1)
        const [soonest, latest] = this.idleChain ? TUNING.idleChainGapMs : TUNING.idleGapMs;
        this.idleDue = back + soonest + this.dice() * (latest - soonest);
      } else if (t >= this.idleDue && squatter) {
        squatter.cat.homing = { from: squatter.cat.stay!, since: t };
        squatter.cat.stay = null;
        squatter.cat.hold = null;
        this.idleDue = null;
        this.idleChain = true;
        this.lastPair = false;
      } else if (t >= this.idleDue && ready.length > 0) {
        // [의도] 그 차례에 짝이 있으면 TUNING.pairChance의 비율로 혼자 하는 동작 대신 짝 동작을 한다. 짝·종류·앞발을 내미는 쪽은 유휴
        //        동작의 난수(dice)로 고른다. 짝이 없으면 난수를 더 굴리지 않는다
        // [이유] specs/2026-12-06-neighbor-cats.md D1·D2. 짝 동작은 그 차례 하나로 세어 창의 다시 그리기가 늘지 않는다(D6). 짝이 없는 창은
        //        난수의 차례가 전과 같아 유휴 동작이 전과 같다. 비율은 큰 쪽 끝에서 잘라(1 − 비율 이상) 난수가 늘 작은 값인 테스트는 전처럼
        //        혼자 하는 동작이다(눌러앉기의 squatChance와 같은 방식)
        // 글자 줄 위의 고양이는 짝이 되지 않는다 (specs/2026-12-07-text-cat-tower.md D7, 가정)
        const couples = this.couples(ready.filter(({ cat }) => !cat.perch), size);
        // 바로 앞 차례가 짝 동작이었으면 굴림이 커도 혼자 하는 동작을 한다 (lastPair)
        if (couples.length > 0 && this.dice() >= 1 - TUNING.pairChance && !this.lastPair) {
          const couple = couples[Math.floor(this.dice() * couples.length)];
          const kind: PairKind = this.dice() < 0.5 ? "boop" : "tap";
          this.pairUp(couple, kind, kind === "tap" ? couple[this.dice() < 0.5 ? 0 : 1].id : null, t);
          this.lastPair = true;
        } else {
          const actor = ready[Math.floor(this.dice() * ready.length)];
          this.lastPair = false;
          // [의도] 고른 고양이의 방에 글자 줄이 있으면 TUNING.perchChance의 비율로 혼자 하는 동작 대신 글자 줄을 건너뛰어 올라가
          //        눌러앉는다. 이미 올라앉은 고양이는 다른 줄로 건너뛴다. 갈 줄이 없으면 혼자 하는 동작을 한다(줄 위에서는 어슬렁을
          //        뺀다). 글자 줄이 없는 방에서는 난수를 더 굴리지 않는다
          // [이유] 사용자가 "작업을 안할때 고양이가 글자를 캣 타워 마냥 밟으면서 여기저기 이동"을 바랐고 "올라가서 눌러앉기"를
          //        골랐다(specs/2026-12-07-text-cat-tower.md D2·D5). 유휴 동작 차례 하나로 세어 창의 다시 그리기가 늘지 않는다.
          //        비율은 큰 쪽 끝에서 잘라(pairChance·squatChance와 같은 방식) 글자 줄이 없는 창은 난수의 차례가 전과 같다
          const climb = actor.shelves.length > 0 && this.dice() >= 1 - TUNING.perchChance ? this.ascend(actor, t) : null;
          if (climb) {
            this.embark(actor.cat, climb);
          } else {
            const canWalk = !actor.cat.perch && Math.max(stridesIn(actor.left), stridesIn(actor.right)) >= TUNING.ambleStrides[0];
            // [의도] 그 창이 바로 앞 차례에 시킨 종류는 고르지 않는다. 난수는 더 굴리지 않는다
            // [이유] 같은 동작이 잇따르면 "한 동작만 한다"로 보인다 (specs/2026-12-09-livelier-resting-and-working-cats.md D3)
            const kinds = IDLE_ACTS.filter((kind) => (kind !== "amble" && kind !== "roam") || canWalk).filter(
              (kind, _, all) => kind !== this.lastAct || all.length === 1,
            );
            let roll = this.dice() * kinds.reduce((sum, kind) => sum + TUNING.idleActWeights[kind], 0);
            const kind = kinds.find((each) => (roll -= TUNING.idleActWeights[each]) < 0) ?? kinds[kinds.length - 1];
            const act = this.cast(kind, actor, t);
            if (act) {
              this.begin(actor.cat, act);
              this.lastAct = kind;
            }
          }
        }
        this.idleDue = null;
        this.idleChain = true;
      }
    }
  }

  /** 고양이가 길 climb을 오르기 시작한다. 오르는 동안의 자리는 길이 정하므로 올라앉은 자리는 비운다. */
  private embark(cat: Cat, climb: Climb): void {
    cat.climb = climb;
    cat.perch = null;
    cat.act = null;
    cat.hold = null;
  }

  /** 고양이가 유휴 동작 act를 시작한다. 머물던 자세는 그만둔다 (specs/2026-12-09-livelier-resting-and-working-cats.md D6). */
  private begin(cat: Cat, act: Act): void {
    cat.act = act;
    cat.hold = null;
  }

  // [의도] 글자 줄 위에 올라앉은 고양이에게는 커서의 세로 자리를 그려진 칸에서 잰 값으로 바꿔 준다
  // [이유] 방 목록의 `cursor`는 제자리 칸의 왼쪽 위에서 잰다. 올라앉은 고양이의 칸은 그만큼 위에 있어, 그대로 쓰면 칸 위에 올려 둔
  //        커서의 ♥가 바닥의 빈 제자리에서 뜬다 (specs/2026-12-07-text-cat-tower.md D7)
  private pointer(cat: Cat, left: number, right: number): Pointer {
    const cursor = cat.cursor && cat.perch ? { x: cat.cursor.x, y: cat.cursor.y + cat.perch.lift } : cat.cursor;
    return { cursor, movedAt: cat.movedAt, goneAt: cat.goneAt, speed: cat.speed, left, right, cell: this.atlas.cell };
  }

  // [의도] 반응을 시작할 때마다 유휴 동작의 난수(dice)로 기분을 굴린다. 마지막으로 논 뒤 TUNING.moodBoostMs마다 따라오기 비중에
  //        1을 더한다(많아야 TUNING.moodBoostMax)
  // [이유] 사용자가 변덕(아이디어 1-2)을 골랐다 (specs/2026-12-06-cursor-follow.md D2)
  private mood(cat: Cat, t: number): Mood {
    const { follow, look, snub } = TUNING.moodWeights;
    const boost = Math.min(TUNING.moodBoostMax, Math.floor((t - cat.playedAt) / TUNING.moodBoostMs));
    const weights: [Mood, number][] = [["follow", follow + boost], ["look", look], ["snub", snub]];
    let roll = this.dice() * weights.reduce((sum, [, weight]) => sum + weight, 0);
    return weights.find(([, weight]) => (roll -= weight) < 0)?.[0] ?? "snub";
  }

  // [의도] 쉬는 방 고양이만 커서에 반응하고, 유휴 동작을 하는 고양이는 동작을 마친 뒤에 반응한다. 반응하는 동안에는 그 창에서
  //        새 유휴 동작을 시키지 않고, 끝나면 간격을 새로 센다. 상태가 바뀌면 그만두고, 다가가 있던 고양이는 달려 돌아온다(settle)
  // [이유] 반응은 상황이 아니라 Idle 위의 연출이다(specs/2026-12-06-cursor-proximity.md D2·D6). 커서를 움직여야만 반응하고
  //        놓아 둔 커서에는 다시 반응하지 않는다(같은 스펙 D8)
  /** 커서에 반응하는 고양이의 단계를 넘기고, 움직인 커서가 든 쉬는 고양이에게 새로 반응을 시킨다. 이번에 반응을 끝낸 고양이가 있는지 낸다. */
  private react(staged: Staged[], t: number): boolean {
    let ended = false;
    for (const { cat, shown, bang, left, right } of staged) {
      // 짝 동작·구경 중인 고양이는 커서가 오면 그만두고(neighbors) 달려 돌아온 뒤에 반응한다
      // 글자 줄을 건너뛰는 고양이는 다 오른 뒤에 반응한다
      if (shown !== "A2" || bang || cat.act || cat.homing || cat.rouse || cat.duet || cat.watch || cat.climb) {
        if (cat.near) cat.nearSeen = cat.movedAt;
        cat.near = null;
        continue;
      }
      // 달려 돌아오는 고양이는 도착한 뒤에 알아챈다. 눌러앉은 고양이는 그 자리에서 알아챈다
      // 글자 줄 위에 올라앉은 고양이도 그 자리에서 알아챈다
      const settled = (cat.away === 0 && cat.lift === 0) || cat.stay !== null || cat.perch !== null;
      if (
        !cat.near && cat.cursor && cat.movedAt > cat.nearSeen && t - cat.movedAt < TUNING.nearBoredMs && settled && !cat.dash && t >= cat.restUntil
      ) {
        if (cat.perch) {
          // [의도] 글자 줄 위에 올라앉은 고양이는 내려오지 않고 그 자리에서 커서를 바라보기만 한다. 기분과 눌러앉기를 굴리지 않는다
          // [이유] 줄 위에서는 걸을 데가 없다. 묻지 않고 둔 규칙이다 (specs/2026-12-07-text-cat-tower.md D7, 가정)
          cat.near = notice(t, cat.perch.x, "look", false);
        } else {
          const mood = this.mood(cat, t);
          const stay = this.dice() >= 1 - TUNING.squatChance;
          cat.near = notice(t, cat.stay ?? 0, mood, stay);
          cat.stay = null;
        }
        cat.nearSeen = cat.movedAt;
        cat.hold = null;
        this.idleDue = null;
        this.idleChain = false;
      }
      if (!cat.near) continue;
      const step = advance(cat.near, this.pointer(cat, left, right), t, this.frameMs);
      // 글자 줄 위의 고양이는 걸어 돌아갈 차례가 되면 걷지 않고 그 자리에서 반응을 끝낸다
      const near = cat.perch && step.near?.phase === "walk" ? null : step.near;
      const x = step.x;
      cat.near = near;
      if (near && playing(near)) cat.playedAt = t;
      // [의도] 드러누우면 그때부터 TUNING.flopMs 동안은 반응이 끊겨도(세션 상태 변화, 방 숨김, 쥠) 새 반응을 시작하지 않는다
      // [이유] 20초 넘게 논 고양이는 드러눕고 60초 동안 커서에 반응하지 않는다 (specs/2026-12-06-cursor-follow.md D2).
      //        드러누운 단계로만 두면 반응이 끊길 때 함께 사라졌다
      if (near?.phase === "flop") cat.restUntil = near.since + TUNING.flopMs;
      if (!near) {
        // 반응은 제자리에서 끝나거나(걸어 돌아온 뒤, 또는 제자리에서 바라보다가) 놀고 난 자리에 눌러앉아 끝난다
        cat.nearSeen = cat.movedAt;
        cat.away = x;
        if (!cat.perch) cat.stay = x === 0 ? null : x;
        ended = true;
      }
    }
    return ended;
  }

  // [의도] 방에 더한 고양이·소품이 있으면 방 고양이가 갈 수 있는 데를 벽이 아니라 "그쪽의 것들을 벽까지 밀어붙인 곳"까지로 줄인다.
  //        방 고양이의 걷기·달리기 각본은 모두 이 값을 벽까지의 거리로 받아, 걸어가는 만큼 앞의 것을 밀다가 그 줄이 벽에 닿으면
  //        멈춘다. 지금 서 있는 자리는 늘 갈 수 있는 데로 친다(줄이 갑자기 늘어도 순간이동하지 않는다). 더한 것이 없으면 벽 그대로다
  // [이유] 사용자가 "기본적으로 옆으로 밀려 나란히"를 골랐다 (specs/2026-12-07-add-remove-objects-collision.md D6·D7). 각본을
  //        하나하나 고치지 않고 벽까지의 거리만 바꿔, 더한 것이 없는 방의 그림은 전과 같다
  /** 제자리의 고양이 칸에서 방의 왼쪽·오른쪽 벽까지 left·right 도트가 남은 방 고양이가 갈 수 있는 왼쪽·오른쪽 거리(도트). */
  private corridor(cat: Cat, left: number, right: number): [number, number] {
    if (cat.lodge.guests.size === 0) return [left, right];
    const inset = residentBody(this.atlas, 0).x;
    const waiting = piles(cat.lodge, this.atlas, left + cat.away + this.atlas.cell / 2);
    const cut = (room: number, pile: number, gone: number) => (pile === 0 ? room : Math.max(Math.min(room, room + inset - pile), gone, 0));
    return [cut(left, waiting.left, -cat.away), cut(right, waiting.right, cat.away)];
  }

  // [의도] 우다다하는 방 고양이가 그쪽으로 TUNING.bumpRunDots 넘게 달려와 앞의 몸(더한 고양이·소품)에 닿으면, 닿는 자리에서 멈추게
  //        길을 고치고 충돌 동작을 시작하며(두 그림 가운데 하나를 방·횟수의 해시로 고름) 부딪힌 몸을 밀어낸다. 동작이 끝나는 때부터
  //        반대쪽 끝으로 달리고, 고친 길의 두 끝은 반대쪽 끝과 닿은 자리라 그 뒤로 닿은 자리는 벽처럼 돌아서는 곳이다. 덜 달려와
  //        닿은 몸(붙어 있다 출발)은 걷듯이 밀고 가고, 그 구간에서는 그 몸에 부딪히지 않는다
  // [이유] 사용자가 "우다다다 같은 달리기 모션중에 충돌시에만 충돌한 모션", "부딫히면 랜덤등장"을 골랐다
  //        (specs/2026-12-07-add-remove-objects-collision.md D8·D9). 길은 시각의 함수(zoomiesAt)라 멈출 자리를 표본마다 자르면
  //        돌아선 뒤의 자리가 튄다. 그래서 닿은 표본에 길을 한 번 고친다(paceEnds·zoomiesEnds와 같은 까닭)
  /**
   * 우다다(A5, 시작 시각 since)하는 방 고양이 cat이 시각 t에 더한 고양이·소품에 닿았으면 길을 고치고 충돌 동작을 시작한다.
   * wallLeft는 제자리 칸에서 방의 왼쪽 벽까지의 도트 수, left·right는 갈 수 있는 거리(corridor)다.
   */
  private collide(id: string, cat: Cat, since: number, wallLeft: number, left: number, right: number, t: number): void {
    const zoom = cat.zoom!;
    const next = zoomiesAt(zoom.from, zoom.ends, t - (zoom.start ?? since));
    if (next.dir === 0) {
      cat.run = null;
      return;
    }
    const dir = next.dir < 0 ? -1 : 1;
    // 그쪽으로 달리기 시작한 자리. 돌아선 표본에 새로 잡는다
    if (cat.run?.dir !== dir) cat.run = { dir, from: cat.away };
    const to = Math.max(Math.min(0, -left), Math.min(Math.max(0, right), next.x));
    const body = residentBody(this.atlas, wallLeft + cat.away);
    const hit = touched(floorBodies(cat.lodge, this.atlas), body.x, body.w, dir, RESIDENT);
    if (!hit) return;
    // 닿는 자리(제자리에서 잰 도트). 이미 겹쳐 있으면 지금 자리다
    const touch = hit.at - (body.x - cat.away);
    const stop = (touch - cat.away) * dir < 0 ? cat.away : touch;
    if ((to - stop) * dir < 0) return;
    // 덜 달려와 닿은 몸은 걷듯이 민다. 그 줄이 벽에 닿는 데가 갈 수 있는 끝(corridor)이라 길은 그대로다
    if (cat.run.pushing === hit.body.key) return;
    if (Math.abs(stop - cat.run.from) < TUNING.bumpRunDots) {
      cat.run.pushing = hit.body.key;
      return;
    }
    const far = zoom.ends.find((end) => (end - stop) * dir < 0) ?? stop;
    cat.bump = { art: artOf(hash(`${id} bump ${cat.bumps++}`)), since: t, x: stop, dir };
    strike(cat.lodge, hit.body.key, dir, t, id);
    cat.zoom = { since: zoom.since, from: stop, ends: [far, stop], start: t + TUNING.bumpMs };
    cat.run = { dir: -dir, from: stop };
  }

  /**
   * 우다다의 길을 정한다: since에 from(제자리에서 잰 도트)에서 달리기 시작해 `zoomiesEnds`의 두 끝을 오간다. 두 끝까지 같은 거리면
   * 지난 우다다에 먼저 간 쪽의 반대부터 간다 (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D1·D3)
   */
  private zoomFrom(cat: Cat, since: number, from: number, left: number, right: number): void {
    const ends = zoomiesEnds(from, left, right, cat.zoomRight);
    cat.zoom = { since, from, ends };
    cat.zoomRight = ends[0] < ends[1];
  }

  // [의도] 제자리를 떠나 있는 고양이가 이번 표본에 스스로 움직이지 않으면(우다다가 끝남, 걷다 만 어슬렁·다가가기) 있던 자리에서
  //        제자리까지 달려 돌아오게 한다. 손에 쥐이면 곧바로 손으로 가고, 달려오다 우다다·걸음을 시작하면 그 움직임이 잇는다
  // [이유] 사용자가 "갑자기 원 위치로 순간이동 해버린다"고 했고, 그만두게 된 고양이를 "달려 돌아온 뒤 새 상태"로 그리기를
  //        골랐다(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1). 빠르기는 거리와 상관없이 우다다와 같아, 멀리 있던
  //        고양이는 그만큼 오래 달리고 상태 그림도 그만큼 늦는다. 0.5초에 맞춰 더 빨리 달리던 것을 사용자가 "급가속"이라 해 "늘 같은
  //        빠르기"를 골랐다(specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2). 방의 상황(`rooms[].situation`)은 곧바로 새
  //        상황이다(no-teleport D6). 돌아오는 동안 가려지는 `!`·꼬리 세우기(E1)·두리번(C2)은 도착한 뒤에 띄운다(frame(), 같은 스펙 D4)
  /**
   * 제자리를 떠나 있고 스스로 움직이지 않는 고양이의 달려 돌아오기를 시작하거나 끝낸다. pondering은 생각하며 서성이거나 조는 중인지다.
   * 짜증 나 벽까지 달려가거나 벽을 두들기는 고양이(cat.wall)도 스스로 움직이는 중이다 (specs/2026-12-06-work-variety.md D4).
   * 짝 동작·구경하러 벽까지 가거나 벽에 있는 고양이(cat.duet, cat.watch)도 그렇다 (specs/2026-12-06-neighbor-cats.md D2·D3)
   */
  private settle(cat: Cat, shown: Situation, bang: boolean, pondering: boolean, left: number, right: number, t: number): void {
    // [의도] 눌러앉은 고양이도 세션 상태가 바뀌거나 `!`·옆방 구경·쥠이 되면 그 자리에서 달려 돌아온다
    // [이유] specs/2026-12-06-cursor-follow.md D3. 상태 표시가 눌러앉기 때문에 늦어지면 안 된다
    if (shown !== "A2" || bang) {
      cat.stay = null;
      // 글자 줄 위에 있거나 오르던 고양이도 그것을 그만두고 내려온다 (specs/2026-12-07-text-cat-tower.md D6)
      cat.perch = null;
      cat.climb = null;
      // 머물던 자세도 그만둔다. `!`는 식빵 자세에 띄운다 (specs/2026-12-09-livelier-resting-and-working-cats.md D6)
      cat.hold = null;
    }
    // [의도] 뛰어내린 고양이가 바닥에 닿은 표본에는 닿은 자리가 지금 있는 자리다. 제자리가 아니면 아래에서 여느 떠나 있던 고양이처럼
    //        달려 돌아오기 시작하고, 우다다면 닿은 자리에서 닿은 때부터 달린다(우다다의 길을 여기서 정한다)
    // [이유] specs/2026-12-07-text-cat-tower.md D6. 뛰는 것은 건너뛰기 한 번만큼이고 나머지는 늘 같은 빠르기로 달린다
    //        (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2). "떠나 있던 고양이가 우다다를 시작하면 있던 자리에서 이어
    //        달린다"(같은 스펙 D3)를 공중에서는 할 수 없어 바닥에 닿은 때로 미룬 것이다
    if (cat.dash?.lift !== undefined && t >= cat.dash.since + cat.dash.ms) {
      cat.away = cat.dash.to ?? 0;
      cat.lift = 0;
      cat.dash = null;
      if (shown === "A5") this.zoomFrom(cat, cat.since, cat.away, left, right);
    }
    // 글자 줄 위에서 뛰어내리는 중인지. 그동안에는 무엇이 와도 바닥까지 간다
    const jumping = cat.dash?.lift !== undefined;
    if (IN_HAND.includes(shown)) {
      cat.dash = null;
      cat.away = 0;
      cat.lift = 0;
    } else if (cat.perch || cat.climb) {
      // 글자 줄 위에 올라앉았거나 건너뛰는 고양이는 스스로 움직이는 중이다
      cat.dash = null;
    } else if (
      !jumping && cat.lift === 0 &&
      (shown === "A5" || shown === "E2" || cat.act?.kind === "amble" || cat.act?.kind === "roam" || cat.near || cat.homing || cat.stay !== null ||
        pondering || cat.wall || cat.duet || cat.watch)
    ) {
      // 프롬프트 받기(E2)는 서 있던 자리에서 하고, 떠나 있었으면 끝난 뒤에 새 상황의 규칙대로 돌아온다
      cat.dash = null;
    } else if (!cat.dash && cat.lift !== 0) {
      // [의도] 글자 줄 위에 있던 고양이는 있던 자리(마지막으로 그린 자리)에서 바닥으로 한 번 뛰어내린다. 제자리 쪽으로 건너뛰기
      //        한 번의 가로 거리까지 가고, 제자리가 더 멀면 닿은 자리에서 달려 돌아온다(위의 닿은 표본)
      // [이유] specs/2026-12-07-text-cat-tower.md D6. 닿는 자리와 걸리는 시간은 perch.ts의 landingOf·descentMs
      const from = { x: cat.away, lift: cat.lift };
      const to = landingOf(from, Math.min(0, -left), Math.max(0, right));
      cat.dash = { from: cat.away, since: t, ms: descentMs(from, to), lift: cat.lift, to };
    } else if (!cat.dash && cat.away !== 0) {
      cat.dash = { from: cat.away, since: t, ms: runMs(cat.away) };
      // 달려 돌아온 뒤에는 식빵 자세다 (D6)
      cat.hold = null;
    }
    // [의도] 뛰어내리는 동안 우다다(A5)의 시계는 바닥에 닿는 시각으로 미룬다
    // [이유] 공중에서는 달릴 수 없다. 미루지 않으면 닿은 뒤 그동안 달린 거리만큼 건너뛴 자리에 그려진다
    if (cat.dash?.lift !== undefined && shown === "A5") cat.since = cat.dash.since + cat.dash.ms;
    if (cat.dash && t >= cat.dash.since + cat.dash.ms) {
      cat.dash = null;
      cat.away = 0;
      cat.lift = 0;
    }
  }

  /** 시각 t에 그릴 것. scale은 도트 하나의 캔버스 픽셀 수(정수)다. */
  frame(t: number, scale: number): Frame {
    const { atlas, frameMs } = this;
    // 방이 보이지 않는 세션의 실패도 여기서 시작 시각을 받아 흘려보낸다. 그러지 않으면 방이 돌아온 뒤에 뒤늦게 뜬다
    for (const session of this.sessions.values()) {
      if (session.bang) {
        session.bang = false;
        session.bangAt = t;
      }
      // 쉬지 않는 세션을 처음 본 표본이다. 방이 보이지 않는 세션도 센다(가려진 탭에서 돌아온 옆방도 그동안 일하고 있었다)
      if (session.view.phase !== "idle") session.busy ??= t;
    }
    const size = atlas.cell * scale;
    const visible = [...this.cats].flatMap(([id, cat]) => (cat.rect ? [{ id, cat, rect: cat.rect }] : []));
    const inRoom = new Map([...this.sessions.values()].flatMap((s) => (s.view.pane ? [[s.view.pane.runtime_id, s] as const] : [])));
    const own = new Map(visible.map(({ id }) => [id, ownSituation(inRoom.get(id)?.view)]));

    const sprites: Sprite[] = [];
    const rooms: RoomState[] = [];
    let next = Infinity;
    // 먼저 모든 방의 상황을 정하고, 유휴 동작을 시킨 뒤에 그린다. 동작이 시작되는 틱에 그 첫 그림이 나온다
    const staged = visible.map(({ id, cat, rect }) => {
      const near = visible.filter((other) => other.id !== id && touching(rect, other.rect, TUNING.neighborGapPx));
      const base = baseSituation(own.get(id)!, near.map((other) => own.get(other.id)!));

      const session = inRoom.get(id);
      // 제자리: 처음에는 칸 아랫변을 방 아랫변에 맞추고 가로 가운데에 둔다. 사용자가 끌어 옮기면 그 자리다
      const { x: homeX, y: homeY } = homeOf(rect, cat.at, size);
      // 떨어지기 시작한 자리에서 제자리까지의 높이(도트)와 바닥에 닿는 시각
      const drop = cat.fallFrom ? Math.max(0, (homeY - homeOf(rect, cat.fallFrom, size).y) / scale) : 0;
      const landedAt = cat.droppedAt + fallMs(drop);
      // [의도] 프롬프트를 받은 표본에 E2를 시작한다. 생각하며 서성이거나 걸어 돌아가던·우다다하던 고양이는 제자리를 떠나 있어도
      //        서 있는 자리(마지막으로 그린 몸의 자리)에서 한다. 달려 돌아오는 고양이와, 쉬다가(A2) 제자리를 떠나 있던 고양이(어슬렁,
      //        커서 반응, 눌러앉기, 걸어 돌아가기)는 건너뛴다. 쉬다가 떠나 있던 고양이는 이 표본에 하던 것을 그만두고 달려 돌아온다(settle)
      // [이유] E2는 기본 상황이 A2·A3·A4·A5일 때 그리고 달려 돌아오는 고양이만 건너뛴다(specs/2026-12-06-work-rhythm.md D1). 떠나 있는
      //        고양이를 제자리에 그리면 순간이동이다(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1)
      const perked = session?.perk === true;
      if (perked) {
        // 글자 줄 위에 있는 고양이도 건너뛴다. 뛰어내린 뒤 새 상황을 그린다 (specs/2026-12-07-text-cat-tower.md D7, 가정)
        cat.perkAt = !cat.dash && cat.lift === 0 && (cat.away === 0 || PERK_IN_PLACE.includes(cat.shown)) ? t : -Infinity;
        cat.perkX = cat.away;
      }
      let shown = base;
      // [의도] 쥠·낙하·착지는 그 고양이의 다른 연출(입주 상자, 권한 대기·지연 포함)을 모두 덮는다
      // [이유] 사용자가 손으로 옮기는 1초 남짓이고 끝나면 하던 상황으로 돌아간다. 상황 사이의 순서(ownSituation)는
      //        그대로다 (specs/2026-12-05-cat-gravity.md D11)
      if (cat.held) {
        shown = "D3";
      } else if (t < landedAt) {
        shown = "D4";
      } else if (t < landedAt + oneShotMs("D5", frameMs)) {
        shown = "D5";
      } else if (t < cat.bornAt + oneShotMs("C1", frameMs)) {
        shown = "C1";
      } else if (t < cat.shrunkAt + oneShotMs("C2", frameMs) && MAY_LOOK_AROUND.includes(base)) {
        shown = "C2";
        // 달려 돌아오는 동안에는 두리번을 시작하지 않는다(아래 `!`와 같다)
        if (cat.dash) cat.shrunkAt = t;
      } else if (t < cat.perkAt + oneShotMs("E2", frameMs) && MAY_PERK.includes(base)) {
        shown = "E2";
      } else if (base === "A2") {
        if (session?.blink) {
          session.blink = false;
          cat.blinkAt = t;
        }
        if (t < cat.blinkAt + oneShotMs("E1", frameMs)) {
          shown = "E1";
          // 달려 돌아오는 동안에는 꼬리 세우기를 시작하지 않는다(아래 `!`와 같다)
          if (cat.dash) cat.blinkAt = t;
        }
      } else {
        // Idle을 벗어나면 하던 꼬리 세우기를 잇지 않는다
        cat.blinkAt = -Infinity;
      }
      // [의도] 프롬프트를 받은 표본에 E2를 그리지 못했으면(쥠·낙하·착지·입주 상자·`?`, 그리지 않는 상황) 버린다
      // [이유] 그 연출이 끝난 뒤에 뜨면 무엇에 대한 반응인지 알 수 없다(`!`와 같다, specs/2026-12-06-work-rhythm.md D1)
      if (perked && shown !== "E2") cat.perkAt = -Infinity;
      if (shown !== cat.shown) {
        cat.shown = shown;
        cat.since = t;
      }
      const starts: Partial<Record<Situation, number>> = { C1: cat.bornAt, C2: cat.shrunkAt, D4: cat.droppedAt, D5: landedAt, E1: cat.blinkAt, E2: cat.perkAt };
      const since = starts[shown] ?? cat.since;
      const stillSince = restSince(cat.still, `${shown} ${rect.x} ${rect.y} ${rect.w} ${rect.h} ${cat.at.x} ${cat.at.y} ${cat.held}`, session?.view, t);
      // `!`를 얹지 않는 상황으로 그려진 실패는 버린다. 그 상황이 끝난 뒤에 뜨면 무엇에 대한 `!`인지 알 수 없다
      const bang = session !== undefined && t < session.bangAt + TUNING.bangMs && MAY_BANG.includes(shown);
      if (session && !bang) session.bangAt = -Infinity;
      // [의도] 제자리로 달려 돌아오는 동안에는 `!`·꼬리 세우기(E1)·두리번(C2)의 시작 시각을 지금으로 미뤄, 제자리에 닿은 때부터 제
      //        길이만큼 보이게 한다. cat.dash는 앞 표본의 것이라 닿는 표본까지 민다
      // [이유] 달려 돌아오는 동안에는 새 상황의 그림·말풍선을 그리지 않는데(no-teleport D6), 달리기가 늘 같은 빠르기가 되어 넓은 창에서
      //        2–3초 걸리자 1초짜리 `!`와 1.5초짜리 꼬리 세우기가 통째로 가려졌다. 사용자가 "제자리에 닿은 뒤 띄움"을 골랐다
      //        (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D4)
      if (session && bang && cat.dash) session.bangAt = t;
      // 제자리의 고양이 칸에서 방의 벽까지 남은 도트 수와, 더한 고양이·소품을 벽까지 밀어붙였을 때 갈 수 있는 데까지의 도트 수
      const wallLeft = Math.floor((homeX - rect.x) / scale);
      const wallRight = Math.floor((rect.x + rect.w - homeX - size) / scale);
      const [left, right] = this.corridor(cat, wallLeft, wallRight);
      // [의도] 쉬는(A2) 방의 글자 줄을 제자리에서 잰 도트로 바꿔 둔다. 올라앉았거나 오르는 고양이의 자리가 더는 설 수 없는 자리면
      //        (줄이 사라지거나 밀림, 윗줄에 글자가 참, 방이 좁아짐, 고양이 자리가 옮겨짐) 그것을 그만두게 한다. 그러면 있던
      //        자리에서 바닥으로 뛰어내린다(settle)
      // [이유] specs/2026-12-07-text-cat-tower.md D6. 글자 줄은 세션이 쉴 때의 화면이라, 쉬지 않는 방과 세션이 없는 방에는 없는
      //        것으로 친다
      // 글자 줄은 방의 벽으로 잰다. 더한 고양이·소품은 바닥에만 있어 글자 줄 위의 자리를 막지 않는다
      const walls: Walls = { lo: Math.min(0, -wallLeft), hi: Math.max(0, wallRight), top: Math.floor((homeY - rect.y) / scale) };
      const shelves = shown === "A2" && session ? this.towerOf(cat, session.view.session_id, rect, homeX, homeY, scale) : NO_SHELVES;
      const stays = (at: Perch) => stands(at, shelves, walls, atlas.cell);
      if ((cat.perch && !stays(cat.perch)) || (cat.climb && !ahead(cat.climb, t, frameMs).every(stays))) this.unseat(cat);
      // [의도] 우다다를 시작하는 표본에 그 길(있던 자리와 오갈 두 끝)을 한 번 정한다. 떠나 있던 고양이(우다다가 깜빡이는 동안 달려
      //        돌아오던, 벌떡 일어난 E2 뒤)는 돌아오지 않고 있던 자리에서 이어 달린다. 두 끝까지 같은 거리면 지난번에 먼저 간 쪽의
      //        반대부터 간다
      // [이유] 사용자가 우다다가 "한방향으로만 간다"고 해 "제자리 양옆 칸 한 칸"을 왔다갔다 하기를 골랐다
      //        (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D1·D3). 길을 표본마다 그때의 방으로 다시 정하면 방 너비가
      //        흔들릴 때 튄다(paceEnds와 같은 까닭). 있던 자리에서 이어 달리기는 no-teleport D6이다
      // 글자 줄 위에 있거나 뛰어내리는 중인 고양이의 길은 여기서 정하지 않고, 바닥에 닿는 표본에 닿은 자리에서 정한다(settle)
      if (shown === "A5" && cat.zoom?.since !== since && cat.lift === 0 && cat.dash?.lift === undefined) this.zoomFrom(cat, since, cat.away, left, right);
      // [의도] 그 턴 동안 생각(A3)으로 그려진 시간을 모은다. A3 구간이 끝나는 표본에 그 길이를 더하고, 세션이 없거나 쉬거나 바뀌거나
      //        프롬프트 횟수가 늘면(새 턴) 비운다
      // [이유] 도구를 쓸 때마다 생각 시간을 0초부터 다시 세어 도구가 많은 턴에서는 서성임·졸기가 나오지 않았다
      //        (specs/2026-12-09-livelier-resting-and-working-cats.md D9, 리듬 스펙 D6의 기준 시각을 바꿈)
      const view = session?.view;
      if (!view || view.phase === "idle") cat.ponder = null;
      else if (!cat.ponder || cat.ponder.session !== view.session_id || (view.prompts ?? 0) > cat.ponder.prompts) {
        // 생각하던 중에 새 턴이 되면(벌떡 일어나기 없이 프롬프트 횟수만 늚, 세션이 바뀜) 지금부터 새로 센다
        cat.ponder = { session: view.session_id, prompts: view.prompts ?? 0, before: 0, since: shown === "A3" ? t : null };
      }
      if (cat.ponder && shown === "A3") cat.ponder.since ??= since;
      else if (cat.ponder && cat.ponder.since !== null) {
        cat.ponder.before += t - cat.ponder.since;
        cat.ponder.since = null;
      }
      // 이번 A3 구간의 시작(새 턴이 구간 가운데서 시작했으면 그때)과 그 턴의 앞 A3 구간들의 시간
      const segment = shown === "A3" ? (cat.ponder?.since ?? since) : since;
      const before = shown === "A3" ? (cat.ponder?.before ?? 0) : 0;
      // [의도] 조용한 작업(A4)으로 그려지는 도구 갈래가 쉬지 않고 이어진 시간을 센다. 갈래가 바뀌거나 A4가 아니게 되면 새로 센다
      // [이유] 오래 걸리는 도구 하나(긴 명령, 서브에이전트, 웹 가져오기)의 그림을 바꾸기 위해서다 (같은 스펙 D8)
      const kind = view?.tool ?? "other";
      if (shown !== "A4") cat.tool = null;
      else if (cat.tool?.kind !== kind) cat.tool = { kind, since: t };
      // 길어지는 생각: 그 턴의 생각이 10초가 지나면 서성이고 40초가 지나면 존다. 제자리를 떠나 있는 동안의 자리는 이 모습이
      // 정한다(settle). 서성일 두 끝은 서성이기 시작한 표본의 방으로, 길의 시작 자리는 그때 그려져 있던 자리로 정해 그 A3 동안
      // 그대로 쓴다(paceEnds)
      if (shown === "A3" && before + t - segment >= TUNING.thinkPaceMs && cat.pace?.since !== segment) {
        cat.pace = { since: segment, ends: paceEnds(left, right), from: cat.lift === 0 ? cat.away : 0 };
      }
      const thought =
        shown === "A3" && cat.pace?.since === segment
          ? muse(atlas, frameMs, segment, t, cat.pace.ends, left, right, before, cat.pace.from)
          : undefined;
      // [의도] 방이 좁아져(분할, 분할선 이동) 커서에 반응하던·눌러앉은·걸어 돌아가던 고양이의 지금 자리가 벽 밖이 되면 그것을
      //        그만두고, 마지막으로 그린 자리를 벽 안으로 자른 데서 제자리로 달려 돌아온다(settle). 벽 안이면 그대로 잇는다.
      //        칸보다 좁은 방에서도 제자리(0)는 벽 안으로 친다
      // [이유] 그대로 두면 방 밖(옆방)에 그려지고, 벽으로 자르기만 하면 한 프레임에 벽으로 순간이동한다. 눌러앉은 고양이는 세션
      //        상태가 바뀔 때처럼 달려 돌아온다 (specs/2026-12-06-cursor-follow.md D3, specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1)
      const [lo, hi] = [Math.min(0, -left), Math.max(0, right)];
      const outside = (x: number) => x < lo || x > hi;
      if (
        (cat.near && outside(here(cat.near, t))) ||
        (cat.stay !== null && outside(cat.stay)) ||
        (cat.homing && outside(homeWalk(cat.homing, t, frameMs, atlas.actions.walk_amble.frames).x))
      ) {
        if (cat.near) cat.nearSeen = cat.movedAt;
        cat.near = null;
        cat.stay = null;
        cat.homing = null;
        cat.away = Math.max(lo, Math.min(hi, cat.away));
      }
      // 벌떡 일어나는 자리도 방이 좁아지면 벽 안으로 자른다
      cat.perkX = Math.max(lo, Math.min(hi, cat.perkX));
      // [의도] 짜증(B1)이 TUNING.wallBangAfterMs 이어지면, 좌우로 맞닿은 옆방 가운데 세션이 우다다(`zoomies`)인 방 쪽 벽까지
      //        달려가 두들긴다. 그런 벽이 둘이면 지금 자리에서 가까운 쪽(같으면 왼쪽)이다. 쪽과 달려갈 곳은 달려가기 시작할 때 한 번
      //        정하고, 벽에 닿은 뒤에는 지금 방의 그쪽 벽에 붙어 두들긴다(situation.ts). 그쪽 벽에 맞닿은 시끄러운 방이 없어지거나 짜증이
      //        풀리면 버린다. 그러면 있던 자리를 벽 안으로 자른 데서 달려 돌아온다(settle). 버린 표본과 달려 돌아오는 동안에는 새로
      //        달려가지 않아, 다른 쪽 벽도 시끄러우면 제자리에 닿은 다음에 그쪽으로 간다. 위아래 이웃만 시끄러우면 제자리에서 하악질을 잇는다
      // [이유] specs/2026-12-06-work-variety.md D4. 달려가는 빠르기는 거리와 상관없이 늘 같다(상한 없음,
      //        specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2). 두 방이 서로 시끄러우면 둘 다 B1이라 그림에는 A5가 없으므로 브로커의 `zoomies`로
      //        본다. 표본마다 다시 고르면 양쪽 벽이 다 시끄러운 방에서 너비가 1px 바뀔 때마다 쪽이 뒤집힌다(길어지는 생각의 paceEnds와
      //        같은 까닭). 한쪽 벽에 시끄러운 방이 둘 맞닿아 있으면(키 큰 방 옆에 쌓인 두 방) 하나가 조용해져도 그 벽은 아직 시끄럽다.
      //        분할로 시끄러운 방과의 사이에 새 방이 생기면 벽을 버리는 표본에 방도 좁아져, 자르지 않으면 넓던 방의 벽 자리(새 방 안)에서
      //        달려 돌아왔다. 버린 표본에 반대쪽 벽을 고르면 "달려 돌아와 하악질을 잇는다"(D4) 없이 방을 가로질러 건너갔다
      const loud = near.flatMap((other) => {
        const side = wallSide(rect, other.rect, TUNING.neighborGapPx);
        return side !== 0 && inRoom.get(other.id)?.view.zoomies ? [side] : [];
      });
      const dropped = cat.wall !== null && (shown !== "B1" || !loud.includes(cat.wall.side));
      if (dropped) {
        cat.wall = null;
        cat.away = Math.max(lo, Math.min(hi, cat.away));
      }
      if (!cat.wall && !dropped && shown === "B1" && t - since >= TUNING.wallBangAfterMs && !cat.dash && loud.length > 0) {
        const to = (side: -1 | 1) => (side < 0 ? lo : hi);
        const gap = (side: -1 | 1) => Math.abs(to(side) - cat.away);
        const side = loud.reduce((best, other) => (gap(other) < gap(best) || (gap(other) === gap(best) && other < best) ? other : best));
        cat.wall = { side, since: t, from: cat.away, to: to(side), ms: runMs(gap(side)) };
      }
      const busy = session?.busy ?? null;
      return {
        id, cat, rect, near, base, session, homeX, homeY, drop, shown, since, stillSince, bang, left, right, wallLeft, wallRight, thought, busy,
        shelves, walls,
      };
    });
    // 방이 보이지 않는 세션의 프롬프트는 흘려보낸다. 그러지 않으면 방이 돌아온 뒤에 뒤늦게 벌떡 일어난다
    for (const session of this.sessions.values()) session.perk = false;
    this.direct(staged, t, size);
    // [의도] 옆방이 쉬지 않은 지 TUNING.watchBusyMs가 되는 때에는 입력이 없어도 다시 불리게 한다. 그때 쉬는 이웃이 구경하러 간다
    // [이유] 모든 고양이가 멈춘 창에서는 호스트가 next까지 깨어나지 않는다 (specs/2026-12-06-neighbor-cats.md D3)
    for (const { busy } of staged) if (busy !== null && t < busy + TUNING.watchBusyMs) next = Math.min(next, busy + TUNING.watchBusyMs);
    // [의도] 이번 표본에 커서 반응을 끝낸 고양이가 있으면 다음 틱에 다시 불리게 한다. 그 틱의 direct()가 다음 유휴 동작 시각을 잡는다
    // [이유] direct()가 react()보다 먼저 돌아 반응이 끝난 표본에서는 그 시각이 아직 없다. 모든 고양이가 쉬어 멈춘 창에서는 호스트가
    //        다시 깨어나지 않아, 눌러앉은 고양이가 다음 유휴 동작 차례에 걸어 돌아가지 않았다 (specs/2026-12-06-cursor-follow.md D3)
    if (this.react(staged, t)) next = t;
    for (const { cat, shown, bang, thought, left, right } of staged) this.settle(cat, shown, bang, thought !== undefined, left, right, t);
    // [의도] 커서가 든 방이 있으면 같은 창의 다른 쉬는 방 고양이는 커서 쪽(좌우)을 loaf_gaze로 보고, 커서가
    //        TUNING.glanceStillMs 가만있거나 창을 떠나 TUNING.glanceGoneMs 지나면 정면으로 돌아온다. 유휴 동작 시각(idleDue)은
    //        건드리지 않는다
    // [이유] 사용자가 다른 분할 창의 고양이도 눈으로 좇기(아이디어 1-3)를 골랐다 (specs/2026-12-06-cursor-follow.md D5)
    const pointed = staged.find(({ cat }) => cat.cursor);
    if (pointed) this.eye = { id: pointed.id, x: pointed.homeX + pointed.cat.cursor!.x * scale };
    const eyeCat = this.eye && this.cats.get(this.eye.id);
    const glanceUntil = eyeCat
      ? Math.min(eyeCat.movedAt + TUNING.glanceStillMs, eyeCat.cursor ? Infinity : eyeCat.goneAt + TUNING.glanceGoneMs)
      : -Infinity;
    if (this.idleDue !== null) next = Math.min(next, this.idleDue);
    // [의도] 낙하·착지와 가로로 움직이는 동안(우다다, 어슬렁, 커서에 다가가는 걸음·앞발·덮치기, 달려·걸어 돌아오기, 생각하며 걷기,
    //        짜증 나 벽까지 달려가기)에는 호스트가 8fps 격자보다 촘촘히(화면이 갱신될 때마다) 표본을 뜨게 알린다
    // [이유] 격자에서만 그리면 165도트 낙하가 네 걸음으로 보이고 착지가 최대 125ms 늦어, 사용자가 "뚝뚝 끊어지는 듯"하다고
    //        했다(specs/2026-12-05-smooth-fall.md D1·D2). 걷기·달리기도 격자에서는 한 번에 4–12도트씩 옮겨 "프레임드랍같이
    //        뚝뚝 끊어진다"고 했다(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2). 자리는 시각의 함수라 자주 부르기만
    //        하면 1도트씩 이어진다. 입주 상자(C1), 제자리 동작, 방 밖의 고양이는 격자 그대로다
    const falling = staged.some(({ shown }) => shown === "D4" || shown === "D5");
    const moving = staged.some(
      ({ cat, shown, thought }) =>
        shown === "A5" ||
        cat.dash !== null ||
        cat.act?.kind === "amble" ||
        cat.act?.kind === "roam" ||
        cat.homing !== null ||
        cat.near?.phase === "walk" ||
        cat.near?.phase === "paw" ||
        cat.near?.phase === "pounce" ||
        thought?.walking === true ||
        (cat.wall !== null && t < cat.wall.since + cat.wall.ms) ||
        cat.climb !== null ||
        (cat.duet !== null && running(cat.duet.run, t)) ||
        (cat.watch !== null && running(cat.watch.run, t)),
    );
    // 더한 고양이·소품이 떨어지거나 가로로 움직이는지는 방마다 그릴 때 안다
    let guestsFalling = false;
    let guestsMoving = false;
    const spots: Spot[] = [];
    for (const {
      id, cat, rect, near, base, session, homeX, homeY, drop, shown, since, stillSince, bang, left, right, wallLeft, wallRight, thought,
    } of staged) {
      const act = cat.act ?? undefined;
      const pointer = this.pointer(cat, left, right);
      // 달려 돌아오는 고양이의 지금 자리. 떠난 자리에서 제자리까지 같은 빠르기로 온다. 올림이라 도착하기 전에는 0이 아니다.
      // 짝 동작·구경에서 돌아오는 고양이는 묶은 시각으로 그린다 (specs/2026-12-06-neighbor-cats.md D6)
      const dashAt = cat.dash?.stepped ? stepped(cat.dash.since, t) : t;
      // [의도] 글자 줄을 건너뛰는 고양이의 모습과, 글자 줄 위에서 뛰어내리는 고양이의 자리. 뛰어내릴 때는 떠난 높이보다 솟지 않는다
      // [이유] specs/2026-12-07-text-cat-tower.md D5·D6. 방 위쪽 끝에 올라앉았던 고양이가 솟으면 방 밖(윗방, 탭 줄)에 그려진다
      const climbing = cat.climb ? climbPose(cat.climb, t, frameMs) : undefined;
      const jump =
        cat.dash?.lift !== undefined
          ? leapAt({ x: cat.dash.from, lift: cat.dash.lift }, { x: cat.dash.to ?? 0, lift: 0 }, (t - cat.dash.since) / cat.dash.ms, cat.dash.lift)
          : undefined;
      const dash = jump
        ? jump.x
        : cat.dash
          ? Math.sign(cat.dash.from) * Math.ceil(Math.abs(cat.dash.from) * (1 - (dashAt - cat.dash.since) / cat.dash.ms))
          : undefined;
      // 몸의 높이(바닥에서 위로 잰 도트): 건너뛰는 중이면 그 자리, 뛰어내리는 중이면 그 자리, 올라앉았으면 그 줄의 높이다
      const lift = climbing?.lift ?? jump?.lift ?? cat.perch?.lift ?? 0;
      const heart = t < cat.heartAt + TUNING.heartShowMs;
      // 식빵 자세로 쉬는 가로 자리: 커서에 반응하는 고양이는 지금 자리, 올라앉은 고양이와 눌러앉은 고양이는 그 자리다
      const rest = climbing ? climbing.x : cat.near ? here(cat.near, t) : (cat.perch?.x ?? cat.stay ?? 0);
      const homing = cat.homing ? homeWalk(cat.homing, t, frameMs, atlas.actions.walk_amble.frames) : undefined;
      // 함께 하는 연출의 커서 쪽: 그 방의 커서가 칸 가운데에서 TUNING.nearDeadDots 넘게 떨어져 있으면 그쪽, 아니면 정면이다
      const toward = cat.cursor ? cat.cursor.x - (rest + atlas.cell / 2) : 0;
      const rousing = cat.rouse ? rousePose(cat.rouse, t, frameMs, rest, Math.abs(toward) > TUNING.nearDeadDots ? Math.sign(toward) : 0) : undefined;
      // 짝 동작과 바쁜 이웃 구경의 모습. 지금 방의 벽 안에 그린다 (specs/2026-12-06-neighbor-cats.md D2·D3)
      const [lo, hi] = [Math.min(0, -left), Math.max(0, right)];
      const runFrames = atlas.actions.zoomies_run.frames;
      const pairing = cat.duet ? duetPose(cat.duet, t, frameMs, runFrames, lo, hi) : undefined;
      const watching = cat.watch ? watchPose(cat.watch, t, frameMs, runFrames, lo, hi) : undefined;
      // 동작·커서 반응·달려·걸어 돌아오기·함께 하는 연출·짝 동작·구경 없이 쉬는(A2) 고양이
      const idle = shown === "A2" && !act && !cat.near && dash === undefined && !homing && !rousing && !pairing && !watching && !climbing;
      // [의도] 타자를 치는 방의 쉬는 고양이는 쉬던 자리에 앉아 입력줄 쪽(왼쪽)을 본다. sit_look 1번은 오른쪽을 보므로 뒤집는다.
      //        상황과 1분 멈춤 시계는 그대로라 타자가 끝나면 하던 그림으로 돌아간다
      // [이유] 사용자가 "타자를 치면 고양이가 지켜봄"(아이디어 2-1)을 골랐다. 입력줄 자리는 읽지 않고 왼쪽으로 둔다
      //        (specs/2026-12-06-work-rhythm.md D2)
      const typing: NearPose | undefined = idle && cat.typing ? { name: "sit_look", frame: 1, x: rest, flip: true, heart: false } : undefined;
      // [의도] 자리 비움 동안 쉬는 고양이는 쉬던 자리에서 식빵 자세로 존다. 프레임은 쉬는 그림과 같은 멈춘 시계로 고른다
      // [이유] "PC 입력이 없으면 쉬는 고양이들이 하나둘 잠듭니다"(아이디어 2-3). 졸기는 1분 멈춤 시계를 다시 세지 않는다
      //        (specs/2026-12-06-work-rhythm.md D4). 자는 그림(sleep_curl)은 Claude가 없는 방(A1)이라 쓰지 않는다
      const clock = clockFor(shown, t, stillSince);
      const doze: NearPose | undefined =
        idle && !typing && this.absent
          ? { name: "loaf_doze", frame: frameAt(atlas.actions.loaf_doze.frames, frameMs.loaf_doze, clock), x: rest, flip: false, heart: false }
          : undefined;
      cat.dozing = doze !== undefined;
      // 눈길: 커서 쪽이 칸 가운데에서 TUNING.nearDeadDots 넘게 떨어져 있으면 그쪽(-1 왼쪽, 1 오른쪽)을 본다
      const glancing =
        this.eye !== null && t < glanceUntil && id !== this.eye.id && idle && !bang && !typing && !doze;
      const dx = glancing ? this.eye!.x - (homeX + rest * scale + size / 2) : 0;
      const side = Math.abs(dx) > TUNING.nearDeadDots * scale ? Math.sign(dx) : 0;
      const glance: NearPose | undefined = side !== 0 ? { name: "loaf_gaze", frame: side < 0 ? 0 : 1, x: rest, flip: false, heart: false } : undefined;
      // 유휴 동작이나 함께 하는 연출·짝 동작을 하거나 달려·걸어 돌아오거나 구경하러 달려가는 동안에는 매 틱 표본을 뜬다. 커서에
      // 반응하는 동안에는 그 단계가 바뀌는 때에, 길어지는 생각은 그 모습이 바뀌는 때에 뜬다. 벽에 앉아 구경하는 그림은 입력 없이는
      // 바뀌지 않는다 (specs/2026-12-06-neighbor-cats.md D3 "그림이 멈춰 있어 1분 멈춤 규칙을 그대로 따른다")
      // [의도] 동작을 마치고 고른 자세로 머무는 고양이는 꼬리를 살랑이지 않아 입력 없이는 그림이 바뀌지 않는다. 타자 지켜보기·졸기·
      //        눈길은 자세보다 앞이다
      // [이유] specs/2026-12-09-livelier-resting-and-working-cats.md D6. 자세는 그림 한 장이고 1분 멈춤 시계는 그대로 둔다
      const holding = idle && cat.hold !== null && !typing && !doze && !glance;
      const self =
        act || dash !== undefined || homing || rousing || pairing || climbing || (cat.watch && running(cat.watch.run, t))
          ? t
          : watching || holding
            ? Infinity
            : thought
              ? thought.next
              : changesAt(shown, t, frameMs, stillSince);
      next = Math.min(
        next,
        self,
        bang ? session!.bangAt + TUNING.bangMs : Infinity,
        cat.near ? nearNext(cat.near, pointer, t, frameMs) : Infinity,
        heart ? cat.heartAt + TUNING.heartShowMs : Infinity,
        glancing ? glanceUntil : Infinity,
      );

      // [의도] 우다다하는 고양이가 더한 고양이·소품에 닿으면 그 자리에 멈춘다. 그쪽으로 TUNING.bumpRunDots 넘게 달려왔으면
      //        TUNING.bumpMs 동안 충돌 동작을 하고 반대쪽으로 다시 달리며, 붙어 있다 출발했으면 동작 없이 걷듯이 밀고 간다. 부딪힌 뒤로 닿은
      //        자리는 우다다의 한쪽 끝(벽)이다. 우다다가 아니게 되거나 달려 돌아오기·뛰어내리기를 하면 충돌 동작을 그만둔다
      // [이유] specs/2026-12-07-add-remove-objects-collision.md D8. 우다다가 끝나면 달려 돌아와 새 상황을 그려야 한다(no-teleport D1)
      if (shown !== "A5" || dash !== undefined || lift !== 0) {
        cat.bump = null;
        cat.run = null;
      } else if (cat.zoom) {
        if (cat.bump && t >= cat.bump.since + TUNING.bumpMs) cat.bump = null;
        if (!cat.bump && cat.lodge.guests.size > 0) this.collide(id, cat, since, wallLeft, left, right, t);
      }
      const bump = cat.bump ?? undefined;
      const watched = near.find((other) => own.get(other.id) === (base === "B2" ? "A7" : "A9"));
      const parts = pose(atlas, frameMs, {
        situation: shown,
        // 유휴 동작과 달려 돌아오기는 멈춘 시계가 아니라 지금 시각으로 그린다. 끝나면 멈춰 있던 프레임으로 돌아간다
        t: act ? t : dash !== undefined ? dashAt : clock,
        since,
        lookLeft: watched !== undefined && watched.rect.x + watched.rect.w / 2 < rect.x + rect.w / 2,
        left,
        right,
        top: Math.floor((homeY - rect.y) / scale),
        bang,
        drop,
        act,
        near:
          (climbing && { name: climbing.name, frame: climbing.frame, x: climbing.x, flip: climbing.flip, heart: false }) ??
          (cat.near && nearPose(cat.near, pointer, t, frameMs, atlas.actions.walk_amble.frames)) ?? pairing ?? watching ?? homing ?? rousing ?? typing ?? doze ?? glance,
        rest,
        hold: holding ? cat.hold! : undefined,
        lift,
        jump: jump !== undefined,
        zoom: cat.zoom ? { from: cat.zoom.from, ends: cat.zoom.ends, start: cat.zoom.start } : undefined,
        bump,
        dash,
        heart,
        muse: thought,
        perkX: cat.perkX,
        tool: session?.view.tool,
        toolMs: cat.tool ? t - cat.tool.since : 0,
        wall: cat.wall ?? undefined,
      });
      // 손에 있는 동안의 가로 자리는 손이 정한다. 그 밖에는 방금 그린 몸의 자리가 지금 있는 자리다
      if (!IN_HAND.includes(shown)) {
        cat.away = parts.find((part) => part.kind === "cat")?.x ?? 0;
        cat.lift = lift;
        // 높이는 글자 줄 위에 있는 동안에만 싣는다. 가로로만 떠나 있는 고양이의 값은 전과 같다
        if (cat.away !== 0 || lift !== 0) spots.push({ runtime_id: id, x: cat.away, ...(lift !== 0 && { y: lift }) });
      }
      const mother = parts.map((part) => ({ ...part, palette: part.kind === "cat" ? cat.palette : "", x: homeX + part.x * scale, y: homeY + part.y * scale }));
      // 새끼는 parts가 아니라 여기서 따로 낸다. 위의 몸 찾기(cat.away)와 잡히는 칸(spots)은 엄마만 본다
      // [의도] 읽기·웹 도구가 길어져 엄마가 앉아 옆을 보는 변주(sit_look, 그림 한 장)도 멈춘 상황이다
      // [이유] specs/2026-12-09-livelier-resting-and-working-cats.md D8. 변주가 시작되는 표본에 걸음을 내디디면 새끼가 변주 동안(6초)
      //        걷던 그림으로 굳는다. A4에서 sit_look은 이 변주뿐이다
      const aside = shown === "A4" && parts.some((part) => part.kind === "cat" && part.name === "sit_look");
      const calm = KITTENS_SIT.includes(shown) || (shown === "A4" && session?.view.tool === "shell") || thought?.stage === "doze" || aside;
      // 새끼는 더한 고양이·소품과 부딪히지 않아 방의 벽으로 잰다 (specs/2026-12-07-add-remove-objects-collision.md 범위 밖)
      const kittens = this.litter(cat, session?.view, shown, calm, JSON.stringify(mother), wallLeft, wallRight, t).map(
        (kitten): Sprite => ({ kind: "cat", ...kitten, palette: cat.palette, x: homeX + kitten.x * scale, y: homeY }),
      );
      // [의도] 장난감 쥐는 놓을 때의 제자리 칸 옆 바닥, 방의 여유가 큰 쪽(같으면 오른쪽)에 둔다. 코(왼쪽을 봄)가 고양이 쪽을 보고,
      //        고양이를 끌거나 고양이가 움직여도 그 자리에 남는다. 고양이보다 먼저 그려 고양이가 지나가면 가린다
      // [이유] "장난감 쥐를 물어다 입력줄 옆에 두고"(아이디어 2-2). 입력줄 자리는 읽지 않으므로 제자리 옆 바닥이다
      //        (specs/2026-12-06-work-rhythm.md D3)
      const toy = session?.toy === true;
      if (toy) {
        session.toyAt ??= cat.held ? null : cat.at;
        if (session.toyAt) sprites.push(this.toyMouse(rect, session.toyAt, size, scale));
      }
      // [의도] 그리는 순서는 장난감 쥐 → 엄마(소품·말풍선 포함) → 새끼다. 엄마 곁을 지나는 새끼가 엄마 몸을 덮는다
      // [이유] 엄마 뒤에 그리면 엄마 제자리 가까이(가로 ±30도트 안팎)의 새끼가 엄마 몸에 거의 가려 보이지 않고, 엄마가 멈춘
      //        상황(셸 상자 등)이면 그대로 굳었다(specs/2026-12-06-work-variety.md D3 "그 수만큼 작은 고양이가 나타나"). 새끼는 칸의
      //        21–42줄이라 엄마 얼굴과 머리 위 말풍선(! 💢 ... ♥)은 가리지 않는다
      // [의도] 더한 고양이·소품은 방 고양이가 이 표본에 그려진 자리를 보고 비켜선다. 바닥의 것은 방 고양이보다 먼저 그려 방 고양이와
      //        말풍선이 덮고, 손에 들렸거나 떨어지는 것은 나중에 그려 맨 위에 보인다. 쥠·낙하 중이거나 글자 줄 위에 있는 방 고양이는
      //        바닥에 없는 것으로 친다(착지와 입주 상자는 제자리 바닥이다)
      // [이유] 세션 고양이는 세션 상태를 보이는 것이라 비키지 않고 가려지지도 않아야 한다
      //        (specs/2026-12-07-add-remove-objects-collision.md D7)
      const grounded = shown !== "D3" && shown !== "D4" && lift === 0;
      const guests =
        cat.lodge.guests.size > 0
          ? stepGuests(cat.lodge, {
              atlas, frameMs, room: id, rect, scale, t, absent: this.absent,
              resident: grounded ? residentBody(atlas, wallLeft + cat.away) : null,
            })
          : undefined;
      if (guests) {
        sprites.push(...guests.under);
        spots.push(...guests.spots.map(({ extra, x }) => ({ runtime_id: id, x, extra })));
        next = Math.min(next, guests.next);
        guestsFalling ||= guests.falling;
        guestsMoving ||= guests.moving;
      }
      sprites.push(...mother, ...kittens, ...(guests?.over ?? []));
      rooms.push({
        runtime_id: id,
        situation: shown,
        palette: cat.palette,
        ...(act && { act: act.kind }),
        ...(cat.near && { near: cat.near.phase }),
        ...(dash !== undefined && { dash: true as const }),
        ...(cat.stay !== null && { stay: true as const }),
        ...(homing && { homing: true as const }),
        ...(glance && { glance: true as const }),
        ...(typing && { typing: true as const }),
        ...(doze && { doze: true as const }),
        ...(cat.rouse && { rouse: cat.rouse.kind }),
        ...(thought && { ponder: thought.stage }),
        ...(toy && session.toyAt && { toy: true as const }),
        ...(cat.wall && { wall: t < cat.wall.since + cat.wall.ms ? ("run" as const) : ("bang" as const) }),
        ...(kittens.length > 0 && { kittens: kittens.length }),
        ...(cat.duet && { pair: running(cat.duet.run, t) ? ("run" as const) : cat.duet.role === "boop" ? ("boop" as const) : ("tap" as const) }),
        ...(cat.watch && { watch: running(cat.watch.run, t) ? ("run" as const) : ("sit" as const) }),
        ...(cat.perch && { perch: true as const }),
        ...(climbing && { climb: true as const }),
        ...(bump && { bump: bump.art }),
        ...(guests && { extras: guests.states }),
      });
    }

    // 방들의 아래쪽: 보이는 방들을 감싸는 사각형의 오른쪽 아래부터 왼쪽으로 한 칸씩. 칸과 품종은 stray인 동안 세션에 남는다
    const lost = [...this.sessions.values()].filter((s) => s.view.stray && s.view.hwnd != null && s.view.hwnd === this.terminal);
    for (const id of [...this.strays.keys()]) {
      if (!lost.some((s) => s.view.session_id === id)) this.strays.delete(id);
    }
    if (visible.length > 0) {
      const left = Math.min(...visible.map(({ rect }) => rect.x));
      const right = Math.max(...visible.map(({ rect }) => rect.x + rect.w));
      const bottom = Math.max(...visible.map(({ rect }) => rect.y + rect.h));
      for (const { view } of lost) {
        let actor = this.strays.get(view.session_id);
        if (!actor) {
          const taken = new Set([...this.strays.values()].map((other) => other.slot));
          let slot = 0;
          while (taken.has(slot)) slot++;
          actor = { palette: this.pickBreed(), slot, shown: "A1", since: t, still: fresh(t) };
          this.strays.set(view.session_id, actor);
        }
        const x = right - (actor.slot + 1) * size;
        if (x >= left) {
          sprites.push(...this.stand(actor, view, actor.palette, x, bottom - size, scale, t));
          next = Math.min(next, changesAt(actor.shown, t, frameMs, actor.still.since));
        }
      }
    }

    // 탭 머리: 그 탭의 세션 가운데 가장 급한 것을 그 세션이 있던 방의 품종으로 그린다. 세션이 없는 탭에는 그리지 않는다
    const heads = new Map<string, Standing>();
    for (const tab of this.tabs) {
      const view = mostUrgent(tab.panes.flatMap((id) => inRoom.get(id)?.view ?? []));
      if (!view?.pane) continue;
      let cat = this.cats.get(view.pane.runtime_id);
      if (!cat) {
        // 엔진이 본 적 없는 방이다(웹뷰가 다시 뜬 뒤의 가려진 탭). 품종만 정해 두면 그 방이 보일 때 상자 없이 같은 품종으로 나온다
        cat = this.newcomer(t, null, HOME_AT, false);
        this.cats.set(view.pane.runtime_id, cat);
      }
      const actor = this.heads.get(tab.runtime_id) ?? { shown: "A1", since: t, still: fresh(t) };
      heads.set(tab.runtime_id, actor);
      // 칸이 탭 머리 높이에 들어가는 가장 큰 배율. 닫기 단추가 오른쪽 끝에 있어 탭 머리 높이만큼 안쪽에 세운다
      const dot = Math.max(1, Math.min(scale, Math.floor(tab.rect.h / atlas.cell)));
      const side = atlas.cell * dot;
      const x = Math.max(tab.rect.x, tab.rect.x + tab.rect.w - tab.rect.h - side);
      for (const sprite of this.stand(actor, view, cat.palette, x, tab.rect.y + tab.rect.h - side, dot, t)) {
        sprites.push({ ...sprite, scale: dot });
      }
      next = Math.min(next, changesAt(actor.shown, t, frameMs, actor.still.since));
    }
    this.heads = heads;

    // [의도] 가로로 움직이는 동안의 표본은 초당 TUNING.moveFps번까지로 묶는다. 낙하·착지는 화면이 갱신될 때마다 그대로다
    // [이유] 우다다를 화면이 갱신될 때마다 그리면 웹뷰가 코어 1개의 31–37%를 써서 사용자가 "초당 30번까지"를 골랐다
    //        (specs/2026-12-06-smooth-walk-leftovers.md D1). 떨어지는 동안은 길어야 1초 안쪽이고 낙하 스펙 D1의 결정이 그대로다.
    //        더한 고양이·소품의 낙하·걷기·달리기·비켜서기도 같은 규칙이다 (specs/2026-12-07-add-remove-objects-collision.md D12)
    const smooth = falling || moving || guestsFalling || guestsMoving;
    const pace = (moving || guestsMoving) && !(falling || guestsFalling) ? 1000 / TUNING.moveFps : 0;
    const key = JSON.stringify(sprites);
    const changed = key !== this.last;
    this.last = key;
    return { sprites, rooms, changed, next, smooth, pace, spots };
  }

  // [의도] 세션의 서브에이전트 수만큼(많아야 TUNING.kittenMax) 엄마 품종의 새끼가 엄마 제자리 둘레 ±TUNING.kittenRangeDots(벽 안)를
  //        제자리 높이에서 걷다 앉다 한다. 새끼는 엄마 그림이 앞 표본과 달라진 표본에서만, 8fps 격자 한 칸(FRAME_MS.kitten_walk)에
  //        많아야 한 걸음 움직인다. 그 표본에서 엄마가 멈춘 상황(calm)이면 걸음을 내딛지 않고 그 자리에 앉아, 다음에 엄마가 움직일 때
  //        앉았던 자리에서 잇는다. 수가 줄면 번호가 큰 새끼부터 사라지고, 엄마가 쥠·낙하·착지·입주 상자·`?` 중이면 그리지 않는다
  // [이유] 사용자가 "서브에이전트가 도는 동안 그 수만큼 작은 고양이"(아이디어 3-3)를 골라, 상황 스펙 D5(가정)의 "서브에이전트 구간은
  //        전용 연출 없이 phase대로"를 바꿨다 (specs/2026-12-06-work-variety.md D3). 웹뷰는 그림을 한 번 바꿀 때마다 비용이 들어
  //        엄마 그림이 그대로인 표본에서 새끼만 바뀌면 다시 그리기가 는다. 걸음을 표본마다가 아니라 격자 칸마다 세어, 다른 고양이가
  //        걸어 호스트가 초당 30번 뜨는 동안에도 새끼의 빠르기가 같다. 무작위는 dice가 아니라 세션 id·새끼 번호·새끼의 격자 칸(나타난
  //        칸 + 걸음 수)의 해시라 유휴 동작·기분의 난수 순서가 밀리지 않고, 같은 입력이면 같은 그림이다
  /**
   * 엄마 고양이 cat의 새끼들을 이 표본에 그릴 모습. x는 엄마의 제자리 칸에서 잰 도트다. mother는 이 표본의 엄마 그림(JSON)이고,
   * left·right는 엄마의 제자리 칸에서 방의 왼쪽·오른쪽 벽까지 남은 도트 수다.
   */
  private litter(
    cat: Cat, view: SessionView | undefined, shown: Situation, calm: boolean, mother: string, left: number, right: number, t: number,
  ): { name: string; frame: number; x: number; flip: boolean }[] {
    const count = view ? Math.max(0, Math.min(TUNING.kittenMax, view.subagents ?? 0)) : 0;
    if (!view || count === 0) {
      cat.brood = null;
      return [];
    }
    const lo = Math.max(-TUNING.kittenRangeDots, Math.min(0, -left));
    const hi = Math.min(TUNING.kittenRangeDots, Math.max(0, right));
    const slot = Math.floor(t / this.frameMs.kitten_walk);
    if (cat.brood?.session !== view.session_id) cat.brood = { session: view.session_id, kittens: [], seen: mother, slot, calm };
    const brood = cat.brood;
    const roll = (index: number, kitten: Kitten) => (salt: string) => hash(`${view.session_id} ${index} ${kitten.born + kitten.steps} ${salt}`);
    const hidden = NO_KITTENS.includes(shown);
    brood.kittens.splice(count);
    if (mother !== brood.seen && !hidden) {
      brood.calm = calm;
      if (!calm && slot > brood.slot) {
        brood.kittens.forEach((kitten, index) => stride(kitten, lo, hi, roll(index, kitten)));
        brood.slot = slot;
      }
    }
    brood.seen = mother;
    for (let index = brood.kittens.length; index < count; index++) {
      // 새 새끼는 범위 안 아무 데나 앉은 채 나타난다
      // 걷기 전의 새끼는 그림을 뒤집지 않는다(왼쪽을 봄)
      const kitten: Kitten = { x: 0, to: 0, sit: 0, steps: 0, born: slot, walked: false, dir: -1 };
      kitten.x = kitten.to = between(lo, hi, roll(index, kitten)("x"));
      kitten.sit = between(TUNING.kittenSitSteps[0], TUNING.kittenSitSteps[1], roll(index, kitten)("sit"));
      brood.kittens.push(kitten);
    }
    if (hidden) return [];
    return brood.kittens.map((kitten) => {
      const x = Math.max(lo, Math.min(hi, kitten.x));
      // [의도] kitten_walk는 머리가 왼쪽이라 오른쪽으로 걸을 때 뒤집는다. kitten_sit도 머리 자리가 걷기와 같아(9–29열), 마지막에
      //        오른쪽으로 걸었으면 함께 뒤집는다
      // [이유] 뒤집은 걷기의 머리는 18–38열이라, 앉기만 뒤집지 않으면 앉는 순간과 다시 오른쪽으로 걷는 순간 머리가 9–10도트 튀었다
      //        (sprites/actions/README.md 항목 46)
      if (brood.calm || !kitten.walked) return { name: "kitten_sit", frame: 0, x, flip: kitten.dir > 0 };
      return { name: "kitten_walk", frame: kitten.steps % this.atlas.actions.kitten_walk.frames, x, flip: kitten.dir > 0 };
    });
  }

  /** 방 rect에서 고양이 자리 at의 제자리 칸 옆 바닥에 놓은 장난감 쥐. */
  private toyMouse(rect: Rect, at: At, size: number, scale: number): Sprite {
    const { atlas } = this;
    const width = atlas.props.toy_mouse[0].length;
    const height = atlas.props.toy_mouse.length;
    const home = homeOf(rect, at, size);
    const left = Math.floor((home.x - rect.x) / scale);
    const right = Math.floor((rect.x + rect.w - home.x - size) / scale);
    const onRight = right >= left;
    // 방 안으로 자른다
    const x = Math.max(-left, Math.min(atlas.cell + right - width, onRight ? atlas.cell : -width));
    return { kind: "prop", name: "toy_mouse", frame: 0, palette: "", x: home.x + x * scale, y: home.y + (atlas.floor - height) * scale, flip: !onRight };
  }

  /** 방 밖에 선 고양이 하나. 칸의 왼쪽 위가 (x, y)이고 도트 하나가 dot 픽셀이다. 세션의 상황만 연기한다. */
  private stand(actor: Standing, view: SessionView, palette: string, x: number, y: number, dot: number, t: number): Sprite[] {
    const situation = ownSituation(view);
    if (situation !== actor.shown) {
      actor.shown = situation;
      actor.since = t;
    }
    const stillSince = restSince(actor.still, `${situation} ${x} ${y} ${dot}`, view, t);
    const clock = clockFor(situation, t, stillSince);
    const parts = pose(this.atlas, this.frameMs, { situation, t: clock, since: actor.since, lookLeft: false, left: 0, right: 0, top: 0 });
    return parts.map((part) => ({ ...part, palette: part.kind === "cat" ? palette : "", x: x + part.x * dot, y: y + part.y * dot }));
  }
}
