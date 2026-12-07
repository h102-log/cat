// 스펙: specs/2026-12-07-text-cat-tower.md
// A2 브로커: 글자 줄은 세션이 쉬는 동안(`idle`)에만 내보낸다. 쉬다가 쉬지 않게 되면 쥔 것을 지우고 null을 내보내며,
//    쉬지 않는 동안 받은 것은 쥐고 있다가 쉬게 되면 내보낸다
// D3 일하는 동안에는 화면이 바뀌는데 플러그인은 그동안 보내지 않는다. 턴 앞의 줄을 남기면 턴이 끝난 직후 낡은 발판에
//    오른다. 플러그인이 턴 끝에 보내는 요청과 `Stop`·`Interrupt` hook은 어느 쪽이 먼저 닿을지 정해져 있지 않다
mod common;
use cat_broker::state::{Core, Ledges, Output, Phase};
use common::*;

fn lines(lines: &[[u16; 4]]) -> Ledges {
    Ledges { columns: 120, rows: 30, lines: lines.to_vec() }
}

fn said(ledges: Option<Ledges>) -> Output {
    Output::Ledges { session_id: S.into(), ledges }
}

/// 출력에서 세션 메시지의 phase와 글자 줄 메시지만 차례대로 뽑는다.
#[derive(Debug, PartialEq)]
enum Seen {
    Phase(Phase),
    Lines(Option<Ledges>),
}

fn seen(out: &[Output]) -> Vec<Seen> {
    out.iter()
        .filter_map(|o| match o {
            Output::Session { view, .. } => Some(Seen::Phase(view.phase)),
            Output::Ledges { ledges, .. } => Some(Seen::Lines(ledges.clone())),
            _ => None,
        })
        .collect()
}

/// 쉬고 있고 글자 줄을 하나 알린 세션.
fn perched() -> (Core, u64) {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1))]);
    core.set_ledges(t + 100, S, lines(&[[80, 20, 12, 1]]));
    (core, t + 100)
}

#[test]
fn starting_a_turn_clears_the_lines_right_after_the_session_message() {
    let (mut core, t) = perched();
    let (_, out) = core.on_event(t + 100, &ev(S, "UserPromptSubmit"));
    assert_eq!(seen(&out), [Seen::Phase(Phase::Thinking), Seen::Lines(None)]);
    assert!(core.ledges().is_empty());
}

#[test]
fn the_lines_from_before_the_turn_do_not_come_back_when_it_ends() {
    let (mut core, t) = perched();
    let t = feed(&mut core, t, &[ev(S, "UserPromptSubmit"), ev(S, "PreToolUse"), ev(S, "PostToolBatch")]);
    let (_, out) = core.on_event(t + 100, &ev(S, "Stop"));
    assert_eq!(seen(&out), [Seen::Phase(Phase::Idle)]);
    assert!(core.ledges().is_empty());
}

// 플러그인이 턴 끝에 보낸 요청이 `Stop`보다 먼저 닿았다.
#[test]
fn lines_that_arrive_before_the_stop_hook_wait_and_go_out_when_the_session_rests() {
    let (mut core, t) = perched();
    let t = feed(&mut core, t, &[ev(S, "UserPromptSubmit")]);
    let fresh = lines(&[[80, 12, 20, 1], [80, 13, 8, 1]]);
    assert_eq!(core.set_ledges(t + 100, S, fresh.clone()), (true, Vec::new()));
    assert!(core.ledges().is_empty(), "쉬기 전에는 내보내지 않는다");
    let (_, out) = core.on_event(t + 200, &ev(S, "Stop"));
    assert_eq!(seen(&out), [Seen::Phase(Phase::Idle), Seen::Lines(Some(fresh.clone()))]);
    assert_eq!(core.ledges(), [said(Some(fresh))]);
}

#[test]
fn an_interrupted_turn_keeps_lines_the_same_way() {
    let (mut core, t) = perched();
    let t = feed(&mut core, t, &[ev(S, "UserPromptSubmit"), ev(S, "PreToolUse")]);
    let fresh = lines(&[[80, 12, 20, 1]]);
    core.set_ledges(t + 100, S, fresh.clone());
    let (_, out) = core.on_event(t + 200, &ev(S, "Interrupt"));
    assert_eq!(seen(&out), [Seen::Phase(Phase::Idle), Seen::Lines(Some(fresh))]);
}

// 쉬지 않는 동안 여러 번 받으면 마지막 것이 나간다.
#[test]
fn the_last_lines_received_while_busy_are_the_ones_that_go_out() {
    let (mut core, t) = perched();
    let t = feed(&mut core, t, &[ev(S, "UserPromptSubmit")]);
    core.set_ledges(t + 100, S, lines(&[[80, 12, 20, 1]]));
    let last = lines(&[[80, 14, 6, 1]]);
    core.set_ledges(t + 700, S, last.clone());
    let (_, out) = core.on_event(t + 800, &ev(S, "Stop"));
    assert_eq!(seen(&out), [Seen::Phase(Phase::Idle), Seen::Lines(Some(last))]);
}

// 주 에이전트의 턴은 끝났는데 서브에이전트가 아직 돈다: 세션은 쉬지 않으므로 받은 줄을 쥐고만 있다.
#[test]
fn lines_sent_while_a_subagent_still_runs_go_out_when_it_stops() {
    let (mut core, t) = perched();
    let t = feed(&mut core, t, &[ev(S, "UserPromptSubmit"), agent_ev(S, "SubagentStart", "a1"), ev(S, "Stop"), agent_ev(S, "PreToolUse", "a1")]);
    assert_ne!(phase(&mut core, S, t), Some(Phase::Idle));
    let fresh = lines(&[[80, 12, 20, 1]]);
    assert_eq!(core.set_ledges(t + 100, S, fresh.clone()), (true, Vec::new()));
    let (_, out) = core.on_event(t + 200, &agent_ev(S, "SubagentStop", "a1"));
    assert_eq!(seen(&out), [Seen::Phase(Phase::Idle), Seen::Lines(Some(fresh))]);
}

// 권한 대기도 쉬는 것이 아니다.
#[test]
fn waiting_for_permission_is_not_resting() {
    let (mut core, t) = perched();
    let (_, out) = core.on_event(t + 100, &ev(S, "PermissionRequest"));
    assert_eq!(seen(&out), [Seen::Phase(Phase::PermissionWait), Seen::Lines(None)]);
}

// 쉬는 동안 받은 줄은 다음 턴이 시작될 때까지 그대로다: 시간만 흘러서는 지워지지 않는다.
#[test]
fn resting_lines_stay_while_only_time_passes() {
    let (mut core, t) = perched();
    assert!(core.advance(t + 600_000).iter().all(|o| !matches!(o, Output::Ledges { .. })));
    assert_eq!(core.ledges(), [said(Some(lines(&[[80, 20, 12, 1]])))]);
}
