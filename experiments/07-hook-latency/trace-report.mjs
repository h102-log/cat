// 2단계 실험 항목 7 (후속): SessionStart command hook에 걸린 시간을 구간별로 나눈다.
// 사용: node trace-report.mjs <측정 폴더> [--json <저장할 파일>]
//  측정 폴더에는 broker.jsonl(브로커 로그), debug-*.txt(claude --debug-file 로그), trace/hook-<pid>.json이 있어야 한다.
//  trace/*.json은 hook-trace.patch를 적용해 빌드한 hook이 남긴다(프로세스 생성 시각과 단계별 시각, Unix µs).
//  Claude Code가 적은 "finished with status N (NNms)"의 끝 시각에서 NN을 빼 hook을 띄우기 시작한 시각으로 본다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const run = process.argv[2];
const jsonPath = process.argv[3] === '--json' ? process.argv[4] : null;
const broker = readFileSync(join(run, 'broker.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const received = new Map(broker.filter((r) => r.event === 'SessionStart').map((r) => [r.session, r.t]));

// 표식(nyang:<session_id 앞 8자>)으로 debug 로그와 hook 기록을 짝짓는다.
const logs = new Map();
for (const f of readdirSync(run).filter((f) => f.startsWith('debug-'))) {
  const text = readFileSync(join(run, f), 'utf8');
  const done = text.match(/^(\S+) \[DEBUG\] Hooks: SessionStart:\w+ \[.*\] finished with status -?\d+ \((\d+)ms\)/m);
  const tag = text.match(/nyang:([0-9a-f]{8})/);
  if (done && tag) logs.set(tag[1], { finished: Date.parse(done[1]), reported: Number(done[2]), file: f });
}

const rows = [];
for (const f of readdirSync(join(run, 'trace'))) {
  const t = JSON.parse(readFileSync(join(run, 'trace', f), 'utf8'));
  const log = logs.get(t.session.slice(0, 8));
  if (!log) continue;
  const at = Object.fromEntries(t.marks);
  const ms = (us) => us / 1000;
  const spawned = log.finished - log.reported;
  rows.push({
    로그: log.file,
    'Claude Code가 적은 시간': log.reported,
    '띄우기 시작 → 프로세스 생성': Math.round(ms(t.created_us) - spawned),
    '프로세스 생성 → main': Math.round(ms(at.main - t.created_us)),
    'stdin 읽기': Math.round(ms(at.stdin - at.main)),
    '프로세스 목록': Math.round(ms(at.snapshot - at.stdin)),
    '콘솔 붙기': Math.round(ms(at.attach - at.snapshot)),
    'POST 왕복': Math.round(ms(at.post - at.attach)),
    '출력': Math.round(ms(t.end_us - at.post)),
    'hook 끝 → 완료 기록': Math.round(log.finished - ms(t.end_us)),
    'main → 브로커 수신': Math.round(received.get(t.session) - ms(at.main)),
  });
}
rows.sort((a, b) => parseInt(a.로그.slice(6)) - parseInt(b.로그.slice(6)));
console.table(rows);
if (jsonPath) writeFileSync(jsonPath, JSON.stringify(rows, null, 1) + '\n');
