// 실험 11의 기록 플러그인. 입력줄 옆 폭 0인 칸에서 뜨는 상자로 닿을 수 있는 영역을 덮고,
// 그 안의 Client(probe.tsx)가 받은 값(영역 크기, beneath)을 파일에 한 줄씩 남긴다.
//
// [의도] 뜨는 영역의 원점이 창의 어느 칸인지는 API에 없다. Client가 영역의 네 귀퉁이에
//        글자를 찍어 두면 `tmux capture-pane`에서 그 글자의 창 좌표를 읽을 수 있다.
// [이유] 화면 내용은 읽지 않는다. 받는 것은 사각형과 그 종류뿐이다.
import type { EngineInterface, Register } from 'claude-code'

// 영역을 닿는 범위 밖으로 늘려 보는 양(칸). 환경 변수 NYANG_EXP11_GROW="아래,왼쪽,위"로 주고,
// 없으면 닿는 범위 그대로다.
type Grow = { below: number; left: number; up: number }

// 모듈 변수: 다시 불러오면 처음부터 다시 쌓인다.
let out: string | undefined
let grow: Grow | undefined
const lines: string[] = []

async function grown($: EngineInterface): Promise<Grow> {
  if (grow !== undefined) return grow
  const [below, left, up] = ((await $.env.get('NYANG_EXP11_GROW')) ?? '')
    .split(',')
    .map(one => Math.max(0, Math.trunc(Number(one)) || 0))
  grow = { below: below ?? 0, left: left ?? 0, up: up ?? 0 }

  return grow
}

// 한 줄을 더하고 파일 전체를 다시 쓴다(실험용. 줄 수가 적다).
async function note($: EngineInterface, row: unknown): Promise<void> {
  out ??= await $.env.get('NYANG_EXP11_OUT')
  if (out === undefined || out === '') return
  lines.push(JSON.stringify(row))
  await $.fs.write(out, lines.join('\n') + '\n')
}

export const register: Register = on => {
  let seen: { props: unknown; viewport: unknown } = { props: null, viewport: null }

  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    await note($, { kind: 'underlay', props: e.props, viewport: e.viewport ?? null })

    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    // 터미널에서만 본다(데스크톱 앱의 칸은 이 실험의 범위 밖).
    if (e.surface !== 'terminal') return next(e)
    const { Box, Client } = $.ui.resolve(e)
    const { floatRows, floatColumns } = e.props
    const { below: BELOW, left: LEFT, up: UP } = await grown($)
    seen = { props: e.props, viewport: e.viewport ?? null }
    await note($, { kind: 'beside', props: e.props, viewport: e.viewport ?? null })

    return (
      <Box width={0} height={1}>
        <Box
          position="absolute"
          anchor="above"
          right={0}
          bottom={-BELOW}
          width={floatColumns + LEFT}
          height={floatRows + BELOW + UP}
        >
          <Client
            key="probe"
            module="./probe.tsx"
            width={floatColumns + LEFT}
            height={floatRows + BELOW + UP}
            props={{
              floatRows: floatRows + BELOW + UP,
              floatColumns: floatColumns + LEFT,
            }}
          />
        </Box>
      </Box>
    )
  })

  on('ui.message', async ($, e, next) => {
    await note($, {
      kind: 'message',
      at: await $.clock.now(),
      session: await $.session.id(),
      props: seen.props,
      viewport: seen.viewport,
      data: e.data,
    })

    return next(e)
  })
}
