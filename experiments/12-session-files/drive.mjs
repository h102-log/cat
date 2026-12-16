// 실험 12의 각본 몰이: 떠 있는 Claude Code 세션 하나에 각본 프롬프트를 차례로 치고, 필요한 때 Esc·Enter를 누른다.
// 키를 보낸 때는 record.mjs의 /mark로 남긴다. 턴이 끝났는지는 세션 상태 파일로 본다.
//
// 사용:
//   node drive.mjs --config <Claude 설정 폴더> --mark <http://127.0.0.1:포트/mark> --backend tmux --target <tmux 세션>
//   node drive.mjs --config <Claude 설정 폴더> --mark <...> --backend console --keys <console-keys.ps1 경로> [--console-pid <파일>]   (Windows)
//   --console-pid 파일에는 claude와 같은 콘솔에 붙은 프로세스 번호가 있다(run.ps1이 탭의 powershell 번호를 씀). 없으면 상태 파일의 pid를 쓴다.
//   --only text,bash  처럼 각본 일부만 돌릴 수 있다.
//
// tmux 뒷단은 `tmux send-keys`·`capture-pane`, console 뒷단은 실험 08의 console-keys.ps1(콘솔 입력 버퍼에 써넣고 화면 글자를 읽음)을 쓴다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const config = args.config;
if (!config || !args.mark || !args.backend) {
  console.error('사용: node drive.mjs --config <폴더> --mark <url> --backend tmux|console [--target <tmux 세션>] [--keys <console-keys.ps1>] [--console-pid <파일>]');
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now();
const mark = async (o) => {
  try { await fetch(args.mark, { method: 'POST', body: JSON.stringify(o) }); } catch (e) { console.error('mark 실패', e.message); }
};

// ---------- 상태 파일 ----------
function status() {
  const dir = path.join(config, 'sessions');
  let best = null;
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!f.endsWith('.json')) continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (j.kind && j.kind !== 'interactive') continue;
      if (!best || (j.statusUpdatedAt ?? 0) > (best.statusUpdatedAt ?? 0)) best = j;
    } catch { /* 쓰는 중 */ }
  }
  return best;
}

async function until(test, ms, what) {
  const end = now() + ms;
  for (;;) {
    const v = test();
    if (v) return v;
    if (now() > end) { console.error(`기다림 넘김: ${what}`); return null; }
    await sleep(100);
  }
}

// ---------- 키 뒷단 ----------
const TMUX_KEYS = { Enter: 'Enter', Esc: 'Escape', Down: 'Down', CtrlU: 'C-u' };
const backend = args.backend === 'tmux'
  ? {
    send(text, keys = []) {
      if (text) execFileSync('tmux', ['send-keys', '-t', args.target, '-l', '--', text]);
      if (keys.length) execFileSync('tmux', ['send-keys', '-t', args.target, ...keys.map((k) => TMUX_KEYS[k])]);
      return null;
    },
    screen: () => execFileSync('tmux', ['capture-pane', '-p', '-t', args.target], { encoding: 'utf8' }),
  }
  : {
    // console-keys.ps1는 붙을 대상 프로세스 번호가 필요하다. 첫 실행 질문은 상태 파일이 생기기 전에 뜰 수 있어 --console-pid 파일을 먼저 본다.
    pid() {
      if (args['console-pid']) {
        try { return Number(fs.readFileSync(args['console-pid'], 'utf8').trim()) || null; } catch { return null; }
      }
      return status()?.pid ?? null;
    },
    ps(extra) {
      const pid = this.pid();
      if (!pid) return '';
      // 탭이 닫혔거나(/exit 뒤) 아직 뜨지 않았으면 콘솔에 붙지 못한다. 그때는 빈 화면으로 본다
      try {
        return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', args.keys, '-ProcessId', String(pid), ...extra], { encoding: 'utf8' });
      } catch { return ''; }
    },
    // 써넣기 직전 시각(console-keys.ps1의 "sent N records at <ms>")을 돌려준다. powershell을 띄우는 데 1초쯤 들어 보내기 전 시각은 쓸 수 없다.
    send(text, keys = []) {
      // console-keys.ps1에는 Ctrl+U가 없다. 글자 0x15(Ctrl+U가 만드는 글자)로 보낸다 (미검증)
      let chars = text ?? '';
      if (keys.includes('CtrlU')) chars += '\u0015';
      const ks = keys.filter((k) => k !== 'CtrlU');
      const extra = [];
      if (chars) extra.push('-Text', chars);
      if (ks.length) extra.push('-Keys', ks.join(','));
      if (!extra.length) return null;
      const m = /records at (\d+)/.exec(this.ps(extra));
      return m ? Number(m[1]) : null;
    },
    screen() { return this.ps(['-Dump']); },
  };

const screenHas = (re) => re.test(backend.screen());

// 첫 실행 질문(글자 모양, API 키, 보안 안내, 폴더 신뢰)을 넘기고 입력줄이 뜰 때까지 기다린다(실험 11 run.sh와 같은 문구).
async function ready() {
  for (let i = 0; i < 60; i++) {
    const s = backend.screen();
    if (/trust this folder/.test(s)) backend.send('', ['Down', 'Enter']);
    else if (/Choose the text style|Do you want to use this API key|Press Enter to continue/.test(s)) backend.send('', ['Enter']);
    else if (/shift\+tab to cycle|\? for shortcuts/.test(s) && status()) return true;
    await sleep(1000);
  }
  return false;
}

// 키를 보내고 그 때를 /mark로 남긴다. 돌려주는 값은 키를 보낸 때다(idle의 since로 씀).
// tmux는 곧바로 보내므로 표시를 먼저 보낸다. console 뒷단은 console-keys.ps1이 알려 준 써넣기 직전 시각을 표시에 싣는다(record.mjs는 본문의 t를 그대로 씀).
async function press(o, text, keys = []) {
  if (args.backend === 'tmux') {
    const t = now();
    await mark(o);
    backend.send(text, keys);
    return t;
  }
  const t = backend.send(text, keys);
  await mark(t ? { ...o, t } : o);
  return t ?? now();
}

// 턴이 끝나 상태 파일이 idle이 되고(그 시각이 since보다 늦음) 뒤따르는 기록이 들어올 틈을 둔다.
async function idle(since, ms = 30000) {
  await until(() => { const s = status(); return s && s.status === 'idle' && s.statusUpdatedAt > since; }, ms, 'idle');
  await sleep(1500);
}

// 쉼이 1초 넘게 이어질 때까지 기다린다. 서브에이전트 결과로 저절로 도는 턴은 앞 턴과 몇 ms 사이로 붙어 그 사이의 idle이
// 거의 보이지 않으므로, "since 뒤의 다음 idle"을 기다리면 이미 끝난 턴을 상한까지 기다리게 된다.
async function steady(ms = 30000) {
  await until(() => { const s = status(); return s && s.status === 'idle' && now() - s.statusUpdatedAt > 1000; }, ms, 'idle 1초');
}

// Esc로 끊은 뒤 입력줄에 프롬프트가 되돌아와 있으면 지운다.
// console 뒷단은 화면 글자를 콘솔 코드 페이지로 읽어 ❯가 깨질 수 있으므로 늘 지운다(빈 입력줄의 Ctrl+U는 아무 일도 하지 않음).
async function clearInput() {
  if (args.backend !== 'tmux' || screenHas(/❯ exp12:/)) {
    backend.send('', ['CtrlU']);
    await sleep(500);
  }
}

const prompt = (name) => press({ scenario: name, key: 'prompt' }, `exp12:${name} please`, ['Enter']);

const PERMISSION = /Do you want to proceed\?/;
const SCENARIOS = {
  async text() { await idle(await prompt('text')); },
  async bash() { await idle(await prompt('bash')); },
  async tools() { await idle(await prompt('tools')); },
  async fail() { await idle(await prompt('fail')); },
  async perm() {
    const t = await prompt('perm');
    if (await until(() => screenHas(PERMISSION), 15000, 'permission dialog')) {
      // Claude Code는 권한 대화상자가 6초쯤 떠 있으면 Notification(permission_prompt)을 보낸다. 그것까지 받으려고 7초 둔다
      await sleep(7000);
      await press({ scenario: 'perm', key: 'approve' }, '', ['Enter']);
    }
    await idle(t);
  },
  async deny() {
    const t = await prompt('deny');
    if (await until(() => screenHas(PERMISSION), 15000, 'permission dialog')) {
      await sleep(1000);
      await press({ scenario: 'deny', key: 'esc' }, '', ['Esc']);
    }
    await idle(t);
    await clearInput();
  },
  async ask() {
    const t = await prompt('ask');
    if (await until(() => screenHas(/Alpha/), 15000, 'question')) {
      await sleep(1000);
      await press({ scenario: 'ask', key: 'answer' }, '', ['Enter']);
      // 답을 모아 한 번 더 확인하는 화면이 뜨면 보낸다
      await sleep(1000);
      if (screenHas(/Submit/) && status()?.status !== 'idle') backend.send('', ['Enter']);
    }
    await idle(t);
  },
  async sub() {
    await idle(await prompt('sub'));
    // 서브에이전트가 끝나면 그 결과로 새 턴이 하나 더 돈다(그동안 상태 파일은 busy). 그 턴이 끝날 때까지 기다린다
    await steady();
  },
  async subperm() {
    const t = await prompt('subperm');
    if (await until(() => screenHas(PERMISSION), 15000, 'sub permission dialog')) {
      await sleep(1000);
      await press({ scenario: 'subperm', key: 'approve' }, '', ['Enter']);
    }
    await idle(t);
    await steady();
  },
  async long() {
    const t = await prompt('long');
    await sleep(2500);
    await press({ scenario: 'long', key: 'esc' }, '', ['Esc']);
    await idle(t);
    await clearInput();
  },
  async slow() {
    const t = await prompt('slow');
    await sleep(2500);
    await press({ scenario: 'slow', key: 'esc' }, '', ['Esc']);
    await idle(t);
    await clearInput();
  },
  async apierr() { await idle(await prompt('apierr')); },
  async clear() {
    const before = status()?.sessionId;
    await press({ scenario: 'clear', key: 'command' }, '/clear', ['Enter']);
    await until(() => { const s = status(); return s && s.sessionId !== before; }, 15000, 'new session id');
    await sleep(1500);
  },
  async after() { await idle(await prompt('after')); },
  async exit() {
    await press({ scenario: 'exit', key: 'command' }, '/exit', ['Enter']);
    await until(() => !status(), 15000, 'status file gone');
    await sleep(1500);
  },
};

const order = args.only ? args.only.split(',') : Object.keys(SCENARIOS);
if (!(await ready())) {
  console.error('입력줄이 뜨지 않았습니다');
  process.exit(1);
}
await sleep(1500);
await mark({ scenario: 'ready', key: 'ready' });
for (const name of order) {
  console.log(`각본 ${name}`);
  await SCENARIOS[name]();
}
await mark({ scenario: 'done', key: 'done' });
