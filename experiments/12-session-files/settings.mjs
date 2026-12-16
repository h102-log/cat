// 실험 12의 Claude Code 설정 파일(`claude --settings`로 넘김)을 만든다.
//
// 사용: node settings.mjs <출력 파일> <기록기 포트|none>
//   포트를 주면 hook 사건마다 record.mjs로 보내는 http hook을 단다. none이면 hook 없이 권한 규칙만 둔다(대조 회차).
// 권한 규칙: 각본의 읽기·편집·쓰기와 echo·sleep·ls는 묻지 않고, `touch`만 권한 대화상자를 띄운다(perm·deny 각본).
import fs from 'node:fs';

const [out, port] = process.argv.slice(2);
if (!out || !port) {
  console.error('사용: node settings.mjs <출력 파일> <기록기 포트|none>');
  process.exit(2);
}
// 브로커가 받는 12가지(broker/src/server.rs의 HTTP_EVENTS)에 SessionStart와, 견줘 보려고 PostToolUse를 더했다.
// Notification은 matcher 없이 모두 받는다(브로커는 permission_prompt|elicitation_dialog만 받음. 분석에서 거른다).
const EVENTS = [
  'SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'PermissionRequest',
  'Notification', 'Stop', 'StopFailure', 'Interrupt', 'SubagentStart', 'SubagentStop', 'SessionEnd',
];
const settings = {
  permissions: { allow: ['Read', 'Edit', 'Write', 'Bash(echo:*)', 'Bash(sleep:*)', 'Bash(ls:*)'] },
};
if (port !== 'none') {
  const url = `http://127.0.0.1:${port}/hook`;
  settings.hooks = Object.fromEntries(EVENTS.map((e) => [e, [{ hooks: [{ type: 'http', url, timeout: 1 }] }]]));
  // SessionStart는 http hook을 받지 않으므로(첫 시도에서 오지 않음) command hook으로 받는다. 브로커도 command hook이다.
  // node를 띄우면 수십 ms가 더 들어 시각이 늦게 찍히므로 바로 뜨는 curl로 hook 입력을 그대로 넘긴다(Windows 10 이상에도 curl.exe가 있음).
  settings.hooks.SessionStart = [{ hooks: [{ type: 'command', command: `curl -s -m 1 -o ${process.platform === 'win32' ? 'NUL' : '/dev/null'} --data-binary @- ${url}` }] }];
}
fs.writeFileSync(out, JSON.stringify(settings, null, 2));
