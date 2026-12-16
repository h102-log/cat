// 실험 12의 기록기: 같은 세션에서 (1) Claude Code가 보내는 http hook과 (2) Claude Code가 쓰는 파일의 변화를
// 한 시계(Date.now)로 한 파일에 적는다. 둘을 견줘 hook 없이 파일만으로 같은 사건을 얼마나 빨리 알 수 있는지 본다.
//
// 사용: node record.mjs <포트> <Claude 설정 폴더> <기록 파일(jsonl)>
//   POST /hook  : http hook을 받는다(곧바로 200 `{}`로 답해 Claude Code를 붙잡지 않음)
//   POST /mark  : 각본을 모는 drive.mjs가 키를 보낸 때를 적는다
//   <설정 폴더>/sessions/*.json   : 세션 상태 파일. 바뀐 필드만 적는다
//   <설정 폴더>/projects/**.jsonl : 대화 기록. 새로 붙은 줄을 요약해서 적는다(글 내용은 적지 않음)
//
// 파일 변화는 운영체제의 알림(fs.watch: Linux는 inotify, Windows는 ReadDirectoryChangesW)으로 곧바로 읽고,
// 알림을 놓쳐도 알 수 있게 1초마다 한 번 더 훑는다. 줄마다 어느 쪽으로 알았는지(`via`)를 남긴다.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const [port, config, logFile] = [Number(process.argv[2]), process.argv[3], process.argv[4]];
if (!port || !config || !logFile) {
  console.error('사용: node record.mjs <포트> <Claude 설정 폴더> <기록 파일>');
  process.exit(2);
}
const log = (o) => fs.appendFileSync(logFile, JSON.stringify({ t: Date.now(), ...o }) + '\n');
const short = (s) => (typeof s === 'string' ? s.slice(0, 8) : undefined);
const POLL_MS = 1000;

// ---------- hook ----------
function hookSummary(j) {
  return {
    event: j.hook_event_name,
    sid: short(j.session_id),
    agent: j.agent_id,
    agentType: j.agent_type,
    tool: j.tool_name,
    tuid: typeof j.tool_use_id === 'string' ? j.tool_use_id.slice(-8) : undefined,
    nt: j.notification_type,
    intr: j.is_interrupt,
    source: j.source,
    reason: j.reason,
    error: typeof j.error === 'object' ? j.error?.type : j.error,
    keys: Object.keys(j).sort().join(','),
  };
}

http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const t = Date.now();
    let j = {};
    try { j = JSON.parse(body); } catch { /* 빈 몸 */ }
    if (req.url.startsWith('/hook')) fs.appendFileSync(logFile, JSON.stringify({ t, src: 'hook', ...hookSummary(j) }) + '\n');
    else if (req.url.startsWith('/mark')) fs.appendFileSync(logFile, JSON.stringify({ t, src: 'mark', ...j }) + '\n');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{}');
  });
}).listen(port, '127.0.0.1', () => log({ src: 'listening', port }));

// ---------- 상태 파일 ----------
const sessionsDir = path.join(config, 'sessions');
const projectsDir = path.join(config, 'projects');
fs.mkdirSync(sessionsDir, { recursive: true });
fs.mkdirSync(projectsDir, { recursive: true });

const STATUS_FIELDS = ['sessionId', 'status', 'waitingFor', 'statusUpdatedAt', 'kind', 'nameSource'];
const statuses = new Map(); // 파일 이름 → 마지막으로 적은 값

function scanStatuses(via) {
  let names;
  try { names = fs.readdirSync(sessionsDir).filter((f) => f.endsWith('.json')); } catch { return; }
  const seen = new Set(names);
  for (const name of names) {
    let j;
    try { j = JSON.parse(fs.readFileSync(path.join(sessionsDir, name), 'utf8')); } catch { continue; } // 쓰는 중이면 다음에
    const now = Object.fromEntries(STATUS_FIELDS.map((k) => [k, j[k]]));
    const before = statuses.get(name);
    if (before && STATUS_FIELDS.every((k) => before[k] === now[k])) continue;
    statuses.set(name, now);
    log({
      src: 'status', via, pid: j.pid, sid: short(j.sessionId), status: j.status, waitingFor: j.waitingFor,
      statusAt: j.statusUpdatedAt, updatedAt: j.updatedAt, kind: j.kind, nameSource: j.nameSource,
      changed: before ? STATUS_FIELDS.filter((k) => before[k] !== now[k]).join(',') : 'new',
    });
  }
  for (const name of [...statuses.keys()]) {
    if (!seen.has(name)) {
      statuses.delete(name);
      log({ src: 'status', via, file: name, gone: true });
    }
  }
}

// ---------- 대화 기록 ----------
const tails = new Map(); // 상대 경로 → { offset, rest }

function classify(s) {
  if (typeof s !== 'string') return 'other';
  if (s.startsWith('[Request interrupted by user')) return s.includes('for tool use') ? 'interrupt-tool' : 'interrupt';
  if (s.includes('<command-name>')) return 'command';
  if (s.includes('<local-command')) return 'local-command';
  if (s.includes('<system-reminder>')) return 'reminder';
  const m = /exp12:([a-z]+)/.exec(s);
  if (m) return `prompt:${m[1]}`;
  return 'text';
}

function lineSummary(j) {
  const m = j.message ?? {};
  const c = m.content;
  let blocks;
  if (typeof c === 'string') blocks = [{ t: 'string', k: classify(c) }];
  else if (Array.isArray(c)) {
    blocks = c.map((b) => {
      if (b.type === 'tool_use') return { t: 'tool_use', n: b.name, id: b.id?.slice(-8) };
      if (b.type === 'tool_result') return { t: 'tool_result', u: b.tool_use_id?.slice(-8), e: b.is_error || undefined };
      if (b.type === 'text') return { t: 'text', k: classify(b.text) };
      return { t: b.type };
    });
  }
  const r = j.toolUseResult;
  return {
    type: j.type, subtype: j.subtype, sc: j.isSidechain || undefined, agent: j.agentId, meta: j.isMeta || undefined,
    role: m.role, mid: typeof m.id === 'string' ? m.id.slice(-8) : undefined, stop: m.stop_reason, blocks, apiErr: j.isApiErrorMessage || undefined, dur: j.durationMs,
    interrupted: r && typeof r === 'object' ? r.interrupted : undefined,
    att: j.attachment?.type, hookEvent: j.attachment?.hookEvent,
    ts: j.timestamp ? Date.parse(j.timestamp) : undefined,
  };
}

function pull(rel, via) {
  const full = path.join(projectsDir, rel);
  let size;
  try { size = fs.statSync(full).size; } catch { return; }
  const st = tails.get(rel) ?? { offset: 0, rest: '' };
  tails.set(rel, st);
  if (size < st.offset) { st.offset = 0; st.rest = ''; log({ src: 'line', file: rel, via, truncated: true }); }
  if (size === st.offset) return;
  const fd = fs.openSync(full, 'r');
  const buf = Buffer.alloc(size - st.offset);
  fs.readSync(fd, buf, 0, buf.length, st.offset);
  fs.closeSync(fd);
  st.offset = size;
  const lines = (st.rest + buf.toString('utf8')).split('\n');
  st.rest = lines.pop();
  for (const l of lines) {
    if (!l.trim()) continue;
    let j;
    try { j = JSON.parse(l); } catch { log({ src: 'line', file: rel, via, bad: true }); continue; }
    log({ src: 'line', file: rel, via, ...lineSummary(j) });
  }
}

function scanTranscripts(via) {
  let rels;
  try { rels = fs.readdirSync(projectsDir, { recursive: true }).filter((f) => f.endsWith('.jsonl')); } catch { return; }
  for (const rel of rels) pull(rel, via);
}

// ---------- 알림 + 주기 훑기 ----------
fs.watch(sessionsDir, () => scanStatuses('watch'));
fs.watch(projectsDir, { recursive: true }, (_, name) => {
  if (name && String(name).endsWith('.jsonl')) pull(String(name), 'watch');
  else scanTranscripts('watch');
});
setInterval(() => { scanStatuses('poll'); scanTranscripts('poll'); }, POLL_MS);
scanStatuses('start');
scanTranscripts('start');
