// 실험 12: hook 없이 파일만 보고 브로커가 받던 hook 사건을 다시 만드는 규칙(시제품).
// record.mjs가 남긴 줄(src가 status·line인 것) 가운데 그때까지 본 것만으로 사건을 낸다. 사건의 시각은 그 사건을 알 수 있게 된 때다.
// 앞을 내다보는 규칙(보류)은 보류한 만큼 시각을 늦춰 적는다. 이 파일이 "구현에 반영할 것"의 원본이다.
//
// 근거(파일 → 사건):
//   상태 파일 <설정>/sessions/<pid>.json
//     새 파일                         → SessionStart(startup)
//     같은 파일의 sessionId가 바뀜     → SessionEnd(옛 세션, clear) + SessionStart(새 세션, clear)
//     파일이 사라짐                    → SessionEnd
//     idle → busy                     → UserPromptSubmit  (/clear도 잠깐 busy를 쓰므로 50ms 보류)
//       busy가 50ms 안에 idle로 돌아감 → 대화 기록의 다음 줄로 정함: 사용자 글 줄이면 UserPromptSubmit, 명령 줄(/clear 등)이거나
//                                       300ms 안에 줄이 없으면 아무것도 내지 않음 (가짜 API의 짧은 턴과 로컬 명령을 가름)
//     busy → busy, statusUpdatedAt 바뀜 → UserPromptSubmit  (몇 ms만 머문 idle을 놓친 것)
//     → waiting (waitingFor 무엇이든)  → PermissionRequest (AskUserQuestion도 hook은 PermissionRequest로 옴)
//       보류 중인 busy가 있거나 idle → waiting(busy를 놓침)이면 그 앞에 UserPromptSubmit
//     busy|waiting → idle, 그 턴에 끝을 알리는 줄이 300ms 안에 없음 → Interrupt (생각 중 Esc: 대화 기록에 아무 줄도 남지 않음)
//   대화 기록 <설정>/projects/<폴더>/<세션>.jsonl, 서브에이전트는 <세션>/subagents/agent-<id>.jsonl
//     assistant 줄의 tool_use           → PreToolUse(도구, 주체)
//     tool_result의 is_error            → PostToolUseFailure (같은 묶음에 "[Request interrupted by user" 줄이 있으면 내지 않음)
//     한 메시지의 tool_use가 모두 결과를 받음 → PostToolBatch (같은 묶음에 중단 줄이 있으면 내지 않음)
//     주 기록의 assistant 줄 stop_reason end_turn → Stop (메시지마다 한 번)
//     주 기록의 isApiErrorMessage 줄     → StopFailure
//     주 기록의 "[Request interrupted by user" 줄 → Interrupt
//     서브에이전트 기록의 첫 줄          → SubagentStart, 그 기록의 end_turn → SubagentStop
export const PROMPT_HOLD_MS = 50;
export const INTERRUPT_HOLD_MS = 300;

// 파일 경로는 projects/ 아래 상대 경로다: <폴더>/<세션>.jsonl, 서브에이전트는 <폴더>/<세션>/subagents/agent-<id>.jsonl
const isMain = (row) => !row.file.includes('/subagents/');
const agentOf = (row) => (isMain(row) ? '' : row.agent ?? row.file);

export function derive(rows) {
  const out = [];
  let via = null; // 지금 다루는 줄을 어떻게 알았는지(watch: 운영체제 알림, poll: 1초 훑기, start: 처음 훑기)
  const emit = (t, event, extra = {}) => out.push({ t, event, via, ...extra });
  const status = new Map(); // pid → 마지막 상태 줄
  let sid = null; // 지금 세션(앞 8자)
  let pendingPrompt = null; // { t, pid }
  let pendingIdle = null; // { t, since }
  let pendingBlip = null; // { until } 50ms도 머물지 않은 busy. 대화 기록의 사용자 글 줄이 오면 프롬프트로 냄
  let turnStart = 0; // 마지막 프롬프트(또는 세션 시작)를 본 때
  let turnEnded = false; // 지금 턴에 Stop·StopFailure·Interrupt를 냈는지
  const pending = new Map(); // 주체 → Map(메시지 id → Set(tool_use id))
  const toolName = new Map(); // tool_use id → 도구 이름
  const stopped = new Set(); // end_turn을 낸 메시지 id
  const agents = new Set();
  const agentStopped = new Set();

  // 보류한 것을 시각이 지났으면 낸다
  function flush(now) {
    const was = via;
    via = 'hold';
    if (pendingPrompt && now >= pendingPrompt.t + PROMPT_HOLD_MS) {
      emit(pendingPrompt.t + PROMPT_HOLD_MS, 'UserPromptSubmit', { sid, rule: 'status idle→busy' });
      pendingPrompt = null;
    }
    if (pendingIdle && now >= pendingIdle.t + INTERRUPT_HOLD_MS) {
      if (!turnEnded) {
        emit(pendingIdle.t + INTERRUPT_HOLD_MS, 'Interrupt', { sid, rule: 'status idle, 턴 끝 줄 없음' });
        turnEnded = true;
      }
      pendingIdle = null;
    }
    if (pendingBlip && now >= pendingBlip.until) pendingBlip = null;
    via = was;
  }

  // 같은 때 같은 파일에서 읽은 줄 묶음(한 번에 붙은 줄들)
  const chunks = [];
  for (const row of rows) {
    if (row.src === 'line' && !row.bad && !row.truncated) {
      const last = chunks.at(-1);
      if (last && last.kind === 'line' && last.t === row.t && last.file === row.file) last.rows.push(row);
      else chunks.push({ kind: 'line', t: row.t, file: row.file, rows: [row] });
    } else if (row.src === 'status') chunks.push({ kind: 'status', t: row.t, row });
  }

  for (const chunk of chunks) {
    flush(chunk.t);
    via = chunk.kind === 'status' ? chunk.row.via : chunk.rows[0].via;
    if (chunk.kind === 'status') {
      const r = chunk.row;
      if (r.gone) {
        const pid = Number(r.file.replace(/\.json$/, ''));
        status.delete(pid);
        emit(r.t, 'SessionEnd', { sid, rule: 'status 파일 사라짐' });
        pendingPrompt = null;
        pendingIdle = null;
        pendingBlip = null;
        continue;
      }
      const before = status.get(r.pid);
      status.set(r.pid, r);
      if (!before) {
        sid = r.sid;
        turnStart = r.t;
        turnEnded = true;
        emit(r.t, 'SessionStart', { sid, source: 'startup', rule: 'status 새 파일' });
        continue;
      }
      if (before.sid !== r.sid) {
        // /clear: 옛 세션 끝, 새 세션 시작. 바로 앞의 busy는 프롬프트가 아니었다
        pendingPrompt = null;
        pendingIdle = null;
        pendingBlip = null;
        emit(r.t, 'SessionEnd', { sid: before.sid, reason: 'clear', rule: 'status sessionId 바뀜' });
        sid = r.sid;
        turnStart = r.t;
        turnEnded = true;
        emit(r.t, 'SessionStart', { sid, source: 'clear', rule: 'status sessionId 바뀜' });
        continue;
      }
      // busy → busy인데 statusUpdatedAt이 바뀌었으면 그 사이의 짧은 idle을 놓친 것이다(서브에이전트 결과로 저절로 도는 턴에서
      // idle이 몇 ms만 머물러, 운영체제 알림 하나에 두 번의 쓰기가 묶임). 프롬프트로 본다
      const missedIdle = r.status === 'busy' && before.status === 'busy' && r.statusAt !== before.statusAt;
      if (r.status === before.status && !missedIdle) continue;
      if (r.status === 'busy' && (before.status === 'idle' || before.status === undefined || missedIdle)) {
        pendingPrompt = { t: r.t, pid: r.pid };
        pendingIdle = null;
        turnStart = r.t;
        turnEnded = false;
      } else if (r.status === 'waiting') {
        // 권한 대기는 턴 안에서만 온다. 보류 중인 busy가 있거나 busy를 놓쳤으면(idle → waiting) 프롬프트를 먼저 낸다
        if (pendingPrompt || before.status === 'idle' || before.status === undefined) {
          emit(r.t, 'UserPromptSubmit', { sid, rule: pendingPrompt ? 'status busy → waiting' : 'status idle → waiting' });
          pendingPrompt = null;
          pendingBlip = null;
          turnStart = r.t;
          turnEnded = false;
        }
        // 상태 파일은 어느 주체(주 세션·서브에이전트)가 어느 도구로 기다리는지 적지 않는다. 대화 기록의 tool_use 줄은 상태 파일보다
        // 늦게 붙어 이때는 대개 아직 모른다. 그래서 주체와 도구는 모름(undefined)으로 낸다
        emit(r.t, 'PermissionRequest', { sid, agent: undefined, waitingFor: r.waitingFor, rule: `status waiting (${r.waitingFor})` });
      } else if (r.status === 'idle' && (before.status === 'busy' || before.status === 'waiting')) {
        if (pendingPrompt) {
          // busy가 50ms도 머물지 않았다. /clear 같은 로컬 명령이거나 아주 짧은 턴(가짜 API)이므로 대화 기록을 보고 정한다
          pendingBlip = { until: r.t + INTERRUPT_HOLD_MS };
          pendingPrompt = null;
          turnEnded = true;
        } else if (!turnEnded) pendingIdle = { t: r.t };
      }
      continue;
    }

    // 대화 기록 묶음
    const lines = chunk.rows;
    const interrupted = lines.some((l) => (l.blocks ?? []).some((b) => (b.t === 'text' || b.t === 'string') && String(b.k).startsWith('interrupt')));
    const main = isMain(chunk);
    const agent = agentOf(lines[0]);
    if (!main && !agents.has(agent)) {
      agents.add(agent);
      emit(chunk.t, 'SubagentStart', { agent, rule: '서브에이전트 기록의 첫 줄' });
    }
    // 보류 중인 busy(또는 50ms도 머물지 않은 busy)는 대화 기록의 사용자 글 줄이 오면 프롬프트로, 명령 줄이 오면 로컬 명령으로 정한다
    if (main && (pendingPrompt || pendingBlip)) {
      const tags = lines.filter((l) => l.type === 'user' && !l.meta)
        .flatMap((l) => (l.blocks ?? []).filter((b) => b.t === 'text' || b.t === 'string').map((b) => String(b.k)));
      if (tags.some((k) => k === 'command' || k === 'local-command')) {
        pendingPrompt = null;
        pendingBlip = null;
        turnEnded = true;
      } else if (tags.some((k) => k === 'text' || k.startsWith('prompt:'))) {
        emit(chunk.t, 'UserPromptSubmit', { sid, rule: '보류 중 사용자 글 줄' });
        if (pendingBlip) {
          turnStart = chunk.t;
          turnEnded = false;
        }
        pendingPrompt = null;
        pendingBlip = null;
      }
    }
    const batchesDone = new Set();
    for (const l of lines) {
      const blocks = l.blocks ?? [];
      if (l.type === 'assistant') {
        for (const b of blocks.filter((x) => x.t === 'tool_use')) {
          toolName.set(b.id, b.n);
          const byMsg = pending.get(agent) ?? new Map();
          pending.set(agent, byMsg);
          const set = byMsg.get(l.mid) ?? new Set();
          byMsg.set(l.mid, set);
          set.add(b.id);
          emit(chunk.t, 'PreToolUse', { tool: b.n, agent, tuid: b.id, rule: 'assistant tool_use 줄' });
        }
        if (l.apiErr && main) {
          if (!turnEnded) emit(chunk.t, 'StopFailure', { sid, rule: 'isApiErrorMessage 줄' });
          turnEnded = true;
        } else if (l.stop === 'end_turn' && !stopped.has(`${agent}:${l.mid}`)) {
          stopped.add(`${agent}:${l.mid}`);
          if (main) {
            emit(chunk.t, 'Stop', { sid, rule: 'end_turn 줄' });
            turnEnded = true;
          } else if (!agentStopped.has(agent)) {
            agentStopped.add(agent);
            emit(chunk.t, 'SubagentStop', { agent, rule: '서브에이전트 기록의 end_turn 줄' });
          }
        }
      } else if (l.type === 'user') {
        for (const b of blocks.filter((x) => x.t === 'tool_result')) {
          if (b.e && !interrupted) emit(chunk.t, 'PostToolUseFailure', { tool: toolName.get(b.u), agent, tuid: b.u, rule: 'tool_result is_error' });
          for (const [mid, set] of pending.get(agent) ?? []) {
            if (set.delete(b.u) && set.size === 0) batchesDone.add(mid);
          }
        }
        if (main && blocks.some((b) => (b.t === 'text' || b.t === 'string') && String(b.k).startsWith('interrupt'))) {
          if (!turnEnded) emit(chunk.t, 'Interrupt', { sid, rule: '중단 줄' });
          turnEnded = true;
          pendingIdle = null;
        }
      }
    }
    for (const mid of batchesDone) {
      pending.get(agent)?.delete(mid);
      if (!interrupted) emit(chunk.t, 'PostToolBatch', { agent, rule: '메시지의 tool_use가 모두 결과를 받음' });
    }
  }
  flush(Infinity);
  return out.sort((a, b) => a.t - b.t);
}
