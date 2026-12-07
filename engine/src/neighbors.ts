// 이웃 고양이끼리: 좌우로 맞닿은 두 방의 쉬는 고양이가 분할선에서 하는 짝 동작(코 인사·앞발 톡)과, 오래 일하는 옆방을 벽에 붙어
// 구경하기의 그림. 누가 언제 하는지는 World가 정하고, 여기서는 정해진 길과 시각으로 한 순간의 모습만 낸다 (specs/2026-12-06-neighbor-cats.md).
import type { NearPose } from "./near";
import { frameAt } from "./player";
import { runMs, wallAt, type Wall } from "./situation";
import { TUNING } from "./tuning";

/** 짝 동작의 종류: 코 인사(nose_boop), 앞발 톡(paw_tap). */
export type PairKind = "boop" | "tap";
export const PAIR_KINDS: PairKind[] = ["boop", "tap"];

/** 짝 동작을 하는 고양이 한 마리의 각본. 두 고양이가 같은 actAt·endAt을 갖는다. */
export interface Duet {
  /** 이 고양이가 하는 그림: 코 인사, 앞발 톡에서 앞발을 내밂, 앞발 톡을 받음(분할선 쪽을 보고 앉음) */
  role: "boop" | "tap" | "look";
  /** 짝 고양이의 방 */
  mate: string;
  /** 분할선 쪽 벽까지 달려가는 길. side는 짝의 방이 맞닿은 벽(-1 왼쪽)이다 */
  run: Wall;
  /** 둘 다 벽에 닿아 동작을 시작하는 시각과, 동작을 마치는 시각(그 뒤로는 달려 돌아온다) */
  actAt: number;
  endAt: number;
}

/** 바쁜 이웃을 구경하는 고양이 한 마리. */
export interface Watch {
  /** 구경하는 옆방 */
  room: string;
  /** 그 방 쪽 벽까지 달려가는 길. side는 그 방이 맞닿은 벽(-1 왼쪽)이다 */
  run: Wall;
}

// [의도] 벽까지 달려가는 동안은 달려가기 시작할 때 정한 곳으로 가고, 방이 좁아지면 그려지는 자리만 벽 안으로 자른다. 벽에 닿은
//        뒤에는 지금 방의 그쪽 벽(칸보다 좁은 방이면 제자리)에 칸의 그쪽 변을 붙인다
// [이유] 벽 두들기기와 같은 규칙이다(specs/2026-12-06-work-variety.md D4, situation.ts의 B1). 닿은 뒤에도 정한 자리에 두면 분할선을
//        옮겨 방이 넓어질 때 벽에서 떨어진 채 허공에 코를 내밀고, 좁아지면 벽 밖(옆방)에 그려진다(neighbor-cats A3)
/** 벽까지 달려가는 고양이의 시각 t의 자리(제자리에서 잰 가로 도트). lo·hi는 지금 방에서 그 고양이가 갈 수 있는 왼쪽·오른쪽 끝이다. */
export function toWall(run: Wall, t: number, lo: number, hi: number): number {
  if (t < run.since + run.ms) return Math.max(lo, Math.min(hi, wallAt(run, stepped(run.since, t))));
  return run.side < 0 ? lo : hi;
}

// [의도] 이웃에게 달려가고 달려 돌아오는 고양이는 since부터 1000 / TUNING.neighborRunFps ms마다만 자리와 그림을 바꾼다. 그 사이의
//        표본은 앞 칸의 시각으로 그린다
// [이유] 짝 동작은 두 마리가 벽까지 갔다 오는 데 1초 넘게 달려(거리만큼), 초당 30번으로 그리면 유휴 동작 차례 하나의 다시 그리기가 어슬렁만큼
//        늘어 쉬는 고양이 4마리 30분의 상한(평균 초당 0.5회)을 넘었다 (specs/2026-12-06-neighbor-cats.md D6). 호스트가 표본을 아무리
//        촘촘히 떠도 바뀌는 횟수가 같도록 엔진에서 묶는다
/** since에 시작한 이웃 달리기를 시각 t에 그릴 때 쓰는 시각. */
export function stepped(since: number, t: number): number {
  const step = 1000 / TUNING.neighborRunFps;
  return since + Math.floor((t - since) / step) * step;
}

/** 벽까지 달려가는 중인지. */
export const running = (run: Wall, t: number) => t < run.since + run.ms;

/** 먼지 없이 벽까지 달려가는 그림. zoomies_run은 머리가 왼쪽이라 오른쪽으로 달릴 때 뒤집는다. */
function dashing(run: Wall, t: number, frameMs: Record<string, number>, runFrames: number, x: number): NearPose {
  return { name: "zoomies_run", frame: frameAt(runFrames, frameMs.zoomies_run, stepped(run.since, t)), x, flip: run.to > run.from, heart: false };
}

// [의도] 짝 동작: 분할선 쪽 벽까지 달려가 칸의 그쪽 변을 벽에 대고 마주 본다. 왼쪽 방 고양이는 그대로, 오른쪽 방 고양이는 뒤집는다.
//        먼저 닿은 고양이는 제 그림의 첫 프레임(고개를 내밂·앞발 듦, 받는 쪽은 sit_look 1번)으로 짝을 기다리고, 둘 다 닿은 때(actAt)부터
//        TUNING.boopFrames·tapFrames를 차례로 보인다
// [이유] specs/2026-12-06-neighbor-cats.md D2·D5. nose_boop·paw_tap·sit_look 1번은 오른쪽(분할선)을 보고 그렸고 코·앞발 끝이 칸 오른쪽
//        끝 열에 닿으므로, 두 칸이 벽을 사이에 두고 맞닿으면 코와 앞발이 분할선 앞에서 만난다. 받는 쪽은 새 그림 없이 sit_look 1번이다
/** 짝 동작을 하는 고양이의 시각 t의 모습. 동작을 마친 뒤(t ≥ endAt)에는 부르지 않는다. */
export function duetPose(duet: Duet, t: number, frameMs: Record<string, number>, runFrames: number, lo: number, hi: number): NearPose {
  const x = toWall(duet.run, t, lo, hi);
  if (running(duet.run, t)) return dashing(duet.run, t, frameMs, runFrames, x);
  const flip = duet.run.side < 0;
  if (duet.role === "look") return { name: "sit_look", frame: 1, x, flip, heart: false };
  const name = duet.role === "boop" ? "nose_boop" : "paw_tap";
  const beats = duet.role === "boop" ? TUNING.boopFrames : TUNING.tapFrames;
  const step = t < duet.actAt ? 0 : Math.min(beats.length - 1, Math.floor((t - duet.actAt) / frameMs[name]));
  return { name, frame: beats[step], x, flip, heart: false };
}

// [의도] 바쁜 이웃 구경: 그 방 쪽 벽까지 달려가 칸의 그쪽 변을 벽에 대고 sit_look 1번(오른쪽을 봄, 왼쪽 벽이면 뒤집음)으로 앉아 있다.
//        앉은 뒤에는 그림이 바뀌지 않는다
// [이유] specs/2026-12-06-neighbor-cats.md D3 "분할선 쪽 벽까지 달려가 그쪽을 보고 앉아(`sit_look`) 구경". 그림이 멈춰 있어야
//        다시 그리지 않아 1분 멈춤 규칙을 그대로 따른다
/** 구경하는 고양이의 시각 t의 모습. */
export function watchPose(watch: Watch, t: number, frameMs: Record<string, number>, runFrames: number, lo: number, hi: number): NearPose {
  const x = toWall(watch.run, t, lo, hi);
  if (running(watch.run, t)) return dashing(watch.run, t, frameMs, runFrames, x);
  return { name: "sit_look", frame: 1, x, flip: watch.run.side < 0, heart: false };
}

/**
 * 제자리에서 from 도트에 있는 고양이가 side 쪽 벽(제자리에서 잰 to 도트)까지 달려가는 길. 빠르기는 달려 돌아오기와 같고 걸리는
 * 시간의 상한은 없다 (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2).
 */
export function runTo(side: -1 | 1, from: number, to: number, t: number): Wall {
  return { side, since: t, from, to, ms: runMs(to - from) };
}
