// 실험 11의 Client. 영역의 네 귀퉁이에 글자를 찍고, 받은 영역 크기와 beneath를 그대로 보낸다.
import type { ClientModule } from 'claude-code'

type Props = { floatRows: number; floatColumns: number }

const Probe: ClientModule<Props> = (props, surface) => {
  const { Box, Text } = surface.elements
  surface.post({
    columns: surface.columns,
    rows: surface.rows,
    floatRows: props.floatRows,
    floatColumns: props.floatColumns,
    beneath: surface.beneath.map(b => [b.x, b.y, b.columns, b.rows, b.kind]),
  })

  return (
    <Box width={props.floatColumns} height={props.floatRows}>
      <Box position="absolute" top={0} left={0}>
        <Text>@</Text>
      </Box>
      <Box position="absolute" top={0} right={0}>
        <Text>#</Text>
      </Box>
      <Box position="absolute" bottom={0} left={0}>
        <Text>$</Text>
      </Box>
      <Box position="absolute" bottom={0} right={0}>
        <Text>%</Text>
      </Box>
    </Box>
  )
}

export default Probe
