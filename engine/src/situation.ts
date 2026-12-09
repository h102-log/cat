// 세션 모습에서 상황을 고르고, 상황마다 무엇을 그릴지 정한다.
// 상황 번호와 동작·소품은 sprites/actions/README.md 3장 표를 따른다.
import type { SceneAtlas } from "./atlas";
import type { NearPose } from "./near";
import { frameAt } from "./player";
import { TUNING } from "./tuning";

export type Phase = "idle" | "thinking" | "working" | "permission_wait" | "permission_late";

/** 브로커가 내보내는 세션 모습(`broker/src/state.rs`의 `View`) 가운데 엔진이 읽는 값. */
export interface SessionView {
  session_id: string;
  phase: Phase;
  /** 본인 소음 30 이상 */
  zoomies: boolean;
  /** 이웃에게서 받은 소음으로 짜증 상태 */
  annoyed: boolean;
  error_loop: boolean;
  /** 세션이 생긴 뒤 센 실패 횟수. 늘기만 한다. 이 값을 보내지 않던 때의 녹화에는 없다 */
  failures?: number;
  /** 세션이 도는 분할 창. 창과 짝지어지지 않았으면 null이다 */
  pane: { runtime_id: string } | null;
  /** 세션이 도는 WT 창의 핸들. hook이 알아내지 못했으면 null이다 */
  hwnd?: number | null;
  /** 방과 짝짓지 못한 채 브로커의 유예가 지났는지. 거짓이면 브로커가 보내지 않는다 */
  stray?: boolean;
  /** 세션이 생긴 뒤 받은 프롬프트(`UserPromptSubmit`) 횟수. 늘기만 한다. 이 값을 보내지 않던 때의 녹화에는 없다 */
  prompts?: number;
  /** 끝난 턴(`Stop`) 횟수. 늘기만 하고 Esc 중단은 세지 않는다. 이 값을 보내지 않던 때의 녹화에는 없다 */
  turns?: number;
  /** 마지막 턴의 길이(ms). 그 턴의 첫 프롬프트부터 `Stop`까지이고, 끝난 턴이 없으면 브로커가 보내지 않는다 */
  turn_ms?: number;
  /**
   * 실행 중인 도구의 갈래. phase가 `working`일 때만 브로커가 싣는다. 이 값을 보내지 않던 때의 녹화에는 없다
   * (specs/2026-12-06-work-variety.md D1)
   */
  tool?: Tool;
  /**
   * 실행 중인 서브에이전트 수. 엔진은 이만큼(많아야 TUNING.kittenMax) 새끼 고양이를 그린다(specs/2026-12-06-work-variety.md D3).
   * 브로커는 늘 싣지만, 테스트와 플레이그라운드의 세션 모습에는 없어도 되게 선택으로 둔다
   */
  subagents?: number;
}

/** 도구 이름을 그림을 고를 만큼만 나눈 갈래 (`broker/src/state.rs`의 `Tool`). */
export type Tool = "read" | "edit" | "shell" | "web" | "other";

export type Situation = "A1" | "A2" | "A3" | "A4" | "A5" | "A6" | "A7" | "A9" | "B1" | "B2" | "B3" | "C1" | "C2" | "D3" | "D4" | "D5" | "E1" | "E2";

// [의도] 한 세션에 여러 신호가 겹치면 아래 순서에서 앞선 것을 그린다
// [이유] 권한 지연 > 권한 대기 > Error 루프 > 옆방 소음 짜증 > 우다다 > 옆방 구경 > Thinking > 조용한 작업 > Idle.
//        사용자의 행동이 필요한 상태를 맨 위에 두기로 사용자가 정했다 (03 문서 5.3,
//        specs/2026-12-03-canvas-engine-situations-rooms.md D1). 판정은 브로커가 낸 값만 쓰고 소음 숫자는 보지 않는다

/** 세션 하나만 보고 고른 상황. 세션이 없는 방은 수면(A1)이다. */
export function ownSituation(view: SessionView | undefined): Situation {
  if (!view) return "A1";
  if (view.phase === "permission_late") return "A7";
  if (view.phase === "permission_wait") return "A6";
  if (view.error_loop) return "A9";
  if (view.annoyed) return "B1";
  if (view.zoomies) return "A5";
  if (view.phase === "thinking") return "A3";
  if (view.phase === "working") return "A4";
  return "A2";
}

// ownSituation이 위에서부터 고르는 순서
const URGENCY: Situation[] = ["A7", "A6", "A9", "B1", "A5", "A3", "A4", "A2"];

/** 여러 세션 가운데 위 순서에서 가장 앞선 세션. 같으면 먼저 온 것이다. 탭 하나를 고양이 한 마리로 보일 때 쓴다. */
export function mostUrgent(views: SessionView[]): SessionView | undefined {
  const rank = (view: SessionView) => URGENCY.indexOf(ownSituation(view));
  return views.reduce<SessionView | undefined>((best, view) => (best === undefined || rank(view) < rank(best) ? view : best), undefined);
}

/** 이웃 방들의 상황을 더해 고른 기본 상황. Idle·Thinking·조용한 작업인 방만 옆방의 컵 낙하(B2)·Error 루프(B3)를 구경한다. */
export function baseSituation(own: Situation, neighbors: Situation[]): Situation {
  if (own === "A2" || own === "A3" || own === "A4") {
    if (neighbors.includes("A7")) return "B2";
    if (neighbors.includes("A9")) return "B3";
  }
  return own;
}

// [의도] 단발 오류(A8)의 `!`는 상황을 바꾸지 않고, 아래 상황의 고양이 위에만 얹는다
// [이유] 권한 대기·지연(A6·A7)은 사용자의 행동이 필요한 상태라 가리지 않고(03 문서 5.3), A9·B1·C2는 이미 다른 말풍선을,
//        C1은 상자를 그린다. 사용자가 이 목록으로 확정했다 (specs/2026-12-04-stage1-3-leftover-checks.md D1)
export const MAY_BANG: Situation[] = ["A2", "A3", "A4", "A5", "B2", "B3", "E1"];

/** 한 번만 재생하는 연출의 길이(ms). */
export function oneShotMs(situation: "C1" | "C2" | "D5" | "E1" | "E2", frameMs: Record<string, number>): number {
  if (situation === "C1") return TUNING.boxFallMs + TUNING.boxPeekLowMs + TUNING.boxPeekMs;
  if (situation === "C2") return TUNING.lookAroundCycles * 4 * frameMs.sit_look;
  if (situation === "D5") return TUNING.landFrames.length * frameMs.land_squash;
  if (situation === "E2") return TUNING.perkFrames.length * frameMs.perk_up;
  return TUNING.tailUpFrames.length * frameMs.sit_tail_up;
}

/** 제자리에서 drop 도트 위에 놓인 고양이가 바닥에 닿기까지의 시간(ms). 등가속이라 높을수록 오래 걸린다. */
export function fallMs(drop: number): number {
  return 1000 * Math.sqrt((2 * drop) / TUNING.fallDotsPerSec2);
}

// [의도] 입력이 없을 때 그림이 t 뒤에 처음 바뀔 수 있는 시각을 낸다. 호스트는 그때까지 공유 타이머의 틱을 건너뛴다
// [이유] 자는·쉬는 고양이는 1–2fps인데 8fps 타이머로 매 틱 표본을 뜨면 웹뷰가 그만큼 깨어난다(specs/2026-12-04-overlay-idle-cpu.md D3).
//        수면·Idle은 공유 시계로 고른 반복 동작이라 프레임 길이의 배수에서만 바뀌고, 옆방 구경(B2·B3)은 한 프레임에 머문다.
//        나머지는 매 틱 바뀔 수 있다고 보고 t를 낸다
/**
 * 이 상황의 그림이 t 뒤에 처음 바뀔 수 있는 시각. 매 틱 바뀔 수 있으면 t, 입력 없이는 바뀌지 않으면 Infinity다.
 * stillSince는 그 고양이가 쉬기 시작한 시각이다(`clockFor`). 대기·수면은 그때부터 TUNING.restPauseMs 뒤에 멈춘다.
 */
export function changesAt(situation: Situation, t: number, frameMs: Record<string, number>, stillSince = Infinity): number {
  const pauseAt = stillSince + TUNING.restPauseMs;
  // 멈추기 전의 다음 프레임 경계. 그 경계가 멈추는 시각보다 뒤면 그 사이에 프레임이 바뀌지 않으므로 다시는 바뀌지 않는다
  const boundary = (ms: number) => {
    const at = (Math.floor(t / ms) + 1) * ms;
    return at <= pauseAt ? at : Infinity;
  };
  if (situation === "A1") return boundary(frameMs.sleep_curl);
  if (situation === "A2") return boundary(frameMs.idle_loaf);
  if (situation === "B2" || situation === "B3") return Infinity;
  return t;
}

// [의도] 대기(A2)·수면(A1)이 그대로 이어지면 1분 뒤 그 순간의 프레임에서 멈춘다. 다른 상황은 멈추지 않는다
// [이유] 웹뷰는 그림을 한 번 바꿀 때마다 고정 비용(초당 1회에 웹뷰 합계 약 1%)이 들어, 0.5–1초마다 바뀌는 대기·수면만으로
//        "유휴 CPU 1% 미만"을 넘었다. 사용자가 '오래 쉬면 멈춤'을 골랐다(specs/2026-12-04-overlay-idle-cpu.md D5).
//        03 문서 반영안 14의 "대기·수면은 1–2fps 또는 정지"와 같다. 사용자의 행동이 필요한 상황(권한 등)은 계속 움직여야 한다
const RESTS: Situation[] = ["A1", "A2"];

/** 반복 동작의 프레임을 고를 시각. 대기·수면이 stillSince부터 TUNING.restPauseMs 이어졌으면 그 시각에 멈춘다. */
export function clockFor(situation: Situation, t: number, stillSince: number): number {
  return RESTS.includes(situation) ? Math.min(t, stillSince + TUNING.restPauseMs) : t;
}

// [의도] 유휴 동작은 상황이 아니다. Idle(A2)인 방 고양이 위에 얹는 연출이고, 상황과 1분 멈춤 시계는 그대로 둔다
// [이유] 사용자가 "가끔, 유휴 CPU 1% 유지"를 골랐다(specs/2026-12-05-idle-acts.md D1). 상황으로 올리면 동작이 끝날 때마다
//        꼬리 살랑임 1분(다시 그리기 120회)이 따라붙어 그 기준을 넘고, 세션 상태를 그리는 순서에도 끼어든다(같은 스펙 D4)
// [의도] 유휴 동작은 열한 가지다. 처음 여섯(어슬렁·그루밍·기지개·깜빡임·눈길·두리번)에 하품·앞발 휘두르기·덮치기·드러눕기와
//        자리 옮기기를 더했다. 새 다섯은 있는 그림만 쓴다(하품은 조르기의 yawn, 앞발·덮치기·드러눕기는 커서 반응의 paw_swat·
//        pounce·flop_side, 자리 옮기기는 어슬렁의 walk_amble). 새 종류는 두리번 앞에 끼워, 난수가 늘 0인 테스트와 늘 0.99인 테스트가
//        고르는 동작(맨 앞 어슬렁, 맨 뒤 두리번)이 전과 같다
// [이유] 사용자가 "한 동작만 하거나 가만히 있다"고 해 동작 종류를 늘리기로 했다 (specs/2026-12-09-livelier-resting-and-working-cats.md
//        D3, 유휴 동작 스펙 D2를 바꿈). 세션 상태를 알리는 그림(꾹꾹이·킁킁·상자·졸기 등)은 쉬는 동작에 쓰지 않는다(같은 스펙 D4)
/** 쉬는 고양이가 가끔 혼자 하는 동작: 어슬렁, 그루밍, 기지개, 깜빡임, 눈길, 하품, 앞발 휘두르기, 덮치기, 드러눕기, 자리 옮기기, 두리번. */
export type IdleAct = "amble" | "groom" | "stretch" | "blink" | "gaze" | "yawn" | "swat" | "pounce" | "flop" | "roam" | "look";
export const IDLE_ACTS: IdleAct[] = ["amble", "groom", "stretch", "blink", "gaze", "yawn", "swat", "pounce", "flop", "roam", "look"];

/** 동작을 마친 쉬는 고양이가 다음 차례까지 머무는 자세(그림 한 장). 없으면 식빵 자세(idle_loaf)다. */
export interface Hold {
  name: string;
  frame: number;
  flip: boolean;
}

/** 고양이 한 마리가 지금 하는 유휴 동작. */
export interface Act {
  kind: IdleAct;
  /** 시작한 시각(ms) */
  since: number;
  /** 어슬렁·자리 옮기기가 먼저 가는 쪽이고 기지개·앞발·덮치기·드러눕기가 보는 쪽이다. -1이 왼쪽이다 */
  dir: -1 | 1;
  /** 어슬렁·자리 옮기기가 한쪽으로 걷는 걸음 수 */
  strides: number;
  /** 동작을 마친 뒤 머물 자세. 없으면 식빵 자세로 돌아간다 (specs/2026-12-09-livelier-resting-and-working-cats.md D6) */
  then?: Hold;
}

/** 제자리에서 하는 동작의 한 단계. 그림은 단계가 넘어갈 때만 바뀐다. */
export interface Step {
  name: string;
  frame: number;
  ms: number;
  flip: boolean;
}

/** 방 고양이의 유휴 동작과 더한 고양이가 함께 쓰는, 단계를 늘어놓은 제자리 동작. */
export type SteppedKind = "yawn" | "swat" | "pounce" | "flop";
const STEPPED: IdleAct[] = ["yawn", "swat", "pounce", "flop"];
const isStepped = (kind: IdleAct): kind is SteppedKind => STEPPED.includes(kind);

// [의도] 하품·앞발 휘두르기·덮치기·드러눕기의 단계는 더한 고양이의 같은 동작과 하나다. 머리가 왼쪽인 그림(앞발·덮치기·드러눕기)은
//        dir이 오른쪽이면 뒤집는다
// [이유] 더한 고양이의 랜덤 동작(specs/2026-12-07-add-remove-objects-collision.md D10)이 이미 같은 그림을 같은 순서로 쓴다. 둘을 따로
//        두면 한쪽만 고쳐져 방 고양이와 더한 고양이의 같은 동작이 달라진다 (specs/2026-12-09-livelier-resting-and-working-cats.md D3)
/** 단계로 된 제자리 동작 kind의 단계들. */
export function steppedOf(kind: SteppedKind, dir: -1 | 1, frameMs: Record<string, number>): Step[] {
  const turned = (name: string, frames: number[]) => frames.map((frame): Step => ({ name, frame, ms: frameMs[name], flip: dir > 0 }));
  switch (kind) {
    case "yawn":
      return TUNING.yawnFrames.map((frame) => ({ name: "yawn", frame, ms: frameMs.yawn, flip: false }));
    case "swat":
      return turned("paw_swat", Array.from({ length: TUNING.guestSwats }, () => TUNING.nearSwatFrames).flat());
    case "pounce":
      return turned("pounce", TUNING.pounceFrames);
    case "flop":
      return turned("flop_side", TUNING.guestFlopFrames);
  }
}

/** 이어지는 같은 그림의 단계를 하나로 합친다. 그림이 바뀌지 않는 때에 호스트를 깨우지 않는다. */
export function mergeSteps(steps: Step[]): Step[] {
  const out: Step[] = [];
  for (const step of steps) {
    const last = out[out.length - 1];
    if (last && last.name === step.name && last.frame === step.frame && last.flip === step.flip) last.ms += step.ms;
    else out.push({ ...step });
  }
  return out;
}

/** 단계들의 길이(ms). */
export const stepsMs = (steps: Step[]) => steps.reduce((sum, step) => sum + step.ms, 0);

/** 단계로 된 동작이 시작한 지 ms 뒤의 단계와, 그 단계가 끝나는 때(시작에서 잰 ms). */
export function stepAt(steps: Step[], ms: number): { step: Step; ends: number } {
  let ends = 0;
  for (const step of steps) {
    ends += step.ms;
    if (ms < ends) return { step, ends };
  }
  return { step: steps[steps.length - 1], ends };
}

// 유휴 동작은 길이가 같은 단계 여럿이고 그림은 단계가 넘어갈 때만 바뀐다. 다시 그리는 횟수가 단계 수를 넘지 않는다.
// 하품·앞발·덮치기·드러눕기는 길이가 다른 단계들이다(steppedOf)
function actStepMs(kind: IdleAct, frameMs: Record<string, number>): number {
  if (kind === "amble" || kind === "roam") return frameMs.walk_amble;
  if (kind === "groom") return frameMs.groom_paw;
  if (kind === "stretch") return frameMs.stretch_bow;
  if (kind === "blink") return frameMs.loaf_blink;
  return kind === "gaze" ? TUNING.gazeHoldMs : TUNING.lookStepMs;
}

function actSteps(act: Act): number {
  // 어슬렁: 떠나기 전 한 단계, 갈 때 걸음마다, 돌아선 한 단계, 올 때 걸음마다
  if (act.kind === "amble") return 2 * act.strides + 2;
  // 자리 옮기기: 갈 때 걸음마다, 닿아서 선 한 단계. 돌아오지 않는다
  if (act.kind === "roam") return act.strides + 1;
  if (act.kind === "groom") return 2 * TUNING.groomLicks;
  if (act.kind === "stretch") return TUNING.stretchFrames.length;
  if (act.kind === "blink") return TUNING.blinkFrames.length;
  // 눈길: 왼쪽, 오른쪽. 두리번: 오른쪽 → 정면 → 왼쪽 → 정면
  return act.kind === "gaze" ? 2 : 4;
}

/** 유휴 동작의 길이(ms). */
export function actMs(act: Act, frameMs: Record<string, number>): number {
  if (isStepped(act.kind)) return stepsMs(steppedOf(act.kind, act.dir, frameMs));
  return actSteps(act) * actStepMs(act.kind, frameMs);
}

// [의도] 자리 옮기기는 dir 쪽으로 strides걸음(벽이 더 가까우면 벽) 걸어간 자리에서 끝난다. 끝난 뒤 그 자리에 눌러앉는다
// [이유] 사용자가 "쉬는 자리가 늘 같다"고 해 어슬렁(다녀옴)과 달리 돌아오지 않는 걷기를 더했다
//        (specs/2026-12-09-livelier-resting-and-working-cats.md D5, 유휴 동작 스펙 D3을 바꿈). 눌러앉은 뒤는 커서 따라오기의 눌러앉은
//        고양이와 같다(다음 차례에 걸어 돌아감, 상태가 바뀌면 달려 돌아옴. specs/2026-12-06-cursor-follow.md D3)
/** 자리 옮기기 act가 닿는 가로 자리(제자리에서 잰 도트). left·right는 제자리의 고양이 칸에서 방의 왼쪽·오른쪽 벽까지 남은 도트다. */
export function roamTo(act: Act, left: number, right: number): number {
  const room = Math.max(0, act.dir < 0 ? left : right);
  return act.dir * Math.min(act.strides * TUNING.ambleStepDots, room);
}

/** 길어지는 생각(A3)의 한 순간. 처음 10초에는 없고(chatter_alert와 `...`), 그 뒤로는 서성이거나 존다. */
export interface Muse {
  /** 서성임(10–40초) 또는 조는 생각(40초 넘음, 제자리로 걸어 돌아가는 동안 포함) */
  stage: "pace" | "doze";
  name: string;
  frame: number;
  /** 제자리에서 잰 가로 도트. 왼쪽이 음수다 */
  x: number;
  flip: boolean;
  /** `...`를 띄울지 */
  dots: boolean;
  /** 가로로 걷는 중인지 */
  walking: boolean;
  /** 입력이 없을 때 그림이 처음 바뀔 수 있는 시각. 걷거나 서 있는(chatter_alert) 동안은 t다 */
  next: number;
}

/** 서성이는 두 끝(제자리에서 잰 가로 도트). 먼저 가는 끝이 앞이다. */
export type PaceEnds = readonly [number, number];

// [의도] 서성이는 두 끝과 먼저 갈 쪽은 서성이기 시작할 때 한 번 정한다. 끝은 ±TUNING.thinkPaceDots를 그때의 벽 안으로 자른
//        것이고, 먼저 갈 쪽은 그 끝까지가 먼 쪽(같으면 왼쪽)이다. 그 뒤로 방이 바뀌면 그려지는 자리만 벽 안으로 자른다
// [이유] 표본마다 그때의 방으로 다시 정하면, 제자리가 가운데일 때 방 너비가 1px만 바뀌어도 양쪽 여유가 같아졌다 1 달라졌다 해
//        길이 거울상으로 뒤집히고, 벽 가까이에서는 끝이 바뀌어 일정 전체가 밀려 한 표본에 수십 도트를 건너뛰었다. 고양이는
//        순간이동하지 않는다(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1). 걷다가 방이 좁아진 어슬렁도 벽에서
//        자르기만 한다
/** 제자리의 고양이 칸에서 방의 왼쪽·오른쪽 벽까지 left·right 도트가 남았을 때 서성일 두 끝. */
export function paceEnds(left: number, right: number): PaceEnds {
  const lo = -Math.max(0, Math.min(TUNING.thinkPaceDots, left));
  const hi = Math.max(0, Math.min(TUNING.thinkPaceDots, right));
  return hi > -lo ? [hi, lo] : [lo, hi];
}

// [의도] 생각 중(A3)이 이어지면 처음 10초는 그대로, 10–40초는 `...`를 띄운 채 제자리 둘레를 서성이고, 40초가 넘으면 제자리로
//        걸어 돌아가 졸며 5초마다 1초 `...`를 띄운다. 시각의 함수라 since·t와 서성이기 시작할 때 정한 두 끝만으로 정해진다
// [이유] 사용자가 "대부분이 대기거나 ... 모션만 나오는게" 단조롭다고 해 생각이 길어지면 단계를 바꾸기로 골랐다
//        (specs/2026-12-06-work-rhythm.md D6). 걷는 빠르기는 어슬렁(walk_amble 한 프레임에 TUNING.ambleStepDots)이고 1도트씩
//        옮긴다(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2). 조는 단계는 프레임 경계와 `...`가 바뀔 때만 바뀐다
// [의도] 단계의 시계는 이번 A3 구간의 시간에 그 턴의 앞 A3 구간들의 시간(before)을 더한 것이다. 서성이는 길과 졸러 걸어 돌아가는
//        길은 이번 구간에서 그 단계에 든 순간에 시작하고, 그때 그려진 자리(from)에서 떠난다. 이미 40초를 넘긴 구간은 곧바로 존다
// [이유] 도구를 쓸 때마다 A3가 0초부터 다시 시작해, 도구가 많은 턴에서는 서성임·졸기가 나오지 않았다. 리듬 스펙 D6의 "그 고양이가
//        A3로 그려지기 시작한 때부터 잰다"를 턴 누적으로 바꾼다 (specs/2026-12-09-livelier-resting-and-working-cats.md D9).
//        구간 시작에 제자리로 달려 돌아오던 고양이가 서성이면 그 자리에서 길을 이어, 순간이동하지 않는다
/**
 * 생각 중인 고양이가 since부터 생각해 온 시각 t의 모습. 그 턴의 앞 A3 구간들에서 before ms를 생각했으면 그만큼 앞선 단계다.
 * 단계의 시계가 TUNING.thinkPaceMs에 닿기 전에는 undefined다. ends는 서성이기 시작할 때 정한 두 끝(`paceEnds`)이고, from은 그때
 * 그려져 있던 가로 자리(제자리에서 잰 도트, 보통 0)다. left·right는 지금 제자리의 고양이 칸에서 방의 왼쪽·오른쪽 벽까지 남은
 * 도트 수이고, 그려지는 자리는 그 안으로 자른다.
 */
export function muse(
  atlas: SceneAtlas,
  frameMs: Record<string, number>,
  since: number,
  t: number,
  ends: PaceEnds,
  left: number,
  right: number,
  before = 0,
  from = 0,
): Muse | undefined {
  const u = before + t - since;
  if (u < TUNING.thinkPaceMs) return undefined;
  // 이번 구간에서 서성이기·졸기 시작한 때(구간 시작에서 잰 ms)와 지금
  const paceFrom = Math.max(0, TUNING.thinkPaceMs - before);
  const dozeFrom = Math.max(0, TUNING.thinkDozeMs - before);
  const s = t - since;
  const dotMs = frameMs.walk_amble / TUNING.ambleStepDots;
  const steps = (walked: number) => Math.floor(walked / frameMs.walk_amble) % atlas.actions.walk_amble.frames;
  // 방이 좁아졌으면 그려지는 자리만 벽 안으로 자른다. 칸보다 좁은 방에서도 제자리(0)는 벽 안으로 친다
  const inside = (x: number) => Math.max(Math.min(0, -left), Math.min(Math.max(0, right), x));
  /** 서성이기 시작한 지 ms 뒤의 자리와, 걷는 중이면 가는 쪽(-1 왼쪽, 1 오른쪽)과 걸은 시간 */
  const pace = (ms: number) => {
    let x = from;
    let at = 0;
    for (let leg = 0; ; leg++) {
      const to = ends[leg % 2];
      const walk = Math.abs(to - x) * dotMs;
      if (ms < at + walk) return { x: x + Math.sign(to - x) * Math.floor((ms - at) / dotMs), dir: Math.sign(to - x), walked: ms - at };
      at += walk;
      if (ms < at + TUNING.thinkStandMs) return { x: to, dir: 0, walked: 0 };
      at += TUNING.thinkStandMs;
      x = to;
    }
  };
  if (u < TUNING.thinkDozeMs) {
    const { x, dir, walked } = pace(s - paceFrom);
    // walk_amble은 머리가 왼쪽이라 오른쪽으로 걸을 때 뒤집는다. 끝에서는 chatter_alert로 서 있다
    if (dir !== 0) return { stage: "pace", name: "walk_amble", frame: steps(walked), x: inside(x), flip: dir > 0, dots: true, walking: true, next: t };
    return { stage: "pace", name: "chatter_alert", frame: frameAt(atlas.actions.chatter_alert.frames, frameMs.chatter_alert, t), x: inside(x), flip: false, dots: true, walking: false, next: t };
  }
  // 40초에 있던 자리(이번 구간이 이미 졸 때 시작했으면 구간을 시작할 때 있던 자리)에서 제자리로 걸어 돌아간다
  const there = dozeFrom > paceFrom ? pace(dozeFrom - paceFrom).x : from;
  const back = s - dozeFrom;
  const walked = Math.floor(back / dotMs);
  if (walked < Math.abs(there)) {
    const x = inside(Math.sign(there) * (Math.abs(there) - walked));
    return { stage: "doze", name: "walk_amble", frame: steps(back), x, flip: there < 0, dots: true, walking: true, next: t };
  }
  // 제자리에 닿은 뒤로는 졸다가 TUNING.thinkDotsEveryMs마다 마지막 TUNING.thinkDotsMs 동안 `...`를 띄운다
  const dozing = back - Math.abs(there) * dotMs;
  const every = TUNING.thinkDotsEveryMs;
  const quiet = every - TUNING.thinkDotsMs;
  const cycle = Math.floor(dozing / every) * every;
  const dots = dozing - cycle >= quiet;
  const toggle = t - dozing + cycle + (dots ? every : quiet);
  const boundary = (Math.floor(t / frameMs.loaf_doze) + 1) * frameMs.loaf_doze;
  const frame = frameAt(atlas.actions.loaf_doze.frames, frameMs.loaf_doze, t);
  return { stage: "doze", name: "loaf_doze", frame, x: 0, flip: false, dots, walking: false, next: Math.min(boundary, toggle) };
}

/** 옆방 소음 짜증(B1) 고양이가 시끄러운 옆방 쪽 벽까지 달려가 두들기는 길. 달려가기 시작할 때 한 번 정한다. */
export interface Wall {
  /** 시끄러운 옆방이 맞닿은 벽. -1이 왼쪽이다 */
  side: -1 | 1;
  /** 달려가기 시작한 시각(ms) */
  since: number;
  /**
   * 달려가기 시작한 자리와, 그때의 방에서 벽에 닿는 자리(달려갈 곳). 제자리에서 잰 가로 도트이고 왼쪽이 음수다. 벽에 닿은 뒤의
   * 자리는 to가 아니라 지금 방의 그쪽 벽이다(방이 넓어지거나 좁아져도 벽에 붙어 있다)
   */
  from: number;
  to: number;
  /** 벽까지 달리는 시간(ms). 이미 벽에 있으면 0이다 */
  ms: number;
}

/** 벽까지 달려가는 고양이의 시각 t의 자리(제자리에서 잰 가로 도트). 달려가는 동안(t < since + ms)에만 쓴다. */
export function wallAt(wall: Wall, t: number): number {
  if (t >= wall.since + wall.ms) return wall.to;
  // 내림이라 도착하기 전에는 벽을 넘지 않는다
  const run = Math.floor((Math.abs(wall.to - wall.from) * Math.max(0, t - wall.since)) / wall.ms);
  return wall.from + Math.sign(wall.to - wall.from) * run;
}

// [의도] 달려 돌아오기, 짜증 나 벽까지 달리기, 짝 동작·구경하러 벽까지 달리기는 거리에 상관없이 우다다와 같은 빠르기로 달린다
// [이유] 0.5초에 맞춰 먼 거리를 더 빨리(넓은 창에서 4–6배) 달리던 것을 사용자가 "이따금 급가속"이라 했고 "늘 같은 빠르기"를
//        골랐다 (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2)
/** dots 도트를 달리는 데 걸리는 시간(ms). */
export function runMs(dots: number): number {
  return (Math.abs(dots) * 1000) / TUNING.zoomiesDotsPerSec;
}

/** 우다다가 오가는 두 끝(제자리에서 잰 가로 도트). 먼저 가는 끝이 앞이다. */
export type ZoomEnds = readonly [number, number];

// [의도] 우다다는 제자리 양옆 TUNING.zoomiesReachDots(벽이 더 가까우면 벽) 사이를 오간다. 두 끝과 먼저 갈 끝은 우다다를 시작할 때
//        한 번 정한다. 먼저 갈 끝은 시작하는 자리에서 먼 쪽이고, 같으면 rightFirst가 정한다(World가 우다다마다 번갈아 준다)
// [이유] 늘 왼쪽으로 출발해 방 끝 벽에서만 돌아서서, 몇 초뿐인 우다다가 넓은 창에서는 한쪽으로만 달리다 끝났다. 사용자가 "제자리
//        양옆 칸 한 칸"을 왔다갔다 하기를 골랐다 (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D1). 표본마다 그때의 방으로
//        다시 정하면 방 너비가 1px만 바뀌어도 길이 밀려 튄다(paceEnds와 같은 까닭, 같은 스펙 D3). 범위 밖에서 시작하면 먼 끝이 곧
//        범위 쪽이고, 범위 안에서 시작하면 몇 도트 만에 돌아서지 않는다
/** 제자리에서 from 도트에 있는 고양이가 우다다를 시작할 때, 방의 왼쪽·오른쪽 벽까지 left·right 도트가 남았으면 오갈 두 끝. */
export function zoomiesEnds(from: number, left: number, right: number, rightFirst: boolean): ZoomEnds {
  // 0 - … 는 -0을 피한다
  const lo = 0 - Math.max(0, Math.min(TUNING.zoomiesReachDots, left));
  const hi = Math.max(0, Math.min(TUNING.zoomiesReachDots, right));
  const toLo = Math.abs(from - lo);
  const toHi = Math.abs(hi - from);
  return toHi > toLo || (toHi === toLo && rightFirst) ? [hi, lo] : [lo, hi];
}

/**
 * from에서 우다다를 시작해 ms 동안 달린 고양이의 자리와 달리는 쪽(-1 왼쪽, 1 오른쪽, 0 제자리). 먼저 ends[0]까지 가고, 그 뒤로는
 * 두 끝을 오간다. 빠르기는 늘 TUNING.zoomiesDotsPerSec이고 자리는 1도트 단위다.
 */
export function zoomiesAt(from: number, ends: ZoomEnds, ms: number): { x: number; dir: number } {
  const run = (Math.max(0, ms) * TUNING.zoomiesDotsPerSec) / 1000;
  const [first, other] = ends;
  const lead = Math.abs(first - from);
  if (run < lead) {
    const dir = Math.sign(first - from);
    return { x: from + dir * Math.floor(run), dir };
  }
  const span = Math.abs(other - first);
  if (span === 0) return { x: first, dir: 0 };
  // 첫 끝에 닿은 뒤로는 한 바퀴(2 × span)에 첫 끝 → 다른 끝 → 첫 끝이다
  const lap = (run - lead) % (2 * span);
  const out = lap < span;
  const [start, end] = out ? [first, other] : [other, first];
  const dir = Math.sign(end - start);
  return { x: start + dir * Math.floor(out ? lap : lap - span), dir };
}

/** 그릴 것 하나. 자리는 제자리에 놓인 고양이 칸의 왼쪽 위에서 잰 도트 수다. */
export interface Part {
  kind: "cat" | "prop";
  /** 동작 이름 또는 소품 이름 */
  name: string;
  frame: number;
  x: number;
  y: number;
  flip: boolean;
}

export interface PoseInput {
  situation: Situation;
  /** 모든 고양이가 함께 쓰는 시계(ms). 반복 동작의 프레임을 여기서 골라야 같은 동작의 고양이들이 함께 움직인다 */
  t: number;
  /** 이 상황이 시작된 시각(ms). 한 번만 재생하는 연출과 이동에 쓴다 */
  since: number;
  /** 구경할 옆방이 왼쪽에 있는지 (B2·B3) */
  lookLeft: boolean;
  /** 제자리의 고양이 칸에서 방의 왼쪽·오른쪽·위쪽 벽까지 남은 도트 수 */
  left: number;
  right: number;
  top: number;
  /** 단발 오류(A8)의 `!`를 얹을지. MAY_BANG에 없는 상황에서는 얹지 않는다 */
  bang?: boolean;
  /** 낙하(D4)가 시작된 높이. 제자리에서 위로 잰 도트 수다 */
  drop?: number;
  /** Idle(A2) 위에 얹는 유휴 동작. 있으면 t는 멈춘 시계가 아니라 지금 시각이어야 한다 */
  act?: Act;
  /** Idle(A2) 위에 얹는 커서 반응의 모습(`near.ts`). 있으면 act보다 먼저 그린다 */
  near?: NearPose;
  /**
   * 쉬는(A2) 고양이가 동작 없이 식빵 자세로 있는 가로 자리. 제자리에서 잰 도트이고 없으면 제자리다. 커서에 반응하다 바라보는
   * 고양이와 눌러앉은 고양이는 제자리를 떠난 데서 쉰다 (specs/2026-12-06-cursor-follow.md D3)
   */
  rest?: number;
  /**
   * 동작 없이 쉬는(A2) 고양이가 식빵 자세 대신 머무는 자세. 그림 한 장이라 머무는 동안 다시 그리지 않는다. `!`가 뜨면 그 그림에
   * `!` 자리가 없을 때 식빵 자세로 그린다 (specs/2026-12-09-livelier-resting-and-working-cats.md D6)
   */
  hold?: Hold;
  /**
   * 우다다(A5)를 시작한 자리와 오갈 두 끝(`zoomiesEnds`). 제자리에서 잰 가로 도트다. 떠나 있던 고양이는 있던 자리에서 달리기
   * 시작한다. 없으면 제자리에서 시작해 지금 방으로 정한 두 끝을 오간다. start는 from에서 달리기 시작한 시각이고 없으면 since다
   * (다른 몸에 부딪혀 멈췄다가, 또는 닿아 돌아서서 그 자리에서 다시 달리는 우다다)
   */
  zoom?: { from: number; ends: ZoomEnds; start?: number };
  /**
   * 우다다(A5)하다 다른 몸에 부딪힌 고양이의 충돌 동작. 있으면 달리는 그림 대신 그린다. 그때 t는 지금 시각이어야 한다
   * (specs/2026-12-07-add-remove-objects-collision.md D8·D9)
   */
  bump?: Bump;
  /**
   * 제자리로 달려 돌아오는 중이면 지금 자리(제자리에서 잰 가로 도트). 있으면 situation의 그림 대신 달리는 고양이만 그린다.
   * 그때 t는 멈춘 시계가 아니라 지금 시각이어야 한다
   */
  dash?: number;
  /** 클릭 ♥를 얹을지. 얹는 동안 다른 말풍선은 그리지 않는다 */
  heart?: boolean;
  /** 길어지는 생각(A3)의 모습(`muse`). 있으면 chatter_alert 대신 그린다 */
  muse?: Muse;
  /** 프롬프트 받기(E2)를 하는 가로 자리. 제자리에서 잰 도트이고 없으면 제자리다. 서성이던·우다다하던 고양이는 서 있던 데서 한다 */
  perkX?: number;
  /** 조용한 작업(A4)에서 실행 중인 도구의 갈래. 없거나 모르는 값이면 꾹꾹이다 */
  tool?: string;
  /** 조용한 작업(A4)에서 지금 갈래의 도구가 쉬지 않고 이어진 시간(ms). 없으면 0이다 */
  toolMs?: number;
  /** 옆방 소음 짜증(B1)에서 벽까지 달려가는 길. 있으면 제자리 하악질 대신 그린다. 그때 t는 지금 시각이어야 한다 */
  wall?: Wall;
  /**
   * 몸의 높이. 바닥(제자리의 높이)에서 위로 잰 도트이고 없으면 바닥이다. 글자 줄 위에 올라앉았거나 건너뛰는 쉬는(A2) 고양이와,
   * 거기서 뛰어내리는 고양이(dash)에만 준다 (specs/2026-12-07-text-cat-tower.md D5·D6)
   */
  lift?: number;
  /** dash가 글자 줄 위에서 뛰어내리는 것인지. 참이면 달리는 그림 대신 뛰어드는 그림(pounce 2번)을 그린다 */
  jump?: boolean;
}

/** 고양이 옆에 놓는 소품. 자리는 그 동작·프레임의 `atlas.anchors` 값이고, x·y는 고양이 칸이 제자리에서 옮겨진 도트 수다. */
export function beside(atlas: SceneAtlas, name: string, action: string, frame: number, x: number, y: number, flip: boolean): Part {
  const [ax, ay] = atlas.anchors[action][name][frame];
  // 고양이를 뒤집을 때 함께 뒤집는 소품은 자리도 칸 안에서 좌우를 바꾼다
  const width = atlas.props[name][0].length;
  return { kind: "prop", name, frame: 0, x: x + (flip ? atlas.cell - ax - width : ax), y: y + ay, flip };
}

/** 달리다 다른 몸에 부딪힌 고양이가 하는 그림: 놀라 뛰기 또는 헤롱헤롱. */
export type BumpArt = "startle_jump" | "dizzy_sway";
export const BUMP_ARTS: BumpArt[] = ["startle_jump", "dizzy_sway"];

/** 충돌 동작 하나. x는 부딪힌 자리(고양이 칸이 제자리에서 옮겨진 가로 도트), dir은 달려가던 쪽(-1 왼쪽, 1 오른쪽)이다. */
export interface Bump {
  art: BumpArt;
  since: number;
  x: number;
  dir: -1 | 1;
}

// [의도] 달리다 부딪힌 고양이는 그 자리에서 놀라 뛰거나(startle_jump, 프레임별로 TUNING.jumpDots만큼 뜸) 눈이 빙글빙글 돌며
//        헤롱거린다(dizzy_sway, 머리 위에 별 stars_1·stars_2가 번갈아 뜸). 놀란 고양이는 달려가던 쪽을 본다
// [이유] 사용자가 "달리기 모션중에 충돌시에만 충돌한 모션"과 "있는 그림에 추가로 헤롱헤롱 하는 그림 추가 ... 부딫히면 랜덤등장"을
//        골랐다 (specs/2026-12-07-add-remove-objects-collision.md D8·D9). zoomies_run과 startle_jump는 머리가 왼쪽이다
/** 충돌 동작의 시각 t의 그림. */
export function bumpParts(atlas: SceneAtlas, frameMs: Record<string, number>, bump: Bump, t: number): Part[] {
  const frame = frameAt(atlas.actions[bump.art].frames, frameMs[bump.art], t - bump.since);
  if (bump.art === "startle_jump") return [{ kind: "cat", name: "startle_jump", frame, x: bump.x, y: -TUNING.jumpDots[frame], flip: bump.dir > 0 }];
  return [
    { kind: "cat", name: "dizzy_sway", frame, x: bump.x, y: 0, flip: false },
    beside(atlas, frame % 2 === 0 ? "stars_1" : "stars_2", "dizzy_sway", frame, bump.x, 0, false),
  ];
}

// [의도] 제자리를 떠나 있던 고양이가 새 상황을 그리기 전에 제자리로 달려 돌아오는 동안에는, 그 상황의 그림·소품·말풍선 대신
//        먼지 없는 달리기 그림만 그린다
// [이유] 사용자가 "갑자기 원 위치로 순간이동"한다고 했다. 세션 상태가 바뀌거나 우다다가 끝나면 곧바로 제자리에 그리던 것을
//        "달려 돌아온 뒤 새 상태"로 골랐다 (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1·D6)
// [의도] 글자 줄 위에서 뛰어내리는 고양이는 달리는 그림이 아니라 뛰어드는 그림(pounce 2번)을 지금 높이에 그린다
// [이유] 공중에서 달리는 그림은 어색하다. 새 그림 없이 덮치기의 뛰어듦을 쓴다 (specs/2026-12-07-text-cat-tower.md D6)
/**
 * 제자리에서 x도트 떨어진 데서 제자리 쪽으로 달리는 고양이. zoomies_run은 머리가 왼쪽이라 오른쪽으로 달릴 때 뒤집는다.
 * jump면 바닥에서 lift도트 위를 뛰어내리는 고양이다(pounce도 머리가 왼쪽이다).
 */
function dashParts(atlas: SceneAtlas, frameMs: Record<string, number>, t: number, x: number, lift: number, jump: boolean): Part[] {
  if (jump) return [{ kind: "cat", name: "pounce", frame: 2, x, y: -lift, flip: x < 0 }];
  return [{ kind: "cat", name: "zoomies_run", frame: frameAt(atlas.actions.zoomies_run.frames, frameMs.zoomies_run, t), x, y: 0, flip: x < 0 }];
}

/**
 * 상황 하나의 한 순간에 그릴 것들. 단발 오류의 `!`와 클릭 ♥는 고양이를 따라가고, 그동안 다른 말풍선은 그리지 않는다.
 * 둘이 겹치면 ♥만 그린다.
 */
export function pose(atlas: SceneAtlas, frameMs: Record<string, number>, input: PoseInput): Part[] {
  const parts =
    input.dash !== undefined ? dashParts(atlas, frameMs, input.t, input.dash, input.lift ?? 0, input.jump === true) : situationParts(atlas, frameMs, input);
  const body = parts.find((part) => part.kind === "cat");
  // 입주 상자가 떨어지는 동안에는 고양이가 보이지 않아 얹을 데가 없다
  if (!body) return parts;
  const plain = () => parts.filter((part) => !part.name.startsWith("bubble_"));
  if (input.heart) {
    // [의도] 클릭 ♥는 하던 동작 위에 얹는다. 쉬는 고양이(식빵 자세)만 눈을 감는다
    // [이유] 사용자가 "모든 방 고양이"를 골랐다. 상황을 바꾸지 않아야 상태 표시가 가려지지 않는다
    //        (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D3). loaf_blink 1번은 ^^로 감은 눈이고
    //        올려 두기 ♥(near.ts)와 같은 그림이다
    const petted = body.name === "idle_loaf" ? { ...body, name: "loaf_blink", frame: 1 } : body;
    const heart = beside(atlas, "bubble_heart", petted.name, petted.frame, petted.x, petted.y, petted.flip);
    return [...plain().map((part) => (part === body ? petted : part)), heart];
  }
  if (!input.bang || input.dash !== undefined || !MAY_BANG.includes(input.situation)) return parts;
  return [...plain(), beside(atlas, "bubble_bang", body.name, body.frame, body.x, body.y, body.flip)];
}

/** 상황 하나의 한 순간에 그릴 것들. 앞에 있는 것부터 그린다(소품이 고양이를 덮는다). */
function situationParts(atlas: SceneAtlas, frameMs: Record<string, number>, input: PoseInput): Part[] {
  const { situation, t } = input;
  const elapsed = t - input.since;
  const loop = (action: string, frames = atlas.actions[action].frames) => frameAt(frames, frameMs[action], t);
  const cat = (name: string, frame: number, x = 0, y = 0, flip = false): Part => ({ kind: "cat", name, frame, x, y, flip });
  const prop = (name: string, action: string, frame: number, x = 0, y = 0, flip = false) => beside(atlas, name, action, frame, x, y, flip);
  const withProp = (action: string, name: string, frame = loop(action)) => [cat(action, frame), prop(name, action, frame)];

  switch (situation) {
    case "A1":
      return [cat("sleep_curl", loop("sleep_curl"))];
    case "A2": {
      const { act, near } = input;
      // [의도] 글자 줄 위의 쉬는 고양이는 쉬는 그림·커서 바라보기·제자리 동작을 모두 올라앉은 자리(가로 rest, 높이 lift)에서 한다
      // [이유] 올라앉은 채 제자리(바닥)에 그리면 순간이동이다(specs/2026-12-07-text-cat-tower.md D5). 바닥의 고양이는 lift가 없고,
      //        제자리 동작은 제자리에 있는 고양이만 하므로 rest가 0이라 그림이 전과 같다
      const y = -(input.lift ?? 0);
      if (near) {
        const body = cat(near.name, near.frame, near.x, y, near.flip);
        // ♥ 말풍선은 `?`처럼 기호가 거울상이 되지 않게 뒤집지 않는다
        return near.heart ? [body, prop("bubble_heart", near.name, near.frame, near.x, y)] : [body];
      }
      const rest = input.rest ?? 0;
      if (!act) {
        // [의도] 동작을 마친 고양이는 다음 차례까지 고른 자세로 머문다. `!`가 떴는데 그 그림에 `!` 자리가 없으면 식빵 자세로 그린다
        // [이유] specs/2026-12-09-livelier-resting-and-working-cats.md D6. `!`가 뜨면 World가 자세를 지우지만(settle), 그 전에 그림에
        //        없는 `!` 자리를 찾으면 그릴 수 없다
        const hold = input.hold && !(input.bang && !atlas.anchors[input.hold.name]?.bubble_bang) ? input.hold : undefined;
        if (hold) return [cat(hold.name, hold.frame, rest, y, hold.flip)];
        return [cat("idle_loaf", loop("idle_loaf"), rest, y)];
      }
      // 하품·앞발·덮치기·드러눕기는 길이가 다른 단계들이고 쉬던 자리(올라앉은 자리 포함)에서 한다
      if (isStepped(act.kind)) {
        const { step: now } = stepAt(mergeSteps(steppedOf(act.kind, act.dir, frameMs)), t - act.since);
        return [cat(now.name, now.frame, rest, y, now.flip)];
      }
      // 단계로 센 시각. 그림은 단계가 넘어갈 때 바뀐다
      const beat = Math.max(0, (t - act.since) / actStepMs(act.kind, frameMs));
      const step = Math.min(Math.floor(beat), actSteps(act) - 1);
      if (act.kind === "amble") {
        // 갈 때 strides걸음, 돌아서서 strides걸음. walk_amble은 머리가 왼쪽이라 오른쪽으로 걸을 때 뒤집는다
        const back = step > act.strides;
        // [의도] 자리는 걸음마다 건너뛰지 않고 시각을 따라 1도트씩 옮긴다. 걸음 그림과 보는 쪽은 전처럼 단계마다 바뀐다
        // [이유] 한 걸음(4도트)을 한 번에 옮기면 "뚝뚝 끊어진다"고 사용자가 했다
        //        (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2). 단계가 넘어가는 시각의 자리는 전과 같다:
        //        strides단계에 가장 먼 데 닿아 한 단계 머물고, 돌아와서 마지막 한 단계는 제자리에 서 있는다.
        //        갈 때는 내리고 올 때는 올려서, 도트가 넘어가는 때가 단계의 1/ambleStepDots마다 오고 걸음 그림이 바뀌는 때와
        //        겹친다. 반올림하면 그 둘이 어긋나 다시 그리는 횟수가 걸음 수만큼 는다(웹뷰는 다시 그릴 때마다 비용이 든다)
        const dots = back
          ? Math.ceil(Math.max(0, 2 * act.strides + 1 - beat) * TUNING.ambleStepDots)
          : Math.floor(Math.min(beat, act.strides) * TUNING.ambleStepDots);
        const room = Math.max(0, act.dir < 0 ? input.left : input.right);
        const frame = (back ? step - act.strides - 1 : step) % atlas.actions.walk_amble.frames;
        return [cat("walk_amble", frame, act.dir * Math.min(dots, room), 0, (back ? -act.dir : act.dir) > 0)];
      }
      if (act.kind === "roam") {
        // 자리 옮기기: 어슬렁의 갈 때와 같고 돌아서지 않는다. 마지막 한 단계는 닿은 자리(roamTo)에 서 있는다
        const dots = Math.floor(Math.min(beat, act.strides) * TUNING.ambleStepDots);
        const room = Math.max(0, act.dir < 0 ? input.left : input.right);
        return [cat("walk_amble", step % atlas.actions.walk_amble.frames, act.dir * Math.min(dots, room), 0, act.dir > 0)];
      }
      if (act.kind === "groom") return [cat("groom_paw", step % atlas.actions.groom_paw.frames, rest, y)];
      // stretch_bow도 머리가 왼쪽이다
      if (act.kind === "stretch") return [cat("stretch_bow", TUNING.stretchFrames[step], rest, y, act.dir > 0)];
      if (act.kind === "blink") return [cat("loaf_blink", TUNING.blinkFrames[step], rest, y)];
      // loaf_gaze는 0번이 왼쪽, 1번이 오른쪽을 본다
      if (act.kind === "gaze") return [cat("loaf_gaze", step, rest, y)];
      // 두리번: C2와 같은 순서(오른쪽 → 정면 → 왼쪽 → 정면)이고 말풍선은 없다
      return [cat("sit_look", step % 2 === 0 ? 1 : 0, rest, y, step === 2)];
    }
    case "A3": {
      const { muse } = input;
      if (!muse) return withProp("chatter_alert", "bubble_dots");
      // `...`는 걷는 쪽을 따라 고양이와 함께 뒤집는다(`!`와 같다)
      const body = cat(muse.name, muse.frame, muse.x, 0, muse.flip);
      return muse.dots ? [body, prop("bubble_dots", muse.name, muse.frame, muse.x, 0, muse.flip)] : [body];
    }
    case "A4":
      // [의도] 조용한 작업은 실행 중인 도구의 갈래로 그림을 고른다. 읽기는 바닥 킁킁, 웹은 위 보기, 셸은 열린 상자에서 머리를
      //        내민 모습(C1과 달리 상자가 떨어지지 않고 바로 놓임), 편집·그 밖·값 없음·모르는 값은 꾹꾹이다. 모두 제자리에서 그린다
      // [이유] 사용자가 "도구마다 다른 동작"(아이디어 3-2)을 골랐다 (specs/2026-12-06-work-variety.md D2). A3와 A4가 도구 호출마다
      //        오가므로 킁킁·위 보기는 꾹꾹이·생각 중과 같은 앉은 몸통이다(sprites/actions/README.md 4.1). A4는 `!`를 띄우는
      //        상황이라(MAY_BANG) 네 그림 모두 `bubble_bang` 자리가 있다
      // [의도] 셸의 상자는 모든 고양이가 함께 쓰는 시계로 머리를 내밀고(box_peek 1번) 있다가 잠깐 쏙 들어가기(0번)를 되풀이한다.
      //        같은 갈래의 도구가 TUNING.toolLongMs 넘게 이어지면 기본 그림과 변주를 TUNING.toolSwapMs마다 번갈아 그린다. 변주는
      //        읽기·웹이 앉아 옆을 봄(sit_look 1번, 변주마다 보는 쪽을 바꿈), 편집·그 밖이 앞발 핥기(groom_paw), 셸이 반대쪽을 봄이다.
      //        `!`가 떠 있으면 기본 그림이다
      // [이유] 사용자가 "일하는 동안에도 한 그림만 나온다"고 했다. 셸 그림이 한 장으로 멈춰 있었고, 서브에이전트·긴 명령처럼 오래
      //        걸리는 도구는 몇 분씩 같은 그림이었다 (specs/2026-12-09-livelier-resting-and-working-cats.md D7·D8, 작업 변주 스펙 D2를
      //        바꿈). groom_paw에는 `bubble_bang` 자리가 없다
      const long = (input.toolMs ?? 0) - TUNING.toolLongMs;
      const swap = long < 0 ? -1 : Math.floor(long / TUNING.toolSwapMs);
      const varied = swap >= 0 && swap % 2 === 0 && !input.bang;
      // 변주마다 보는 쪽을 바꾼다. sit_look 1번은 오른쪽을 본다
      const aside = Math.floor(swap / 2) % 2 === 1;
      if (input.tool === "shell") {
        const [out, ducked] = TUNING.shellPeekMs;
        const peek = t % (out + ducked) < out ? 1 : 0;
        return [cat("box_peek", peek, 0, 0, varied), prop("box_open", "box_peek", peek, 0, 0, varied)];
      }
      if (input.tool === "read") return [varied ? cat("sit_look", 1, 0, 0, aside) : cat("sniff_floor", loop("sniff_floor"))];
      if (input.tool === "web") return [varied ? cat("sit_look", 1, 0, 0, !aside) : cat("look_up", loop("look_up"))];
      return [varied ? cat("groom_paw", loop("groom_paw")) : cat("knead_sit", loop("knead_sit"))];
    case "A5": {
      // [의도] 있던 자리(보통은 제자리)에서 시작해 제자리 양옆 칸 한 칸(벽이 더 가까우면 벽) 사이를 오간다. 두 끝은 우다다를 시작할
      //        때 정한 것이고, 방이 좁아지면 그려지는 자리만 벽 안으로 자른다. zoomies_run은 머리가 왼쪽이라 오른쪽으로 달릴 때 뒤집는다
      // [이유] specs/2026-12-07-zoomies-back-and-forth-steady-run.md D1·D3. 칸보다 좁은 방과 방 밖의 고양이(left·right가 0)는
      //        제자리에서 달린다
      // 다른 몸에 부딪힌 동안에는 그 자리에서 충돌 동작을 한다 (specs/2026-12-07-add-remove-objects-collision.md D8)
      if (input.bump) return bumpParts(atlas, frameMs, input.bump, t);
      const zoom: NonNullable<PoseInput["zoom"]> = input.zoom ?? { from: 0, ends: zoomiesEnds(0, input.left, input.right, false) };
      const frame = loop("zoomies_run");
      const { x: at, dir } = zoomiesAt(zoom.from, zoom.ends, t - (zoom.start ?? input.since));
      // + 0은 -0을 0으로 바꾼다
      const x = Math.max(Math.min(0, -input.left), Math.min(Math.max(0, input.right), at)) + 0;
      const flip = dir > 0;
      const dust = prop(frame % 2 === 0 ? "dust_1" : "dust_2", "zoomies_run", frame, x, 0, flip);
      // 벽에서 막 돌아서면 뒤따르는 먼지의 자리가 벽 밖(옆방)이다. 그 동안은 먼지를 그리지 않는다
      const inRoom = dust.x >= -input.left && dust.x + atlas.props[dust.name][0].length <= atlas.cell + input.right;
      const runner = cat("zoomies_run", frame, x, 0, flip);
      return inRoom ? [runner, dust] : [runner];
    }
    case "A6":
      // 앞발을 들었다 대는 앞 두 프레임만 되풀이한다
      return withProp("paw_push", "cup", loop("paw_push", 2));
    case "A7": {
      // 끝까지 한 번 밀고 나면 누운 컵을 두고 딴 데를 본다
      const frame = Math.floor(elapsed / frameMs.paw_push);
      if (frame < atlas.actions.paw_push.frames) return withProp("paw_push", "cup", frame);
      return withProp("sit_look", "cup_lying", 1);
    }
    case "A9": {
      const frame = loop("startle_jump");
      const y = -TUNING.jumpDots[frame];
      return [cat("startle_jump", frame, 0, y), prop("bubble_bang", "startle_jump", frame, 0, y)];
    }
    case "B1": {
      const { wall } = input;
      if (!wall) return withProp("annoyed_hiss", "bubble_anger");
      // [의도] 시끄러운 옆방 쪽 벽까지 먼지 없이 달려가, 칸의 그쪽 변을 벽에 대고 앞발로 벽을 두들긴다. 💢는 방 안쪽(머리 위)이다.
      //        달려가는 동안은 달려가기 시작할 때 정한 곳으로 가고 방이 좁아지면 그려지는 자리만 벽 안으로 자른다. 벽에 닿은 뒤에는
      //        지금 방의 그쪽 벽(칸보다 좁은 방이면 제자리)에 붙어 두들긴다
      // [이유] 사용자가 "하악질 뒤 벽 두들기기"를 골랐다 (specs/2026-12-06-work-variety.md D4). 빠르기는 달려 돌아오기와 같다.
      //        wall_bang은 오른쪽 벽을 보고 그렸고 앞발 끝이 칸 오른쪽 끝 열에 닿으므로, 왼쪽 벽에서는 뒤집는다. 💢는 `!`처럼
      //        고양이와 함께 뒤집어 양쪽 벽에서 서로 거울상이 되게 한다. 닿은 뒤에도 정한 자리에 두면 방이 넓어질 때(분할선을
      //        시끄러운 쪽으로 옮김, 창 최대화) 벽에서 떨어진 채 허공을 쳤다. 쪽은 그대로라 대상은 튀지 않는다(같은 스펙 A5)
      const [lo, hi] = [Math.min(0, -input.left), Math.max(0, input.right)];
      if (t < wall.since + wall.ms) {
        const x = Math.max(lo, Math.min(hi, wallAt(wall, t)));
        return [cat("zoomies_run", loop("zoomies_run"), x, 0, wall.to > wall.from)];
      }
      const x = wall.side < 0 ? lo : hi;
      const frame = loop("wall_bang");
      const flip = wall.side < 0;
      return [cat("wall_bang", frame, x, 0, flip), prop("bubble_anger", "wall_bang", frame, x, 0, flip)];
    }
    case "B2":
    case "B3":
      // sit_look 1번 프레임은 오른쪽을 본다
      return [cat("sit_look", 1, 0, 0, input.lookLeft)];
    case "C1": {
      if (elapsed < TUNING.boxFallMs) {
        // 닫힌 상자가 방 위쪽 끝에서 바닥까지 곧게 떨어진다. 고양이는 상자 안에 있어 보이지 않는다
        const [x, floorY] = atlas.anchors.box_peek.box_closed[0];
        const y = Math.round(-input.top + (floorY + input.top) * (elapsed / TUNING.boxFallMs));
        return [{ kind: "prop", name: "box_closed", frame: 0, x, y, flip: false }];
      }
      return withProp("box_peek", "box_open", elapsed < TUNING.boxFallMs + TUNING.boxPeekLowMs ? 0 : 1);
    }
    case "C2": {
      // 오른쪽 → 정면 → 왼쪽 → 정면. 말풍선은 `?`가 거울상이 되지 않게 고양이를 따라 뒤집지 않는다
      const step = Math.floor(elapsed / frameMs.sit_look) % 4;
      const frame = step % 2 === 0 ? 1 : 0;
      return [cat("sit_look", frame, 0, 0, step === 2), prop("bubble_question", "sit_look", frame)];
    }
    case "D3":
      // 쥐인 동안. 자리는 호스트가 방 목록으로 옮긴다
      return [cat("held_dangle", loop("held_dangle"))];
    case "D4": {
      // 놓인 높이에서 제자리까지 등가속으로 떨어진다. 떨어진 거리는 ½·가속도·시간²이다
      const fallen = (TUNING.fallDotsPerSec2 / 2) * (elapsed / 1000) ** 2;
      return [cat("fall_flail", loop("fall_flail"), 0, -Math.max(0, Math.round((input.drop ?? 0) - fallen)))];
    }
    case "D5": {
      const step = Math.min(Math.floor(elapsed / frameMs.land_squash), TUNING.landFrames.length - 1);
      return [cat("land_squash", TUNING.landFrames[step])];
    }
    case "E1": {
      // [의도] 턴이 끝나 Idle로 돌아오면 깜빡임 대신 정면을 보고 앉아 꼬리를 세운다
      // [이유] 사용자가 "사용자 쪽으로 돌아앉아 꼬리를 세우는 동작"(아이디어 2-2)을 골랐다 (specs/2026-12-06-work-rhythm.md D3)
      const step = Math.min(Math.floor(elapsed / frameMs.sit_tail_up), TUNING.tailUpFrames.length - 1);
      return [cat("sit_tail_up", TUNING.tailUpFrames[step])];
    }
    case "E2": {
      // [의도] 프롬프트를 받은 순간 웅크렸다 벌떡 일어나 곧게 앉는다. 말풍선은 없다
      // [이유] 사용자가 "엔터를 치는 순간 벌떡 일어나"(아이디어 2-1)를 골랐다 (specs/2026-12-06-work-rhythm.md D1)
      const step = Math.min(Math.floor(elapsed / frameMs.perk_up), TUNING.perkFrames.length - 1);
      return [cat("perk_up", TUNING.perkFrames[step], input.perkX ?? 0)];
    }
  }
}
