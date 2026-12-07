// 지키는 요구: specs/2026-12-07-text-cat-tower.md의 플러그인 쪽 완료 조건.
// - 받은 사각형을 창 셀 좌표의 줄 목록으로 바꾼다(실험 11에서 잰 값 그대로).
// - 줄 모양이 바뀐 때만, 0.5초에 많아야 한 번, 턴이 도는 동안에는 보내지 않고 끝나면 한 번,
//   60초마다 같은 값을 다시 보낸다.
// - 브로커 주소를 모르면 아무것도 그리지 않고 보내지 않는다.
import { expect, mock, test } from 'claude-code/testing'
import type { Beneath, On } from 'claude-code'

import { floor, lines, read } from './shape'

const VIEW = { isScrolledBack: false }
const BESIDE = {
  plugin: 'nyang-terminal',
  surface: 'terminal',
  component: 'BesidePrompt',
  props: { maxColumns: 33, floatRows: 8, floatColumns: 40, isWorking: false, view: VIEW },
  viewport: { columns: 100, rows: 30, isFullscreen: true },
} as const
const UNDERLAY = {
  plugin: 'nyang-terminal',
  surface: 'terminal',
  component: 'Underlay',
  props: { columns: 100, rows: 30, isWorking: false, view: VIEW },
  viewport: { columns: 100, rows: 30, isFullscreen: true },
} as const

// 실험 11의 `below` 표본(영역 40×20, 창 100×30)과 같은 모양: 창 아랫변 밖 7행, 입력줄 위에 쌓인 한 줄,
// 글자 줄 셋, 입력줄 위아래의 선 둘.
const BELOW: Beneath[] = [
  { x: 0, y: 13, columns: 40, rows: 7, kind: 'interface' },
  { x: 20, y: 8, columns: 18, rows: 1, kind: 'interface' },
  { x: 0, y: 0, columns: 26, rows: 1, kind: 'conversation' },
  { x: 0, y: 2, columns: 38, rows: 1, kind: 'conversation' },
  { x: 0, y: 3, columns: 9, rows: 1, kind: 'conversation' },
  { x: 0, y: 9, columns: 40, rows: 1, kind: 'conversation' },
  { x: 0, y: 11, columns: 40, rows: 1, kind: 'conversation' },
]
// 창 100×30에서 영역은 60열·17행부터다. 영역의 왼쪽 끝에 닿은 줄은 창의 0열부터로 본다.
const BELOW_LINES = [
  [0, 17, 86, 1],
  [0, 19, 98, 1],
  [0, 20, 69, 1],
  [80, 25, 18, 1],
  [0, 26, 100, 1],
  [0, 28, 100, 1],
]

const under = (shapes: readonly Beneath[]) => shapes.map(b => [b.x, b.y, b.columns, b.rows, b.kind])

type Sent = { url: string; token: string | undefined; body: Record<string, unknown> }

// 플러그인 밑에서 엔진을 대신한다: 시계, 환경 변수, 세션 id, 그리고 나가는 요청을 받아 적는 브로커.
function world(on: On, variables: Record<string, string>, status = 200) {
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, variables)
  const sent: Sent[] = []
  on('command.register', () => ({ value: { command: 'nyang' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'session-1' }))
  on('http.fetch', (_, e) => {
    sent.push({
      url: e.url,
      token: e.init?.headers?.['x-nyang-token'],
      body: JSON.parse(typeof e.init?.body === 'string' ? e.init.body : '{}') as Record<string, unknown>,
    })

    return { value: { status, ok: status === 200, headers: {}, text: '' } }
  })

  return { clock, sent }
}

const ADDRESS = { NYANG_PORT: '23456', NYANG_TOKEN: 'token-1' }

// 영역이 놓이고 그 밑의 모양이 처음 재어질 때까지. 영역이 놓인 순간에는 밑의 모양이 아직 없어 빈 목록이
// 먼저 나가고, 재어진 모양은 0.5초 틈을 지켜 그 뒤에 나간다.
async function shown(
  ui: { resize: (size: { columns: number; rows: number }) => Promise<void>; setBeneath: (beneath: readonly Beneath[]) => Promise<void> },
  clock: { advance: (ms: number) => Promise<void> },
) {
  await ui.resize({ columns: 40, rows: 20 })
  await ui.setBeneath(BELOW)
  await clock.advance(500)
}

test('받은 사각형은 창 셀 좌표의 줄이 되고, 영역 왼쪽 끝에 닿은 줄은 창 왼쪽 끝에서 시작한다', () => {
  const seen = read({ columns: 40, rows: 20, beneath: under(BELOW) })
  expect(seen).not.toBeNull()
  if (seen === null) return
  expect(floor(seen)).toBe(13)
  expect(lines(seen, { columns: 100, rows: 30 })).toEqual(BELOW_LINES)
  // 창이 커도 영역은 오른쪽 아래에 붙는다: 220×70이면 180열·57행부터
  expect(lines(seen, { columns: 220, rows: 70 })?.[0]).toEqual([0, 57, 206, 1])
})

test('창 아랫변 밖 사각형이 없으면 영역의 자리를 낼 수 없다', () => {
  const seen = read({ columns: 40, rows: 8, beneath: under(BELOW.slice(2, 5)) })
  expect(seen).not.toBeNull()
  if (seen === null) return
  expect(floor(seen)).toBeNull()
  expect(lines(seen, { columns: 100, rows: 30 })).toBeNull()
})

test('모양이 다른 값은 읽지 않는다', () => {
  expect(read(null)).toBeNull()
  expect(read({ columns: 40, rows: 20 })).toBeNull()
  expect(read({ columns: 40, rows: 20, beneath: [[0, 0, 4, 1, 'text']] })).toBeNull()
  expect(read({ columns: 40, rows: 20, beneath: [[0, 0, 4.5, 1, 'conversation']] })).toBeNull()
  expect(read({ columns: -1, rows: 20, beneath: [] })).toBeNull()
})

test('글자 줄이 보이면 창 셀 좌표의 줄 목록을 브로커에 보내고, 같은 모양은 다시 보내지 않는다', async ($, on) => {
  const { clock, sent } = world(on, ADDRESS)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const window = await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)

  // 칸은 폭 0이고, 뜨는 상자는 닿는 범위(40×8)를 아래로 24행 늘린 크기다
  expect((await ui.find({ key: 'ledges' }))?.props).toMatchObject({ width: 40, height: 32 })

  await shown(ui, clock)
  // 영역이 놓인 순간의 빈 목록, 그다음 잰 모양
  expect(sent.map(one => (one.body.lines as unknown[]).length)).toEqual([0, 6])
  const last = sent.at(-1)
  expect(last?.url).toBe('http://127.0.0.1:23456/ledges')
  expect(last?.token).toBe('token-1')
  expect(last?.body).toEqual({ session_id: 'session-1', columns: 100, rows: 30, lines: BELOW_LINES })

  // 같은 모양이 다시 와도 보내지 않는다
  const count = sent.length
  await clock.advance(5_000)
  await ui.setBeneath(BELOW)
  await clock.settle()
  expect(sent.length).toBe(count)

  await ui.unmount()
  await window.unmount()
})

test('바뀐 모양은 0.5초에 많아야 한 번 보내고, 마지막 모양이 남는다', async ($, on) => {
  const { clock, sent } = world(on, ADDRESS)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)
  await shown(ui, clock)
  const count = sent.length

  // 0.1초 간격으로 세 번 바뀐다(글자가 흘러 들어오는 중)
  for (const width of [10, 20, 30]) {
    await clock.advance(100)
    await ui.setBeneath([...BELOW, { x: 0, y: 5, columns: width, rows: 1, kind: 'conversation' }])
  }
  await clock.settle()
  expect(sent.length).toBe(count)
  await clock.advance(500)
  expect(sent.length).toBe(count + 1)
  expect(sent.at(-1)?.body.lines).toContainEqual([0, 22, 90, 1])
})

test('턴이 도는 동안에는 보내지 않고, 끝나면 바뀌지 않았어도 한 번 보낸다', async ($, on) => {
  const { clock, sent } = world(on, ADDRESS)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)
  await shown(ui, clock)
  const count = sent.length

  await clock.advance(2_000)
  await ui.redraw({ ...BESIDE.props, isWorking: true })
  await ui.setBeneath([...BELOW, { x: 0, y: 6, columns: 12, rows: 1, kind: 'conversation' }])
  await clock.advance(2_000)
  expect(sent.length).toBe(count)

  // 턴이 끝난다. 화면이 처음 모양으로 돌아와 있어도(바뀐 것이 없어도) 보낸다
  await ui.setBeneath(BELOW)
  await ui.redraw({ ...BESIDE.props, isWorking: false })
  await clock.settle()
  expect(sent.length).toBe(count + 1)
  expect(sent.at(-1)?.body.lines).toEqual(BELOW_LINES)
})

test('60초마다 같은 값을 다시 보낸다', async ($, on) => {
  const { clock, sent } = world(on, ADDRESS)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)
  await shown(ui, clock)
  const count = sent.length

  await clock.advance(59_000)
  expect(sent.length).toBe(count)
  await clock.advance(2_000)
  expect(sent.length).toBe(count + 1)
  expect(sent.at(-1)?.body).toEqual(sent.at(-2)?.body)
})

test('창 높이만 바뀌면 Underlay가 알려 준 행 수로 줄의 행을 다시 낸다', async ($, on) => {
  const { clock, sent } = world(on, ADDRESS)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const window = await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)
  await shown(ui, clock)

  await clock.advance(1_000)
  await window.redraw({ ...UNDERLAY.props, rows: 44 })
  await clock.settle()
  expect(sent.at(-1)?.body).toMatchObject({ columns: 100, rows: 44 })
  expect((sent.at(-1)?.body.lines as number[][])[0]).toEqual([0, 31, 86, 1])
})

test('오버레이가 저장한 install.json에서 브로커 주소를 읽는다', async ($, on) => {
  // 테스트는 POSIX 경로로 본다(Windows에서는 %LOCALAPPDATA%가 `C:\\Users\\…\\AppData\\Local`이다)
  const { clock, sent } = world(on, { LOCALAPPDATA: '/local' })
  const asked: string[] = []
  on('fs.read', (_, e) => {
    asked.push(e.path)

    return { value: '{"port":31234,"token":"0123456789abcdef0123456789abcdef","asked":true}' }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)
  await shown(ui, clock)

  expect(asked).toEqual(['/local/nyang-terminal/install.json'])
  expect(sent.at(-1)?.url).toBe('http://127.0.0.1:31234/ledges')
  expect(sent.at(-1)?.token).toBe('0123456789abcdef0123456789abcdef')
})

test('브로커 주소를 모르면 칸을 그리지 않고 아무것도 보내지 않는다', async ($, on) => {
  const { clock, sent } = world(on, {})
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)

  expect(await ui.find({ key: 'ledges' })).toBeUndefined()
  expect(await ui.keepsBeneath()).toBe(true)
  await clock.advance(120_000)
  expect(sent.length).toBe(0)
})

test('브로커에 닿지 않으면 다음 주기까지 쉬고, 그때 다시 보낸다', async ($, on) => {
  const { clock, sent } = world(on, ADDRESS, 401)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)
  await shown(ui, clock)
  const count = sent.length
  expect(count).toBeGreaterThan(0)

  // 거절당한 뒤 모양이 바뀌어도 다음 주기 전에는 보내지 않는다
  await clock.advance(5_000)
  await ui.setBeneath([...BELOW, { x: 0, y: 6, columns: 12, rows: 1, kind: 'conversation' }])
  await clock.advance(5_000)
  expect(sent.length).toBe(count)
  await clock.advance(60_000)
  expect(sent.length).toBe(count + 1)
})

test('/nyang은 잰 값과 마지막 전송 결과를 보인다', async ($, on) => {
  const { clock } = world(on, ADDRESS)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)
  await shown(ui, clock)

  const answer = await $.command.run({ command: 'nyang', args: '' })
  expect(answer.text).toContain('127.0.0.1:23456')
  expect(answer.text).toContain('100열 × 30행')
  expect(answer.text).toContain('글자 줄: 6개')
  expect(answer.text).toContain('마지막 전송: 보냄')
})

test('개발용 NYANG_DATA_DIR이 있으면 그 폴더의 install.json을 읽는다', async ($, on) => {
  const { clock, sent } = world(on, { NYANG_DATA_DIR: '/tmp/nyang', LOCALAPPDATA: '/local' })
  const asked: string[] = []
  on('fs.read', (_, e) => {
    asked.push(e.path)

    return { value: '{"port":31235,"token":"t"}' }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.ui.mount(UNDERLAY)
  const ui = await $.ui.mount(BESIDE)
  await shown(ui, clock)

  expect(asked).toEqual(['/tmp/nyang/install.json'])
  expect(sent.at(-1)?.url).toBe('http://127.0.0.1:31235/ledges')
})
