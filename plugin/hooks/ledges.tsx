// 뜨는 영역의 Client. 아무것도 그리지 않고, 영역 밑에 그려진 것의 모양(사각형)만 hooks 모듈로 보낸다.
//
// [의도] 이 함수는 영역 크기나 그 밑의 모양(`beneath`)이 바뀔 때마다 다시 불린다. 불릴 때마다 지금 값을
//        보내고, 보낼지 말지는 hooks 모듈이 정한다(바뀐 때만, 일하는 중이 아닐 때만).
// [이유] 받는 것은 사각형과 그 종류뿐이고 글자 내용은 오지 않는다. 그린 것이 없으므로 밑의 화면이 그대로
//        비치고 포인터도 지나간다(타입 문서의 BesidePrompt `floatRows`).
import type { ClientModule } from 'claude-code'

type Props = { columns: number; rows: number }

const Ledges: ClientModule<Props> = (props, surface) => {
  const { Box } = surface.elements
  surface.post({
    columns: surface.columns,
    rows: surface.rows,
    beneath: surface.beneath.map(b => [b.x, b.y, b.columns, b.rows, b.kind]),
  })

  return <Box width={props.columns} height={props.rows} />
}

export default Ledges
