// 글자 캣타워의 호스트 쪽: 브로커가 넘긴 칸 단위 글자 줄을 방 기준 픽셀 발판으로 바꾼다 (specs/2026-12-07-text-cat-tower.md D3).
// 엔진(../src)은 터미널을 모르고 방 기준 픽셀 사각형만 받는다. Windows Terminal의 칸이 화면의 몇 px인지는 여기서 짐작한다.
import type { Ledge } from "../src/perch";
import type { Rect } from "../src/rooms";
import type { HostMessage, RoomsMessage } from "./route";

/** 브로커 ws의 `ledges`가 싣는 한 세션의 글자 줄 모양. 칸 단위이고 화면 왼쪽 위 칸이 (0, 0)이다. 글자 내용은 없다. */
export interface CellLedges {
  /** 터미널 화면의 열 수와 행 수 */
  columns: number;
  rows: number;
  /** 글자가 있는 사각형 [x, y, 열 수, 행 수] */
  lines: [number, number, number, number][];
}

/** 세션 하나의 글자 줄 메시지. 지울 때는 ledges가 null이다 (`broker/README.md`의 "글자 줄"). */
export interface LedgesMessage {
  type: "ledges";
  session_id: string;
  ledges: CellLedges | null;
}

// Windows Terminal 분할 창(`TermControl`)의 안쪽 여백. 모두 DIP이고 화면 배율을 곱해 쓴다.
// (가정) WT의 기본값이다: padding 8, 세로 스크롤바 16. 스크롤바를 숨긴 프로필을 둘째로 본다. 패딩을 바꾼 프로필은 맞지 않는다
// (실제 창에서 재지 않았다: 같은 스펙의 남은 것)
const WT_LAYOUTS = [
  { pad: 8, bar: 16 },
  { pad: 8, bar: 0 },
];

// 칸 크기가 둘 이상 맞을 때 고르는 데 쓰는 WT 기본 글꼴(Cascadia Mono)의 비율: 글자 폭과 줄 높이를 글꼴 크기(px)로 나눈 값.
// (가정) 글꼴 파일의 수치(advance 1200, ascender 1977, descender 480, em 2048)에서 왔고 WT가 칸을 정수 px로 반올림한다고 봤다
const FONT_ADVANCE = 1200 / 2048;
const FONT_LINE = (1977 + 480) / 2048;
// WT 기본 글꼴 크기(pt)와, 맞춰 볼 크기의 범위(반 포인트 단위)
const FONT_PT = 12;
const FONT_PTS = { from: 6, to: 36, step: 0.5 };

/** n칸이 들어가고 n+1칸은 들어가지 않는 정수 칸 크기들: space / (n + 1) < 칸 ≤ space / n. */
function sizes(space: number, n: number): number[] {
  const out: number[] = [];
  for (let size = Math.floor(space / (n + 1)) + 1; size <= space / n; size++) out.push(size);
  return out;
}

/** 칸 w×h가 WT 기본 글꼴의 어느 크기(pt)에서 나오면 그 크기와 기본 크기의 차이, 나오지 않으면 Infinity. */
function offDefault(w: number, h: number, dpr: number): number {
  let best = Infinity;
  for (let pt = FONT_PTS.from; pt <= FONT_PTS.to; pt += FONT_PTS.step) {
    const px = ((pt * 96) / 72) * dpr;
    if (Math.max(1, Math.round(px * FONT_ADVANCE)) === w && Math.max(1, Math.round(px * FONT_LINE)) === h) {
      best = Math.min(best, Math.abs(pt - FONT_PT));
    }
  }
  return best;
}

// [의도] 방 사각형과 열·행 수에서 칸 크기(px)를 짐작한다. 여백 가정을 차례로 넣어, 그 열 수·행 수가 꼭 들어맞는 정수 칸 크기가
//        가로·세로 모두 있는 첫 가정을 쓴다. 맞는 크기가 둘 이상이면 WT 기본 글꼴에서 나오는 크기(기본 12pt에 가까운 것 먼저),
//        그것도 없으면 그 글꼴의 폭·높이 비에 가까운 것을 고른다. 어느 가정에도 맞는 크기가 없으면 null이다
// [이유] 플러그인은 칸 수만 알고 px를 모른다. 터미널은 남는 px를 버리고 칸을 채우므로 "n칸이 들어가고 n+1칸은 안 들어간다"가
//        칸 크기를 좁힌다. 열은 수가 많아 대개 하나로 정해지지만 행은 적어 둘이 맞는 일이 흔하다(방 높이 545px·19행이면 28과 29).
//        틀린 칸 크기로 그리면 고양이가 글자 줄에서 어긋나 서므로, 맞는 크기가 없을 때는 발판을 내지 않는다
/** 방 rect(px)에 columns×rows칸이 들어 있을 때의 칸 크기와 첫 칸의 자리(방 왼쪽 위에서 잰 px). dpr은 화면 배율이다. */
export function cellOf(columns: number, rows: number, rect: Rect, dpr: number): { w: number; h: number; x: number; y: number } | null {
  if (!(columns >= 1) || !(rows >= 1) || !(dpr > 0)) return null;
  for (const { pad, bar } of WT_LAYOUTS) {
    const edge = Math.round(pad * dpr);
    const widths = sizes(rect.w - 2 * edge - Math.round(bar * dpr), columns);
    const heights = sizes(rect.h - 2 * edge, rows);
    if (widths.length === 0 || heights.length === 0) continue;
    let best: { w: number; h: number; off: number; skew: number } | null = null;
    for (const w of widths) {
      for (const h of heights) {
        const off = offDefault(w, h, dpr);
        const skew = Math.abs(h / w - FONT_LINE / FONT_ADVANCE);
        if (!best || off < best.off || (off === best.off && skew < best.skew)) best = { w, h, off, skew };
      }
    }
    return { w: best!.w, h: best!.h, x: edge, y: edge };
  }
  return null;
}

/**
 * 칸 단위 글자 줄 cells를 방 rect의 왼쪽 위에서 잰 픽셀 사각형으로 바꾼다. 방 밖으로 나가는 곳은 잘라 내고, 칸 크기를 짐작할 수
 * 없으면(`cellOf`) 빈 목록을 낸다. dpr은 화면 배율(devicePixelRatio)이다.
 */
export function ledgesOf(cells: CellLedges, rect: Rect, dpr: number): Ledge[] {
  const cell = cellOf(cells.columns, cells.rows, rect, dpr);
  if (!cell) return [];
  const out: Ledge[] = [];
  for (const [x, y, w, h] of cells.lines) {
    // 화면 밖의 칸은 버린다
    const left = Math.max(0, x);
    const top = Math.max(0, y);
    const right = Math.min(cells.columns, x + w);
    const bottom = Math.min(cells.rows, y + h);
    if (right <= left || bottom <= top) continue;
    out.push({ x: cell.x + left * cell.w, y: cell.y + top * cell.h, w: (right - left) * cell.w, h: (bottom - top) * cell.h });
  }
  return out;
}

/** 캔버스(WT 창 왼쪽 위 기준 px) 위의 선분 하나: 발판의 윗변. */
export interface Trace {
  x: number;
  y: number;
  w: number;
}

// [의도] 실제 창에서 발판이 글자 줄에 맞는지 눈으로 보려고, 지금 그 창의 방에 있는 세션들의 발판 윗변을 캔버스 좌표로 낸다
// [이유] 칸 크기는 짐작이라(`cellOf`) 패딩·글꼴·스크롤바를 바꾼 프로필에서는 어긋날 수 있다. 오버레이를 `NYANG_DEBUG_LEDGES=1`로
//        띄우면 웹뷰 주소에 `ledges=1`이 붙고, 호스트가 이 선을 고양이 위에 덧그린다. 엔진은 건드리지 않는다
/** 받은 메시지에서 방 사각형, 세션의 방, 세션의 글자 줄을 기억해 발판 윗변을 낸다. window는 이 오버레이 창이 덮는 WT 창이다. */
export function ledgeTracer(window: number): { hear(msg: HostMessage): void; traces(dpr: number): Trace[] } {
  const rects = new Map<string, Rect>();
  const homes = new Map<string, string>();
  const cells = new Map<string, CellLedges>();
  const housed = (view: { session_id: string; pane: { runtime_id: string } | null }): void => {
    if (view.pane) homes.set(view.session_id, view.pane.runtime_id);
    else homes.delete(view.session_id);
  };
  const roomed = (msg: RoomsMessage): void => {
    if (msg.window !== window) return;
    rects.clear();
    for (const room of msg.rooms) rects.set(room.runtime_id, room.rect);
  };
  const lined = ({ session_id, ledges }: LedgesMessage): void => {
    if (ledges) cells.set(session_id, ledges);
    else cells.delete(session_id);
  };
  return {
    hear(msg) {
      if (msg.type === "snapshot") {
        rects.clear();
        homes.clear();
        cells.clear();
        msg.sessions.forEach(housed);
        msg.rooms.forEach(roomed);
        (msg.ledges ?? []).forEach(lined);
      } else if (msg.type === "rooms") {
        roomed(msg);
      } else if (msg.type === "session") {
        housed(msg);
      } else if (msg.type === "ledges") {
        lined(msg);
      } else {
        homes.delete(msg.session_id);
        cells.delete(msg.session_id);
      }
    },
    traces(dpr) {
      const out: Trace[] = [];
      for (const [session_id, lines] of cells) {
        const rect = rects.get(homes.get(session_id) ?? "");
        if (!rect) continue;
        for (const ledge of ledgesOf(lines, rect, dpr)) out.push({ x: rect.x + ledge.x, y: rect.y + ledge.y, w: ledge.w });
      }
      return out;
    },
  };
}
