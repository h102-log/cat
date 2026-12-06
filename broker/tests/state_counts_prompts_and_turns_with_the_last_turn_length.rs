// 스펙: specs/2026-12-06-work-rhythm.md
// A2 브로커: `session` 메시지에 `prompts`(`UserPromptSubmit`마다 1), `turns`(`Stop`마다 1, `Interrupt`는 세지 않음), `turn_ms`를 싣는다.
//    녹화한 세션 재생 테스트가 그대로 통과한다
// D1 브로커는 세션의 `UserPromptSubmit` 횟수 `prompts`(늘기만 함)를 `session` 메시지에 싣는다. 서브에이전트가 일하는 중이라
//    phase가 그대로여도 보이게 `failures` 선례를 따른다
// D3 브로커는 `Stop` 횟수 `turns`(늘기만 함)와 마지막 턴의 길이 `turn_ms`(그 턴의 첫 `UserPromptSubmit`부터 `Stop`까지,
//    턴이 없었으면 뺌)를 싣는다. Esc 중단(`Interrupt`)은 턴으로 세지 않는다
mod common;
use std::collections::BTreeMap;

use cat_broker::state::{Core, HookEvent, Ms, Output, Phase};
use common::*;
use serde_json::Value;

/// ws로 나가는 JSON. 엔진이 읽는 키가 이것이다.
fn json(output: &Output) -> Value {
    serde_json::to_value(output).unwrap()
}

/// 세션 메시지에서 읽은 (prompts, turns, turn_ms). turn_ms 키가 없으면 None이다.
fn counts(message: &Value) -> (u64, u64, Option<u64>) {
    let turn_ms = message.get("turn_ms").map(|ms| ms.as_u64().expect("turn_ms is a number"));
    (message["prompts"].as_u64().expect("prompts"), message["turns"].as_u64().expect("turns"), turn_ms)
}

fn shown(core: &mut Core, now: Ms) -> (u64, u64, Option<u64>) {
    let message = core.snapshot(now).iter().map(json).find(|m| m["session_id"] == S).expect("session");
    counts(&message)
}

/// 이벤트 하나를 그 시각에 넣고 나간 세션 메시지들의 (prompts, turns, turn_ms)를 낸다.
fn send(core: &mut Core, now: Ms, event: HookEvent) -> Vec<(u64, u64, Option<u64>)> {
    core.on_event(now, &event).1.iter().map(json).filter(|m| m["type"] == "session").map(|m| counts(&m)).collect()
}

fn started() -> Core {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    core
}

#[test]
fn a_new_session_has_no_prompts_no_turns_and_no_turn_length() {
    let mut core = started();
    let message = core.snapshot(0).iter().map(json).find(|m| m["session_id"] == S).unwrap();
    assert_eq!(message["prompts"], 0);
    assert_eq!(message["turns"], 0);
    assert!(message.get("turn_ms").is_none(), "{message}");
}

#[test]
fn each_prompt_sends_one_session_message_even_when_the_phase_stays() {
    let mut core = started();
    assert_eq!(send(&mut core, 1_000, ev(S, "UserPromptSubmit")), [(1, 0, None)]);
    send(&mut core, 2_000, agent_ev(S, "PreToolUse", "agent-1"));
    // 서브에이전트가 도구를 쓰는 중에 보낸 프롬프트: phase는 working 그대로지만 메시지가 하나 나간다
    assert_eq!(send(&mut core, 3_000, ev(S, "UserPromptSubmit")), [(2, 0, None)]);
    assert_eq!(phase(&mut core, S, 3_000), Some(Phase::Working));
}

#[test]
fn stop_counts_the_turn_measured_from_its_first_prompt() {
    let mut core = started();
    send(&mut core, 1_000, ev(S, "UserPromptSubmit"));
    send(&mut core, 2_000, ev(S, "PreToolUse"));
    send(&mut core, 3_000, ev(S, "UserPromptSubmit"));
    assert_eq!(send(&mut core, 61_000, ev(S, "Stop")), [(2, 1, Some(60_000))]);
    assert_eq!(phase(&mut core, S, 61_000), Some(Phase::Idle));
    // 다음 턴은 그 턴의 첫 프롬프트부터 잰다
    send(&mut core, 70_000, ev(S, "UserPromptSubmit"));
    assert_eq!(shown(&mut core, 70_000), (3, 1, Some(60_000)), "턴이 끝나기 전에는 마지막으로 끝난 턴의 길이 그대로다");
    assert_eq!(send(&mut core, 75_000, ev(S, "Stop")), [(3, 2, Some(5_000))]);
}

#[test]
fn a_stop_while_a_subagent_works_still_sends_the_counted_turn() {
    let mut core = started();
    send(&mut core, 1_000, ev(S, "UserPromptSubmit"));
    send(&mut core, 1_500, agent_ev(S, "SubagentStart", "agent-1"));
    // 서브에이전트가 남아 phase는 thinking 그대로지만 턴 끝이 보인다
    assert_eq!(send(&mut core, 5_000, ev(S, "Stop")), [(1, 1, Some(4_000))]);
    assert_eq!(phase(&mut core, S, 5_000), Some(Phase::Thinking));
}

#[test]
fn interrupt_is_not_a_turn_and_drops_the_open_one() {
    let mut core = started();
    send(&mut core, 1_000, ev(S, "UserPromptSubmit"));
    send(&mut core, 3_000, ev(S, "Stop"));
    send(&mut core, 10_000, ev(S, "UserPromptSubmit"));
    send(&mut core, 20_000, ev(S, "Interrupt"));
    assert_eq!(shown(&mut core, 20_000), (2, 1, Some(2_000)));
    // 중단한 턴의 프롬프트(10초)가 아니라 새 프롬프트(30초)부터 잰다
    send(&mut core, 30_000, ev(S, "UserPromptSubmit"));
    assert_eq!(send(&mut core, 31_000, ev(S, "Stop")), [(3, 2, Some(1_000))]);
}

#[test]
fn a_stop_without_an_open_turn_counts_nothing() {
    let mut core = started();
    send(&mut core, 1_000, ev(S, "UserPromptSubmit"));
    send(&mut core, 2_000, ev(S, "Stop"));
    assert_eq!(send(&mut core, 3_000, ev(S, "Stop")), []);
    assert_eq!(shown(&mut core, 3_000), (1, 1, Some(1_000)));
}

#[test]
fn stop_failure_is_not_a_turn_and_the_next_prompt_starts_a_new_one() {
    let mut core = started();
    send(&mut core, 1_000, ev(S, "UserPromptSubmit"));
    send(&mut core, 5_000, ev(S, "StopFailure"));
    assert_eq!(shown(&mut core, 5_000), (1, 0, None));
    send(&mut core, 100_000, ev(S, "UserPromptSubmit"));
    assert_eq!(send(&mut core, 101_000, ev(S, "Stop")), [(2, 1, Some(1_000))]);
}

// Stop을 놓쳐 상태 파일의 idle로 쉬게 된 세션: 다음 프롬프트가 새 턴을 연다. 놓친 턴의 프롬프트부터 재면
// 그 사이 쉰 시간까지 턴 길이에 들어간다.
#[test]
fn a_turn_left_open_by_a_missed_stop_restarts_at_the_next_prompt() {
    let mut core = started();
    send(&mut core, 1_000, ev(S, "UserPromptSubmit"));
    core.on_status(10_000, S, "idle", 9_000);
    assert_eq!(phase(&mut core, S, 10_000), Some(Phase::Idle));
    send(&mut core, 600_000, ev(S, "UserPromptSubmit"));
    assert_eq!(send(&mut core, 601_000, ev(S, "Stop")), [(2, 1, Some(1_000))]);
}

#[test]
fn the_counts_never_change_with_time_alone() {
    let mut core = started();
    send(&mut core, 1_000, ev(S, "UserPromptSubmit"));
    send(&mut core, 2_000, ev(S, "Stop"));
    assert_eq!(core.advance(200_000), []);
}

/// 녹화를 수신 시각 그대로 재생하고 세션(앞 8자)별 마지막 세션 메시지의 (prompts, turns, turn_ms)를 낸다.
fn replayed(fixture: &str) -> BTreeMap<String, (u64, u64, Option<u64>)> {
    let mut core = Core::default();
    let mut last = BTreeMap::new();
    for line in fixture.lines().filter(|l| !l.trim().is_empty()) {
        let value: Value = serde_json::from_str(line).expect("fixture line");
        let now = value["t"].as_u64().expect("t");
        let event: HookEvent = serde_json::from_value(value).expect("hook event");
        let mut outputs = core.advance(now);
        outputs.extend(core.on_event(now, &event).1);
        for message in outputs.iter().map(json).filter(|m| m["type"] == "session") {
            last.insert(message["session_id"].as_str().unwrap()[..8].to_string(), counts(&message));
        }
    }
    last
}

// 녹화(tests/fixtures, Claude Code 2.1.335·2.1.336)의 수신 시각으로 센 값.
#[test]
fn recorded_sessions_count_prompts_and_turns() {
    // 프롬프트 → Stop(1796261653569 − 1796261644585), 프롬프트 → Esc 중단
    assert_eq!(replayed(include_str!("fixtures/esc-interrupt.jsonl"))["69d2d3c7"], (2, 1, Some(8_984)));
    // 거부 둘(Interrupt)은 턴이 아니고, 셋째 프롬프트부터 Stop까지(1796346053059 − 1796346025674)
    assert_eq!(replayed(include_str!("fixtures/permission-deny.jsonl"))["0571371d"], (3, 1, Some(27_385)));
    // 백그라운드 서브에이전트: 주 세션의 Stop이 첫 턴(1796262143930 − 1796262140486)을 끝내고, 서브에이전트의 결과를 받는
    // 프롬프트가 둘째 턴(1796262160300 − 1796262158729)을 연다
    assert_eq!(replayed(include_str!("fixtures/background-subagent.jsonl"))["fec346f4"], (2, 2, Some(1_571)));
}
