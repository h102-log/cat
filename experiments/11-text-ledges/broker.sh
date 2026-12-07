#!/bin/bash
# 실험 11의 끝까지 이어 보기: 진짜 플러그인(plugin/) → 브로커의 POST /ledges → ws `ledges` 메시지.
#
# 사용: ./broker.sh <작업 폴더> <브로커 설정 파일>
#   작업 폴더는 비어 있는 임시 폴더다. 브로커는 먼저 따로 띄운다:
#     cat-broker run --port <N> --settings <브로커 설정 파일>
#   (이 저장소의 Linux 컨테이너에서는 Windows용으로 빌드한 cat-broker.exe를 wine으로 띄웠다.)
#   설정 파일에서 포트와 토큰을 읽고, http hook만 남긴 설정으로 Claude Code를 띄운다(`SessionStart`의 command hook은
#   Windows 실행 파일이라 뺀다. 그래서 세션은 첫 프롬프트의 `UserPromptSubmit`으로 브로커에 알려진다).
#
# 모델 호출은 하지 않는다(run.sh와 같이 가짜 API 키와 닫힌 주소). 프롬프트는 보내자마자 Esc로 끊는다.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
S=${1:?작업 폴더를 주세요}
FROM=${2:?브로커가 쓴 설정 파일을 주세요}
OUT=$HERE/results
T=nyang-exp11-broker
mkdir -p "$S/home" "$S/config" "$S/work" "$OUT"
cp "$HERE/lines.sh" "$S/work/"

# 브로커 설정에서 주소를 읽고 http hook만 남긴다
read -r PORT TOKEN < <(python3 - "$FROM" "$S/settings.json" <<'PY'
import json, sys
hooks = json.load(open(sys.argv[1], encoding="utf-8-sig"))["hooks"]
start = hooks.pop("SessionStart")[0]["hooks"][0]["args"]
json.dump({"hooks": hooks}, open(sys.argv[2], "w"))
print(start[1], start[2])
PY
)

screen() { tmux capture-pane -p -t $T; }
heard() { grep -c '"type":"ledges"' "$S/ws.jsonl" 2>/dev/null || true; }

rm -f "$S/ws.jsonl"
NO_PROXY=127.0.0.1 node "$HERE/listen.mjs" "$PORT" "$TOKEN" "$S/ws.jsonl" &
LISTENER=$!

tmux kill-session -t $T 2>/dev/null
tmux new-session -d -s $T -x 100 -y 30 "cd '$S/work' && env -i HOME='$S/home' PATH='$PATH' \
  TERM=xterm-256color LANG=C.UTF-8 CLAUDE_CONFIG_DIR='$S/config' CLAUDE_CODE_NO_FLICKER=1 \
  DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 \
  ANTHROPIC_API_KEY=sk-ant-api03-nyang-exp11-not-a-real-key ANTHROPIC_BASE_URL=http://127.0.0.1:9 \
  NYANG_PORT='$PORT' NYANG_TOKEN='$TOKEN' \
  claude --plugin-dir '$HERE/../../plugin' --settings '$S/settings.json'; sleep 20"
for ((i = 0; i < 40; i++)); do
  sleep 2
  case "$(screen)" in
    *"trust this folder"*) tmux send-keys -t $T Down Enter ;;
    *"Choose the text style"* | *"Do you want to use this API key"* | *"Press Enter to continue"*)
      tmux send-keys -t $T Enter ;;
    *"shift+tab to cycle"*) break ;;
  esac
done

# 1) 브로커가 아직 모르는 세션: 플러그인의 전송은 404를 받는다
tmux send-keys -t $T '! ./lines.sh' Enter
sleep 4
tmux send-keys -t $T Escape
sleep 2
tmux send-keys -t $T '/nyang' Enter
sleep 3
screen > "$OUT/broker-capture-unknown.txt"

# 2) 프롬프트를 보내 세션을 알린다(곧바로 Esc). 플러그인은 404 뒤 60초 안에 다시 보낸다
tmux send-keys -t $T 'hello' Enter
sleep 3
tmux send-keys -t $T Escape
for ((i = 0; i < 40 && $(heard) < 1; i++)); do sleep 2; done
screen > "$OUT/broker-capture.txt"

# 3) 턴을 시작하면 지워지고(null), 끝나면(Esc) 플러그인이 곧바로 다시 보낸다
tmux send-keys -t $T 'again' Enter
sleep 4
tmux send-keys -t $T Escape
sleep 4

# 4) 새로 붙은 구독자는 스냅숏으로 받는다
NO_PROXY=127.0.0.1 node -e "
const ws = new WebSocket('ws://127.0.0.1:$PORT/ws?token=$TOKEN');
ws.onmessage = (e) => { console.log(JSON.stringify(JSON.parse(e.data).ledges)); ws.close(); };
" > "$OUT/broker-snapshot.json"

tmux kill-session -t $T 2>/dev/null
kill $LISTENER 2>/dev/null
cp "$S/ws.jsonl" "$OUT/broker-ws.jsonl"
echo "ws로 받은 ledges 메시지: $(heard)개"
