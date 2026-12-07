// 뜨는 영역에서 받은 사각형을 창 셀 좌표의 글자 줄 목록으로 바꾼다. 순수 함수만 둔다.
// 근거는 experiments/11-text-ledges/README.md(실험 11), 결정은 specs/2026-12-07-text-cat-tower.md.

/** 영역 밑에 그려진 것 하나: `[x, y, 열, 행, 종류]`. 영역의 왼쪽 위가 (0, 0)이다. */
export type Under = readonly [number, number, number, number, 'interface' | 'conversation']

/** Client가 보낸 것: 영역의 크기(칸)와 그 밑의 사각형들. */
export type Seen = { columns: number; rows: number; beneath: readonly Under[] }

/** 창의 크기(칸). */
export type Size = { columns: number; rows: number }

/** 글자 줄 하나: 창의 왼쪽 위에서 잰 `[x, y, 열, 행]`(칸). */
export type Line = readonly [number, number, number, number]

/** 한 번에 보내는 줄 수의 상한. 브로커도 같은 수에서 자른다. */
export const MOST = 256

const whole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10_000

/**
 * Client가 보낸 값을 읽는다. 모양이 다르면 null.
 *
 * [이유] `ui.message`의 `data`는 코드가 보낸 것이라 그대로 믿지 않는다(타입 문서: "input to validate").
 */
export function read(data: unknown): Seen | null {
  if (typeof data !== 'object' || data === null) return null
  const { columns, rows, beneath } = data as Record<string, unknown>
  if (!whole(columns) || !whole(rows) || !Array.isArray(beneath)) return null
  const under: Under[] = []
  for (const one of beneath) {
    if (!Array.isArray(one) || one.length !== 5) return null
    const [x, y, w, h, kind] = one as unknown[]
    if (!whole(x) || !whole(y) || !whole(w) || !whole(h)) return null
    if (kind !== 'interface' && kind !== 'conversation') return null
    under.push([x, y, w, h, kind])
  }

  return { columns, rows, beneath: under }
}

/**
 * 창 아랫변이 영역의 몇 행째인지. 알 수 없으면 null.
 *
 * [의도] 영역을 입력줄 뭉치 아래로 넉넉히 늘려 두면 창 아랫변 밖은 영역 아랫변에 닿고 영역 너비를
 *        다 덮는 `interface` 사각형 하나로 온다(실험 11의 결과 3). 그 사각형의 y가 창 아랫변이다.
 * [이유] 뜨는 영역이 창의 몇 행에 있는지는 API에 없다. 입력줄 뭉치의 높이도 오지 않는다.
 */
export function floor(seen: Seen): number | null {
  for (const [x, y, w, h, kind] of seen.beneath) {
    if (kind === 'interface' && x === 0 && w === seen.columns && y + h === seen.rows) return y
  }

  return null
}

/**
 * 받은 사각형을 창 셀 좌표의 글자 줄로 바꾼다. 영역의 자리를 낼 수 없으면 null.
 *
 * - 영역의 오른쪽 끝은 창의 오른쪽 끝 열이다(실험 11의 결과 1).
 * - 영역의 왼쪽 끝에 닿은 줄은 창의 왼쪽 끝에서 시작한 것으로 본다.
 *
 * [이유] 닿는 범위가 오른쪽 40열뿐이라 줄의 왼쪽 끝은 오지 않는다. 터미널의 글자 줄은 왼쪽부터
 *        채우므로, 범위의 왼쪽 끝까지 이어진 줄은 그 왼쪽도 글자라고 본다 (추론). 범위에 닿지 않는
 *        짧은 줄은 알 수 없어 줄 목록에 없다.
 */
export function lines(seen: Seen, size: Size): Line[] | null {
  const end = floor(seen)
  if (end === null || seen.columns <= 0) return null
  const left = size.columns - seen.columns
  const top = size.rows - end
  if (left < 0 || size.rows <= 0) return null
  const out: Line[] = []
  for (const [x, y, w, h] of seen.beneath) {
    // 창 아랫변 밖과 빈 사각형은 줄이 아니다
    if (y >= end || w <= 0 || h <= 0) continue
    const rows = Math.min(h, end - y)
    const row = top + y
    if (row < 0) continue
    out.push(x === 0 ? [0, row, left + w, rows] : [left + x, row, w, rows])
  }
  out.sort((a, b) => a[1] - b[1] || a[0] - b[0])

  return out.slice(0, MOST)
}
