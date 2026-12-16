#!/bin/bash
# 실험 12: hook 없이 Claude Code의 세션 상태 파일과 대화 기록만으로 hook 사건을 다시 만들 수 있는지, 얼마나 늦는지.
# Linux의 tmux에서 Claude Code를 띄우고 가짜 API(mock.mjs)로 각본을 돌린다. 모델 호출은 하지 않는다.
#
# 사용: ./run.sh <비어 있는 임시 폴더> [hook 있는 회차 수, 기본 5] [hook 없는 대조 회차 수, 기본 2]
#   회차마다 새 설정·홈·작업 폴더를 임시 폴더 안에 만들고, 사용자 설정(~/.claude)은 건드리지 않는다.
#   회차마다의 기록은 results/<회차>.jsonl, 가짜 API의 기록은 results/mock.jsonl, 분석은 results/analysis.txt·results.json.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
S=${1:?임시 폴더를 주세요}
HOOKED=${2:-5}
CONTROL=${3:-2}
OUT=$HERE/results
MOCK_PORT=18512
REC_PORT=18513
T=nyang-exp12
mkdir -p "$S" "$OUT"
export NO_PROXY=127.0.0.1

rm -f "$OUT/mock.jsonl"
node "$HERE/mock.mjs" $MOCK_PORT "$OUT/mock.jsonl" "$S/work" &
MOCK=$!
trap 'kill $MOCK 2>/dev/null; tmux kill-session -t $T 2>/dev/null' EXIT
sleep 0.5

# $1 = 회차 이름, $2 = 기록기 포트를 hook으로 달지(none이면 달지 않음)
round() {
  local name=$1 hooks=$2 R=$S/$1
  rm -rf "$R" "$S/work"
  mkdir -p "$R/home" "$R/config" "$S/work"
  # 가짜 API는 하나만 띄우고 작업 폴더 경로를 고정해 두었으므로 회차마다 같은 자리에 새로 만든다
  printf 'nyang exp12 line\n' > "$S/work/a.txt"
  printf 'nyang exp12 other\n' > "$S/work/b.txt"
  node "$HERE/settings.mjs" "$R/settings.json" "$hooks"
  rm -f "$R/log.jsonl"
  node "$HERE/record.mjs" $REC_PORT "$R/config" "$R/log.jsonl" &
  local rec=$!
  sleep 0.5
  tmux kill-session -t $T 2>/dev/null
  tmux new-session -d -s $T -x 120 -y 40 "cd '$S/work' && env -i HOME='$R/home' PATH='$PATH' \
    TERM=xterm-256color LANG=C.UTF-8 CLAUDE_CONFIG_DIR='$R/config' NO_PROXY=127.0.0.1 \
    DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 \
    ANTHROPIC_API_KEY=sk-ant-api03-nyang-exp12-not-a-real-key ANTHROPIC_BASE_URL=http://127.0.0.1:$MOCK_PORT \
    claude --permission-mode default --settings '$R/settings.json'; sleep 5"
  node "$HERE/drive.mjs" --config "$R/config" --mark "http://127.0.0.1:$REC_PORT/mark" --backend tmux --target $T ${ONLY:+--only $ONLY}
  tmux capture-pane -p -t $T > "$R/last-screen.txt" 2>/dev/null
  sleep 1
  kill $rec 2>/dev/null
  tmux kill-session -t $T 2>/dev/null
  cp "$R/log.jsonl" "$OUT/$name.jsonl"
}

for ((i = 1; i <= HOOKED; i++)); do round "hooked-$i" $REC_PORT; done
for ((i = 1; i <= CONTROL; i++)); do round "control-$i" none; done

node "$HERE/analyze.mjs" "$OUT" | tee "$OUT/analysis.txt"
