// 냥터미널 플러그인의 hooks 모듈. 화면 글자 줄의 모양을 냥터미널 오버레이(브로커)에 알린다.
//
// 길: 입력줄 옆 폭 0인 칸(BesidePrompt)에서 뜨는 상자 → 그 안의 Client(ledges.tsx)가 밑에 그려진 것의
//     사각형을 보냄 → 여기서 창 셀 좌표의 줄 목록으로 바꿔 `POST http://127.0.0.1:<port>/ledges`.
// 결정과 남은 것은 specs/2026-12-07-text-cat-tower.md, 잰 값은 experiments/11-text-ledges/README.md.
//
// [의도] 보내는 때는 (1) 줄 모양이 바뀐 때(0.5초에 많아야 한 번), (2) 턴이 끝난 때 한 번,
//        (3) 60초마다 같은 값을 다시. 턴이 도는 동안에는 보내지 않는다.
// [이유] 고양이는 쉬는 동안에만 글자 줄에 오른다. 브로커는 세션이 일을 시작하면 발판을 지우므로
//        턴이 끝나면 바뀌지 않았어도 다시 보내야 하고, 오버레이를 다시 띄운 뒤에는 60초 안에 회복한다.
// [이유] 글자 내용은 읽지 않는다. 받는 것도 보내는 것도 사각형(칸 단위)뿐이다.
import type { EngineInterface, Register } from 'claude-code'

import { floor, lines, read } from './shape'
import type { Seen, Size } from './shape'

// 뜨는 상자를 닿는 범위 아래로 늘리는 행 수. 입력줄 뭉치와 창 아랫변을 이 안에서 찾는다(실험 11의 결과 3).
// 뭉치가 이보다 높으면(여러 줄 입력 등) 영역의 자리를 낼 수 없어 발판을 비운다.
const BELOW = 24
// 보내는 사이의 가장 짧은 틈.
const GAP_MS = 500
// 같은 값을 다시 보내는 주기. 보내기가 실패한 뒤 다시 해 보는 주기이기도 하다.
const AGAIN_MS = 60_000
// 브로커는 같은 PC에 있다. 오래 기다리지 않는다.
const TIMEOUT_MS = 2_000

type Address = { port: number; token: string; from: string }

type State = {
  // 창 크기. Underlay가 알려 준 값(높이만 바뀌어도 옴)과 BesidePrompt의 viewport(높이만 바뀌면 낡음).
  window: Size | null
  view: Size | null
  seen: Seen | null
  isWorking: boolean
  address: Address | null
  hasLooked: boolean
  // 마지막으로 잘 보낸 본문과 보낸 시각. 실패한 뒤에는 quietUntil까지 보내지 않는다.
  sent: string | null
  sentAt: number | null
  quietUntil: number
  isWaiting: boolean
  isForced: boolean
  result: string
}

const acceptable = (port: unknown, token: unknown): boolean =>
  typeof port === 'number' &&
  Number.isInteger(port) &&
  port > 0 &&
  port < 65_536 &&
  typeof token === 'string' &&
  /^[\x21-\x7e]{1,128}$/.test(token)

// 브로커의 주소. 개발·실험용 환경 변수를 먼저 보고, 없으면 오버레이가 저장한 install.json을 읽는다.
// 못 찾으면 null(오버레이를 띄운 적이 없는 PC). 이 플러그인은 그때 아무것도 하지 않는다.
async function find($: EngineInterface): Promise<Address | null> {
  const port = Number(await $.env.get('NYANG_PORT'))
  const token = await $.env.get('NYANG_TOKEN')
  if (token !== undefined && acceptable(port, token)) {
    return { port, token, from: 'NYANG_PORT·NYANG_TOKEN' }
  }
  const development = await $.env.get('NYANG_DATA_DIR')
  const local = await $.env.get('LOCALAPPDATA')
  const folder =
    development !== undefined && development !== ''
      ? development
      : local !== undefined && local !== ''
        ? `${local}/nyang-terminal`
        : null
  if (folder === null) return null
  try {
    const saved: unknown = JSON.parse(await $.fs.read(`${folder}/install.json`))
    if (typeof saved !== 'object' || saved === null) return null
    const { port: savedPort, token: savedToken } = saved as Record<string, unknown>
    if (!acceptable(savedPort, savedToken)) return null

    return { port: savedPort as number, token: savedToken as string, from: `${folder}/install.json` }
  } catch {
    return null
  }
}

// 주소를 한 번 찾아 둔다. 못 찾았으면 60초 주기(again)가 다시 찾는다.
async function located($: EngineInterface, state: State): Promise<Address | null> {
  if (state.address === null && !state.hasLooked) {
    state.hasLooked = true
    state.address = await find($)
  }

  return state.address
}

// 지금 줄 모양을 보낸다. isForced면 마지막에 보낸 것과 같아도 보낸다.
async function flush($: EngineInterface, state: State, isForced: boolean): Promise<void> {
  state.isForced ||= isForced
  const size = state.window ?? state.view
  if (state.isWorking || state.seen === null || size === null) return
  const address = await located($, state)
  if (address === null) return
  const now = await $.clock.now()
  if (now < state.quietUntil) return
  const body = JSON.stringify({
    session_id: await $.session.id(),
    columns: size.columns,
    rows: size.rows,
    // 영역의 자리를 낼 수 없으면 빈 목록을 보내 낡은 발판을 지운다
    lines: lines(state.seen, size) ?? [],
  })
  if (!state.isForced && body === state.sent) return
  const wait = state.sentAt === null ? 0 : GAP_MS - (now - state.sentAt)
  if (wait > 0) {
    if (!state.isWaiting) {
      state.isWaiting = true
      $.clock.after(wait, () => {
        state.isWaiting = false
        void flush($, state, false)
      })
    }

    return
  }
  state.isForced = false
  state.sentAt = now
  try {
    const answer = await $.http.fetch(`http://127.0.0.1:${address.port}/ledges`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-nyang-token': address.token },
      body,
      timeoutMs: TIMEOUT_MS,
    })
    state.sent = answer.ok ? body : null
    state.result = answer.ok ? '보냄' : `브로커가 거절함 (HTTP ${answer.status})`
    if (!answer.ok) state.quietUntil = now + AGAIN_MS
  } catch {
    // 오버레이가 떠 있지 않다. 다음 주기까지 쉰다.
    state.sent = null
    state.result = '브로커에 닿지 않음 (오버레이가 떠 있지 않은 듯함)'
    state.quietUntil = now + AGAIN_MS
  }
}

// 60초마다: 주소를 못 찾았거나 보내기가 실패했으면 주소를 다시 읽고, 지금 값을 한 번 더 보낸다.
async function again($: EngineInterface, state: State): Promise<void> {
  if (state.address === null || state.sent === null) {
    const had = state.address !== null
    state.address = await find($)
    state.hasLooked = true
    // 주소가 새로 생겼으면 입력줄 옆 칸을 그리게 한다
    if (!had && state.address !== null) $.ui.invalidate('ui.render')
  }
  state.quietUntil = 0
  await flush($, state, true)
}

// `/nyang`이 보이는 진단.
function report(state: State): string {
  const size = state.window ?? state.view
  const found = state.seen === null || size === null ? null : lines(state.seen, size)
  const end = state.seen === null ? null : floor(state.seen)

  return [
    '냥터미널 플러그인 (글자 줄 모양)',
    `- 브로커 주소: ${state.address === null ? '못 찾음 (오버레이를 한 번 띄우면 install.json이 생깁니다)' : `127.0.0.1:${state.address.port} (${state.address.from})`}`,
    `- 창 크기: ${size === null ? '아직 모름' : `${size.columns}열 × ${size.rows}행${state.window === null ? ' (Underlay가 불리지 않아 viewport 값)' : ''}`}`,
    `- 뜨는 영역: ${state.seen === null ? '아직 받지 못함 (전체 화면 레이아웃인지 확인: /tui fullscreen)' : `${state.seen.columns}열 × ${state.seen.rows}행, 사각형 ${state.seen.beneath.length}개, 창 아랫변은 ${end === null ? '못 찾음' : `${end}행째`}`}`,
    `- 글자 줄: ${found === null ? '없음' : `${found.length}개`}`,
    `- 마지막 전송: ${state.result}${state.isWorking ? ' (지금은 턴이 도는 중이라 보내지 않음)' : ''}`,
  ].join('\n')
}

export const register: Register = on => {
  const state: State = {
    window: null,
    view: null,
    seen: null,
    isWorking: false,
    address: null,
    hasLooked: false,
    sent: null,
    sentAt: null,
    quietUntil: 0,
    isWaiting: false,
    isForced: false,
    result: '아직 보내지 않음',
  }

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'nyang',
      description: '냥터미널 플러그인이 잰 창 크기, 글자 줄 수, 마지막 전송 결과를 보인다',
    })
    $.clock.every(AGAIN_MS, () => {
      void again($, state)
    })

    return next(e)
  })

  on('command.run', { command: 'nyang' }, () => ({ text: report(state) }))

  // 창 크기만 읽고 아무것도 그리지 않는다.
  on('ui.render', { component: 'Underlay' }, ($, e, next) => {
    const { columns, rows } = e.props
    const had = state.window
    state.window = { columns, rows }
    if (had === null || had.columns !== columns || had.rows !== rows) void flush($, state, false)

    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    // 데스크톱 앱의 칸은 다루지 않는다(오버레이는 Windows Terminal 위에만 뜬다).
    if (e.surface !== 'terminal') return next(e)
    const { floatRows, floatColumns, isWorking } = e.props
    const ended = state.isWorking && !isWorking
    state.isWorking = isWorking
    if (e.viewport !== undefined) state.view = { columns: e.viewport.columns, rows: e.viewport.rows }
    if ((await located($, state)) === null || floatRows <= 0 || floatColumns <= 0) return next(e)
    // 턴이 끝났다: 바뀌지 않았어도 한 번 보낸다
    if (ended) void flush($, state, true)
    const { Box, Client } = $.ui.resolve(e)

    return (
      <Box width={0} height={1}>
        <Box
          position="absolute"
          anchor="above"
          right={0}
          bottom={-BELOW}
          width={floatColumns}
          height={floatRows + BELOW}
        >
          <Client
            key="ledges"
            module="./ledges.tsx"
            width={floatColumns}
            height={floatRows + BELOW}
            props={{ columns: floatColumns, rows: floatRows + BELOW }}
          />
        </Box>
      </Box>
    )
  })

  on('ui.message', ($, e, next) => {
    if (e.element !== 'ledges') return next(e)
    const seen = read(e.data)
    if (seen !== null) {
      state.seen = seen
      void flush($, state, false)
    }

    return next(e)
  })
}
