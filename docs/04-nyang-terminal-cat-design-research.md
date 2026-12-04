# 냥터미널 고양이 디자인 조사 — 픽셀 고양이 캐릭터 설계 자료

## 문서 정보

| 항목 | 내용 |
| --- | --- |
| 문서 | 04 |
| 주제 | 계획서 v2 6장 "에셋"에 들어갈 픽셀 고양이의 크기·비율·외곽선·품종 팔레트·애니메이션·제작 경로 |
| 기준 | 계획서 v2 6장 에셋 규격 ([01](01-nyang-terminal-plan-v2.md)의 6장), 반영 후 상태 감지 규칙 ([03](03-nyang-terminal-plan-v2-revisions.md)의 5.1) |
| 작성일 | 2026-12-02 |
| 수정 | 2026-12-03: 스타일 레퍼런스 이미지와 그에 따른 결정 기록 추가 (10.1), 칸 크기를 40×40으로 정함 (10.2의 7) |
| 조사 방법 | 웹 조사 → 출처 22개 수집 → 주장 110개 추출 → 그중 25개를 검증자 3명이 교차 검증(확인 22, 기각 3) → 결론 13개로 통합 |
| 성격 | 조사 보고서 (계획 원본이 아님. 계획서 v2 6장은 바뀌지 않았습니다) |
| 관련 문서 | [01 계획서 v2 상세 기록](01-nyang-terminal-plan-v2.md) · [02 벤치마킹 보고서](02-nyang-terminal-benchmark-report.md) · [03 계획서 v2 반영 사항과 다음 단계](03-nyang-terminal-plan-v2-revisions.md) |

냥터미널(Nyang Terminal)은 계획서 v2의 표현으로 "Windows Terminal의 분할 창마다 픽셀 고양이를 한 마리씩 살게 하고, 그 창에서 도는 Claude Code 에이전트의 상태를 고양이의 무언극으로 보여주는 투명 오버레이 장난감"입니다. 계획서 v2는 에셋을 "32×32px 애니메이션 7종(약 28프레임), 품종 팔레트 5종, 소품 4종, 정수 배율(2×, 3×)"로 정해 두었고, "초기 개발은 코드로 그린 임시 스프라이트로 진행하고, 도트 작업은 엔진이 완성된 뒤 교체"한다고 적었습니다(01의 6장). 이 문서는 그 도트 작업에 앞서 고양이 디자인의 근거 자료를 모은 것입니다.

조사 조건은 다음과 같습니다.

- **제작 방식:** 직접 그리기, 무료·유료 에셋 팩 사용, 미정 세 경로를 모두 조사합니다.
- **스타일:** SD(머리가 큰 치비 비율)와 실제 고양이 비율 가운데 아직 정하지 않았습니다. 조사로 비교합니다.
- **규격:** 계획서 v2 6장 규격은 재검토할 수 있습니다. 조사 결과에 따라 바꾸자고 제안해도 됩니다.

## 표기 규칙

- **검증 3-0, 3-0 등:** 검증자 3명 가운데 몇 명이 주장을 확인했는지(앞)와 반박했는지(뒤)입니다. 반박이 2표 이상이면 기각했습니다.
- **신뢰도 high:** 1차 출처(소스 코드, 공식 문서, 동료 심사 논문)를 직접 대조해 확인한 사실입니다. 출처가 하나여도 high입니다.
- **신뢰도 medium:** 한 게임의 하우스 스타일이나 소표본 연구 하나, 작은 프로젝트에 기대는 사실입니다. 냥터미널 규격으로 옮겨 적용해야 하는 항목도 여기에 넣었습니다.
- **도출:** 검증된 근거를 조합해 이 문서에서 내린 설계 판단입니다. 판단 자체는 검증하지 않았습니다.
- **미검증:** 출처에서 추출했지만 검증 예산 밖이라 교차 검증하지 않은 주장입니다. 각 장의 "미검증 자료" 절에 따로 모았습니다. 근거로 쓰기 전에 원문을 확인해야 합니다.
- **(추론):** 출처에 그대로 적혀 있지 않고 이 문서에서 짚은 결론입니다.
- **(산술):** 출처 없이 계산만으로 얻은 값입니다.
- **결정 필요:** 조사만으로는 방향을 정할 수 없어 사람이 골라야 하는 사항입니다. 10장에 모았습니다.
- 큰따옴표 안의 영어 문장은 출처 원문을 글자 그대로 옮긴 것입니다.
- 코드 식별자(애니메이션 이름, hook 이벤트, API·CLI 옵션 이름)는 백틱(`` ` ``)으로 표시합니다.

## 1. 결론

### 1.1 한 문단 결론

검증된 근거로 보면 32×32 셀은 고양이 데스크톱 펫에서 이미 쓰이는 크기입니다. oneko는 32×32 셀에 32프레임을 쓰고 상태 하나를 1~3장으로 표현하며, 재생 길이는 프레임 수가 아니라 타이밍으로 만듭니다. 상용 팩 catset도 40×40 캔버스 안에서 고양이 몸체는 약 19×17px만 씁니다. 그래서 현재 규격(7종, 약 28프레임)은 유지하고, 몸체를 20px 안팎으로 잡아 점프·우다다·소품이 들어갈 여백을 남기는 방향이 무난합니다(도출). 5개 품종 가운데 치즈태비·고등어태비·올블랙은 같은 영역의 색만 바꾸는 팔레트 스왑으로 만들 수 있습니다. 턱시도와 젖소는 흰 부분의 위치가 달라 흰 영역을 별도 색 인덱스나 마스크로 미리 나눠 두어야 합니다. 구현은 두 방식이 실례로 확인됐습니다. 하나는 로드할 때 `getImageData`로 한 번 재채색해 품종별 시트를 캐시하는 방식이고, 다른 하나는 Aseprite CLI로 품종별 시트를 미리 만드는 방식입니다. 화면에는 CSS 픽셀이 아니라 장치 픽셀 기준 정수 배율로 그려야 125%·150% 배율에서도 도트 크기가 고르게 유지됩니다. 행동학 근거로는 하악질의 '입 벌림+윗입술 올림', 귀가 서 있지 않을 때의 부정 신호, slow blink 시퀀스 세 가지를 확인했습니다. 이 저장소는 공개(PUBLIC) 저장소이므로, catset처럼 '공개 배포 금지' 조건이 붙은 팩의 원본 파일은 저장소에 넣을 수 없습니다(vscode-pets 선례).

### 1.2 요청 산출물별 결과

| 산출물 | 결과 | 상태 | 자세한 곳 |
| --- | --- | --- | --- |
| (a) 스타일·크기·비율·외곽선·색 수 | 32×32 셀 유지, 몸체 약 20px, 외곽선 1px, 반투명 픽셀 금지, 약 13색. 이후 스타일 레퍼런스에 맞춰 칸은 40×40(몸체 약 28도트)으로 정함(10.2 결정 7) | 크기는 high, 외곽선은 medium, 비율(SD 대 실사)은 근거 없음 | 3장 |
| (b) 5품종 팔레트 스왑 설계 | 흰 영역 A(턱시도·젖소 공통)·B(젖소만)를 나눈 13슬롯 설계안 | 가능 범위는 high, 설계안은 도출 | 4장 |
| (c) 애니메이션별 포즈와 행동학 단서 | `annoyed_hiss`·귀·slow blink는 근거 있음. 식빵·채터링·우다다·털 세움·꼬리는 근거 없음 | 일부만 검증 | 5장 |
| (d) 규격 변경 제안 | 7개 항목 | 도출 | 9장 |
| (e) 제작 경로별 도구·라이선스 | Aseprite CLI 파이프라인 확인, catset 라이선스와 분쟁 선례 확인. 무료 CC0 팩은 미검증 | 일부만 검증 | 7장 |
| (f) 참고 자료 | 출처 26개 | — | 12장 |

## 2. 조사 범위와 한계

### 2.1 조사한 질문

1. 32×32 픽셀 고양이의 가독성: 실루엣, 머리·몸 비율, 외곽선, 몸짓별 최소 픽셀 수
2. 팔레트 스왑으로 털 무늬를 표현하는 기법과 한계, Canvas 2D 구현
3. 고양이 행동학 근거와 적은 프레임으로 단서를 전하는 원칙
4. 고양이·데스크톱 펫 선례 (특정 캐릭터를 베끼지 않고 원리만)
5. 제작 도구 파이프라인과 에셋 팩 라이선스
6. 터미널 오버레이의 제약: 테마 대비, 비정수 DPI, 모션, 색각 이상

### 2.2 근거를 얻지 못한 부분

검증을 통과한 근거가 없는 부분입니다. 이 영역의 권고는 아직 근거가 없거나 미검증 자료에만 기댑니다.

1. SD와 실사형 비율 비교, 검정 외곽선·selective outline·무외곽선이 어두운/밝은 테마에서 어떻게 읽히는지, 몸짓별 최소 픽셀 수
2. 식빵 자세·채터링·우다다(FRAP)·털 세움(piloerection)·꼬리 신호의 행동학 근거, squash & stretch 같은 애니메이션 원칙
3. 색각 이상 사용자 대응, 모션·깜빡임이 작업 집중을 방해하는 정도
4. CC0·CC-BY 무료 고양이 팩의 구체 사례와 라이선스 (출처는 수집했지만 검증하지 못함. 7.3에 미검증으로 정리)
5. LibreSprite·Piskel·Pixelorama의 내보내기 기능 (Pixelorama는 미검증으로 7.2에 정리)
6. BongoCat·Shimeji·Stardew Valley·Neko Atsume·Cat Quest의 규격

### 2.3 출처별 한계

- ClanGen 규칙은 50×50 기준이라 32×32에 그대로 맞는다는 보장이 없습니다.
- catset의 몸체 크기는 제작자의 대략적인 추정치이고, 측면 플랫포머 캐릭터라 데스크톱 펫과 시점이 다릅니다.
- 행동학 연구 두 편(Bennett 2017, Deputte 2021)은 모두 보호소 고양이 29마리 규모입니다. Deputte는 납작한 귀와 뒤로 젖힌 귀를 구분하지 않았습니다.
- slow blink의 감정 해석은 저자들도 "추가 연구 필요"라는 단서를 달았습니다.
- claude-pet은 Linux 전용 소규모 프로젝트입니다.
- 시점에 따라 달라지는 정보: catset 가격·할인(2026-12-02 기준), vscode-pets 색 목록(PR #977, 2026-11), claude-pet의 활동 상태, `devicePixelContentBoxSize`의 브라우저 지원.

## 3. 크기·비율·외곽선 (질문 1)

### 3.1 크기와 프레임 예산 (신뢰도 high, 검증 3-0)

32×32 셀은 고양이 데스크톱 펫에서 쓰이는 크기이고, 상태 하나는 키포즈 1~3장으로도 알아볼 수 있습니다. 상용 팩도 고양이 몸체는 약 19×17px만 쓰고 나머지를 동작 여백으로 둡니다. 따라서 현재 규격(32×32, 7종 약 28프레임)은 프레임 예산상 무리가 없습니다.

- **oneko.js** (소스와 GIF 헤더를 직접 확인): 32×32 셀, `oneko.gif` 256×128px(8×4 격자)에 32프레임입니다. 시트를 CSS `background-position`으로 잘라 쓰고 `image-rendering: pixelated`로 보간을 막습니다. 프레임은 idle·alert·tired 각 1장, sleeping 2장, 8방향 달리기 각 2장, 벽 긁기 4방향 각 2장이고 가장 긴 scratchSelf가 3장입니다.
- **타이밍:** oneko는 100ms 틱에서 적은 프레임을 정한 시간만큼 반복해 재생 길이를 만듭니다. scratch는 약 10틱, sleeping은 tired 8틱 뒤 2장을 약 185틱 반복합니다. 길이는 프레임 수가 아니라 타이밍으로 만듭니다.
- **역사:** Neko 계열은 PC-9801판(1988)이 최초이고 Mac판 Neko DA는 1989년입니다.
- **catset:** 프레임은 모두 40×40이고, 몸체는 제작자 추정으로 "보통 가로 약 19px, 세로 약 17px"입니다. 고양이 5마리, 애니메이션 23종(Sit, Idle, Idle Blink, Run, Jump, Fright, Liedown, Sleep 등)입니다.

도출: 몸체는 20px 안팎으로 잡고, 위쪽과 옆쪽에 `startle_jump`·`zoomies_run`과 소품(종이컵·상자·먼지 구름)이 들어갈 여백을 남기는 편이 낫습니다.

(추론) 계획서의 프레임 수는 oneko보다 동작당 장수가 많은 편입니다(`zoomies_run` 6장 대 oneko 달리기 방향별 2장). oneko 선례로 보면 장수를 늘리기보다 같은 장을 반복하는 타이밍 조절로 길이를 만들 수 있습니다.

### 3.2 외곽선과 선 규칙 (신뢰도 medium, 검증 3-0)

작은 고양이 스프라이트의 하우스 스타일 사례로 ClanGen(50×50 박스) 개발 문서를 확인했습니다.

- "All the cat sprites should fit a 50 x 50 pixel box"
- "The lines should be kept at 1 px wide whenever possible": 외곽선은 1px을 지키고, 모양이 이상해지는 모서리(주로 귀)만 예외로 둡니다.
- "Any lineart that goes inside the cat outline should be at 50% opacity": 몸 안쪽 선은 50% 불투명도로 아주 드물게만 쓰고, 가능하면 뺍니다.
- "No mouth visible unless it's important for a specific pose, and a single pixel for a nose"
- 한 세트는 3열×7행 21포즈입니다.

**팔레트 스왑과의 충돌:** Phaser 3 팔레트 스왑 예제의 교체 루프는 alpha 255인 픽셀만 RGB가 정확히 같을 때 바꾸고, alpha 0은 건너뜁니다. 그래서 50% 불투명 픽셀은 재채색되지 않습니다.

도출: 냥터미널은 팔레트 스왑을 쓰므로 반투명 안쪽 선은 불투명 색 인덱스 하나로 바꾸는 편이 안전합니다. 이 규칙은 한 게임의 50×50 스타일이므로 32×32에 그대로 맞는다는 근거는 아닙니다.

### 3.3 스타일 방향: SD 대 실사형 (근거 없음, 결정 필요)

검증을 통과한 비교 근거는 없습니다. 아래는 미검증 자료와 프로젝트 요구에서 끌어낸 추론입니다.

- 미검증 자료(3.4)는 작은 스프라이트에서 머리를 키운 비율이 귀엽고 잘 읽힌다고 말합니다. 한 자료는 SD 비율로 머리 대 몸 2:1~3:1을 제시합니다.
- (추론) 냥터미널의 상태 연출은 얼굴 단서(동공 확장, 하악질 입, slow blink, 마징가 귀)와 몸 실루엣 단서(식빵, 우다다, 수직 점프, 털 곤두세움)를 모두 씁니다. 머리를 키우면 얼굴 단서는 잘 읽히지만, 32×32 안에서 몸 실루엣에 쓸 픽셀이 줄어듭니다.
- (추론) 그래서 머리를 실제 고양이보다 다소 크게 하되 몸 실루엣이 남는 중간 비율이 후보입니다. 3단계 브라우저 플레이그라운드(01의 8.3)에서 SD형·중간형·실사형 목업을 어두운/밝은 테마 위에 놓고 비교해 정해야 합니다(10장 결정 1).
- 2026-12-03에 사용자가 만든 레퍼런스 이미지로 중간형~SD형을 정했습니다(10.1).

### 3.4 미검증 자료: 가독성·외곽선·색 수

교차 검증을 거치지 않은 주장입니다. 근거로 쓰기 전에 원문을 확인해야 합니다.

- **외곽선 방식 비교** (sprite-ai.art 가이드): 1px 검정 전체 외곽선은 "Uses many pixels, can look thick."이고, selective outline은 "Best for: Most sprites."이며, 무외곽선은 "Can get lost on similar backgrounds."입니다.
- **외곽선의 목적** (lospec): "Outlines help separate objects from the background, as well as other objects." 팔레트가 작은 픽셀 아트에서 특히 중요하다고 합니다. 또 "an outline should always be darker than both the object AND the background behind it."라고 씁니다.
- **selective outline과 배경** (lospec): sel-out은 스프라이트의 어두운 쪽에 어두운 외곽선, 밝은 쪽에 밝은 외곽선을 씁니다. 그런데 "You have to take the background color into consideration when using selective outlining."이라 했고, 배경이 자주 바뀌면 어두운 색조 쪽이나 단색 검정 외곽선이 필요할 수 있다고 합니다. (추론) 어두운/밝은 테마를 모두 지원하는 오버레이에 바로 해당하는 지적입니다.
- **닿는 곳의 외곽선** (lospec): 물체가 다른 물체나 바닥에 닿는 부분은 외곽선을 생략하는 경우가 많고, 남기면 떠 보일 수 있다고 합니다. (추론) `paw_push`에서 발이 종이컵에 닿는 프레임, 창 바닥선에 앉는 프레임에 적용할 수 있습니다.
- **안쪽 선** (lospec): 외부 외곽선만 두고 내부 선을 생략하는 것이 흔한 기법입니다. 다만 머리와 목처럼 대비가 낮은 경계에는 내부 선이 필요하고, 내부 선은 주변보다 한 단계 어두운 색으로 그릴 수 있다고 합니다.
- **색 수** (sprite-ai.art, 16×16 기준): 캐릭터 5–6색, 디테일한 캐릭터 7–8색을 권하고, 음영은 그라데이션 대신 밝음·중간·어두움의 단단한 명도 단계로 넣으라고 합니다.
- **비율** (sprite-ai.art): "Exaggerate proportions (big head = cute/readable)." 16×16 기준으로 머리 폭 4–6px, 몸 폭 6–8px, 좌우 여백 1–2px을 제시합니다. "A single dark pixel can imply an entire eye."
- **SD 비율** (pinkcrow.net): "a 2:1 or even 3:1 head-to-body ratio", 눈은 얼굴의 거의 3분의 1입니다. 실사형은 귀를 더 뒤에, 더 넓게 둡니다.
- **눈 표현** (pinkcrow.net): 작은 해상도에서 눈은 그라데이션보다 "a thick outline, solid iris color and one or two sharp highlight dots"로 그리는 편이 잘 읽힌다고 합니다. (추론) `chatter_alert`의 동공 확장 표현에 참고할 수 있습니다.
- **검은 고양이** (pinkcrow.net): 몸·귀·볼을 따라 림 라이트를 한 줄 넣으면 검은 고양이도 입체적으로 보인다고 합니다. (추론) 올블랙이 어두운 테마에 묻히는 문제의 후보 해법입니다.
- **분위기는 실루엣으로** (pinkcrow.net): 공격적인 고양이는 낮게 웅크리고 귀를 눕혀, "The silhouette alone should read as 'dangerous'"여야 한다고 합니다.
- **32×32가 작다는 의견** (Aseprite 포럼, 사람형 걷기 사이클을 두고 한 의견): "32x32 is still small for a character imo"라며 키 48~64px을 권합니다. 같은 글타래의 다른 응답은 "With super small sizes you should stick to super simple animations."라고 합니다. 고양이에 대한 말은 아닙니다.
- **실루엣 검사** (sprite-ai.art): 눈을 가늘게 떠도 무엇인지 알아볼 수 있어야 하며, 그렇지 않으면 단순화하라고 합니다.

## 4. 품종 5종과 팔레트 스왑 (질문 2)

### 4.1 팔레트 스왑으로 되는 것과 안 되는 것 (신뢰도 high, 검증 3-0)

단색 털(주황·회색·검정·갈색)과 태비 줄무늬는 기존 영역의 색만 바꾸는 팔레트 스왑이나 틴트로 만들 수 있습니다. 흰 부분의 위치가 품종마다 다른 무늬(턱시도·젖소 같은 바이컬러, 삼색, 포인트)는 새 영역 마스크나 별도의 흰 무늬 레이어가 있어야 합니다. 그래서 스프라이트 하나와 팔레트 표만으로 5품종을 모두 만들 수는 없습니다. 흰 영역을 미리 나눠 두어야 합니다.

- **vscode-pets PR #977** (2026-11 병합)은 새로 추가한 17색의 제작 방법을 표로 남겼습니다.
  - 'Palette swap': blue, solid_white, chocolate, cream, 태비 4종(brown/silver/ginger/cream_tabby), gray_white
  - 'New region masks': ginger_white, tabby_white, tortoiseshell, dilute_tortie, calico, dilute_calico, seal_point, blue_point
- **ClanGen**은 흰 무늬를 기본 털과 따로 순백색 레이어로 그리고, 색 변화(none/offwhite/cream/darkcream/gray/pink)는 게임이 입힙니다. 레이어 순서는 Pelt → tortie patch → white patch → scars → eyes → lineart → skin → scar masks → accessories이고, tortie patch 같은 일부 시트는 마스크로 씁니다.
- **Cattails 2**는 GameMaker `image_blend`(채널별 곱셈 틴트)로 단색 털을 내며, 원본이 흰색이나 그레이스케일이어야 한다고 적었습니다. 곱셈 틴트는 색을 어둡게만 만들기 때문에 순검정으로 틴트하면 음영이 사라집니다. 올블랙은 짙은 회색으로 틴트해야 하고, 통째로 틴트하면 눈·코·외곽선도 물듭니다.

(추론) 냥터미널의 다섯 품종을 나누면 다음과 같습니다.

| 품종 | 팔레트 스왑만으로 가능한가 | 이유 |
| --- | --- | --- |
| 치즈태비 | 가능 | 단색 털 + 줄무늬 |
| 고등어태비 | 가능 | 단색 털 + 줄무늬 |
| 올블랙 | 가능 | 단색 털. 곱셈 틴트가 아니라 색 교체이면 짙은 회색 3단계로 음영을 남길 수 있음 |
| 턱시도 | 흰 영역을 미리 나눠야 함 | 주둥이·가슴·발만 흰색 |
| 젖소 | 흰 영역을 미리 나눠야 함 | 몸통 대부분이 흰색이고 검은 얼룩이 있음. 흰 위치가 턱시도와 다름 |

### 4.2 5품종 색 인덱스 설계안 (도출, 신뢰도 medium)

시트 한 장에서 팔레트 행만 바꿔 5품종을 만들려면, 흰색이 될 수 있는 영역을 품종 합집합 기준으로 미리 나눠 인덱스를 따로 줍니다. 이 설계안은 검증된 근거(4.1, 4.3, 7.1)를 조합해 도출한 것이고, 직접 검증된 사례는 아닙니다.

| 슬롯 | 용도 | 비고 |
| --- | --- | --- |
| 0 | 투명 | |
| 1 | 외곽선 | 테마에 따라 외곽선 색을 바꿀지는 열린 질문(11장) |
| 2 | 털 그림자 | |
| 3 | 털 기본 | |
| 4 | 털 밝은 면 | |
| 5 | 줄무늬 | |
| 6 | 흰 영역 A 기본 | 주둥이·가슴·앞발. 턱시도와 젖소 모두 흰색 |
| 7 | 흰 영역 A 그림자 | |
| 8 | 흰 영역 B 기본 | 몸통 대부분. 젖소만 흰색 |
| 9 | 흰 영역 B 그림자 | |
| 10 | 눈 | |
| 11 | 동공 | |
| 12 | 코·귀 안쪽 | |

투명을 포함해 약 13색입니다. 품종별 팔레트 행은 다음과 같습니다. (추론)이 붙은 칸은 출처 설계안에 명시되지 않아 이 문서에서 채운 값입니다.

| 영역 | 치즈태비 | 고등어태비 | 올블랙 | 턱시도 | 젖소 |
| --- | --- | --- | --- | --- | --- |
| 털 (2~4) | 주황 계열 | 회갈색 계열 | 검정~짙은 회색 | 검정 | 검정 (얼룩) |
| 줄무늬 (5) | 진주황 | 털보다 어둡게 | 검정~짙은 회색 | (추론) 털과 같은 검정 | 검정 |
| 흰 영역 A (6~7) | 주황 계열 | (추론) 회갈색 계열 | 검정~짙은 회색 | 흰색 | 흰색 |
| 흰 영역 B (8~9) | 주황 계열 | (추론) 회갈색 계열 | 검정~짙은 회색 | 검정 | 흰색 |

주의할 점은 다음과 같습니다.

- **줄무늬와 영역 B의 겹침:** 줄무늬가 영역 B와 겹치면 젖소에서 흰 바탕에 줄이 남습니다. 줄무늬는 B 밖에 두거나, B 안의 줄무늬용 인덱스를 따로 둡니다.
- **작화 비용:** 28프레임 전부에 영역 A·B를 일관되게 칠해야 하므로 작화 부담이 늘어납니다.
- **인덱스 배치 고정:** 원본 시트는 기준 팔레트(첫 행) 색으로 그려져 있어야 하고, 모든 품종 팔레트의 인덱스 배치가 같아야 합니다(4.3, 7.1).

대안은 두 가지입니다(결정 필요, 10장 결정 2).

1. **레이어 합성:** ClanGen처럼 그레이스케일 기본 시트에 품종별 마스크 레이어(줄무늬, 턱시도 흰색, 젖소 흰색)를 합성합니다. 품종을 늘리기 쉽습니다.
2. **품종별 시트 미리 만들기:** 품종이 5개로 고정이면 빌드할 때 품종별 시트 5장을 미리 만드는 쪽이 가장 단순합니다.

### 4.3 Canvas 2D 구현 (신뢰도 high, 검증 3-0)

실제로 쓰이는 방식은 두 가지입니다. 매 프레임 치환하는 방식은 선례에서 쓰이지 않았습니다.

1. **로드할 때 한 번 재채색:** 시트를 임시 캔버스에 그리고 `getImageData`로 읽어 픽셀 단위로 치환한 뒤 `putImageData`로 되돌리고, 그 결과를 품종별 시트로 따로 캐시합니다.
2. **제작 단계에서 미리 칠하기:** 색별로 미리 칠한 파일을 따로 두고 런타임 스왑은 쓰지 않습니다.

- **Phaser 3 예제** (`palette-swap.js`): `create()`에서 `createPalettes()`를 한 번만 호출합니다. 팔레트마다 `createCanvas(key+'-temp')` → `drawImage` → `getImageData` → 루프(alpha 0은 건너뛰고, alpha 255이면서 RGB가 정확히 같을 때만 교체) → `putImageData`를 거쳐 `addSpriteSheet('link-'+palette)`로 별도 시트와 애니메이션을 등록합니다. 팔레트 데이터는 작은 PNG로, 1픽셀이 1색이고 1행이 팔레트 하나입니다.
- **예제의 주의점:** 교체 루프가 일치 후 `break`하지 않아서, 교체 색이 뒤쪽 원본 색과 같으면 한 번 더 바뀔 수 있습니다. 모든 프레임 크기가 같아야 합니다. 코드는 2018~2019년 것이지만 기법 자체는 지금도 유효합니다.
- **vscode-pets:** 고양이 색 23종을 런타임 스왑 없이 `<base>/cat/<color>_<state>_8fps.gif` 경로로 미리 칠한 GIF로 불러옵니다. 소스에 `getImageData`·`putImageData`·`hue-rotate`가 없습니다.

(추론) 계획서 v2의 Shared Canvas Engine은 "스프라이트, 팔레트 스왑"을 맡습니다(01의 4.3). 방식 1을 쓰면 엔진이 시작할 때 품종 5종 시트를 캐시해 두고, 입주하는 고양이에게 캐시된 시트 하나를 배정하면 됩니다. 03의 4.7이 제안한 "고양이 팔레트는 `RuntimeId`별로 실행 중 메모리에만 유지"와도 맞습니다.

## 5. 애니메이션 7종과 행동학 단서 (질문 3)

### 5.1 하악질의 얼굴 단서 (신뢰도 medium, 검증 3-0)

좌절(frustration) 상태와 일관되게 연관된 얼굴 동작은 하악질, 코 핥기, 턱 내리기(입 벌림), 윗입술 올리기입니다. 원문: "Facial actions consistently associated with frustration included hissing, nose-licking, dropping of the jaw, the raising of the upper lip". 초록에는 코 주름, 아랫입술 내리기, 입술 벌림, 입 늘이기, 발성, 혀 보이기도 함께 나옵니다.

- **출처:** Bennett, Gourkow & Mills (2017), *Behavioural Processes*, DOI 10.1016/j.beproc.2017.03.011. 캐나다 보호소 고양이 29마리의 4초 클립 275개를 CatFACS로 코딩하고 군집 분석해 relaxed engagement, fear, frustration 세 상태를 얻었습니다.
- **한계:** 표본이 작고 군집이 데이터의 약 절반만 설명합니다. '이빨 노출'은 초록에 없고 ASPCA·PetMD 같은 2차 자료에서 온 표현입니다. 대중 자료는 하악질을 주로 공포·방어 신호로 봅니다. 좌절 목록에 귀 눕힘은 없으므로 마징가 귀는 5.2의 별도 근거가 필요합니다.

`annoyed_hiss`의 핵심 포즈는 '입 벌림+윗입술 올림'으로 잡는 것이 근거에 맞습니다.

### 5.2 귀 신호 (신뢰도 medium, 검증 3-0)

상호작용하는 두 고양이가 모두 귀를 세우면 결과가 유의하게 긍정적이었습니다(몸 비비기, 가까이 있기). 다른 귀 조합은 거리 벌리기, 도망, 회피, 얼어붙은 방어 자세 같은 부정적 결과로 이어졌습니다. 부정적 상호작용의 80.9%에서 한쪽(특히 받는 쪽)이나 양쪽의 귀가 서 있지 않았습니다.

- **출처:** Deputte, Jumelet, Gilbert & Titeux (2021), *Animals* 11(9):2752. 결과를 평가한 상호작용 196건 가운데 긍정 43.9%, 부정 56.1%였습니다. 귀 배치와 결과의 관련은 G=80.55, p<0.001이고, 두 마리 모두 귀가 선 경우 긍정 결과가 Chi²=22.1, p<0.0001이었습니다.
- **한계:** '서지 않은 귀'는 납작한 귀와 아래·뒤로 젖힌 귀를 하나로 묶은 범주이고, 공포와 공격을 구분하지 않았습니다. 프랑스 쉼터 한 곳의 29마리를 관찰했고 자료는 2006년에 모았으며 영상 기록은 없습니다.

눕히거나 뒤로 젖힌 귀(airplane ears, 마징가 귀)를 불편·적대 신호로 쓰는 데는 근거가 있고, 선 귀는 평온·우호 상태의 기본값으로 쓸 수 있습니다. 다만 '귀가 꼬리보다 결과를 더 잘 예측하니 귀에 픽셀을 우선 배정하라'는 주장은 검증에서 기각되었습니다(11장).

### 5.3 slow blink (신뢰도 high, 검증 3-0)

고양이의 slow blink는 동작 하나가 아니라 연속 동작입니다. 원문: "Slow blink sequences typically involve a series of half-blinks followed by either a prolonged eye narrow or an eye closure". 적은 프레임으로는 '반쯤 감기 → 다시 뜨기 → 길게 가늘게 뜨기(또는 감기)' 순서의 키포즈로 표현할 수 있습니다.

- **Humphrey et al. (2020), *Sci Rep* 10:16503:** eye narrowing을 slow blink 시퀀스의 'main characteristic'으로 보고, 자극이 Duchenne smile과 특징 일부를 공유하며 긍정적 감정 전달로 작동할 수 있다(may)고 썼습니다. 감정 상태를 확정하려면 추가 연구가 필요하다는 단서도 달았습니다. 표본은 실험당 18쌍입니다. 실험에서 고양이의 반응은 주로 반쯤 감기와 가늘게 뜨기였으므로, 완전히 감기보다 '길게 가늘게 뜨기'로 끝내는 편이 더 사실적일 수 있습니다.
- **Humphrey et al. (2020), *Animals* 10(12):2256:** 같은 시퀀스를 정의하고, slow blink가 친화와 복종 두 맥락에 모두 나타날 수 있다(dual function)고 했습니다.
- **Bennett et al. (2017):** 보호소 맥락에서 깜빡임과 반쯤 감기가 공포와 연관되었다고 보고했습니다.

반쯤 감기만 떼어 보면 공포의 단서일 수도 있으므로, '편안함' 신호로 쓰려면 선 귀와 식빵 자세 같은 이완된 맥락과 함께 보여 줘야 합니다.

### 5.4 애니메이션별 정리

계획서 v2 상태 매트릭스(01의 3장)의 행동과 이번 조사의 근거를 맞춰 본 표입니다. "쓰이는 상태"는 01의 6.1 표를 따릅니다(`startle_jump`만 원본 명시, 나머지는 01의 추론).

| 애니메이션 | 프레임 | 쓰이는 상태와 행동 | 검증된 단서 | 근거 없음·추론 |
| --- | --- | --- | --- | --- |
| `idle_loaf` | 4 | Idle: 식빵 굽기, 간헐적 꼬리 살랑임 | 선 귀를 평온의 기본값으로(5.2). slow blink를 넣는다면 선 귀·식빵 자세와 함께(5.3) | 식빵 자세와 꼬리 신호의 행동학 근거는 이번에 확보하지 못함 |
| `sleep_curl` | 2 | 수면: Idle 이웃 반응, Claude가 없는 방 | oneko의 sleeping도 2장을 긴 시간 반복함(3.1) | — |
| `chatter_alert` | 4 | Thinking: 동공 확장, 허공 노려보기, 무음 채터링 | — | 채터링·동공 확장의 근거 없음. 눈 표현은 미검증 자료(3.4)의 "단색 홍채 + 하이라이트 점" 참고 |
| `zoomies_run` | 6 | Tool Call 연속: 창틀 좌우 우다다 | oneko 달리기는 방향별 2장(3.1) | 우다다(FRAP)의 근거 없음. (추론) 6장보다 적은 장을 빠른 타이밍으로 반복해도 됨 |
| `annoyed_hiss` | 4 | Tool Call 연속의 이웃 반응: 마징가 귀, 벽 두드리기 | 입 벌림+윗입술 올림(5.1), 귀 눕힘(5.2) | 벽 두드리기는 행동학 근거가 아니라 연출 |
| `paw_push` | 4 | Permission 대기·지연: 종이컵 밀기, 시선 회피 | — | 근거 없음. 미검증 자료(3.4): 발이 컵에 닿는 곳은 외곽선을 생략 |
| `startle_jump` | 4 | Error 루프: 수직 점프, 털 곤두세움 | — | 놀람 점프와 털 세움(piloerection)의 근거 없음 |

(추론) 01의 6.1이 짚었듯 상태 매트릭스의 행동 가운데 그루밍, 시선 회피, 고개 내밀어 낙하 구경, 분할선에 턱 괴고 구경, 두리번, 무음 야옹은 전용 애니메이션이 없습니다. 이번 조사는 이 빈칸을 채울 근거를 찾지 못했습니다.

## 6. 선례 (질문 4)

### 6.1 선례 요약

| 선례 | 크기 | 프레임·구성 | 품종·색 처리 | 배울 점 | 근거 |
| --- | --- | --- | --- | --- | --- |
| [oneko.js](https://github.com/adryd325/oneko.js) | 32×32 셀 | 32프레임, 상태당 1~3장, 100ms 틱 | 단일 색 | 적은 프레임 + 타이밍으로 길이 만들기 | high (3.1) |
| [vscode-pets](https://github.com/tonybaloney/vscode-pets) | — | 상태별 8fps GIF | 23색을 미리 칠한 GIF. 바이컬러는 영역 마스크로 제작 | 품종을 늘릴 때 무늬 종류를 나누는 방법 | high (4.1, 4.3) |
| [catset](https://seethingswarm.itch.io/catset) | 40×40 캔버스, 몸체 약 19×17 | 고양이 5마리, 23종 | 고양이별 시트 | 큰 셀 안에 작은 몸체 + 동작 여백 | high (3.1) |
| [ClanGen](https://clangen.io/docs/dev/art/cat-sprites/cat-sprites/) | 50×50 박스 | 3열×7행 21포즈 | 털·흰 무늬 레이어 분리 | 1px 외곽선, 흰 무늬 레이어 | medium (3.2, 4.1) |
| [Cattails 2](https://www.gamedeveloper.com/game-platforms/purr-fecting-cat-coloration-in-cattails-2) | — | — | 곱셈 틴트 | 곱셈 틴트로는 올블랙의 음영이 사라짐 | high (4.1) |
| [claude-pet](https://github.com/xtrimsystems/claude-pet) | 기본 스프라이트 128px(고양이 아님) | Shimeji-ee 형식 | — | Claude Code hook 이벤트와 펫 상태의 대응 | medium (6.2) |

BongoCat·Shimeji·Stardew Valley·Neko Atsume·Cat Quest의 규격은 이번에 확보하지 못했습니다(2.2).

### 6.2 claude-pet과 냥터미널의 이벤트 대응 (신뢰도 medium, 검증 3-0)

claude-pet은 Claude Code hooks가 상태 변화를 파일(`/tmp/claude-pet-state`)에 쓰고, 펫이 그 파일을 감시해 애니메이션을 바꾸는 구조입니다. README 표와 `hooks/install-hooks.sh`, `hooks/state-hook.sh` 코드가 서로 일치합니다. `state-hook.sh`는 `echo $1 > $STATE_FILE`로 상태를 쓰고, 세션 마커가 모두 사라졌을 때만 펫을 종료합니다.

- **한계:** 스타 1개, 포크 0개, 커밋 22개의 작은 프로젝트입니다(2026-12-01까지 push). Linux Wayland(wlr-layer-shell)에서만 돌고 Windows는 지원하지 않습니다. 기본 스프라이트는 고양이가 아닌 128px 'deadpool'입니다. 디자인 선례로서의 가치는 낮고, 이벤트 매핑 선례로서만 의미가 있습니다.

| claude-pet | 냥터미널 (03의 5.1 반영 후 규칙) |
| --- | --- |
| `UserPromptSubmit` → Thinking | Thinking: `UserPromptSubmit` 직후 등 (채터링) |
| `PreToolUse` → Working | Tool Call 연속: `PreToolUse` 1회 소음 +15, 30 이상 우다다 |
| `PermissionRequest` → Attention | Permission 대기: `PermissionRequest` 또는 `Notification`(`permission_prompt`, `elicitation_dialog`) |
| `Stop` → Celebrating 후 idle | Idle: 주 세션의 `Stop` (식빵. 완료 축하 연출은 없음) |
| `PreCompact` → Doubling | 대응 연출 없음 (03은 `PostCompact` 후를 Thinking으로 봄) |
| 60초 무활동 → Idle(배회) | 대응 규칙 없음 (03의 5.2: `Stop` 직후 바로 Idle) |
| 마지막 `SessionEnd` → 펫 퇴장 | 수면/종료: `SessionEnd` 후 PID 소멸 확인 → 수면, 이후 Claude가 없는 방 |

(추론) 가장 큰 차이는 턴 완료 연출입니다. claude-pet은 `Stop`에 Celebrating을 두고, 냥터미널은 바로 식빵으로 돌아갑니다. slow blink(5.3)는 턴 완료나 Idle 진입 때 짧게 보여 줄 후보입니다(9장 제안 6).

## 7. 제작 경로와 라이선스 (질문 5)

### 7.1 Aseprite CLI 파이프라인 (신뢰도 high, 검증 3-0)

Aseprite CLI 하나로 '프레임 → 스프라이트 시트 PNG + JSON 메타데이터 → 품종별 팔레트 시트'를 배치로 자동화할 수 있습니다.

- `--sheet`와 `--data`를 함께 쓰면 시트 PNG 한 장과 JSON(json-hash 기본, json-array 선택)이 나옵니다. 공식 문서 예시: `aseprite.exe -b animation.ase --sheet sheet.png --data sheet.json`
- `--palette`(v1.2-beta2 이후)는 마지막으로 연 스프라이트의 팔레트를 바꾸므로, 명령 하나로 같은 스프라이트를 서로 다른 팔레트로 여러 번 저장할 수 있습니다. 공식 문서 예시: `aseprite -b ryu-template.png --palette pal1.png --save-as ryu1.png --palette pal2.png --save-as ryu2.png`
- **조건:** `--palette`는 팔레트 표만 바꾸고 픽셀은 다시 매핑하지 않습니다(main 브랜치 소스의 `SetPaletteCommand` → `DocApi::setPalette`로 확인). 그래서 템플릿이 Indexed 모드이고 모든 품종 팔레트의 인덱스 배치가 같아야 재채색이 됩니다. RGB 템플릿이면 똑같은 파일 5장만 나옵니다.
- `--frame-range`, `--tag`, `--split-layers`로 내보내는 범위를 바꿀 수 있습니다.

(추론) 4.2의 13슬롯 설계안을 Indexed 모드 템플릿으로 그리고, 품종 팔레트 5개를 같은 인덱스 배치로 만들면 `--palette … --save-as …`를 다섯 번 이어 품종별 시트 5장을 빌드할 수 있습니다. 이것이 4.2의 대안 2입니다.

### 7.2 다른 도구 (미검증)

LibreSprite·Piskel의 내보내기 기능은 확인하지 못했습니다. Pixelorama는 공식 매뉴얼(2026-11-28 수정)을 수집했지만 검증하지 못했습니다.

- 애니메이션 전체를 한 장의 스프라이트 시트로 내보낼 수 있고, 행·열 수를 고를 수 있습니다.
- 내보내기 형식은 PNG(한 장 또는 여러 장), APNG, GIF입니다. 매뉴얼에 JSON 메타데이터 내보내기는 나오지 않습니다(언급이 없다는 데서 끌어낸 추론). 프레임 좌표 JSON이 필요하면 행·열 규칙으로 계산해야 합니다.
- 내보낼 때 크기를 키울 수 있고 기본 보간은 Nearest입니다.
- 프레임 태그 이름을 파일명에 넣거나 태그마다 폴더를 나눠 내보낼 수 있습니다.

### 7.3 에셋 팩

#### catset과 공개 저장소 문제 (신뢰도 high, 검증 3-0)

대표 유료 픽셀 고양이 팩 catset은 상업적 사용과 캐릭터 수정을 허용하고, 저작자 표기는 선택입니다. 그러나 개별 재판매·무상 배포와 공개 배포를 금지하므로 원본 PNG·GIF를 공개 저장소에 넣을 수 없습니다.

- **catset 페이지 원문** (2026-12-02 확인, 정가 $19.99, 할인가 $15.99): "Feel free to use for commercial projects and modify the character if needed", "Do not resell or give away the assets individually", "These assets are not to be openly distributed", "If you want to credit me"
- **제작자 댓글:** "As long as you don't give access to the spritesheets/gifs themselves, you are free to use my assets in any project", "those assets need to be removed from there right now"
- **vscode-pets 사례:** 코드는 MIT입니다. `media/README.md`에 "The author of the cats has asked that we don't freely distribute the cat assets in GitHub... you'll need to buy the catset"라고 적었습니다. `media/.gitignore`가 `cat/`을 제외하고, 에셋은 암호화된 `extra.zip`에 있습니다. issue #395(2023, closed)에서 관리자는 팩을 구매하고 크레딧도 표기했지만 "I've rewritten the git history to drop copies of the assets"라고 답했습니다. 쟁점은 무단 사용이 아니라 공개 저장소를 통한 재배포였습니다.
- '오픈소스 프로젝트에서 지워 달라'는 요청은 pets.nvim에 한 것인데, vscode-pets 사례와 섞여 전해지기도 합니다.

(추론) 이 저장소(`h102-log/cat`)는 공개 저장소입니다. catset 같은 조건의 팩을 쓴다면 vscode-pets처럼 에셋을 저장소에서 빼고 패키징 단계에서만 번들해야 합니다. 그러면 저장소만 받은 사람은 고양이를 볼 수 없습니다.

#### 무료 팩 (미검증)

페이지를 수집했지만 교차 검증하지 못한 팩입니다. 쓰기 전에 라이선스 원문을 다시 확인해야 합니다.

| 팩 | 라이선스 (페이지 기재) | 크기·시점 | 동작 | 팔레트 스왑 적합성 |
| --- | --- | --- | --- | --- |
| [luizmelo Pet Cats Pack](https://luizmelo.itch.io/pet-cat-pack) | CC0 1.0. "Credit is not required". Name your own price(0원 가능). 작가가 댓글에서 털 색 변경 등 수정을 허락 | 6마리, 20×14~22×15px, 측면(Side Scroller) | 12종: Idle 10, Walk 8, Run 8, Meow 4, Lying Down 8, Itch 2, Sleeping1·2 각 1, Sitting 1, Licking1·2 각 5, Stretching 13. 채터링·하악질·놀람 점프·컵 밀기 없음 | 시트 형식(JSON 포함 여부) 미기재 |
| [PixelFight Pixel Cats!](https://pixelfight.itch.io/cat-pack) | CC0. "No credit needed". 최소 $1 | 32×32, 탑다운 4방향. 처음 4마리(Gray, Orange, White, Black)를 각각 별도 PNG로 제공 | Idle 8, 4방향 Run 각 8, 4방향 Punch/Attack 각 3, Roll/Dodge, Jump. 식빵·채터링·하악질 없음 | Aseprite 원본(`PixelCats.aseprite`) 포함. 제작자가 2025-04-01 이후 추가 개발 시간이 없다고 밝힘 |
| [Elthen 2D Pixel Art Cat Sprites](https://elthen.itch.io/2d-pixel-art-cat-sprites) | 페이지: 상업·비상업 사용 허용("please consider tipping"). 수정·재배포·크레딧 조건은 Patreon 글에 있으나 403으로 확인 못 함 | 32×32 | Idle ×2, clean ×2, movement ×2, sleep, paw, jump, scared. 장당 프레임 수 미기재 | PNG 시트 한 장(38 kB), 흰 고양이만으로 보임. Aseprite 원본 없음 |
| [OpenGameArt Cat Fighter](https://opengameart.org/content/cat-fighter-sprite-sheet) | CC-BY 3.0 (출처 표기 필요) | 50×50, 재작업본 64×64 | 사이드스크롤 격투(걷기·점프·스핀킥) | 32×32로 쓰려면 다시 그려야 함 |

(추론) 이번에 본 팩 가운데 32×32 데스크톱 펫용 동작(식빵, 채터링, 하악질, 컵 밀기)을 갖춘 팩은 없었습니다. 어느 팩을 고르든 7종 가운데 일부는 직접 그려야 합니다. 턱시도·젖소 무늬를 갖춘 팩도 없었으므로 4.2의 흰 영역 설계는 팩을 써도 필요합니다. 팩을 고르는 첫 기준은 '공개 저장소 배포 가능 여부'(CC0·CC-BY 등)입니다.

## 8. 터미널 오버레이의 제약 (질문 6)

### 8.1 정수 배율과 비정수 DPI (신뢰도 high, 검증 3-0)

Windows 125%·150% 배율이나 브라우저 줌처럼 `devicePixelRatio`가 정수가 아니면, `image-rendering: pixelated`를 써도 CSS 픽셀과 장치 픽셀이 어긋나 도트 크기가 고르지 않습니다. Canvas에서는 원본 1px이 장치 픽셀의 정수배가 되도록 그려야 선명합니다. 따라서 오버레이의 '2×·3×'는 CSS 배율이 아니라 장치 픽셀 기준으로 정합니다.

- **MDN** (2025-10 수정): "When CSS pixels don't align with device pixels (if the devicePixelRatio is not an integer), certain pixels may be drawn larger than others". 이 문제는 쉽게 풀리지 않는다고 적었습니다. 128×128 이미지를 100×100에 그리면 원본 1px이 0.78px로 그려져 흐려질 수 있습니다. 해법은 `dWidth = sWidth / xScale * n`(n은 정수)입니다.
- **web.dev:** `ResizeObserver`의 `devicePixelContentBoxSize`(Chrome 84+)로 캔버스 backing store를 물리 픽셀 크기로 맞춘 뒤 장치 픽셀 정수배로 그리면 Canvas 쪽 문제를 피할 수 있습니다.
- `imageSmoothingEnabled = false`로 두면 비정수 배율에서 흐려지기보다 픽셀 크기가 들쭉날쭉해진다는 점은 검증자의 추론입니다.

32×32 스프라이트 기준으로 계산하면 다음과 같습니다(산술).

| Windows 배율 | `devicePixelRatio` | CSS 2×일 때 원본 1px의 장치 픽셀 | 고른가 | 화면 크기를 64 CSS px 근처로 두려면 고를 장치 배율 n |
| --- | --- | --- | --- | --- |
| 100% | 1.0 | 2 | 고름 | n=2 → 64 장치 px (64 CSS px) |
| 125% | 1.25 | 2.5 | 고르지 않음 | n=2 → 64 장치 px (51.2 CSS px) 또는 n=3 → 96 장치 px (76.8 CSS px) |
| 150% | 1.5 | 3 | 고름 | n=3 → 96 장치 px (64 CSS px) |
| 200% | 2.0 | 4 | 고름 | n=4 → 128 장치 px (64 CSS px) |

- (산술) 칸을 40×40으로 정했으므로(10.2 결정 7) 배율별로 고를 n은 같고 화면 크기만 1.25배가 됩니다. 100%·150%·200%에서는 80 CSS px이고, 125%에서는 n=2이면 80 장치 px(64 CSS px), n=3이면 120 장치 px(96 CSS px)입니다.

- 01의 6.4는 "원본은 Windows 배율이 150%처럼 정수가 아닐 때 어느 정수 배율을 고를지는 적지 않았습니다."라고 했습니다. (추론) 위 표처럼 장치 픽셀 기준 n을 고르면 이 빈칸이 채워집니다. 125%에서 n=2와 n=3 가운데 무엇을 고를지, 200%에서 계획서에 없는 4×를 허용할지는 결정이 필요합니다(10장 결정 5).
- (추론) 03은 오버레이 스택으로 Tauri를 권장합니다(03의 2.5). Windows의 Tauri는 Chromium 기반 WebView2를 쓰므로 `devicePixelContentBoxSize`를 지원할 가능성이 높지만, 실제 런타임에서 확인하지는 않았습니다.

### 8.2 테마 대비, 모션, 색각 이상 (근거 없음)

검증된 근거를 확보하지 못했습니다. 남은 질문은 11장에 있습니다.

- **테마 대비:** 미검증 자료(3.4)는 외곽선이 물체와 배경 둘 다보다 어두워야 하고, selective outline은 배경에 따라 실패할 수 있다고 합니다. (추론) 올블랙·턱시도는 어두운 테마에, 젖소는 밝은 테마에 묻힐 위험이 있습니다. 외곽선도 인덱스 하나(슬롯 1)이므로 테마에 따라 외곽선 색만 바꾸는 방법이 후보입니다.
- **모션과 집중:** 근거가 없습니다. 03은 렌더링 속도를 6–12fps, 대기·수면은 1–2fps로 제안했습니다(03의 4.14).
- **색각 이상:** 근거가 없습니다. (추론) 냥터미널은 상태를 색이 아니라 고양이의 행동으로 전달하고(01의 2.1), 품종 팔레트는 상태 정보를 싣지 않습니다. 그래서 상태 판독에 대한 색각 이상의 영향은 작을 것으로 보이지만, 사용자 확인은 하지 않았습니다.

## 9. 계획서 v2 6장 규격에 대한 제안 (도출)

각 항목은 검증된 결과를 냥터미널 규격에 적용해 도출한 권고이고, 권고 자체를 검증한 것은 아닙니다. 계획서 v2는 아직 바뀌지 않았습니다.

| 번호 | 현재 규격 (01의 6장) | 제안 | 근거 |
| --- | --- | --- | --- |
| 1 | 32×32px, 약 28프레임 | 셀과 프레임 수는 유지. 고양이 몸체는 20px 안팎으로 잡고 위쪽·옆쪽에 점프·우다다·소품용 여백을 남김. 스타일 레퍼런스(10.1)와 충돌하므로 칸 크기는 10장 결정 7에서 40×40(몸체 약 28도트)으로 다시 정함 | oneko 32×32·32프레임, catset 몸체 약 19×17 / 40×40 (3.1) |
| 2 | 규정 없음 | 반투명 픽셀을 쓰지 않음. 안쪽 선과 음영은 모두 불투명 색 인덱스로 처리 | Phaser 예제는 alpha 255 픽셀만 교체, ClanGen 안쪽 선은 50% 불투명 (3.2) |
| 3 | 품종 팔레트 5종 (팔레트 스왑) | 턱시도·젖소의 흰 영역 A·B를 인덱스나 마스크로 미리 설계하고 모든 프레임에 일관되게 칠함 | vscode-pets 바이컬러는 New region masks (4.1, 4.2) |
| 4 | 정수 배율(2×, 3×) | '2×·3×'를 장치 픽셀 기준 배율로 다시 정의하고, `devicePixelContentBoxSize`로 캔버스 크기를 맞춤 | MDN, web.dev (8.1) |
| 5 | `annoyed_hiss` 4프레임 | 입 벌림·윗입술 올림 픽셀을 넣고, 귀 눕힘을 별도 단서로 함께 씀 | Bennett 2017, Deputte 2021 (5.1, 5.2) |
| 6 | 7종 | `idle_loaf`나 턴 완료 같은 긍정 상태에 slow blink(가늘게 뜨기) 프레임을 추가할지 검토. 이때 선 귀와 식빵 자세를 함께 보여 줌 | Humphrey 2020, Bennett 2017 (5.3) |
| 7 | 규정 없음 | 에셋 팩을 고를 때 '공개 저장소 배포 가능 여부'를 첫 기준으로 삼음 | catset·vscode-pets 분쟁 (7.3) |

## 10. 결정이 필요한 사항

### 10.1 정한 사항: 스타일 레퍼런스 (2026-12-03)

사용자가 직접 만든 아래 이미지를 그림 분위기의 기준으로 정했습니다. 위 줄은 치즈태비의 동작 5가지이고, 아래 줄은 품종 5종(치즈태비, 고등어태비, 올블랙, 턱시도, 젖소)의 식빵 자세입니다. 왼쪽 절반은 어두운 배경, 오른쪽 절반은 밝은 배경입니다.

![냥터미널 고양이 스타일 레퍼런스](assets/cat-style-reference.webp)

이미지에서 읽은 기준은 다음과 같습니다.

| 항목 | 레퍼런스 | 관련 |
| --- | --- | --- |
| 비율 | 머리가 큰 중간형~SD형. 식빵 자세에서 머리가 전체 높이의 절반쯤 | 결정 1 → 정함 |
| 외곽선 | 진한 색 1px 전체 외곽선. 몸 안쪽 반투명 선 없음 | 결정 3의 외곽선 방식 → 정함. 테마 대응은 남음 |
| 눈 | 진한 눈동자 + 흰 하이라이트 1도트. 올블랙만 초록 눈 | 슬롯 10·11. 3.4의 미검증 자료와 같은 방향 |
| 귀 | 안쪽 분홍 | 슬롯 12 |
| 식빵 | 앞발을 모은 식빵 자세 | `idle_loaf` |
| 눈 감은 식빵 | 눈을 ^^ 곡선으로 감음. 5.3이 찾은 실제 slow blink(길게 가늘게 뜨기)와는 다른 만화식 표현 | 결정 6 |
| 동공 확장 | 똑바로 앉아 흰자가 보이는 큰 눈, 꼬리 세움 | `chatter_alert` |
| 하악질 | 몸을 낮추고 귀를 눕히고 입을 벌림, 찡그린 눈썹 | `annoyed_hiss`. 5.1·5.2와 일치 |
| 컵 밀기 | 선 자세로 앞발을 종이컵에 댐 | `paw_push` |
| 품종 줄 | 치즈·고등어도 주둥이·가슴이 흰색. 위 줄의 치즈는 크림색 배 | 4.2 팔레트 행의 흰 영역 A |

이미지를 쓸 때 주의할 점은 다음과 같습니다.

- **새로 그려야 함:** 도트 한 칸이 원본 약 8.3px이고(측정) 칸 간격이 고르지 않으며, 경계에 중간색이 섞여 있습니다. 팔레트 스왑은 색이 정확히 같아야 하므로(4.3) 이 이미지를 잘라 스프라이트로 쓰지 않고 새로 그립니다.
- **크기:** 식빵 고양이가 약 36×38도트, 하악질 포즈가 꼬리를 포함해 약 47×28도트입니다(측정). 32×32 칸보다 커서 칸을 40×40으로 키우고 몸은 약 28도트로 줄여 그립니다(결정 7).
- **없는 동작:** `sleep_curl`, `zoomies_run`, `startle_jump`는 레퍼런스에 없어 같은 톤으로 새로 디자인합니다.
- **올블랙:** 어두운 배경에서는 초록 눈과 조금 밝은 회색 털 덕분에 읽힙니다. 몸을 줄이면 눈이 묻히기 쉬우므로 결정 3의 테마 대응이 여전히 필요합니다.

### 10.2 남은 결정

1. **스타일 비율:** 10.1의 레퍼런스로 정했습니다(중간형~SD형).
2. **품종 구현 방식:** 13슬롯 인덱스 시트 한 장 + 로드 시 재채색, 레이어 합성, 빌드 때 품종별 시트 5장 가운데 무엇으로 할지(4.2, 4.3, 7.1). 2026-12-03에 로드 시 재채색으로 정했습니다. 다만 인덱스 PNG 대신 생성기의 영역 글자 격자와 품종 팔레트를 `atlas.json`에 싣고, Canvas 엔진이 로드할 때 품종별로 한 번 칠해 둡니다. PNG의 색을 바꾸는 방식은 기준 품종에서 같은 색으로 합쳐진 영역을 나눌 수 없어 버렸습니다. 지금은 `ginger_white`와 무늬 없는 3종(`russian_blue`, `white`, `black`)을 팔레트만 바꿔 임시로 씁니다. 2026-12-04에 품종은 식빵 시트 9종으로 정했고, 눈 색·테두리 빛·무늬·귀처럼 팔레트만으로 안 되는 차이는 `atlas.json`의 품종별 덧칠 목록(`patches`)으로 실어 로드할 때 기준 격자에 덮고 칠하기로 정했습니다([스펙](../specs/2026-12-04-real-breed-assets.md) D2·D3).
3. **외곽선 방식과 테마 대응:** 외곽선 방식은 10.1의 레퍼런스대로 진한 색 1px 전체 외곽선으로 정했습니다. 올블랙·턱시도가 어두운 테마에 묻히는 문제를 테마별 외곽선 색 스왑이나 테두리 빛으로 풀지는 2026-12-04에 테두리 빛으로 정했습니다. 테마는 감지하지 않습니다([스펙](../specs/2026-12-04-real-breed-assets.md) D5, 3.4, 8.2).
4. **제작 경로:** 직접 그리기, CC0·CC-BY 팩을 고쳐 쓰기, 공개 배포 금지 팩을 쓰고 저장소에서 빼기 가운데 무엇으로 할지. 마지막 경로는 공개 저장소만 받은 사람이 고양이를 볼 수 없게 됩니다(7.3). 2026-12-04에 직접 그리기(생성 스크립트의 글자 격자)로 정했습니다([스펙](../specs/2026-12-04-real-breed-assets.md) D6).
5. **정수 배율 규칙:** 장치 픽셀 기준으로 다시 정의할지, 125%에서 n=2와 n=3 가운데 무엇을 고를지, 200%에서 4×를 허용할지(8.1).
6. **slow blink 추가:** 턴 완료나 Idle 진입에 slow blink 프레임을 넣을지. 넣으면 계획서의 7종 약 28프레임이 늘어납니다(5.3, 6.2). 레퍼런스(10.1)의 눈 감은 식빵은 ^^ 곡선이라, 넣는다면 이 표현과 5.3의 '가늘게 뜨기' 가운데 무엇을 쓸지도 정해야 합니다. 2026-12-04에 지금의 `loaf_blink`(^^ 곡선 2프레임, 턴 완료 때 재생)로 두고 프레임을 더하지 않기로 정했습니다([스펙](../specs/2026-12-04-real-breed-assets.md) D7).
7. **칸 크기:** 2026-12-04에 48×48 칸(식빵 자세의 몸 37×38도트, 레퍼런스 밀도 그대로)으로 다시 정했습니다([스펙](../specs/2026-12-04-real-breed-assets.md) D1). 동작 12종 38프레임이 이 크기로 그려져 있습니다. 아래는 그전의 기록입니다. 2026-12-03에 40×40 칸(고양이 몸 약 28도트)으로 정했습니다. 레퍼런스의 고양이는 몸 폭이 약 36도트입니다(10.1). 몸 폭을 약 36·28·20도트로 기계적으로 줄여 비교해 보니, 20도트에서는 줄무늬, 눈 하이라이트, 흰 주둥이가 거의 사라졌고 28도트에서는 대부분 남았습니다(손으로 다시 그리면 결과가 이보다 낫습니다). 비교한 세 안은 다음과 같습니다. 화면 크기는 장치 픽셀 2× 기준이고(산술), 작화량은 칸 넓이 비율입니다(산술).

   | 안 | 고양이 몸 | 레퍼런스 분위기 | 2× 화면 크기 | 작화량 (32×32 대비) |
   | --- | --- | --- | --- | --- |
   | **40×40 칸 (선택)** | 약 28도트 | 대부분 남음 | 80px | 약 1.6배 |
   | 48×48 칸 | 약 32~36도트 | 거의 그대로 | 96px | 약 2.25배 |
   | 32×32 칸 유지 | 약 20~24도트 | 줄무늬·하이라이트를 단순화 | 64px | 1배 |

   40×40은 catset과 같은 칸 크기입니다(3.1). 이 결정으로 9장 제안 1의 32×32 유지는 따르지 않고, 8.1의 화면 크기는 1.25배가 됩니다. 계획서 v2 6장의 32×32 규격은 이 문서에서 고치지 않았습니다.

## 11. 남은 질문과 기각된 주장

### 11.1 남은 질문

1. 32×32 셀(몸체 약 20px) 안에서 마징가 귀, 동공 확장, 털 곤두세움, 꼬리 살랑임, 가늘게 뜬 눈을 서로 구분해 보이려면 귀·눈·꼬리에 각각 최소 몇 픽셀이 필요한가? 장치 픽셀 2×·3×로 그린 목업을 어두운/밝은 터미널 테마 위에서 비교해야 판단할 수 있습니다.
2. 외곽선 방식(검정 1px, selective outline, 무외곽선) 가운데 무엇이 올블랙·턱시도(어두운 테마)와 젖소(밝은 테마)가 배경에 묻히는 문제를 가장 잘 막는가? 외곽선도 인덱스 하나이므로 테마에 따라 외곽선 색만 바꾸는 팔레트 스왑이 실용적인가?
3. 식빵 자세, 채터링, 우다다(FRAP), 털 세움, 꼬리 신호를 사람들이 '고양이답다'고 알아보는 핵심 단서는 무엇인가? 냥터미널의 무언극 매핑을 사용자가 실제로 맞히는지(색이 아니라 모양·동작으로 상태를 구분해 색각 이상 사용자도 읽을 수 있는지 포함) 검증하는 방법은?
4. 32×32 근처 크기에 데스크톱 펫용 동작이 있고, 공개 저장소 재배포와 수정이 허용되는(CC0·CC-BY 등) 고양이 팩이 있는가? 없다면 직접 그리는 경로와 '저장소 제외 + 패키징 때만 번들'(vscode-pets 방식) 경로 가운데 무엇을 택할 것인가?

(추론) 1·2번은 3단계 "Canvas 엔진"의 브라우저 플레이그라운드(01의 8.3)에서 임시 스프라이트로 바로 시험할 수 있습니다.

### 11.2 기각된 주장

검증에서 기각되어 근거로 쓰지 않은 주장입니다.

| 주장 | 검증 | 출처 |
| --- | --- | --- |
| Cattails는 품종별 털 무늬를 팔레트 인덱스 스왑이 아니라 레이어 방식(paperdolling)으로 만든다. 흰색 빈 고양이 베이스 위에 줄무늬·꼬리 끝·눈·귀·주둥이 레이어를 겹치고 레이어마다 색을 입힌다 | 0-3 | [gamedeveloper.com](https://www.gamedeveloper.com/game-platforms/purr-fecting-cat-coloration-in-cattails-2) |
| ClanGen은 털 무늬별로 미리 칠한 시트를 두지 않고, 실행 중에 '털 부품'(그라데이션, 무늬, 기본색)을 재채색하고 겹쳐서 털을 만든다 | 0-3 | [clangen.io](https://clangen.io/docs/dev/art/cat-sprites/cat-sprites/) |
| 고양이 간 상호작용에서는 꼬리 위치보다 귀 위치가 결과를 훨씬 잘 예측하므로, 픽셀 스프라이트라면 귀 모양에 픽셀을 우선 배정해야 한다 | 1-2 | [PMC8469685](https://pmc.ncbi.nlm.nih.gov/articles/PMC8469685) |

## 12. 출처

"쓰인 곳"은 이 문서의 절 번호입니다. "검증"은 그 출처의 주장이 교차 검증을 거쳤는지를 뜻합니다.

### 12.1 검증을 거친 출처

| 출처 | 종류 | 쓰인 곳 |
| --- | --- | --- |
| [adryd325/oneko.js](https://github.com/adryd325/oneko.js) | 소스 코드 | 3.1, 6.1 |
| [seethingswarm/catset](https://seethingswarm.itch.io/catset) | 상품 페이지 | 3.1, 6.1, 7.3 |
| [ClanGen 개발 문서: Cat Sprites](https://clangen.io/docs/dev/art/cat-sprites/cat-sprites/) | 공식 문서 | 3.2, 4.1, 6.1 |
| [Colbydude/phaser-3-palette-swapping-example](https://github.com/Colbydude/phaser-3-palette-swapping-example) | 소스 코드 | 3.2, 4.3 |
| [tonybaloney/vscode-pets](https://github.com/tonybaloney/vscode-pets) | 소스 코드 | 4.1, 4.3, 6.1, 7.3 |
| [vscode-pets PR #977](https://github.com/tonybaloney/vscode-pets/pull/977) | 풀 리퀘스트 | 4.1 |
| [vscode-pets issue #395](https://github.com/tonybaloney/vscode-pets/issues/395) | 이슈 | 7.3 |
| [Purr-fecting cat coloration in Cattails 2](https://www.gamedeveloper.com/game-platforms/purr-fecting-cat-coloration-in-cattails-2) | 개발 기사 | 4.1, 6.1 |
| [Aseprite CLI 문서](https://www.aseprite.org/docs/cli/) | 공식 문서 | 7.1 |
| [MDN: Crisp pixel art look](https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look) | 공식 문서 | 8.1 |
| [web.dev: device-pixel-content-box](https://web.dev/articles/device-pixel-content-box) | 기술 문서 | 8.1 |
| [Bennett, Gourkow & Mills (2017), Behavioural Processes](https://pubmed.ncbi.nlm.nih.gov/28341145/) | 동료 심사 논문 | 5.1, 5.3 |
| [Deputte et al. (2021), Animals 11(9):2752](https://pmc.ncbi.nlm.nih.gov/articles/PMC8469685) | 동료 심사 논문 | 5.2 |
| [Humphrey et al. (2020), Sci Rep 10:16503](https://pmc.ncbi.nlm.nih.gov/articles/PMC7536207/) | 동료 심사 논문 | 5.3 |
| [Humphrey et al. (2020), Animals 10(12):2256](https://www.mdpi.com/2076-2615/10/12/2256) | 동료 심사 논문 | 5.3 |
| [xtrimsystems/claude-pet](https://github.com/xtrimsystems/claude-pet) | 소스 코드 | 6.1, 6.2 |

### 12.2 수집했지만 검증하지 않은 출처

| 출처 | 종류 | 쓰인 곳 |
| --- | --- | --- |
| [lospec: Pixel Art Outlines](https://lospec.com/articles/pixel-art-outlines) | 블로그 (2016) | 3.4 |
| [lospec: Pixel Art Outlines Part 2 — Using Color](https://lospec.com/articles/pixel-art-outlines-part-2-using-color) | 블로그 (2016) | 3.4 |
| [sprite-ai.art: How to create 16x16 pixel art](https://www.sprite-ai.art/guides/how-to-create-16x16-pixel-art) | 블로그 (2026-10 갱신) | 3.4 |
| [pinkcrow.net: How to draw a cat inside your game](https://pinkcrow.net/development/how-to-draw-a-cat-inside-your-game/) | 블로그 (2026-02) | 3.4 |
| [Aseprite 커뮤니티: 16x16·32x32 애니메이션 질문](https://community.aseprite.org/t/how-do-i-make-16x16-and-32x32-animations-when-the-sprites-are-too-blocky-and-simplified/7979) | 포럼 (2021) | 3.4 |
| [Pixelorama: Save and Export](https://pixelorama.org/user_manual/save_and_export) | 공식 매뉴얼 | 7.2 |
| [luizmelo Pet Cats Pack](https://luizmelo.itch.io/pet-cat-pack) | 상품 페이지 | 7.3 |
| [PixelFight Pixel Cats!](https://pixelfight.itch.io/cat-pack) | 상품 페이지 | 7.3 |
| [Elthen 2D Pixel Art Cat Sprites](https://elthen.itch.io/2d-pixel-art-cat-sprites) | 상품 페이지 | 7.3 |
| [OpenGameArt: Cat Fighter Sprite Sheet](https://opengameart.org/content/cat-fighter-sprite-sheet) | 에셋 페이지 (2012) | 7.3 |
