//! hook 수신(POST /hook), 글자 줄 모양 수신(POST /ledges), 상태 송출(GET /ws), 보정 루프 구동, 2단계용 로그.
//! 127.0.0.1에만 바인딩하고 토큰을 요구한다(계획서 v2 리스크 6). 토큰은 실행 때마다 만들거나 저장해 둔 것을 받는다(`Options::token`).
use std::collections::HashMap;
use std::fs::File;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::Router;
use axum::body::Bytes;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{DefaultBodyLimit, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Json, Response};
use axum::routing::{get, post};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::broadcast;

use crate::late;
use crate::reconcile::Reconciler;
use crate::state::{Core, HookEvent, Ledges, Ms, Output, Presence, Room, Spot, Tab};

// [의도] 시간만 흘러 바뀌는 상태(권한 지연, 소음 감쇠)와 보정 루프를 한 주기로 돌린다.
// [이유] 실험 항목 8의 합격 기준이 "5초 안에 대기 또는 수면으로 복귀"(03 문서 7.2, 제안값)이므로 그보다 충분히 짧게 둔다.
const TICK: Duration = Duration::from_secs(1);

/// `POST /ledges` 본문의 상한. 사각형 256개(`LEDGE_LINES_MAX`)는 6KiB 안쪽이다.
const LEDGES_BODY_MAX: usize = 64 * 1024;

pub struct Options {
    pub port: u16,
    /// 쓸 토큰. 없으면 새로 만든다. 저장해 둔 주소로 뜨는 쪽(오버레이)이 넣는다.
    pub token: Option<String>,
    pub log_dir: Option<PathBuf>,
    pub settings: Option<PathBuf>,
    pub raw: bool,
}

impl Options {
    /// `[--port N] [--log-dir DIR] [--settings FILE] [--raw]`
    pub fn parse(args: &[String]) -> Options {
        let mut opts = Options { port: 0, token: None, log_dir: None, settings: None, raw: false };
        let mut it = args.iter();
        while let Some(a) = it.next() {
            match a.as_str() {
                "--port" => opts.port = it.next().and_then(|v| v.parse().ok()).expect("--port N"),
                "--log-dir" => opts.log_dir = Some(PathBuf::from(it.next().expect("--log-dir DIR"))),
                "--settings" => opts.settings = Some(PathBuf::from(it.next().expect("--settings FILE"))),
                "--raw" => opts.raw = true,
                other => panic!("unknown option: {other}"),
            }
        }
        opts
    }
}

pub struct App {
    token: String,
    core: Mutex<Core>,
    tx: broadcast::Sender<String>,
    log: Option<Mutex<File>>,
    raw_log: Option<Mutex<File>>,
    /// 늦은 handshake에 쓸 경로. 없으면 걸지 않는다.
    pub(crate) late: Option<late::Config>,
    /// WT 창마다 웹뷰가 마지막으로 알린 spots와, 그것을 보낸 ws 연결의 번호. 빈 목록은 두지 않는다.
    spots: Mutex<HashMap<u64, (u64, Vec<Spot>)>>,
    /// spots가 바뀌면 부를 곳. 오버레이의 추적 스레드가 나중에 끼운다(`on_spots`).
    spotted: OnceLock<Box<dyn Fn() + Send + Sync>>,
    /// 다음 ws 연결에 줄 번호.
    clients: AtomicU64,
}

/// ws 클라이언트가 보내는 메시지. 지금은 엔진 웹뷰 호스트의 `spots`뿐이다.
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Incoming {
    Spots { window: u64, rooms: Vec<Spot> },
}

impl App {
    /// 늦은 handshake를 걸지 않는 `App`. 테스트가 쓴다(도우미 프로세스를 띄우지 않는다).
    pub fn new(token: String, log: Option<File>, raw_log: Option<File>) -> Arc<App> {
        App::with_late(token, log, raw_log, None)
    }

    pub fn with_late(token: String, log: Option<File>, raw_log: Option<File>, late: Option<late::Config>) -> Arc<App> {
        Arc::new(App {
            token,
            core: Mutex::default(),
            tx: broadcast::channel(256).0,
            log: log.map(Mutex::new),
            raw_log: raw_log.map(Mutex::new),
            late,
            spots: Mutex::default(),
            spotted: OnceLock::new(),
            clients: AtomicU64::new(0),
        })
    }

    // [의도] 웹뷰가 ws로 보낸 `spots`를 창마다 목록 통째로 저장해 오버레이가 읽게 한다. 다른 ws 클라이언트에는 내보내지 않고,
    //        형식이 틀리거나 모르는 메시지는 조용히 버린다(연결은 그대로)
    // [이유] 잡히는 칸이 그려진 몸을 따라가려면 엔진이 그린 자리를 오버레이가 알아야 한다. Tauri IPC를 열지 않고(연결 뼈대 스펙 D5)
    //        브라우저 Canvas만 쓰는 엔진 목표를 지키려고 이미 붙어 있는 ws를 거꾸로 쓴다(specs/2026-12-06-cursor-follow.md D4).
    //        웹뷰는 자기 창의 것만 그리므로 다른 클라이언트에 줄 까닭이 없다
    /// ws 클라이언트 client가 보낸 글 하나를 받는다.
    /// 테스트: tests/server_ws_keeps_spots_per_window_for_the_overlay_only.rs
    pub fn hear(&self, client: u64, text: &str) {
        let Ok(Incoming::Spots { window, rooms }) = serde_json::from_str(text) else { return };
        let changed = {
            let mut spots = self.spots.lock().unwrap();
            let before = spots.get(&window).map(|(_, rooms)| rooms.clone()).unwrap_or_default();
            if rooms.is_empty() {
                spots.remove(&window);
            } else {
                spots.insert(window, (client, rooms.clone()));
            }
            before != rooms
        };
        if changed {
            self.tell_spots();
        }
    }

    // [이유] 엔진은 다시 붙으면 spots를 다시 보낸다. 끊긴 웹뷰의 자리를 남기면 고양이가 제자리로 돌아간 뒤에도 잡히는 칸이 옮겨진
    //        채로 남는다. 다시 붙은 웹뷰가 앞 연결이 끊기기 전에 같은 창을 보냈으면 그 창은 새 연결의 것이라 지우지 않는다
    /// ws 클라이언트 client가 끊겼다. 그 연결이 마지막으로 보낸 창의 spots를 지운다.
    pub fn hang_up(&self, client: u64) {
        let changed = {
            let mut spots = self.spots.lock().unwrap();
            let before = spots.len();
            spots.retain(|_, (sender, _)| *sender != client);
            spots.len() != before
        };
        if changed {
            self.tell_spots();
        }
    }

    /// 그 WT 창의 spots. 제자리를 떠난 고양이가 없으면 비어 있다.
    pub fn spots(&self, window: u64) -> Vec<Spot> {
        self.spots.lock().unwrap().get(&window).map(|(_, rooms)| rooms.clone()).unwrap_or_default()
    }

    /// spots가 바뀔 때마다 부를 곳을 끼운다. 한 번만 끼울 수 있고, ws 연결을 처리하는 스레드에서 불리므로 곧바로 끝나야 한다.
    pub fn on_spots(&self, changed: impl Fn() + Send + Sync + 'static) {
        let _ = self.spotted.set(Box::new(changed));
    }

    fn tell_spots(&self) {
        if let Some(changed) = self.spotted.get() {
            changed();
        }
    }

    /// core를 잠그고 `f`를 돌린 뒤 그 출력을 내보낸다. `f`의 둘째 인자는 지금 시각이다.
    pub(crate) fn update<T>(&self, f: impl FnOnce(&mut Core, Ms) -> (T, Vec<Output>)) -> T {
        let now = unix_ms();
        let mut core = self.core.lock().unwrap();
        let (value, outputs) = f(&mut core, now);
        self.publish(&core, now, &outputs);
        value
    }

    /// 상태 변화를 로그와 ws 구독자에게 내보낸다. 순서가 뒤바뀌지 않도록 core 잠금을 쥔 채로 부른다.
    fn publish(&self, _core: &MutexGuard<Core>, now: Ms, outputs: &[Output]) {
        for output in outputs {
            let text = serde_json::to_string(output).expect("serialize output");
            self.write_log(&format!("{{\"t\":{now},\"state\":{text}}}"));
            let _ = self.tx.send(text);
        }
    }

    pub(crate) fn write_log(&self, line: &str) {
        if let Some(log) = &self.log {
            let _ = writeln!(log.lock().unwrap(), "{line}");
        }
    }

    /// ws 구독자가 처음 받을 스냅숏과 그 뒤의 변화를 받을 수신기.
    /// 둘을 같은 잠금 안에서 잡아 그 사이의 변화를 놓치지 않는다. 메시지는 전체 모습이라 중복돼도 된다.
    pub fn subscribe(&self) -> (String, broadcast::Receiver<String>) {
        let mut core = self.core.lock().unwrap();
        let mut hello = json!({ "type": "snapshot", "sessions": core.snapshot(unix_ms()), "rooms": core.rooms() });
        // 글자 줄은 있는 세션만 싣고, 하나도 없으면 필드를 뺀다
        let ledges = core.ledges();
        if !ledges.is_empty() {
            hello["ledges"] = json!(ledges);
        }
        (hello.to_string(), self.tx.subscribe())
    }

    /// 방과 짝짓지 못한 세션이 있는지(`Core::awaits_pane`). 오버레이가 분할 창 제목을 읽을지 정하는 데 쓴다.
    pub fn awaits_pane(&self) -> bool {
        self.core.lock().unwrap().awaits_pane()
    }

    /// 짝짓기 유예 안에 있는 세션이 있는지(`Core::awaits_handshake`). 오버레이가 분할 창을 빠르게 읽을지 정하는 데 쓴다.
    pub fn awaits_handshake(&self) -> bool {
        self.core.lock().unwrap().awaits_handshake(unix_ms())
    }

    /// 오버레이의 UIA 추적이 읽은 WT 창 하나의 모습을 반영한다.
    /// `rooms`는 지금 보이는 분할 창 전체(창이 사라졌으면 빈 목록), `tabs`는 가려진 탭 가운데 분할 창을 본 적이 있는 것,
    /// `tags`는 `HelpText`가 표식인 방의 (표식, RuntimeId)다.
    pub fn update_window(&self, window: u64, rooms: Vec<Room>, tabs: Vec<Tab>, tags: &[(String, String)]) {
        let now = unix_ms();
        let mut core = self.core.lock().unwrap();
        let mut outputs = core.set_window(now, window, rooms, tabs);
        for (tag, runtime_id) in tags {
            outputs.extend(core.bind_tag(now, tag, runtime_id));
        }
        self.publish(&core, now, &outputs);
    }

    /// WT 창 하나의 방 목록만 다시 알린다. 가려진 탭은 그대로 둔다.
    /// 고양이를 끄는 동안 오버레이가 분할 창을 다시 읽지 않고 자리만 바꿔 넘길 때 쓴다(specs/2026-12-05-cat-drag.md D5).
    pub fn update_rooms(&self, window: u64, rooms: Vec<Room>) {
        let now = unix_ms();
        let mut core = self.core.lock().unwrap();
        let outputs = core.set_rooms(now, window, rooms);
        self.publish(&core, now, &outputs);
    }

    /// PC 전체의 입력 리듬(자리 비움, 조르기 횟수)을 알린다. 바뀌었을 때만 창마다 `rooms`가 한 번씩 나간다
    /// (specs/2026-12-06-work-rhythm.md D4·D5).
    pub fn update_presence(&self, presence: Presence) {
        let now = unix_ms();
        let mut core = self.core.lock().unwrap();
        let outputs = core.set_presence(presence);
        self.publish(&core, now, &outputs);
    }
}

fn unix_ms() -> Ms {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as Ms).unwrap_or(0)
}

pub fn new_token() -> String {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).expect("os random");
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

// [의도] 포트를 고를 때는 20000–39999에서 고른다.
// [이유] 고른 포트는 저장돼 사용자 설정의 hook에 적히고 다음 실행에도 쓰인다(specs/2026-12-05-overlay-install-tray.md D5).
//        운영체제가 나가는 연결에 잠깐씩 내주는 범위(Windows 기본 49152–65535)의 포트는 그때 다른 연결이 쓰고 있을 수 있다.
pub fn candidate_port(random: u16) -> u16 {
    20_000 + random % 20_000
}

/// 127.0.0.1의 수신 소켓. `port`가 0이면 `candidate_port` 가운데 비어 있는 것을 고르고, 여러 번 해도 못 잡으면 운영체제에 맡긴다.
pub fn listen(port: u16) -> std::io::Result<std::net::TcpListener> {
    let bind = |port: u16| std::net::TcpListener::bind(("127.0.0.1", port));
    if port != 0 {
        return bind(port);
    }
    for _ in 0..16 {
        let mut bytes = [0u8; 2];
        getrandom::fill(&mut bytes).expect("os random");
        if let Ok(listener) = bind(candidate_port(u16::from_le_bytes(bytes))) {
            return Ok(listener);
        }
    }
    bind(0)
}

pub fn router(app: Arc<App>) -> Router {
    Router::new()
        .route("/hook", post(hook))
        .route("/ledges", post(ledges).layer(DefaultBodyLimit::max(LEDGES_BODY_MAX)))
        .route("/ws", get(ws))
        .with_state(app)
}

/// 수신 주소를 잡은 브로커. 오버레이처럼 같은 프로세스에 넣어 쓰는 쪽이 포트·토큰·`App`을 먼저 받아 가도록 `serve`와 나눴다.
pub struct Bound {
    pub port: u16,
    pub token: String,
    pub app: Arc<App>,
    listener: tokio::net::TcpListener,
}

/// 수신 주소를 잡는다. 포트를 잡지 못하면(이미 쓰는 중) 오류를 돌려준다.
pub async fn bind(opts: Options) -> std::io::Result<Bound> {
    let listener = listen(opts.port)?;
    listener.set_nonblocking(true)?;
    let listener = tokio::net::TcpListener::from_std(listener)?;
    let token = opts.token.clone().unwrap_or_else(new_token);
    let port = listener.local_addr()?.port();

    let open = |name: &str| {
        let dir = opts.log_dir.as_ref()?;
        std::fs::create_dir_all(dir).expect("log dir");
        Some(File::options().create(true).append(true).open(dir.join(name)).expect("log file"))
    };
    let app = App::with_late(token.clone(), open("broker.jsonl"), if opts.raw { open("raw.jsonl") } else { None }, late::Config::from_env());
    if let Some(path) = &opts.settings {
        let exe = std::env::current_exe().expect("current exe");
        std::fs::write(path, hook_settings(&exe.to_string_lossy(), port, &token).to_string()).expect("write settings");
    }
    Ok(Bound { port, token, app, listener })
}

impl Bound {
    pub async fn serve(self) {
        tokio::spawn(tick(self.app.clone()));
        axum::serve(self.listener, router(self.app)).await.expect("serve");
    }
}

pub async fn run(opts: Options) {
    let bound = bind(opts).await.expect("bind 127.0.0.1");
    println!("{}", json!({ "port": bound.port, "token": bound.token }));
    bound.serve().await;
}

async fn tick(app: Arc<App>) {
    let mut reconciler = Reconciler::default();
    let mut interval = tokio::time::interval(TICK);
    loop {
        interval.tick().await;
        let now = unix_ms();
        let mut core = app.core.lock().unwrap();
        let mut outputs = reconciler.run(&mut core, now);
        outputs.extend(core.advance(now));
        app.publish(&core, now, &outputs);
        // 새 방이 보였거나 표식의 유예가 지난 세션에 늦은 handshake를 건다.
        late::kick(&app, &mut core, now);
    }
}

async fn hook(State(app): State<Arc<App>>, headers: HeaderMap, body: Bytes) -> Response {
    if headers.get("x-nyang-token").and_then(|v| v.to_str().ok()) != Some(app.token.as_str()) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let Ok(event) = serde_json::from_slice::<HookEvent>(&body) else {
        return StatusCode::BAD_REQUEST.into_response();
    };
    let now = unix_ms();
    if let Some(raw) = &app.raw_log {
        let _ = writeln!(raw.lock().unwrap(), "{{\"t\":{now},\"payload\":{}}}", String::from_utf8_lossy(&body));
    }
    app.write_log(
        &json!({ "t": now, "event": event.hook_event_name, "session": event.session_id, "agent": event.agent_id, "tool": event.tool_name, "source": event.source, "notification": event.notification_type })
            .to_string(),
    );
    let mut core = app.core.lock().unwrap();
    let (reply, outputs) = core.on_event(now, &event);
    app.publish(&core, now, &outputs);
    // 브로커가 모르던 세션이 방금 깨어났으면 1초 주기를 기다리지 않고 늦은 handshake를 건다.
    late::kick(&app, &mut core, now);
    drop(core);

    let mut out = serde_json::Map::new();
    if let Some(sequence) = reply.terminal_sequence {
        out.insert("terminalSequence".into(), Value::String(sequence));
    }
    Json(Value::Object(out)).into_response()
}

/// 플러그인이 보내는 글자 줄 모양. 여기 적은 필드만 읽고, 수가 아닌 값이 있으면 받지 않는다.
#[derive(Deserialize)]
struct Shapes {
    session_id: String,
    #[serde(flatten)]
    ledges: Ledges,
}

// [의도] Claude Code 플러그인(`plugin/`)이 알리는 글자 줄 모양을 받는다. `/hook`과 같은 토큰을 요구하고, 본문은 64KiB까지,
//        사각형은 256개까지만 받는다. 브로커가 모르는 세션이면 404로 답한다
// [이유] 플러그인은 2xx가 아니면 60초 쉬었다가 주소를 다시 읽고 보낸다. 모르는 세션(hook을 설치하지 않았거나 오버레이를
//        다시 띄운 뒤 아직 hook이 오지 않은 세션)을 200으로 받으면 플러그인이 보낸 줄로 알고, 세션이 등록된 뒤에도
//        줄 모양이 바뀔 때까지 다시 보내지 않는다. 쉬지 않는 세션의 줄은 받아 두므로 200이다(`Core::set_ledges`)
/// 테스트: tests/server_ledges_endpoint.rs
async fn ledges(State(app): State<Arc<App>>, headers: HeaderMap, body: Bytes) -> Response {
    if headers.get("x-nyang-token").and_then(|v| v.to_str().ok()) != Some(app.token.as_str()) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let Ok(Shapes { session_id, ledges }) = serde_json::from_slice::<Shapes>(&body) else {
        return StatusCode::BAD_REQUEST.into_response();
    };
    match app.update(|core, now| core.set_ledges(now, &session_id, ledges)) {
        true => StatusCode::OK.into_response(),
        false => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn ws(State(app): State<Arc<App>>, Query(query): Query<HashMap<String, String>>, upgrade: WebSocketUpgrade) -> Response {
    if query.get("token") != Some(&app.token) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    upgrade.on_upgrade(move |socket| serve_ws(app, socket))
}

async fn serve_ws(app: Arc<App>, socket: WebSocket) {
    let client = app.clients.fetch_add(1, Ordering::Relaxed);
    talk(&app, client, socket).await;
    // 어느 쪽이 먼저 끊었든 이 연결이 보낸 창의 spots를 지운다
    app.hang_up(client);
}

async fn talk(app: &App, client: u64, mut socket: WebSocket) {
    let (hello, mut rx) = app.subscribe();
    if socket.send(Message::Text(hello.into())).await.is_err() {
        return;
    }
    loop {
        tokio::select! {
            change = rx.recv() => match change {
                Ok(text) => {
                    if socket.send(Message::Text(text.into())).await.is_err() {
                        return;
                    }
                }
                // 밀린 구독자는 끊는다. 다시 붙으면 스냅숏부터 받는다.
                Err(_) => return,
            },
            incoming = socket.recv() => match incoming {
                Some(Ok(Message::Text(text))) => app.hear(client, text.as_str()),
                Some(Ok(_)) => {}
                _ => return,
            }
        }
    }
}

/// `claude --settings <파일>`로 넘길 hook 설정. SessionStart만 command hook이고 나머지는 http hook이다(03 문서 4.5).
pub fn hook_settings(exe: &str, port: u16, token: &str) -> Value {
    // (이벤트, matcher). MessageDisplay·PostToolUse·PreCompact·PostCompact를 넣지 않은 이유는 broker/README.md에 있다.
    const HTTP_EVENTS: &[(&str, Option<&str>)] = &[
        ("UserPromptSubmit", None),
        ("PreToolUse", None),
        ("PostToolUseFailure", None),
        ("PostToolBatch", None),
        ("PermissionRequest", None),
        ("Notification", Some("permission_prompt|elicitation_dialog")),
        ("Stop", None),
        ("StopFailure", None),
        ("Interrupt", None),
        ("SubagentStart", None),
        ("SubagentStop", None),
        ("SessionEnd", None),
    ];
    let mut hooks = serde_json::Map::new();
    // args를 주면 셸 없이 실행 파일을 바로 띄운다(hooks 문서의 exec form). PowerShell을 거치지 않는다.
    hooks.insert("SessionStart".into(), json!([{ "hooks": [{ "type": "command", "command": exe, "args": ["hook", port.to_string(), token] }] }]));
    for (event, matcher) in HTTP_EVENTS {
        let mut group = json!({ "hooks": [{
            "type": "http",
            "url": format!("http://127.0.0.1:{port}/hook"),
            "headers": { "X-Nyang-Token": token },
            // 03 문서 4.5의 "짧은 timeout". 단위가 초라서 가장 작은 정수 값을 쓴다.
            "timeout": 1,
        }] });
        if let Some(matcher) = matcher {
            group["matcher"] = json!(matcher);
        }
        hooks.insert((*event).into(), json!([group]));
    }
    json!({ "hooks": hooks })
}
