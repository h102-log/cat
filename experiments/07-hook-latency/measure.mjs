// 2단계 실험 항목 7: claude --debug-file 로그에서 hook 한 건이 걸린 시간을 뽑아 분포를 낸다.
// 사용: node measure.mjs [--json <표본을 저장할 파일>] <debug 로그 파일...>
//  · http hook: "HTTP hook POST to" 줄에서 "HTTP hook response status" 줄까지의 시간(로그 시각, 1ms 단위).
//    한 파일 안에서 먼저 보낸 것부터 짝짓고, 응답 뒤에 오는 "Hook <이름> (<이벤트>) ..." 줄로 이벤트 이름을 붙인다.
//  · command hook: Claude Code가 직접 적는 "finished with status N (NNms)".
//    그 세션에서 전체 화면 모드(fullscreen)가 자동으로 꺼졌는지도 함께 적는다. 꺼진 세션은 SessionStart hook이 길게 찍혔다(README "결과").
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const http = []; // { file, event, ms }
const command = []; // { file, event, program, ms, fullscreen }
const failures = [];

const args = process.argv.slice(2);
const jsonPath = args[0] === '--json' ? args.splice(0, 2)[1] : null;

for (const file of args) {
  const pending = []; // 응답을 기다리는 POST 시각
  let unnamed = []; // 응답은 왔고 이벤트 이름 줄을 기다리는 표본
  const text = readFileSync(file, 'utf8');
  // 폴더가 달라도 파일 이름이 같은 로그가 있어 바로 위 폴더 이름까지 적는다.
  const name = `${basename(dirname(file))}/${basename(file)}`;
  // 자동으로 꺼진 세션은 "fullscreen disabled: ... (strike|tripped|disabled)" 줄을 남긴다.
  const fullscreen = text.match(/fullscreen disabled: [^·]*\((\w+)\)/)?.[1] ?? 'on';
  for (const line of text.split('\n')) {
    const at = Date.parse(line.slice(0, 24));
    if (Number.isNaN(at)) continue;
    if (line.includes('Hooks: HTTP hook POST to')) {
      pending.push(at);
    } else if (line.includes('Hooks: HTTP hook response status')) {
      const sent = pending.shift();
      if (sent === undefined) continue;
      const sample = { file: name, event: '?', ms: at - sent };
      http.push(sample);
      unnamed.push(sample);
    } else if (/Hooks: HTTP hook (error|failed|timed out)/i.test(line)) {
      // 실패까지 걸린 시간도 남긴다(브로커가 꺼졌을 때 세션이 얼마나 붙잡히는지).
      const sent = pending.shift();
      failures.push({ file: name, ms: sent === undefined ? null : at - sent, line: line.slice(25, 200).trim() });
    } else {
      const named = line.match(/"Hook [^(]*\((\w+)\) /);
      if (named && unnamed.length) unnamed.shift().event = named[1];
      const done = line.match(/Hooks: (\w+)(?::\S+)? \[(.+)\] finished with status (-?\d+) \((\d+)ms\)/);
      if (done) {
        const program = basename(done[2].replace(/^"/, '').split(/"| -| hook /)[0]);
        command.push({ file: name, event: done[1], program, ms: Number(done[4]), fullscreen });
      }
    }
  }
}

// 최근접 순위법: 작은 것부터 늘어놓고 ceil(p·n)번째 값.
const percentile = (sorted, p) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
function row(label, values) {
  const sorted = [...values].sort((a, b) => a - b);
  return { 대상: label, 표본: sorted.length, p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95), 최대: sorted.at(-1) };
}
function grouped(samples, key) {
  const groups = new Map();
  for (const s of samples) groups.set(key(s), [...(groups.get(key(s)) ?? []), s.ms]);
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([label, values]) => row(label, values));
}

console.log('http hook (ms)');
console.table([row('전체', http.map((s) => s.ms)), ...grouped(http, (s) => s.event)]);
console.log('command hook (ms)');
console.table(grouped(command, (s) => `${s.event} · ${s.program} · fullscreen ${s.fullscreen === 'on' ? '켜짐' : '꺼짐'}`));
if (failures.length) {
  console.log('http hook 실패');
  for (const f of failures) console.log(`  ${f.file}: ${f.ms}ms ${f.line}`);
}
if (jsonPath) writeFileSync(jsonPath, JSON.stringify({ http, command, failures }, null, 1) + '\n');
