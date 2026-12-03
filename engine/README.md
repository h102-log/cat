# Canvas 엔진 (3단계)

냥터미널의 고양이를 브라우저 Canvas에 그리는 엔진과, 그것을 눈으로 확인하는 플레이그라운드입니다. 지금은 3단계의 첫 조각인 스프라이트 재생까지 있습니다. 상태 → 상황 매핑, 소품, 방 배치는 아직 없습니다. 결정과 남은 것은 [스펙](../specs/2026-12-03-canvas-engine-playground.md)에 있습니다.

## 실행과 테스트

```bash
cd engine
npm install
npm run dev        # 플레이그라운드. 주소는 터미널에 나옵니다(기본 http://localhost:5173)
npm test           # Vitest
npm run typecheck  # tsc --noEmit
```

아틀라스 점검은 `python ../sprites/actions/check_atlas_cells_manifest_and_regen.py`입니다.

## 구조

| 경로 | 내용 |
| --- | --- |
| `src/` | 엔진. 매니페스트 객체, 이미지, 경과 시간을 넘겨받아 Canvas 2D에 그리기만 합니다. 파일 불러오기, 타이머, DOM 조작은 하지 않습니다(VS Code Webview에서 다시 쓰기 위함) |
| `src/atlas.ts` | `atlas.json`의 모양과, 동작의 프레임이 아틀라스에서 차지하는 사각형 |
| `src/player.ts` | 경과 시간에 보일 프레임 번호(전체 프레임 반복) |
| `src/draw.ts` | 프레임 한 칸을 정수 배율로, 보간 없이 그리기 |
| `src/timing.ts` | 동작별 프레임당 재생 시간. 전 동작 125ms는 조정할 시작값입니다 |
| `index.html`, `playground/` | 플레이그라운드. 불러오기, 타이머, 조작부를 맡습니다 |
| `tests/` | 스펙의 완료 조건 A4–A7 |

## 스프라이트

엔진은 [`../sprites/actions/`](../sprites/actions/)의 `atlas.png`와 `atlas.json`을 사본 없이 읽습니다. 둘은 `gen_actions.py`가 동작 시트와 함께 만듭니다. 칸은 48×48이고 동작마다 한 줄이며, 배경이 투명합니다.

## 플레이그라운드

동작 12종을 어두운 배경(WT Campbell)과 밝은 배경(One Half Light)에서 함께 재생합니다.

- **배율:** 도트 1개가 n×n 장치 픽셀입니다(1–4). 화면 배율이 150%인 모니터에서는 같은 n이라도 CSS 픽셀로는 더 작게 보입니다.
- **프레임당 재생 시간:** 전체 또는 동작별로 바꿉니다. 바꾼 값은 저장되지 않으므로, 정한 값은 `src/timing.ts`에 옮겨 적습니다.
