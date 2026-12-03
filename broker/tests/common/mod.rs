// 테스트 공용 도우미.
#![allow(dead_code)]
use cat_broker::state::{Core, HookEvent, Ms, Output, Phase, Registration, View};

pub const S: &str = "11111111-aaaa-bbbb-cccc-000000000001";

pub fn ev(session: &str, name: &str) -> HookEvent {
    HookEvent { session_id: session.into(), hook_event_name: name.into(), ..Default::default() }
}

pub fn agent_ev(session: &str, name: &str, agent: &str) -> HookEvent {
    HookEvent { agent_id: Some(agent.into()), ..ev(session, name) }
}

pub fn start(session: &str, source: &str, pid: Option<u32>) -> HookEvent {
    HookEvent {
        source: Some(source.into()),
        nyang: Some(Registration { pid, wt_session: Some(format!("wt-{session}")), hwnd: Some(100), status_file: None }),
        ..ev(session, "SessionStart")
    }
}

pub fn notification(session: &str, kind: &str) -> HookEvent {
    HookEvent { notification_type: Some(kind.into()), ..ev(session, "Notification") }
}

pub fn view(core: &mut Core, session: &str, now: Ms) -> Option<View> {
    core.snapshot(now).into_iter().find_map(|o| match o {
        Output::Session { view, .. } if view.session_id == session => Some(view),
        _ => None,
    })
}

pub fn phase(core: &mut Core, session: &str, now: Ms) -> Option<Phase> {
    view(core, session, now).map(|v| v.phase)
}

/// (본인 소음, 이웃에게서 받은 소음)
pub fn levels(core: &mut Core, session: &str, now: Ms) -> (u32, u32) {
    core.snapshot(now)
        .into_iter()
        .find_map(|o| match o {
            Output::Session { view, noise, heard } if view.session_id == session => Some((noise, heard)),
            _ => None,
        })
        .expect("session exists")
}

/// 이벤트를 차례로 넣는다. 각 이벤트는 직전 이벤트 100ms 뒤에 온 것으로 한다. 마지막 시각을 돌려준다.
pub fn feed(core: &mut Core, start_at: Ms, events: &[HookEvent]) -> Ms {
    let mut now = start_at;
    for e in events {
        now += 100;
        core.on_event(now, e);
    }
    now
}
