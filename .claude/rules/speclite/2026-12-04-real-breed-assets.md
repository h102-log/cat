---
paths:
  - 'docs/04-nyang-terminal-cat-design-research.md'
  - 'engine/index.html'
  - 'engine/playground/main.ts'
  - 'engine/src/atlas.ts'
  - 'engine/src/paint.ts'
  - 'engine/tests/breed_patches_cover_base_grid.test.ts'
  - 'engine/tests/paint_grid_palette_alpha.test.ts'
  - 'overlay/README.md'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/breed_actions.png'
  - 'sprites/actions/breed_actions@4x.png'
  - 'sprites/actions/check_atlas_cells_manifest_and_regen.py'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/check_breed_coats_loaf_sheet_patches_outline.py'
  - 'sprites/actions/coats.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 실제 도트 에셋: 식빵 시트 9품종을 동작 12종에 입히기 (05의 5.3)

출처: specs/2026-12-04-real-breed-assets.md

그때의 결정
- D1 칸 크기는 48×48로 확정한다(Q4) (답)
- D2 품종은 식빵 시트 9종이다(Q5) (답)
- D3 품종 차이는 `atlas.json`의 품종별 덧칠 목록 `patches`로 싣고, 엔진이 기준 격자에 덮은 뒤 칠한다. 잇는 스펙 D2의 "로드할 때 칠하기"는 그대로다 (답)
- D4 덧칠은 품종 → 동작 → 프레임 → 줄 번호 → 그 줄의 글자 48자다. 달라진 줄만 통째로 싣는다 (가정)
- D5 어두운 품종은 테두리 빛으로 읽히게 하고 테마는 감지하지 않는다(Q6) (답)
- D6 제작은 생성 스크립트의 글자 격자로 직접 그린다(Q7) (답)
- D7 눈 감는 표현은 지금의 `loaf_blink`(^^ 곡선)이고 프레임을 더하지 않는다(Q8) (답)
- D8 식빵 자세는 `gen_breeds.py`의 무늬·테두리 빛·귀를 그대로 쓰고, 그 밖의 포즈(앉기, 선 자세, 하악질, 잠, 상자)는 포즈마다 무늬·귀·테두리 빛 높이를 새로 그린다 (가정)
- D9 홍채 색은 하이라이트가 있는 뜬 눈에만 넣는다. 흰자가 보이는 눈(`chatter_alert`, `startle_jump`)과 감은 눈은 그대로 둔다 (가정)
- D10 새로 그린 포즈는 단색 3종 → 무늬 4종 → 귀 변형 2종 순서로 내고, 묶음마다 사용자가 어두운·밝은 배경에서 보고 확정한다 (가정)

아직 남은 것
- R1 (미검증) 사용자가 그림을 한 번도 보지 않았다(A7) — sprites/actions/coats.py:41
- R2 (미결) 새로 그린 포즈(앉기·선 자세·하악질)의 테두리 빛은 "위가 트인 윗면과 세운 꼬리"에 넣었다 — sprites/actions/coats.py:302
- R3 (미결) 감은 눈(^^)은 어두운 얼굴에서 털색에 묻힌다 — sprites/actions/coats.py:233
- R4 (수용) 하악질의 아비시니안은 기준 품종과 귀 모양이 같다 — sprites/actions/coats.py:45
- R5 (수용) `atlas.json`이 122,104바이트에서 514,901바이트가 됐다 — sprites/actions/gen_actions.py:921
- R6 (미검증) 오버레이 창에서는 `sleep_curl` 한 프레임의 4품종만 봤다 — engine/src/paint.ts:44
- R7 (보류) `overlay/README.md`의 "어두운 배경의 검은 고양이는 잘 보이지 않습니다(임시 품종)"는 고치지 않았다 — overlay/README.md:159

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
