// 1단계 실험 항목 4: SessionStart hook. 세션 표식(nyang:<session_id 앞 8자>)을 OSC 2 제목으로 내보내고 호출 시각을 기록한다.
import { appendFileSync, readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8'));
const tag = `nyang:${input.session_id.slice(0, 8)}`;
const log = process.env.NYANG_EXP4_LOG ?? new URL('./hook-log.jsonl', import.meta.url);
appendFileSync(log, JSON.stringify({
  t: Date.now(),
  event: input.hook_event_name,
  source: input.source,
  session: input.session_id,
  tag,
  wtSession: process.env.WT_SESSION ?? null,
  run: process.env.NYANG_EXP4_RUN ?? null,
}) + '\n');
process.stdout.write(JSON.stringify({ terminalSequence: `\x1b]2;${tag}\x07` }));
