// 실험 12의 분석: hook 회차마다 받은 hook 사건과 파일로 다시 만든 사건(derive.mjs)을 짝짓고, 대조 회차(hook 없음)의 사건 수를 견준다.
//
// 사용: node analyze.mjs <results 폴더>   (hooked-*.jsonl, control-*.jsonl, mock.jsonl을 읽음)
//   표를 표준 출력으로, 짝 하나하나를 <폴더>/results.json으로 쓴다.
//
// 지연 = 파일로 알게 된 시각 − hook이 기록기에 닿은 시각. 음수면 파일이 먼저였다.
// 짝짓기: 같은 사건 이름끼리, 시각 순으로, 둘 다 값이 있으면 도구 이름·주체·tool_use id가 같아야 하고, 3초 안이어야 한다.
// Notification(permission_prompt|elicitation_dialog)은 파일에 따로 대응하는 것이 없다. 그 앞 10초 안에 파일로 낸 PermissionRequest가
// 있으면 "이미 알고 있었음"으로 센다(브로커도 이미 권한 대기면 Notification을 무시한다).
import fs from 'node:fs';
import path from 'node:path';
import { derive, INTERRUPT_HOLD_MS, PROMPT_HOLD_MS } from './derive.mjs';

const dir = process.argv[2];
if (!dir) {
  console.error('사용: node analyze.mjs <results 폴더>');
  process.exit(2);
}
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const files = fs.readdirSync(dir).filter((f) => /^(hooked|control)-\d+\.jsonl$/.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
const mock = fs.existsSync(path.join(dir, 'mock.jsonl')) ? read('mock.jsonl') : [];

// 브로커가 쓰는 hook 사건(broker/src/server.rs의 HTTP_EVENTS + SessionStart)
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUseFailure', 'PostToolBatch', 'PermissionRequest', 'Notification',
  'Stop', 'StopFailure', 'Interrupt', 'SubagentStart', 'SubagentStop', 'SessionEnd'];
const WINDOW_MS = 3000;

const pct = (xs, p) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
};
const same = (a, b) => a === undefined || b === undefined || a === null || b === null || a === b;
// 파일 쪽 주체가 undefined면 모름(PermissionRequest)이라 무엇과도 맞는 것으로 본다
const sameAgent = (h, d) => {
  if (d === undefined) return true;
  const a = h ?? '';
  const b = d ?? '';
  return a === b || (a && b && (a.startsWith(b) || b.startsWith(a)));
};

// 각본 구간: 'prompt'·'command' 표시가 다음 표시까지
function scenarioAt(marks, t) {
  let name = 'start';
  for (const m of marks) if (m.t <= t && (m.key === 'prompt' || m.key === 'command')) name = m.scenario;
  return name;
}

const pairs = [];
const missing = [];
const extra = [];
const counts = {}; // 회차 → "각본 사건" → 수
const notifications = [];

for (const f of files) {
  const round = f.replace(/\.jsonl$/, '');
  const rows = read(f);
  const marks = rows.filter((r) => r.src === 'mark');
  const derived = derive(rows);
  counts[round] = { derived: {}, hooks: {} };
  for (const d of derived) {
    const k = `${scenarioAt(marks, d.t)} ${d.event}`;
    counts[round].derived[k] = (counts[round].derived[k] ?? 0) + 1;
  }
  if (!round.startsWith('hooked')) continue;
  const hooks = rows.filter((r) => r.src === 'hook' && EVENTS.includes(r.event)
    && (r.event !== 'Notification' || ['permission_prompt', 'elicitation_dialog'].includes(r.nt)));
  for (const h of hooks) {
    const k = `${scenarioAt(marks, h.t)} ${h.event}`;
    counts[round].hooks[k] = (counts[round].hooks[k] ?? 0) + 1;
  }
  const used = new Set();
  for (const h of hooks) {
    const scenario = scenarioAt(marks, h.t);
    if (h.event === 'Notification') {
      const before = derived.filter((d) => d.event === 'PermissionRequest' && d.t <= h.t && h.t - d.t <= 10000).at(-1);
      notifications.push({ round, scenario, nt: h.nt, knewMsBefore: before ? h.t - before.t : null });
      continue;
    }
    const i = derived.findIndex((d, j) => !used.has(j) && d.event === h.event && Math.abs(d.t - h.t) <= WINDOW_MS
      && same(h.tool, d.tool) && sameAgent(h.agent, d.agent) && same(h.tuid, d.tuid));
    if (i < 0) {
      missing.push({ round, scenario, event: h.event, tool: h.tool, agent: h.agent ? 'sub' : 'main' });
      continue;
    }
    used.add(i);
    const d = derived[i];
    pairs.push({ round, scenario, event: h.event, tool: h.tool, agent: h.agent ? 'sub' : 'main', delayMs: d.t - h.t, rule: d.rule, via: d.via });
  }
  derived.forEach((d, j) => {
    if (!used.has(j)) extra.push({ round, scenario: scenarioAt(marks, d.t), event: d.event, tool: d.tool, rule: d.rule });
  });
}

// ---------- 표 ----------
const hookedRounds = files.filter((f) => f.startsWith('hooked')).length;
const controlRounds = files.filter((f) => f.startsWith('control')).length;
console.log(`hook 회차 ${hookedRounds}개, 대조 회차(hook 없음) ${controlRounds}개. 보류: 프롬프트 ${PROMPT_HOLD_MS}ms, 생각 중 중단 ${INTERRUPT_HOLD_MS}ms`);
console.log('');
console.log('| 사건 | hook | 짝지음 | 빠짐 | 파일에만 | 지연 p50 | p95 | 최소 | 최대 | 파일의 근거 |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
const summary = {};
for (const e of EVENTS.filter((x) => x !== 'Notification')) {
  const ds = pairs.filter((p) => p.event === e).map((p) => p.delayMs);
  const miss = missing.filter((m) => m.event === e).length;
  const ex = extra.filter((x) => x.event === e).length;
  const rules = [...new Set(pairs.filter((p) => p.event === e).map((p) => p.rule))].join(' / ');
  summary[e] = { hooks: ds.length + miss, matched: ds.length, missing: miss, extra: ex, p50: pct(ds, 50), p95: pct(ds, 95), min: ds.length ? Math.min(...ds) : null, max: ds.length ? Math.max(...ds) : null };
  const s = summary[e];
  const fmt = (v) => (v === null ? '—' : `${v}`);
  console.log(`| ${e} | ${s.hooks} | ${s.matched} | ${s.missing} | ${s.extra} | ${fmt(s.p50)} | ${fmt(s.p95)} | ${fmt(s.min)} | ${fmt(s.max)} | ${rules || '—'} |`);
}
const all = pairs.map((p) => p.delayMs);
console.log('');
console.log(`모든 짝 ${all.length}개: 지연 p50 ${pct(all, 50)}ms, p95 ${pct(all, 95)}ms, 최대 ${Math.max(...all)}ms. 빠짐 ${missing.length}개, 파일에만 ${extra.length}개`);
const byVia = pairs.reduce((a, p) => ({ ...a, [p.via]: (a[p.via] ?? 0) + 1 }), {});
console.log(`짝지은 사건을 알게 된 길: ${Object.entries(byVia).map(([k, v]) => `${k} ${v}`).join(', ')} (poll은 운영체제 알림을 놓쳐 1초 훑기로 안 것)`);
if (notifications.length) {
  const knew = notifications.filter((n) => n.knewMsBefore !== null).map((n) => n.knewMsBefore);
  console.log(`Notification(${[...new Set(notifications.map((n) => n.nt))].join(', ')}) ${notifications.length}개: 그보다 먼저 파일로 PermissionRequest를 낸 것 ${knew.length}개(${pct(knew, 50)}–${Math.max(...knew)}ms 먼저)`);
} else console.log('Notification(permission_prompt|elicitation_dialog): 받은 것 없음');
if (missing.length) {
  console.log('');
  console.log('빠짐(hook은 왔는데 파일로 못 만든 것):');
  for (const m of missing) console.log(`  ${m.round} ${m.scenario} ${m.event} ${m.tool ?? ''} ${m.agent}`);
}
if (extra.length) {
  console.log('');
  console.log('파일에만(hook은 없는데 파일로 낸 것):');
  for (const x of extra) console.log(`  ${x.round} ${x.scenario} ${x.event} ${x.tool ?? ''} (${x.rule})`);
}

// ---------- 각본별 지연 ----------
console.log('');
console.log('각본별 지연(ms, 회차 전체의 최소–최대):');
const scen = [...new Set(pairs.map((p) => p.scenario))];
for (const s of scen) {
  const items = EVENTS.map((e) => {
    const ds = pairs.filter((p) => p.scenario === s && p.event === e).map((p) => p.delayMs);
    return ds.length ? `${e} ${Math.min(...ds)}–${Math.max(...ds)}` : null;
  }).filter(Boolean);
  console.log(`  ${s}: ${items.join(', ')}`);
}

// ---------- 대조 회차 ----------
if (controlRounds) {
  console.log('');
  console.log('대조 회차(hook 없음)의 사건 수를 hook 회차와 견줌:');
  const ref = counts[files.find((f) => f.startsWith('hooked'))?.replace(/\.jsonl$/, '')]?.derived ?? {};
  for (const f of files.filter((x) => x.startsWith('control'))) {
    const round = f.replace(/\.jsonl$/, '');
    const c = counts[round].derived;
    const keys = [...new Set([...Object.keys(ref), ...Object.keys(c)])].sort();
    const diff = keys.filter((k) => (ref[k] ?? 0) !== (c[k] ?? 0)).map((k) => `${k}: hook 회차 ${ref[k] ?? 0} / 대조 ${c[k] ?? 0}`);
    console.log(`  ${round}: ${diff.length ? `다름 ${diff.length}곳 — ${diff.join('; ')}` : '파일로 낸 사건이 각본·사건마다 hooked-1과 같음'}`);
  }
}

// ---------- 기준 시각 → 사건 (hook이 없으면 파일이 늦게 써지는지) ----------
// hook 회차에서는 Claude Code가 hook을 부르기 직전에 대화 기록을 내보내므로(예: Stop hook 바로 앞의 end_turn 줄), 위 표의 지연은
// hook이 없을 때보다 짧게 나올 수 있다. 그래서 두 회차에 다 있는 기준 시각(키를 보낸 때, 가짜 API가 답을 보낸 때)에서 사건까지를 잰다.
const REFS = [
  ['UserPromptSubmit', (m) => m.src === 'mark' && m.key === 'prompt'],
  ['PreToolUse', (m) => m.kind === 'main' && m.answer?.startsWith('tool:')],
  ['PermissionRequest', (m) => m.kind === 'main' && m.step === 0 && ['perm', 'deny', 'ask', 'innerperm'].includes(m.key)],
  ['Stop', (m) => m.kind === 'main' && m.answer === 'text' && !['inner', 'innerperm'].includes(m.key)],
  ['StopFailure', (m) => m.kind === 'main' && m.answer === 'error'],
  ['Interrupt', (m) => m.src === 'mark' && m.key === 'esc'],
  ['SessionEnd', (m) => m.src === 'mark' && m.scenario === 'exit'],
];
const refLat = {}; // 사건 → { hook: [], hookedFile: [], controlFile: [] }
for (const f of files) {
  const round = f.replace(/\.jsonl$/, '');
  const rows = read(f);
  const t0 = rows[0].t;
  const t1 = rows.at(-1).t;
  const derived = derive(rows);
  const hooks = rows.filter((r) => r.src === 'hook');
  const hooked = round.startsWith('hooked');
  const sources = [...rows.filter((r) => r.src === 'mark'), ...mock.filter((m) => m.t >= t0 && m.t <= t1)];
  for (const [event, isRef] of REFS) {
    const slot = (refLat[event] ??= { hook: [], hookedFile: [], controlFile: [] });
    const refs = sources.filter(isRef).sort((a, b) => a.t - b.t);
    // 기준마다 그 뒤 첫 사건 하나. 다음 기준이 오기 전까지만 본다(400 오류에 Claude Code가 곧바로 4번 보내는 요청,
    // 서브에이전트가 끝나 저절로 도는 다음 턴의 프롬프트를 앞 기준에 붙이지 않으려고)
    refs.forEach((ref, i) => {
      const until = Math.min(ref.t + WINDOW_MS, (refs[i + 1]?.t ?? Infinity) - 50);
      const first = (xs) => xs.find((x) => x.event === event && x.t >= ref.t - 50 && x.t < until);
      const d = first(derived);
      if (d) (hooked ? slot.hookedFile : slot.controlFile).push(d.t - ref.t);
      if (hooked) {
        const h = first(hooks);
        if (h) slot.hook.push(h.t - ref.t);
      }
    });
  }
}
console.log('');
console.log('기준 시각 → 사건(ms, p50 / p95 / 최대 (표본 수)). 기준: 프롬프트·Esc·/exit는 키를 보낸 때, 나머지는 가짜 API가 답을 보낸 때');
console.log('');
console.log('| 사건 | hook 회차의 hook | hook 회차의 파일 | 대조 회차의 파일 | hook 없을 때의 늦음 추정 (대조 파일 p50·p95 − hook p50) |');
console.log('| --- | --- | --- | --- | --- |');
const show = (xs) => (xs.length ? `${pct(xs, 50)} / ${pct(xs, 95)} / ${Math.max(...xs)} (${xs.length})` : '—');
const estimate = {};
for (const [event] of REFS) {
  const s = refLat[event];
  const est = s.hook.length && s.controlFile.length ? [pct(s.controlFile, 50) - pct(s.hook, 50), pct(s.controlFile, 95) - pct(s.hook, 50)] : null;
  estimate[event] = est;
  console.log(`| ${event} | ${show(s.hook)} | ${show(s.hookedFile)} | ${show(s.controlFile)} | ${est ? `${est[0]} · ${est[1]}` : '—'} |`);
}

fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ summary, notifications, missing, extra, refLat, estimate, pairs, counts }, null, 1) + '\n');
