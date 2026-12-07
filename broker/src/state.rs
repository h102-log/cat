//! 세션별 상태 판별과 세션-창 레지스트리. 입출력이 없고 시각은 인자로 받는다.
//! 규칙의 출처는 docs/03 5.1 표(반영 후 상태 감지 규칙)와 docs/01 5장(소음 상태 머신)이고,
//! 그와 다르게 둔 곳은 broker/README.md "문서와 다르게 둔 곳"에 근거와 함께 적었다.
use std::collections::{BTreeMap, BTreeSet, VecDeque};

use serde::{Deserialize, Serialize};

/// Unix epoch 밀리초. Claude Code 상태 파일의 `statusUpdatedAt`과 비교하므로 벽시계를 쓴다.
pub type Ms = u64;

// 계획서 v2(01의 3.5): "브로커 타이머: 대기 진입 후 15초 경과"
const PERMISSION_LATE_MS: Ms = 15_000;
// 계획서 v2(01의 3.6): "60초 안에 3회 이상"
const ERROR_WINDOW_MS: Ms = 60_000;
const ERROR_LOOP_COUNT: usize = 3;
// 계획서 v2(01의 5장) 소음 값. 원문: "아래 값은 시작점이고 실제로 보며 조정합니다."
const NOISE_MAX: f64 = 100.0;
const NOISE_PER_TOOL: f64 = 15.0;
const NOISE_DECAY_PER_S: f64 = 5.0;
const NEIGHBOR_SHARE: f64 = 0.7;
const ZOOMIES_AT: f64 = 30.0;
const ANNOYED_ENTER: f64 = 60.0;
const ANNOYED_EXIT: f64 = 40.0;
// [의도] 벽을 맞댄 분할 창의 세션을 이웃으로 본다(01의 5장 "이웃의 정의"). 엔진의 옆방 판정과 같은 규칙·같은 값을 쓴다.
// [이유] 값은 engine/src/tuning.ts의 neighborGapPx와 같다. 실제 분할 창은 150% 모니터에서 6px 떨어져 있다
//        (experiments/01-uia-tree-dump/README.md). 한쪽을 바꾸면 다른 쪽도 함께 바꾼다.
const NEIGHBOR_GAP_PX: i32 = 8;
// [의도] 방과 짝짓지 못한 세션을 이만큼 지난 뒤에 "매핑 실패"로 본다. 그 전에는 새 세션이 모두 방이 없다.
// [이유] 짝짓기는 SessionStart 수신 343–495ms 뒤에 끝났고(overlay/README.md "검증"), hook이 시작 제목을 기다리는
//        상한이 1초다(src/hook.rs). 2초는 그 둘보다 넉넉히 둔 시작값이다(specs/2026-12-04-wt-overlay-degradation.md D5).
const HANDSHAKE_WAIT_MS: Ms = 2_000;
// [의도] 늦은 handshake를 한 번 걸면 끝났다는 알림(`late_end`)이 없어도 이만큼 뒤에는 끝난 것으로 본다.
// [이유] 도우미가 표식을 쥐는 상한이 2초이고(src/late.rs) 그 앞에 프로세스 찾기와 도우미 띄우기가 든다. 5초는 그보다 넉넉히 둔
//        시작값이다. 돌리던 스레드가 죽어도 그 세션이 끝없이 "도는 중"으로 남지 않게 한다(specs/2026-12-05-late-handshake.md D7).
const LATE_LIMIT_MS: Ms = 5_000;

/// hook 입력에서 브로커가 쓰는 필드만 읽는다. 프롬프트·도구 입출력은 읽지 않는다.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct HookEvent {
    pub session_id: String,
    pub hook_event_name: String,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub agent_id: Option<String>,
    #[serde(default)]
    pub notification_type: Option<String>,
    #[serde(default)]
    pub is_interrupt: Option<bool>,
    #[serde(default)]
    pub tool_name: Option<String>,
    /// SessionStart command hook(`cat-broker hook`)이 붙이는 등록 정보.
    #[serde(default)]
    pub nyang: Option<Registration>,
}

/// SessionStart command hook이 등록하는 값(03 문서 4.4·4.5).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Registration {
    /// Claude Code 프로세스 ID. 보정 루프의 생존 확인에 쓴다.
    pub pid: Option<u32>,
    pub wt_session: Option<String>,
    /// WT 최상위 창 핸들.
    pub hwnd: Option<u64>,
    /// Claude Code가 세션 상태를 적는 파일(`<설정 폴더>/sessions/<pid>.json`).
    #[serde(default)]
    pub status_file: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

/// 분할 창 하나. 오버레이의 UIA 추적이 채운다. 사각형은 그 WT 창 왼쪽 위 기준 물리 px다.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Pane {
    pub runtime_id: String,
    pub rect: Rect,
}

/// 방 안에서 고양이 칸이 놓이는 곳. 방의 여유(방 − 칸)에 대한 가로·세로 비율(0–1)이다.
/// `engine/src/rooms.ts`의 `At`과 같다 (specs/2026-12-05-cat-drag.md D4).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct At {
    pub x: f64,
    pub y: f64,
}

impl At {
    /// 처음 기본 자리: 방 아랫변 가운데.
    pub const HOME: At = At { x: 0.5, y: 1.0 };

    fn is_home(&self) -> bool {
        *self == At::HOME
    }
}

impl Default for At {
    fn default() -> At {
        At::HOME
    }
}

/// `rooms` 메시지의 방 하나: 분할 창과 그 방 고양이의 자리. 오버레이의 추적 스레드가 채운다.
// [의도] 세션의 `pane`(`Pane`)과 타입을 나눠, 고양이를 끄는 동안 바뀌는 값이 세션 메시지에 섞이지 않게 한다.
// [이유] 자리가 `pane`에 실리면 끄는 걸음마다 `session` 메시지가 다시 나가고, 엔진은 새 세션 메시지를
//        그 세션에 무언가 일어난 것으로 본다 (specs/2026-12-05-cat-drag.md D5).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Room {
    pub runtime_id: String,
    pub rect: Rect,
    /// 처음 기본 자리면 내보내지 않는다.
    #[serde(default, skip_serializing_if = "At::is_home")]
    pub at: At,
    /// 사용자가 마우스로 쥐고 끄는 중인지. 거짓이면 내보내지 않는다. 놓인 고양이는 언제나 그 가로 자리의 바닥으로 떨어지고,
    /// 떨어질 자리는 오버레이가 정해 `at`에 싣는다. 엔진은 이 값이 참에서 거짓으로 바뀐 방의 낙하를 그린다
    /// (specs/2026-12-05-cat-gravity.md D9, specs/2026-12-07-always-floor-no-gravity-menu.md D2·D5).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub held: bool,
    /// 이 방 고양이의 구역(그 방 사각형 전체)에 든 마우스 커서. 제자리 칸의 왼쪽 위에서 잰
    /// 도트이고 4도트 단위로 내렸다. 구역 밖이면 내보내지 않는다. 자리처럼 방에 실어 세션 메시지에 섞이지 않게 한다
    /// (specs/2026-12-06-cursor-proximity.md D7, 구역은 specs/2026-12-06-cursor-follow.md D1).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cursor: Option<Dot>,
    /// 사용자가 이 방 고양이를 클릭한(끌지 않고 뗀) 횟수. 오버레이를 띄운 뒤부터 세고 0이면 내보내지 않는다. 엔진은 이 값이
    /// 늘어난 방 목록을 받았을 때만 ♥를 띄운다. 자리처럼 방에 실어 세션 메시지에 섞이지 않게 한다
    /// (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D5).
    #[serde(default, skip_serializing_if = "is_zero")]
    pub pets: u32,
    /// 사용자가 이 방(분할 창)에 타자를 치는 중인지. 마지막 키 입력 뒤 1.5초 동안이고 오버레이가 정한다. 거짓이면 내보내지 않는다.
    /// 키 내용은 읽지 않는다. 자리처럼 방에 실어 세션 메시지에 섞이지 않게 한다 (specs/2026-12-06-work-rhythm.md D2).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub typing: bool,
    /// 사용자가 우클릭 메뉴로 이 방에 더한 고양이·소품. 없으면 내보내지 않는다. 자리처럼 방에 실어 세션 메시지에 섞이지 않게 한다
    /// (specs/2026-12-07-add-remove-objects-collision.md D4).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub extras: Vec<Extra>,
}

fn is_zero(count: &u32) -> bool {
    *count == 0
}

/// 사용자가 방에 더한 것의 종류. 엔진의 `ExtraKind`와 같다.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExtraKind {
    Cat,
    Box,
    Cup,
    ToyMouse,
}

/// 사용자가 방에 더한 고양이나 소품 하나. 오버레이의 추적 스레드가 주인이고 메모리에만 둔다. 엔진의 `Extra`와 같다.
// [의도] 브로커는 이 목록을 뜻을 보지 않고 방에 실어 나르기만 한다. 겹침 풀기·밀기·충돌·연기는 엔진이 한다
// [이유] 고양이 자리(`at`·`held`·`pets`)와 같은 나눔이다: 마우스를 받는 쪽(추적 스레드)이 무엇이 어디에 놓였는지를 정하고,
//        그리는 쪽(엔진)이 그 뒤의 움직임을 정한다 (specs/2026-12-07-add-remove-objects-collision.md D4)
/// 테스트: tests/registry_rooms_carry_added_things.rs
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Extra {
    /// 그 방 안에서 겹치지 않는 번호. 지운 번호는 다시 쓰지 않는다.
    pub id: u32,
    pub kind: ExtraKind,
    /// 사용자가 놓은 자리. 방 고양이의 `at`과 같은 비율이고 제자리여도 늘 내보낸다. 엔진이 그 뒤에 밀어 옮긴 만큼은 `spots`로 돌아온다.
    pub at: At,
    /// 사용자가 마우스로 쥐고 끄는 중인지. 거짓이면 내보내지 않는다.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub held: bool,
    /// 사용자가 클릭한(끌지 않고 뗀) 횟수. 0이면 내보내지 않는다. 엔진은 이 값이 늘었을 때만 ♥를 띄운다.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub pets: u32,
}

impl Extra {
    /// 쥐지 않은, 클릭한 적 없는 것.
    pub fn new(id: u32, kind: ExtraKind, at: At) -> Extra {
        Extra { id, kind, at, held: false, pets: 0 }
    }
}

/// PC 전체의 입력 리듬. 오버레이의 추적 스레드가 재고, 모든 창의 `rooms` 메시지에 창 단위 선택 필드로 싣는다.
// [의도] 방이 아니라 창 단위(`window`·`rooms`·`tabs`와 같은 층)에 싣고, 브로커는 하나만 들고 모든 창에 같은 값을 낸다
// [이유] 자리 비움과 쉬지 않은 입력은 어느 분할 창의 것도 아닌 PC 전체의 값이다. 세션 메시지에 실으면 엔진이 멈춘 고양이를
//        깨워 1분을 새로 센다 (specs/2026-12-06-work-rhythm.md D4·D5)
/// 테스트: tests/registry_rooms_carry_typing_away_and_nudges.rs
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Presence {
    /// 마지막 입력(마우스·키보드) 뒤 5분이 지났는지(자리 비움). 거짓이면 내보내지 않는다.
    pub away: bool,
    /// 입력 틈이 5분 미만인 채 이어진 입력이 50분을 넘길 때마다 1씩 는 횟수. 오버레이를 띄운 뒤부터 세고 늘기만 하며,
    /// 0이면 내보내지 않는다. 엔진은 이 값이 늘어난 방 목록을 받았을 때만 하품과 기지개를 그린다.
    pub nudges: u32,
}

/// 도트 단위의 자리. 엔진의 `Dot`과 같다.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Dot {
    pub x: i32,
    pub y: i32,
}

/// 엔진 웹뷰 호스트가 ws로 알린, 제자리를 떠난 방 고양이 한 마리의 가로 자리. x는 제자리에서 잰 도트이고 왼쪽이 음수다.
/// 오버레이가 마우스로 잡히는 칸을 그만큼 옮긴다 (specs/2026-12-06-cursor-follow.md D4).
///
/// y는 제자리 바닥에서 위로 잰 도트다(글자 줄 위에 올라 있거나 뛰는 고양이). 0이면 싣지 않고, 없이 온 것은 0으로 읽는다
/// (specs/2026-12-07-text-cat-tower.md D8).
///
/// extra가 있으면 방 고양이가 아니라 그 방에 더한 것(`Extra`의 `id`)의 자리이고, x는 그것이 놓인 자리(`Extra`의 `at`)에서 잰
/// 도트다. 없으면 싣지 않는다 (specs/2026-12-07-add-remove-objects-collision.md D11).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Spot {
    pub runtime_id: String,
    pub x: i32,
    #[serde(default, skip_serializing_if = "is_level")]
    pub y: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extra: Option<u32>,
}

impl Spot {
    /// 방 고양이의 자리.
    pub fn new(runtime_id: impl Into<String>, x: i32, y: i32) -> Spot {
        Spot { runtime_id: runtime_id.into(), x, y, extra: None }
    }
}

fn is_level(y: &i32) -> bool {
    *y == 0
}

/// 받아 두는 글자 줄 사각형의 상한. 넘는 것은 뒤에서부터 버린다.
pub const LEDGE_LINES_MAX: usize = 256;

/// 세션 하나의 화면에서 글자가 있는 곳의 모양. Claude Code 플러그인(`plugin/`)이 `POST /ledges`로 알린다.
// [의도] 칸 단위 사각형만 든다. 글자 내용은 받지도 내보내지도 않는다
// [이유] 화면 내용을 읽지 않는 원칙(03의 "읽는 속성 한정")을 지킨다. 쉬는 고양이가 글자 줄 윗변을 발판으로 쓰는 데는
//        모양만 있으면 된다 (specs/2026-12-07-text-cat-tower.md D1)
/// 테스트: tests/registry_ledges_ride_their_own_message_and_leave_with_the_session.rs
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Ledges {
    /// 터미널 화면의 열 수와 행 수.
    pub columns: u16,
    pub rows: u16,
    /// 글자가 있는 사각형 `[x, y, 열 수, 행 수]`. 화면 왼쪽 위 칸이 (0, 0)이다.
    pub lines: Vec<[u16; 4]>,
}

impl Room {
    /// 처음 기본 자리에 놓인, 쥐지 않은, 커서가 없는, 클릭한 적 없는, 타자를 치지 않는, 더한 것이 없는 방.
    pub fn new(runtime_id: impl Into<String>, rect: Rect) -> Room {
        Room { runtime_id: runtime_id.into(), rect, at: At::HOME, held: false, cursor: None, pets: 0, typing: false, extras: Vec::new() }
    }
}

/// 가려진 탭 하나. 오버레이의 UIA 추적이 채운다. 사각형은 탭 머리의 것이고 그 WT 창 왼쪽 위 기준 물리 px다.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Tab {
    pub runtime_id: String,
    pub rect: Rect,
    /// 그 탭에서 본 분할 창들의 RuntimeId.
    pub panes: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    Idle,
    Thinking,
    Working,
    PermissionWait,
    PermissionLate,
}

/// 도구 이름(`tool_name`)을 엔진이 그림을 고를 만큼만 나눈 갈래 (specs/2026-12-06-work-variety.md D1).
/// 녹화에 나온 이름은 Read·Bash·PowerShell·Agent·SubagentHandback뿐이고 나머지 이름은 미검증이다.
/// 테스트: tests/state_tool_kind_follows_the_latest_working_actor.rs
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Tool {
    Read,
    Edit,
    Shell,
    Web,
    Other,
}

impl Tool {
    /// 이름 목록에 없거나(`Agent`·`SubagentHandback`·`mcp__…` 포함) 이름이 없으면 `Other`다.
    pub fn of(name: Option<&str>) -> Tool {
        match name {
            Some("Read" | "Grep" | "Glob" | "LS" | "NotebookRead") => Tool::Read,
            Some("Edit" | "Write" | "MultiEdit" | "NotebookEdit") => Tool::Edit,
            Some("Bash" | "PowerShell" | "BashOutput" | "KillShell" | "Monitor") => Tool::Shell,
            Some("WebSearch" | "WebFetch") => Tool::Web,
            _ => Tool::Other,
        }
    }

    // [의도] 한 묶음 안에서는 마지막에 시작한 도구가 아니라 오래 걸리는 갈래를 앞세운다: shell > web > edit > read > other
    // [이유] `PostToolUse`를 받지 않아 묶음 안의 어느 도구가 끝났는지 모른다. [Bash(김), Read] 묶음이 끝날 때까지 킁킁으로
    //        보이지 않게 한다. 녹화의 Read는 24–79ms, Bash는 125–814ms, PowerShell은 5–76초였다 (같은 스펙 D1)
    fn rank(self) -> u8 {
        match self {
            Tool::Other => 0,
            Tool::Read => 1,
            Tool::Edit => 2,
            Tool::Web => 3,
            Tool::Shell => 4,
        }
    }
}

/// 세션 하나의 현재 모습. 이 값이 바뀔 때만 내보낸다.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct View {
    pub session_id: String,
    /// 분할 창 제목에 쓰는 표식(`nyang:<session_id 앞 8자>`).
    pub tag: String,
    pub phase: Phase,
    /// 본인 소음 30 이상(우다다).
    pub zoomies: bool,
    /// 이웃에게서 받은 소음으로 짜증 상태(진입 60 이상, 해제 40 미만).
    pub annoyed: bool,
    pub error_loop: bool,
    /// 세션이 생긴 뒤 센 실패 횟수. 늘기만 한다. 엔진이 늘어난 것을 보고 단발 오류(`!` 약 1초)를 그린다.
    pub failures: u64,
    /// 세션이 생긴 뒤 받은 `UserPromptSubmit` 횟수. 늘기만 한다. 엔진이 늘어난 것을 보고 벌떡 일어나는 연출(E2)을 그린다
    /// (specs/2026-12-06-work-rhythm.md D1).
    pub prompts: u64,
    /// 세션이 생긴 뒤 `Stop`으로 끝난 턴 수. 늘기만 하고 Esc 중단(`Interrupt`)은 세지 않는다 (같은 스펙 D3).
    pub turns: u64,
    /// 마지막으로 끝난 턴의 길이(ms): 그 턴의 첫 `UserPromptSubmit`부터 `Stop`까지. 끝난 턴이 없으면 내보내지 않는다 (같은 스펙 D3).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub turn_ms: Option<Ms>,
    /// 실행 중인 서브에이전트 수.
    pub subagents: usize,
    /// 도구를 실행 중인 주체 가운데 가장 늦게 도구를 시작한 주체의 도구 갈래. `phase`가 `working`일 때만 내보낸다
    /// (specs/2026-12-06-work-variety.md D1).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool: Option<Tool>,
    #[serde(flatten)]
    pub reg: Registration,
    pub pane: Option<Pane>,
    /// 방과 짝짓지 못한 채 HANDSHAKE_WAIT_MS가 지났는지. 오버레이가 이런 세션을 창 하단에 그린다. 거짓이면 내보내지 않는다.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub stray: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Output {
    Session {
        #[serde(flatten)]
        view: View,
        noise: u32,
        heard: u32,
    },
    Removed {
        session_id: String,
    },
    /// 세션 하나의 글자 줄 모양. 세션이 쉬는 동안에만 값이 있고, 지울 때는 `ledges`가 null이다.
    /// 세션 메시지에 싣지 않는다: 엔진은 세션 메시지를 받으면 멈춘 고양이를 깨워 1분을 새로 센다.
    Ledges {
        session_id: String,
        ledges: Option<Ledges>,
    },
    /// WT 창 하나에서 지금 보이는 분할 창 전체. 세션이 없는 방도 들어 있다.
    /// `tabs`는 가려진 탭 가운데 분할 창을 본 적이 있는 것이고, 비면 내보내지 않는다.
    /// `away`·`nudges`는 PC 전체의 입력 리듬(`Presence`)이고 모든 창에 같은 값이 실린다. 거짓·0이면 내보내지 않는다.
    Rooms {
        window: u64,
        rooms: Vec<Room>,
        #[serde(skip_serializing_if = "Vec::is_empty")]
        tabs: Vec<Tab>,
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        away: bool,
        #[serde(skip_serializing_if = "is_zero")]
        nudges: u32,
    },
}

/// 두 방이 벽을 맞대고 있는지. 한 축에서는 변이 겹치고 다른 축에서는 gap 이하로 떨어져 있어야 한다.
/// `engine/src/rooms.ts`의 `touching`과 같은 규칙이다.
pub fn touching(a: &Rect, b: &Rect, gap: i32) -> bool {
    // 음수면 그 축에서 겹친다
    let dx = (a.x - (b.x + b.w)).max(b.x - (a.x + a.w));
    let dy = (a.y - (b.y + b.h)).max(b.y - (a.y + a.h));
    (dy < 0 && (0..=gap).contains(&dx)) || (dx < 0 && (0..=gap).contains(&dy))
}

/// hook 응답으로 돌려줄 것.
#[derive(Debug, Default, PartialEq)]
pub struct Reply {
    /// 창과 짝지어지지 않은 세션에 쓰게 할 OSC 2 제목(handshake).
    pub terminal_sequence: Option<String>,
}

pub fn tag(session_id: &str) -> String {
    format!("nyang:{}", session_id.get(..8).unwrap_or(session_id))
}

/// 지금 시작할 늦은 handshake 하나(`Core::late_begin`). `pid`가 없으면 Claude Code 상태 파일에서 프로세스부터 찾는다.
#[derive(Debug, Clone, PartialEq)]
pub struct LateJob {
    pub session_id: String,
    pub pid: Option<u32>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
enum Actor {
    Thinking,
    Working,
    Permission,
}

/// 초당 NOISE_DECAY_PER_S씩 줄어드는 소음 값.
#[derive(Debug, Clone, Copy, Default)]
struct Level {
    value: f64,
    at: Ms,
}

impl Level {
    fn at(&self, now: Ms) -> f64 {
        (self.value - NOISE_DECAY_PER_S * now.saturating_sub(self.at) as f64 / 1000.0).max(0.0)
    }

    /// `by`만큼 올리고 실제로 오른 양을 돌려준다(상한 100).
    fn raise(&mut self, now: Ms, by: f64) -> f64 {
        let before = self.at(now);
        let after = (before + by).min(NOISE_MAX);
        *self = Level { value: after, at: now };
        after - before
    }
}

#[derive(Debug, Default)]
struct Session {
    /// 일하는 중인 주체. 키는 서브에이전트의 agent_id이고 주 에이전트는 빈 문자열. 없으면 쉬는 중.
    actors: BTreeMap<String, Actor>,
    /// 주체(키는 `actors`와 같음)가 마지막 `PostToolBatch` 뒤에 시작한 도구 묶음: (마지막으로 도구를 시작한 일련번호, 그 묶음에서
    /// 가장 앞선 갈래). `PostToolBatch`가 오면 그 주체의 것을 비우고, `actors`에서 빠진 주체의 것은 `settle`이 지운다.
    tools: BTreeMap<String, (u64, Tool)>,
    /// 도구를 시작할 때마다 1 느는 번호. 같은 ms에 오는 병렬 `PreToolUse`가 있어 시각 대신 이 번호로 순서를 매긴다.
    tool_seq: u64,
    permission_since: Option<Ms>,
    /// 주체를 깨운 마지막 hook의 수신 시각. 상태 파일의 idle이 그보다 새것일 때만 믿는다.
    last_activity: Ms,
    noise: Level,
    heard: Level,
    annoyed: bool,
    /// 오류 창(ERROR_WINDOW_MS) 안의 실패 시각. `error_loop` 판정에 쓴다.
    failures: VecDeque<Ms>,
    /// 창과 상관없이 센 실패 횟수.
    failed: u64,
    /// 받은 `UserPromptSubmit` 수.
    prompts: u64,
    /// `Stop`으로 끝난 턴 수와 마지막으로 끝난 턴의 길이.
    turns: u64,
    turn_ms: Option<Ms>,
    /// 열린 턴의 첫 `UserPromptSubmit` 수신 시각. 턴이 없으면 None이다.
    turn_since: Option<Ms>,
    ended: bool,
    reg: Registration,
    pane: Option<Pane>,
    /// 방이 없는 채로 처음 내보낸 시각. 방이 있으면 None이다.
    unbound_since: Option<Ms>,
    /// `SessionStart` 응답으로 표식을 마지막으로 보낸 시각. 그 표식이 잡힐 시간(HANDSHAKE_WAIT_MS)을 준 뒤에 늦은 handshake를 건다.
    marked_at: Option<Ms>,
    /// 늦은 handshake가 도는 중이면 그것이 끝난 것으로 볼 시각.
    late_until: Option<Ms>,
    /// 프로세스나 창을 모르는 채로 늦은 handshake를 걸어 봤는지. 한 번만 찾아본다.
    probed: bool,
    /// 늦은 handshake로 표식을 썼을 때 비어 있던 방들. 그 방들만 보이는 동안에는 다시 걸지 않는다.
    sought: BTreeSet<String>,
    neighbors: Vec<String>,
    shown: Option<View>,
    /// 플러그인이 마지막으로 알린 글자 줄. 쉬는 동안에만 내보내고, 쉬다가 쉬지 않게 되면 지운다.
    ledges: Option<Ledges>,
    /// 마지막으로 내보낸 글자 줄(ws 구독자가 아는 값).
    ledges_shown: Option<Ledges>,
}

impl Session {
    fn late(&self, now: Ms) -> bool {
        self.late_until.is_some_and(|until| now < until)
    }

    fn phase(&self, now: Ms) -> Phase {
        // 한 세션 안에서 주체들의 상태가 다르면 권한 대기 > 도구 실행 > 생각 순으로 보인다.
        let has = |a: Actor| self.actors.values().any(|x| *x == a);
        match self.permission_since {
            Some(since) if now.saturating_sub(since) >= PERMISSION_LATE_MS => Phase::PermissionLate,
            Some(_) => Phase::PermissionWait,
            None if has(Actor::Working) => Phase::Working,
            None if has(Actor::Thinking) => Phase::Thinking,
            None => Phase::Idle,
        }
    }

    fn wake(&mut self, now: Ms, agent: &str, actor: Actor) {
        self.actors.insert(agent.to_string(), actor);
        self.last_activity = now;
        if actor == Actor::Permission {
            self.permission_since.get_or_insert(now);
        }
    }

    fn rest_all(&mut self) {
        self.actors.clear();
    }

    /// 주체가 도구를 시작했다(`PreToolUse`) 또는 시작하려고 권한을 묻는다(`PermissionRequest`). 그 주체의 묶음에 갈래를 더한다.
    // [의도] `PermissionRequest`의 `tool_name`도 센다
    // [이유] 권한 대기 중에 브로커가 떴으면 승인 뒤 도는 도구를 이것으로만 안다 (specs/2026-12-06-work-variety.md D1)
    fn start_tool(&mut self, agent: &str, name: Option<&str>) {
        self.tool_seq += 1;
        let kind = Tool::of(name);
        let kind = match self.tools.get(agent) {
            Some((_, held)) if held.rank() >= kind.rank() => *held,
            _ => kind,
        };
        self.tools.insert(agent.to_string(), (self.tool_seq, kind));
    }

    /// `phase`가 `working`일 때 도구를 실행 중인 주체 가운데 가장 늦게 도구를 시작한 주체의 갈래. 그 주체의 기록이 없으면 `Other`다.
    fn tool(&self, phase: Phase) -> Option<Tool> {
        if phase != Phase::Working {
            return None;
        }
        let latest = self.actors.iter().filter(|(_, a)| **a == Actor::Working).filter_map(|(k, _)| self.tools.get(k)).max_by_key(|(seq, _)| *seq);
        Some(latest.map_or(Tool::Other, |(_, kind)| *kind))
    }

    fn fail(&mut self, now: Ms) {
        self.failures.push_back(now);
        self.failed += 1;
    }

    /// 주체 변경 뒤 권한 타이머와 도구 묶음을 맞춘다.
    fn settle(&mut self) {
        if !self.actors.values().any(|a| *a == Actor::Permission) {
            self.permission_since = None;
        }
        // `Stop`·`StopFailure`·`SubagentStop`·`rest_all`(`Interrupt`·상태 파일 idle 등)로 빠진 주체의 묶음. 끝난 서브에이전트의 id가 쌓이지 않게 한다
        self.tools.retain(|k, _| self.actors.contains_key(k));
    }

    fn view(&mut self, id: &str, now: Ms) -> View {
        while self.failures.front().is_some_and(|t| now.saturating_sub(*t) >= ERROR_WINDOW_MS) {
            self.failures.pop_front();
        }
        let heard = self.heard.at(now);
        if heard >= ANNOYED_ENTER {
            self.annoyed = true;
        } else if heard < ANNOYED_EXIT {
            self.annoyed = false;
        }
        let stray = match self.pane {
            Some(_) => {
                self.unbound_since = None;
                false
            }
            None => {
                let overdue = now.saturating_sub(*self.unbound_since.get_or_insert(now)) >= HANDSHAKE_WAIT_MS;
                // [의도] 늦은 handshake가 도는 동안에는 새로 stray가 되지 않는다. 이미 stray였으면 그대로 둔다.
                // [이유] 곧 방과 짝지어질 고양이가 창 하단에 잠깐 섰다가 방으로 옮겨 가지 않게 한다. 창 하단에 서 있던 고양이는
                //        다시 거는 동안에도 사라지지 않아야 한다.
                overdue && (!self.late(now) || self.shown.as_ref().is_some_and(|shown| shown.stray))
            }
        };
        let phase = self.phase(now);
        View {
            session_id: id.to_string(),
            tag: tag(id),
            phase,
            zoomies: self.noise.at(now) >= ZOOMIES_AT,
            annoyed: self.annoyed,
            error_loop: self.failures.len() >= ERROR_LOOP_COUNT,
            failures: self.failed,
            prompts: self.prompts,
            turns: self.turns,
            turn_ms: self.turn_ms,
            subagents: self.actors.keys().filter(|k| !k.is_empty()).count(),
            tool: self.tool(phase),
            reg: self.reg.clone(),
            pane: self.pane.clone(),
            stray,
        }
    }
}

#[derive(Debug, Default)]
pub struct Core {
    sessions: BTreeMap<String, Session>,
    /// WT 창(최상위 창 핸들)별로 지금 보이는 방. 방이 없는 창은 넣지 않는다.
    rooms: BTreeMap<u64, Vec<Room>>,
    /// WT 창별로 가려진 탭. 없는 창은 넣지 않는다.
    tabs: BTreeMap<u64, Vec<Tab>>,
    /// 오버레이가 마지막으로 알린 PC 전체의 입력 리듬. 모든 창의 `rooms` 메시지에 싣는다.
    presence: Presence,
}

impl Core {
    pub fn on_event(&mut self, now: Ms, ev: &HookEvent) -> (Reply, Vec<Output>) {
        let mut out = Vec::new();
        let id = ev.session_id.as_str();
        let agent = ev.agent_id.as_deref().unwrap_or("");
        let mut reply = Reply::default();

        if ev.hook_event_name == "SessionStart" {
            self.register(id, ev.nyang.as_ref(), &mut out);
        } else if !self.sessions.contains_key(id) && !wakes_unknown_session(&ev.hook_event_name) {
            return (reply, out);
        }
        let s = self.sessions.entry(id.to_string()).or_default();

        match ev.hook_event_name.as_str() {
            "SessionStart" => {
                // compact·fork는 턴 중에도 오므로 상태를 건드리지 않는다(03 문서 5.1 Idle 행: startup/resume/clear).
                if matches!(ev.source.as_deref(), Some("startup" | "resume" | "clear")) {
                    s.rest_all();
                }
                if s.pane.is_none() {
                    reply.terminal_sequence = Some(format!("\x1b]2;{}\x07", tag(id)));
                    s.marked_at = Some(now);
                }
            }
            "UserPromptSubmit" => {
                s.prompts += 1;
                // [의도] 열린 턴이 없거나 주 에이전트가 쉬고 있을 때 온 프롬프트가 턴을 연다. 일하는 중에 더 보낸 프롬프트는 열린 턴에 든다
                // [이유] 턴 길이는 그 턴의 첫 `UserPromptSubmit`부터 `Stop`까지다(specs/2026-12-06-work-rhythm.md D3). `Stop` 없이 쉬게 된
                //        턴(상태 파일의 idle, `SessionStart`의 startup·resume·clear)의 시작을 그대로 두면 다음 턴 길이에 그 사이 쉰 시간이 든다
                if s.turn_since.is_none() || !s.actors.contains_key("") {
                    s.turn_since = Some(now);
                }
                s.wake(now, "", Actor::Thinking)
            }
            "SubagentStart" => s.wake(now, agent, Actor::Thinking),
            "PreToolUse" => {
                s.wake(now, agent, Actor::Working);
                s.start_tool(agent, ev.tool_name.as_deref());
                let rise = s.noise.raise(now, NOISE_PER_TOOL);
                let neighbors = s.neighbors.clone();
                for n in neighbors {
                    if let Some(other) = self.sessions.get_mut(&n) {
                        other.heard.raise(now, rise * NEIGHBOR_SHARE);
                    }
                }
            }
            "PostToolBatch" => {
                s.wake(now, agent, Actor::Thinking);
                // 묶음이 끝났다. 다음 `PreToolUse`부터 새로 센다
                s.tools.remove(agent);
            }
            "PermissionRequest" => {
                s.wake(now, agent, Actor::Permission);
                s.start_tool(agent, ev.tool_name.as_deref());
            }
            "Notification" => {
                let asks = matches!(ev.notification_type.as_deref(), Some("permission_prompt" | "elicitation_dialog"));
                if asks && s.permission_since.is_none() {
                    s.wake(now, agent, Actor::Permission);
                }
            }
            "PostToolUseFailure" => {
                if ev.is_interrupt != Some(true) {
                    s.fail(now);
                }
                // 승인된 도구가 끝났으므로 더는 권한 대기가 아니다.
                if s.actors.get(agent) == Some(&Actor::Permission) {
                    s.wake(now, agent, Actor::Working);
                }
            }
            "Stop" => {
                s.actors.remove("");
                // 주 세션의 턴 끝. 서브에이전트가 남아 phase가 그대로여도 횟수가 늘어 메시지가 나간다(specs/2026-12-06-work-rhythm.md D3)
                if let Some(since) = s.turn_since.take() {
                    s.turns += 1;
                    s.turn_ms = Some(now.saturating_sub(since));
                }
            }
            "StopFailure" => {
                s.fail(now);
                s.actors.remove("");
                // API 오류로 끝난 턴은 `Stop`이 아니라 세지 않고 버린다
                s.turn_since = None;
            }
            "SubagentStop" => {
                s.actors.remove(agent);
            }
            "Interrupt" => {
                s.rest_all();
                // Esc 중단은 턴으로 세지 않고 열린 턴을 버린다(specs/2026-12-06-work-rhythm.md D3)
                s.turn_since = None;
            }
            "SessionEnd" => {
                s.rest_all();
                s.ended = true;
            }
            _ => {}
        }

        let s = self.sessions.get_mut(id).expect("session exists");
        s.settle();
        // PID를 모르면 종료를 따로 확인할 방법이 없으므로 SessionEnd에서 바로 지운다.
        if s.ended && s.reg.pid.is_none() {
            self.sessions.remove(id);
            out.push(Output::Removed { session_id: id.to_string() });
        }
        self.flush(now, &mut out);
        (reply, out)
    }

    /// 시간만 흘러서 바뀌는 것(권한 지연, 소음 감쇠, 오류 창 만료, 짝짓기 유예)을 반영한다.
    pub fn advance(&mut self, now: Ms) -> Vec<Output> {
        let mut out = Vec::new();
        self.flush(now, &mut out);
        out
    }

    /// 보정 루프가 읽은 Claude Code 상태 파일 값을 반영한다.
    /// `updated_at`은 파일의 `statusUpdatedAt`이다. hook보다 오래된 값은 버린다.
    pub fn on_status(&mut self, now: Ms, session_id: &str, status: &str, updated_at: Ms) -> Vec<Output> {
        let mut out = Vec::new();
        let Some(s) = self.sessions.get_mut(session_id) else { return out };
        match status {
            // 권한 대기 진입 뒤에 busy가 됐으면 사용자가 답한 것이다(03 문서 8.4, 선택지 C).
            "busy" if s.permission_since.is_some_and(|since| updated_at > since) => {
                for a in s.actors.values_mut().filter(|a| **a == Actor::Permission) {
                    *a = Actor::Working;
                }
            }
            // 마지막으로 깨운 hook 뒤에 idle이 됐으면 Stop 등을 놓친 것이다.
            "idle" if updated_at > s.last_activity => s.rest_all(),
            _ => {}
        }
        s.settle();
        self.flush(now, &mut out);
        out
    }

    /// 프로세스가 사라진 세션을 지운다.
    pub fn remove(&mut self, session_id: &str) -> Vec<Output> {
        match self.sessions.remove(session_id) {
            Some(_) => vec![Output::Removed { session_id: session_id.to_string() }],
            None => Vec::new(),
        }
    }

    /// 보정 루프가 볼 세션 목록: (session_id, 등록 정보, 쉬는 중인지).
    pub fn watched(&self) -> Vec<(String, Registration, bool)> {
        self.sessions.iter().map(|(id, s)| (id.clone(), s.reg.clone(), s.actors.is_empty())).collect()
    }

    pub fn snapshot(&mut self, now: Ms) -> Vec<Output> {
        self.sessions.iter_mut().map(|(id, s)| session_output(s, id, now)).collect()
    }

    // [의도] 플러그인이 알린 글자 줄을 세션마다 하나 쥔다. 세션이 쉬는 동안(`idle`)에만 `ledges` 메시지로 내보내고,
    //        쉬지 않는 동안 받은 것은 쥐고 있다가 쉬게 되면 내보내며, 쉬다가 쉬지 않게 되면 쥔 것을 지운다(`flush`)
    // [이유] 고양이는 쉬는 동안에만 글자 줄에 오른다. 일하는 동안에는 화면이 바뀌는데 플러그인은 그동안 보내지 않으므로,
    //        턴 앞의 줄을 남겨 두면 턴이 끝난 직후 낡은 발판에 오른다. 플러그인은 턴이 끝나면(Esc 중단 포함) 한 번 보내는데
    //        그 요청과 `Stop`·`Interrupt` hook 가운데 어느 것이 먼저 닿을지 정해져 있지 않아, 쉬기 전에 받은 것도 버리지
    //        않는다 (specs/2026-12-07-text-cat-tower.md D3)
    /// 플러그인이 알린 글자 줄을 반영한다. 줄이 없으면 지운다. 모르는 세션이면 거짓을 돌려주고 아무것도 하지 않는다.
    /// 테스트: tests/registry_ledges_ride_their_own_message_and_leave_with_the_session.rs,
    ///         tests/state_ledges_clear_when_the_session_leaves_idle.rs
    pub fn set_ledges(&mut self, now: Ms, session_id: &str, mut ledges: Ledges) -> (bool, Vec<Output>) {
        let mut out = Vec::new();
        let Some(s) = self.sessions.get_mut(session_id) else { return (false, out) };
        ledges.lines.truncate(LEDGE_LINES_MAX);
        s.ledges = if ledges.lines.is_empty() { None } else { Some(ledges) };
        self.flush(now, &mut out);
        (true, out)
    }

    /// 지금 내보내고 있는 글자 줄. ws 구독자가 처음 받는 스냅숏에 싣는다.
    pub fn ledges(&self) -> Vec<Output> {
        self.sessions
            .iter()
            .filter_map(|(id, s)| s.ledges_shown.clone().map(|ledges| Output::Ledges { session_id: id.clone(), ledges: Some(ledges) }))
            .collect()
    }

    /// 방과 짝짓지 못한 세션이 있는지. 오버레이는 이때만 분할 창 제목(`HelpText`)에서 표식을 찾는다.
    pub fn awaits_pane(&self) -> bool {
        self.sessions.values().any(|s| s.pane.is_none())
    }

    /// 방과 짝짓지 못한 세션 가운데 짝짓기 유예(HANDSHAKE_WAIT_MS) 안에 있는 것이 있는지. 오버레이는 이때만 분할 창을 빠르게 읽는다.
    // [의도] 유예가 지나 창 하단으로 간(stray) 세션은 오버레이의 폴링을 붙잡지 않는다
    // [이유] 짝짓기에 실패한 세션 하나 때문에 30분 내내 250ms로 읽어 실행 파일만 0.881%를 썼다. 사용자가 유예 동안만
    //        빠르게 읽기로 골랐다 (specs/2026-12-04-overlay-idle-cpu.md D6)
    pub fn awaits_handshake(&self, now: Ms) -> bool {
        // 늦은 handshake가 표식을 쥐고 있는 동안에도 빠르게 읽는다. 표식은 길어야 2초 머문다(src/late.rs).
        self.sessions
            .values()
            .any(|s| s.pane.is_none() && (s.late(now) || s.unbound_since.is_none_or(|since| now.saturating_sub(since) < HANDSHAKE_WAIT_MS)))
    }

    // [의도] 방이 없는 세션에 "늦은 handshake"를 건다. 브로커가 `SessionStart`를 받지 못한 세션(오버레이보다 먼저 시작했거나
    //        오버레이를 다시 띄운 뒤의 세션)은 프로세스와 창부터 찾고, 표식을 놓친 세션은 표식을 다시 쓴다.
    // [이유] 그런 세션은 PID와 창을 몰라 창 하단에도 그리지 못했다. 떠 있는 세션의 콘솔에 밖에서 붙어 쓴 표식은 16회 모두
    //        그 분할 창의 제목에만 보였다(experiments/10-late-handshake). 순서와 조건은 specs/2026-12-05-late-handshake.md D2–D6.
    /// 지금 늦은 handshake를 시작할 세션들. 돌려준 세션은 `late_end`가 오거나 LATE_LIMIT_MS가 지날 때까지 도는 중으로 본다.
    /// 테스트: tests/late_handshake_registers_and_pairs_sessions_without_a_room.rs
    pub fn late_begin(&mut self, now: Ms) -> Vec<LateJob> {
        let taken = self.taken();
        let mut jobs = Vec::new();
        for (id, s) in self.sessions.iter_mut() {
            if s.ended || s.pane.is_some() || s.late(now) {
                continue;
            }
            // `SessionStart` 응답으로 보낸 표식이 잡힐 시간을 먼저 준다.
            if s.marked_at.is_some_and(|at| now.saturating_sub(at) < HANDSHAKE_WAIT_MS) {
                continue;
            }
            let wanted = match (s.reg.pid, s.reg.hwnd) {
                // 창을 알면, 그 창에 아직 시도하지 않은 빈 방이 보일 때만 건다(탭을 열어 새 방이 보였을 때 등).
                (Some(_), Some(hwnd)) => self.rooms.get(&hwnd).is_some_and(|rooms| rooms.iter().any(|r| !taken.contains(&r.runtime_id) && !s.sought.contains(&r.runtime_id))),
                // 프로세스나 창을 모르면 한 번만 찾아본다.
                _ => !s.probed,
            };
            if wanted {
                s.probed = true;
                s.late_until = Some(now + LATE_LIMIT_MS);
                jobs.push(LateJob { session_id: id.clone(), pid: s.reg.pid });
            }
        }
        jobs
    }

    /// 상태 파일에서 찾은 프로세스를 등록한다. `SessionStart`가 등록한 PID는 바꾸지 않는다.
    pub fn late_process(&mut self, now: Ms, session_id: &str, pid: u32, status_file: String) -> Vec<Output> {
        let mut out = Vec::new();
        if let Some(s) = self.sessions.get_mut(session_id) {
            if s.reg.pid.is_none() {
                s.reg.pid = Some(pid);
                s.reg.status_file = Some(status_file);
            }
        }
        self.flush(now, &mut out);
        out
    }

    /// 도우미가 알아낸 WT 창을 등록하고, 표식을 쓸지 정한다.
    /// 그 창에 다른 세션과 짝지어지지 않았고 아직 시도하지 않은 방이 보일 때만 쓴다. 쓰기로 하면 그 방들을 시도한 것으로 적는다.
    pub fn late_window(&mut self, now: Ms, session_id: &str, hwnd: u64) -> (bool, Vec<Output>) {
        let mut out = Vec::new();
        let taken = self.taken();
        let Some(s) = self.sessions.get_mut(session_id) else { return (false, out) };
        s.reg.hwnd = Some(hwnd);
        let free: Vec<&String> = self.rooms.get(&hwnd).into_iter().flatten().map(|r| &r.runtime_id).filter(|r| !taken.contains(*r)).collect();
        let mark = s.pane.is_none() && free.iter().any(|r| !s.sought.contains(*r));
        if mark {
            s.sought.extend(free.into_iter().cloned());
        }
        self.flush(now, &mut out);
        (mark, out)
    }

    /// 늦은 handshake가 끝났다. 방과 짝지어지지 않았으면 이때부터 창 하단으로 갈 수 있다.
    pub fn late_end(&mut self, now: Ms, session_id: &str) -> Vec<Output> {
        let mut out = Vec::new();
        if let Some(s) = self.sessions.get_mut(session_id) {
            s.late_until = None;
        }
        self.flush(now, &mut out);
        out
    }

    /// 세션이 아직 방 없이 남아 있는지. 늦은 handshake의 표식을 쥐고 있는 쪽이 이 값이 거짓이 될 때까지 기다린다.
    pub fn unpaired(&self, session_id: &str) -> bool {
        self.sessions.get(session_id).is_some_and(|s| s.pane.is_none())
    }

    /// 세션과 짝지어진 방들의 RuntimeId.
    fn taken(&self) -> BTreeSet<String> {
        self.sessions.values().filter_map(|s| s.pane.as_ref().map(|p| p.runtime_id.clone())).collect()
    }

    /// 표식(`nyang:<8자>`)으로 세션을 찾는다. handshake에서 `HelpText`를 읽은 쪽이 쓴다.
    pub fn session_by_tag(&self, tag_text: &str) -> Option<&str> {
        self.sessions.keys().find(|id| tag(id) == tag_text).map(String::as_str)
    }

    /// 세션과 분할 창을 짝짓거나(Some) 짝을 푼다(None).
    pub fn bind_pane(&mut self, now: Ms, session_id: &str, pane: Option<Pane>) -> Vec<Output> {
        let mut out = Vec::new();
        if let Some(s) = self.sessions.get_mut(session_id) {
            s.pane = pane;
        }
        self.flush(now, &mut out);
        out
    }

    /// 화면에서 벽을 맞댄 분할 창의 세션들(01의 5장 "이웃의 정의").
    pub fn set_neighbors(&mut self, session_id: &str, neighbors: Vec<String>) {
        if let Some(s) = self.sessions.get_mut(session_id) {
            s.neighbors = neighbors;
        }
    }

    /// WT 창 하나에서 지금 보이는 방 전체를 알린다. 가려진 탭은 그대로 둔다.
    pub fn set_rooms(&mut self, now: Ms, window: u64, rooms: Vec<Room>) -> Vec<Output> {
        let tabs = self.tabs.get(&window).cloned().unwrap_or_default();
        self.set_window(now, window, rooms, tabs)
    }

    /// WT 창 하나에서 지금 보이는 방 전체와 가려진 탭을 알린다. 어느 쪽이든 바뀌었을 때만 한 번 내보내고,
    /// 그 방들에 짝지어진 세션의 사각형과 이웃을 다시 맞춘다.
    pub fn set_window(&mut self, now: Ms, window: u64, rooms: Vec<Room>, tabs: Vec<Tab>) -> Vec<Output> {
        let mut out = Vec::new();
        if self.rooms.get(&window).map_or(&[][..], Vec::as_slice) == rooms && self.tabs.get(&window).map_or(&[][..], Vec::as_slice) == tabs {
            return out;
        }
        out.push(Output::Rooms { window, rooms: rooms.clone(), tabs: tabs.clone(), away: self.presence.away, nudges: self.presence.nudges });
        if rooms.is_empty() {
            self.rooms.remove(&window);
        } else {
            self.rooms.insert(window, rooms);
        }
        if tabs.is_empty() {
            self.tabs.remove(&window);
        } else {
            self.tabs.insert(window, tabs);
        }
        self.relink(window);
        self.flush(now, &mut out);
        out
    }

    /// 방의 `HelpText`에서 읽은 표식으로 세션을 그 방에 짝짓는다(handshake). 모르는 표식과 모르는 방은 무시한다.
    pub fn bind_tag(&mut self, now: Ms, tag_text: &str, runtime_id: &str) -> Vec<Output> {
        let mut out = Vec::new();
        let Some(id) = self.session_by_tag(tag_text).map(str::to_string) else { return out };
        // 세션에는 방의 id와 사각형만 넣는다. 고양이 자리(`at`·`held`)는 방의 것이다(`Room`의 주석).
        let found = self
            .rooms
            .iter()
            .find_map(|(window, rooms)| rooms.iter().find(|r| r.runtime_id == runtime_id).map(|r| (*window, Pane { runtime_id: r.runtime_id.clone(), rect: r.rect })));
        let Some((window, pane)) = found else { return out };
        // 방 하나에는 세션 하나다. 같은 방에 있던 다른 세션은 방을 잃는다.
        for (other, s) in self.sessions.iter_mut() {
            if *other != id && s.pane.as_ref().is_some_and(|p| p.runtime_id == runtime_id) {
                s.pane = None;
                s.neighbors.clear();
            }
        }
        self.sessions.get_mut(&id).expect("session exists").pane = Some(pane);
        self.relink(window);
        self.flush(now, &mut out);
        out
    }

    /// ws 스냅숏에 넣을 창별 방 목록. 보이는 방 없이 가려진 탭만 있는 창(설정 탭을 보는 중)도 들어간다.
    pub fn rooms(&self) -> Vec<Output> {
        let windows: BTreeSet<u64> = self.rooms.keys().chain(self.tabs.keys()).copied().collect();
        let of = |window: u64| Output::Rooms {
            window,
            rooms: self.rooms.get(&window).cloned().unwrap_or_default(),
            tabs: self.tabs.get(&window).cloned().unwrap_or_default(),
            away: self.presence.away,
            nudges: self.presence.nudges,
        };
        windows.into_iter().map(of).collect()
    }

    /// 오버레이가 잰 PC 전체의 입력 리듬(자리 비움, 조르기 횟수)을 알린다. 바뀌었을 때만 스냅숏에 든 창(`rooms()`)마다 `rooms`를
    /// 한 번씩 내보낸다. 세션은 건드리지 않는다.
    /// 테스트: tests/registry_rooms_carry_typing_away_and_nudges.rs
    pub fn set_presence(&mut self, presence: Presence) -> Vec<Output> {
        if self.presence == presence {
            return Vec::new();
        }
        self.presence = presence;
        self.rooms()
    }

    // [의도] 이 창에서 지금 보이는 방의 세션끼리만 사각형과 이웃을 다시 맞춘다. 목록에 없는 방의 세션은 건드리지 않는다.
    // [이유] 탭을 바꾸면 분할 창이 UIA에서 사라졌다가 같은 RuntimeId로 돌아온다(CLAUDE.md "실험으로 확인된 구현 제약").
    //        숨은 탭의 방들은 보이지 않는 동안에도 서로 벽을 맞대고 있으므로 마지막으로 본 이웃을 그대로 둔다.
    //        좌표가 창 기준이라 다른 창의 방과는 비교하지 않는다.
    fn relink(&mut self, window: u64) {
        let Some(rooms) = self.rooms.get(&window) else { return };
        let mut placed: Vec<(String, Rect)> = Vec::new();
        for (id, s) in self.sessions.iter_mut() {
            let Some(pane) = s.pane.as_mut() else { continue };
            if let Some(room) = rooms.iter().find(|r| r.runtime_id == pane.runtime_id) {
                pane.rect = room.rect;
                placed.push((id.clone(), room.rect));
            }
        }
        for (id, rect) in &placed {
            let neighbors = placed.iter().filter(|(other, r)| other != id && touching(rect, r, NEIGHBOR_GAP_PX)).map(|(other, _)| other.clone()).collect();
            self.sessions.get_mut(id).expect("session exists").neighbors = neighbors;
        }
    }

    fn register(&mut self, id: &str, reg: Option<&Registration>, out: &mut Vec<Output>) {
        let Some(reg) = reg else { return };
        // 같은 프로세스에서 /clear·/resume으로 세션이 바뀌면 이전 세션의 창과, 창 없이 기다린 시간, 늦은 handshake로 시도한 방을 물려받는다.
        let previous: Vec<String> = match reg.pid {
            Some(pid) => self.sessions.iter().filter(|(k, s)| k.as_str() != id && s.reg.pid == Some(pid)).map(|(k, _)| k.clone()).collect(),
            None => Vec::new(),
        };
        let mut inherited = None;
        for old in previous {
            if let Some(s) = self.sessions.remove(&old) {
                inherited = Some((s.pane, s.neighbors, s.unbound_since, s.sought));
            }
            for other in self.sessions.values_mut() {
                for n in other.neighbors.iter_mut().filter(|n| **n == old) {
                    *n = id.to_string();
                }
            }
            out.push(Output::Removed { session_id: old });
        }
        let s = self.sessions.entry(id.to_string()).or_default();
        s.reg = reg.clone();
        s.ended = false;
        if let Some((pane, neighbors, unbound_since, sought)) = inherited {
            s.pane = pane;
            s.neighbors = neighbors;
            s.unbound_since = unbound_since;
            s.sought = sought;
        }
    }

    fn flush(&mut self, now: Ms, out: &mut Vec<Output>) {
        for (id, s) in self.sessions.iter_mut() {
            let view = s.view(id, now);
            let rests = view.phase == Phase::Idle;
            // 쉬다가 쉬지 않게 됐다: 쥔 글자 줄은 이제 낡았다 (`set_ledges`의 [이유])
            if !rests && s.shown.as_ref().is_some_and(|shown| shown.phase == Phase::Idle) {
                s.ledges = None;
            }
            if s.shown.as_ref() != Some(&view) {
                s.shown = Some(view);
                out.push(session_output(s, id, now));
            }
            // 세션 메시지 뒤에 낸다: 엔진은 아는 세션의 글자 줄만 받는다
            let open = if rests { s.ledges.clone() } else { None };
            if open != s.ledges_shown {
                s.ledges_shown = open.clone();
                out.push(Output::Ledges { session_id: id.clone(), ledges: open });
            }
        }
    }
}

fn session_output(s: &mut Session, id: &str, now: Ms) -> Output {
    Output::Session { view: s.view(id, now), noise: s.noise.at(now).round() as u32, heard: s.heard.at(now).round() as u32 }
}

/// 브로커가 모르는 세션(브로커보다 먼저 시작된 세션)을 새로 만들 이벤트. 끝을 알리는 이벤트로는 만들지 않는다.
fn wakes_unknown_session(event: &str) -> bool {
    matches!(event, "UserPromptSubmit" | "PreToolUse" | "PostToolBatch" | "PermissionRequest" | "SubagentStart")
}
