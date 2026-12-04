# 실제 도트 에셋: 식빵 시트 9품종을 동작 12종에 입히기 (05의 5.3)
잇는 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md (확장)

## 요구
5.3

## 결정
- D1 칸 크기는 48×48로 확정한다(Q4) (답) — 근거: `sprites/actions/README.md` 7장 항목 1의 2026-12-03 확인, 38프레임이 모두 이 크기 · 버린 대안: 40×40(04의 10.2 결정 7), 32×32(계획서)
- D2 품종은 식빵 시트 9종이다(Q5) (답) · 버린 대안: 9종+고등어태비·턱시도·젖소, 계획서 5종, 무늬·귀 변형 없는 6종
- D3 품종 차이는 `atlas.json`의 품종별 덧칠 목록 `patches`로 싣고, 엔진이 기준 격자에 덮은 뒤 칠한다. 잇는 스펙 D2의 "로드할 때 칠하기"는 그대로다 (답) — 근거: 엔진은 `engine/src/paint.ts`만 바뀜 · 버린 대안: 품종별 PNG 시트, 품종별 전체 격자
- D4 덧칠은 품종 → 동작 → 프레임 → 줄 번호 → 그 줄의 글자 48자다. 달라진 줄만 통째로 싣는다 (가정 · 대안: 달라진 도트 구간만 — 들여쓴 JSON에서는 더 커짐)
- D5 어두운 품종은 테두리 빛으로 읽히게 하고 테마는 감지하지 않는다(Q6) (답) — 근거: 식빵 시트의 올블랙·러시안 블루와 같은 방식 · 버린 대안: 테마별 외곽선 색 스왑
- D6 제작은 생성 스크립트의 글자 격자로 직접 그린다(Q7) (답) · 버린 대안: 에셋 팩
- D7 눈 감는 표현은 지금의 `loaf_blink`(^^ 곡선)이고 프레임을 더하지 않는다(Q8) (답) — 근거: 같은 README 7장 항목 6
- D8 식빵 자세는 `gen_breeds.py`의 무늬·테두리 빛·귀를 그대로 쓰고, 그 밖의 포즈(앉기, 선 자세, 하악질, 잠, 상자)는 포즈마다 무늬·귀·테두리 빛 높이를 새로 그린다 (가정 · 대안: 한 규칙을 모든 포즈에 자동 적용) — 근거: 무늬 좌표가 식빵 격자에 묶여 있음(같은 README 2.4)
- D9 홍채 색은 하이라이트가 있는 뜬 눈에만 넣는다. 흰자가 보이는 눈(`chatter_alert`, `startle_jump`)과 감은 눈은 그대로 둔다 (가정 · 대안: 흰자 안쪽에 홍채 고리)
- D10 새로 그린 포즈는 단색 3종 → 무늬 4종 → 귀 변형 2종 순서로 내고, 묶음마다 사용자가 어두운·밝은 배경에서 보고 확정한다 (가정 · 대안: 9종을 다 그린 뒤 한 번에 확인)

## 범위 밖
- 고등어태비·턱시도·젖소, 서브에이전트 전용 연출(Q11), 고양이 자리와 배율(Q2), `overlay/`와 `engine/overlay/` 수정

## 완료 조건
- [x] A1 9품종의 `idle_loaf` 0번 프레임은 `breeds-3x3.png`의 그 품종 칸과 픽셀 단위로 같다 → sprites/actions/check_breed_coats_loaf_sheet_patches_outline.py::check_a1_idle_loaf_matches_breed_sheet
- [x] A2 `atlas.json`의 `palettes`는 9종이고, 기준 격자에 `patches`를 덮은 격자는 생성기가 그 품종으로 만든 프레임과 같으며, 그 격자의 글자는 모두 그 품종 팔레트에 있다 → sprites/actions/check_breed_coats_loaf_sheet_patches_outline.py::check_a2_patches_over_base_grids_equal_breed_frames
- [x] A3 귀 변형이 없는 7종은 모든 프레임에서 외곽선·투명·코·입 도트가 기준 품종과 같다. 귀 변형 2종은 모든 프레임이 전체 외곽선을 갖고 칸(48×48) 안에 든다 → sprites/actions/check_breed_coats_loaf_sheet_patches_outline.py::check_a3_outline_nose_mouth_kept_and_ear_breeds_fit_cell
- [x] A4 `ginger_white`의 산출물(동작 시트 12종, `atlas.png`, `atlas.json`의 `grids`·`anchors`)과 `breeds-3x3.png`는 이 작업 전과 같다 → 수동: 생성기를 다시 돌린 뒤 `git status`에 동작 시트·`atlas.png`·`props.png`·`situations.png`·`breeds-3x3.png`의 변경이 없었고, `atlas.json`의 `grids`·`anchors`·`props`·`actions`를 `HEAD`의 것과 견줘 같았다
- [x] A5 `paintSheet(atlas, 품종)`은 덧칠을 덮은 격자를 그 품종 팔레트로 칠한 것과 같고, 덧칠이 없는 품종은 기준 격자 그대로다 → engine/tests/breed_patches_cover_base_grid.test.ts
- [x] A6 플레이그라운드 견본에서 품종을 골라 동작 12종을 어두운·밝은 배경으로 볼 수 있다 → 수동: 헤드리스 크롬(CDP)으로 플레이그라운드를 열어 `calico`를 고르고 화면을 찍었다. 목록에 9종이 있었고 견본 12동작이 두 배경에 그려졌으며 콘솔 오류는 없었다(1회)
- [ ] A7 사용자가 9종 × 12동작을 보고 확정했다
- [x] A8 실제 오버레이 창(포터블 WT 테스트 창, release 빌드)에 무늬 품종이 `atlas.json`대로 그려진다 → 수동: release 빌드를 포터블 WT 사본의 분할 창 4개짜리 테스트 창에 `NYANG_ONLY_HWND`로 붙이고 오버레이 창을 `PrintWindow`로 1회 찍었다. 고양이 4마리(토티, 올블랙, 샴, 올화이트의 `sleep_curl` 0번, 배율 3)가 `atlas.json`의 격자·덧칠·팔레트로 칠한 144×144 칸과 틀린 픽셀 없이 같았다. 배율을 `round(1 × devicePixelRatio)`로 바꾼 #21을 얹기 전의 빌드다

## 남은 것
- [ ] R1 (미검증) 사용자가 그림을 한 번도 보지 않았다(A7) — sprites/actions/coats.py:41 D10의 묶음별 확인을 기다리지 않고 세 묶음을 이어서 그렸다. `sprites/actions/breed_actions@4x.png`(품종마다 한 줄, 어두운·밝은 배경)나 플레이그라운드의 품종 고르기로 단색 3종 → 무늬 4종 → 귀 변형 2종 순서로 본다
- [ ] R2 (미결) 새로 그린 포즈(앉기·선 자세·하악질)의 테두리 빛은 "위가 트인 윗면과 세운 꼬리"에 넣었다 — sprites/actions/coats.py:302 식빵 자세의 "21번 줄까지"를 대신한 규칙이고 묻지 않고 정했다. 어두운 배경의 올블랙은 윗면만 밝고 옆면·다리는 배경에 묻힌다
- [ ] R3 (미결) 감은 눈(^^)은 어두운 얼굴에서 털색에 묻힌다 — sprites/actions/coats.py:233 올블랙·토티와 샴의 마스크 위에서 `loaf_blink` 1번, `sleep_curl`, `knead_sit`의 눈 선(외곽선 색)이 거의 보이지 않는다. D9대로 감은 눈을 그대로 둔 결과다
- [ ] R4 (수용) 하악질의 아비시니안은 기준 품종과 귀 모양이 같다 — sprites/actions/coats.py:45 눕힌 귀라 높이 차이를 그리지 않았다. 바꾸려면 `EARS`에 `("abyssinian", "hiss")` 블록을 더한다
- [ ] R5 (수용) `atlas.json`이 122,104바이트에서 514,901바이트가 됐다 — sprites/actions/gen_actions.py:921 D4대로 달라진 줄을 통째로 실어서다(무늬 품종은 품종당 1,079–1,279줄). 줄이려면 달라진 도트 구간만 싣는다
- [ ] R6 (미검증) 오버레이 창에서는 `sleep_curl` 한 프레임의 4품종만 봤다 — engine/src/paint.ts:44 귀 변형 2종, 삼색이, 아비시니안과 다른 동작은 엔진 테스트(A5)로만 확인했다. 오버레이도 같은 `paintSheet()`를 쓴다
- [ ] R7 (보류) `overlay/README.md`의 "어두운 배경의 검은 고양이는 잘 보이지 않습니다(임시 품종)"는 고치지 않았다 — overlay/README.md:159 `overlay/`가 범위 밖이어서다. 올블랙에 테두리 빛이 들어갔으므로 그 줄은 사용자가 화면을 본 뒤(R1) 고친다

닿는 곳: sprites/actions/gen_actions.py, sprites/actions/coats.py, sprites/actions/atlas.json, sprites/actions/breed_actions.png, sprites/actions/breed_actions@4x.png, sprites/actions/check_breed_coats_loaf_sheet_patches_outline.py, sprites/actions/check_atlas_grids_palettes_anchors.py, sprites/actions/check_atlas_cells_manifest_and_regen.py, sprites/actions/README.md, engine/src/atlas.ts, engine/src/paint.ts, engine/playground/main.ts, engine/index.html, engine/tests/breed_patches_cover_base_grid.test.ts, engine/tests/paint_grid_palette_alpha.test.ts, engine/README.md, README.md, CLAUDE.md, docs/04-nyang-terminal-cat-design-research.md, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md
