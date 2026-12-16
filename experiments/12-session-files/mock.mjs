// 실험 12의 가짜 Anthropic Messages API. 정해 둔 각본대로 도구 호출과 답을 흘려보내 모델 없이 Claude Code를 움직인다.
//
// 사용: node mock.mjs <포트> <기록 파일(jsonl)> <작업 폴더>
//   Claude Code는 ANTHROPIC_BASE_URL=http://127.0.0.1:<포트>, 가짜 ANTHROPIC_API_KEY로 띄운다.
//
// 각본은 사용자 글에 든 `exp12:<이름>`으로 고른다. 그 글 뒤에 이미 온 assistant 메시지 수가 각본의 몇째 걸음인지다.
// 서브에이전트도 같은 규칙이다(Agent 도구에 준 prompt가 그 대화의 첫 사용자 글이 된다).
// 도구 목록에 Bash가 없는 요청(제목 짓기 같은 곁가지 요청)에는 짧은 글로만 답한다.
// 프롬프트·도구 결과 내용은 기록하지 않는다(각본 이름, 걸음, 답의 종류만).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const [port, logFile, work] = [Number(process.argv[2]), process.argv[3], process.argv[4]];
if (!port || !logFile || !work) {
  console.error('사용: node mock.mjs <포트> <기록 파일> <작업 폴더>');
  process.exit(2);
}
const log = (o) => fs.appendFileSync(logFile, JSON.stringify({ t: Date.now(), ...o }) + '\n');

const text = (s) => ({ type: 'text', text: s });
const use = (name, input) => ({ type: 'tool_use', name, input });
const file = (name) => path.join(work, name);

// 각본: 걸음마다 assistant 메시지 하나(블록 목록). 'slow'는 첫 걸음을 늦게 보내고, 'error'는 HTTP 400을 돌려준다.
const SCRIPTS = {
  text: [[text('done')]],
  bash: [[use('Bash', { command: 'echo nyang-exp12', description: 'Print a word' })], [text('done')]],
  // 읽기 둘을 한 메시지로(도구 묶음 하나에 PreToolUse 둘), 그 뒤 편집과 쓰기
  tools: [
    [use('Read', { file_path: file('a.txt') }), use('Read', { file_path: file('b.txt') })],
    [use('Edit', { file_path: file('a.txt'), old_string: 'line', new_string: 'line edited' })],
    [use('Write', { file_path: file('c.txt'), content: 'nyang exp12 written\n' })],
    [text('done')],
  ],
  fail: [[use('Bash', { command: 'ls nyang-exp12-missing', description: 'List a missing folder' })], [text('done')]],
  long: [[use('Bash', { command: 'sleep 8', description: 'Wait' })], [text('done')]],
  slow: ['slow', [text('done')]],
  perm: [[use('Bash', { command: 'touch perm-ok.txt', description: 'Create a file' })], [text('done')]],
  deny: [[use('Bash', { command: 'touch perm-no.txt', description: 'Create a file' })], [text('done')]],
  ask: [
    [use('AskUserQuestion', {
      questions: [{
        question: 'Which one?', header: 'Pick', multiSelect: false,
        options: [{ label: 'Alpha', description: 'first' }, { label: 'Beta', description: 'second' }],
      }],
    })],
    [text('done')],
  ],
  sub: [[use('Agent', { description: 'Run a sub task', prompt: 'exp12:inner run the sub task', subagent_type: 'general-purpose' })], [text('done')]],
  inner: [[use('Bash', { command: 'echo nyang-exp12-sub', description: 'Print a word' })], [text('sub finished')]],
  // 서브에이전트가 권한이 필요한 도구를 부른다
  subperm: [[use('Agent', { description: 'Run a sub task', prompt: 'exp12:innerperm run the sub task', subagent_type: 'general-purpose' })], [text('done')]],
  innerperm: [[use('Bash', { command: 'touch sub-perm.txt', description: 'Create a file' })], [text('sub finished')]],
  apierr: ['error'],
};

// 사용자 글(문자열이거나 text 블록)에서 각본 이름을 찾는다. tool_result 안은 보지 않는다.
function keyOf(message) {
  if (message.role !== 'user') return null;
  const texts = typeof message.content === 'string'
    ? [message.content]
    : (message.content ?? []).filter((b) => b.type === 'text').map((b) => b.text);
  for (const s of texts) {
    const m = /exp12:([a-z]+)/.exec(s);
    if (m) return m[1];
  }
  return null;
}

function pick(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const key = keyOf(messages[i]);
    if (key) return { key, step: messages.slice(i + 1).filter((m) => m.role === 'assistant').length };
  }
  return { key: null, step: 0 };
}

let n = 0;
function stream(res, model, blocks) {
  const id = `msg_exp12_${++n}`;
  const events = [['message_start', {
    type: 'message_start',
    message: { id, type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } },
  }]];
  blocks.forEach((b, index) => {
    if (b.type === 'text') {
      events.push(['content_block_start', { type: 'content_block_start', index, content_block: { type: 'text', text: '' } }]);
      events.push(['content_block_delta', { type: 'content_block_delta', index, delta: { type: 'text_delta', text: b.text } }]);
    } else {
      const toolId = `toolu_exp12_${n}_${index}`;
      events.push(['content_block_start', { type: 'content_block_start', index, content_block: { type: 'tool_use', id: toolId, name: b.name, input: {} } }]);
      events.push(['content_block_delta', { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } }]);
    }
    events.push(['content_block_stop', { type: 'content_block_stop', index }]);
  });
  const stop = blocks.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn';
  events.push(['message_delta', { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } }]);
  events.push(['message_stop', { type: 'message_stop' }]);
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  for (const [event, data] of events) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  res.end();
}

function reply(res, model, wantsStream, blocks) {
  if (wantsStream) return stream(res, model, blocks);
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({
    id: `msg_exp12_${++n}`, type: 'message', role: 'assistant', model, content: blocks,
    stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 },
  }));
}

http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.method !== 'POST' || !req.url.startsWith('/v1/messages') || req.url.includes('count_tokens')) {
      log({ kind: 'other', method: req.method, url: req.url.split('?')[0] });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ input_tokens: 10 }));
      return;
    }
    let j = {};
    try { j = JSON.parse(body); } catch { /* 빈 요청 */ }
    const main = (j.tools ?? []).some((t) => t.name === 'Bash');
    if (!main) {
      log({ kind: 'side' });
      return reply(res, j.model, j.stream, [text('Nyang experiment')]);
    }
    const { key, step } = pick(j.messages ?? []);
    const script = SCRIPTS[key];
    const blocks = script ? script[step] ?? [text('done')] : [text('done')];
    if (blocks === 'error') {
      log({ kind: 'main', key, step, answer: 'error' });
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'nyang exp12 forced error' } }));
      return;
    }
    if (blocks === 'slow') {
      log({ kind: 'main', key, step, answer: 'slow' });
      // 8초 뒤에 답한다. 그 사이 Esc로 끊기면 연결이 닫히고 답은 버려진다.
      const timer = setTimeout(() => !res.destroyed && stream(res, j.model, [text('done slowly')]), 8000);
      res.on('close', () => clearTimeout(timer));
      return;
    }
    log({ kind: 'main', key, step, answer: blocks.map((b) => (b.type === 'text' ? 'text' : `tool:${b.name}`)).join(',') });
    reply(res, j.model, j.stream, blocks);
  });
}).listen(port, '127.0.0.1', () => log({ kind: 'listening', port }));
