#!/bin/bash
# 실험 11: tmux 안에 Claude Code(전체 화면 레이아웃)를 띄우고 기록 플러그인(probe/)이 남긴
# 사각형과 그때의 화면을 results/에 모은다.
#
# 사용: ./run.sh <작업 폴더>   (작업 폴더는 비어 있는 임시 폴더. 설정·홈·작업 디렉터리를 그 안에 만든다)
#
# 모델 호출은 하지 않는다. 가짜 API 키와 닫힌 주소(127.0.0.1:9)를 주어 어디에도 닿지 않게 하고,
# 부모 환경 변수는 넘기지 않는다(env -i). 화면에는 `! ./lines.sh`의 출력만 쓴다.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
S=${1:?작업 폴더를 주세요}
OUT=$HERE/results
T=nyang-exp11
mkdir -p "$S/home" "$S/config" "$S/work" "$OUT"
cp "$HERE/lines.sh" "$S/work/"

screen() { tmux capture-pane -p -t $T; }

# 화면이 1초 동안 그대로일 때까지 기다린다(길어야 $1초).
settle() {
  local a="" b i
  for ((i = 0; i < ${1:-10}; i++)); do
    b=$(screen | md5sum)
    [ "$a" = "$b" ] && return
    a=$b
    sleep 1
  done
}

# $1 = 영역을 늘리는 양 "아래,왼쪽,위"
start() {
  tmux kill-session -t $T 2>/dev/null
  rm -f "$S/samples.jsonl"
  tmux new-session -d -s $T -x 100 -y 30 "cd '$S/work' && env -i HOME='$S/home' PATH='$PATH' \
    TERM=xterm-256color LANG=C.UTF-8 CLAUDE_CONFIG_DIR='$S/config' CLAUDE_CODE_NO_FLICKER=1 \
    DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 \
    ANTHROPIC_API_KEY=sk-ant-api03-nyang-exp11-not-a-real-key ANTHROPIC_BASE_URL=http://127.0.0.1:9 \
    NYANG_EXP11_OUT='$S/samples.jsonl' NYANG_EXP11_GROW='$1' \
    claude --plugin-dir '$HERE/probe'; sleep 20"
  # 첫 실행 질문(글자 모양, API 키, 보안 안내, 폴더 신뢰)을 넘기고 입력줄을 기다린다.
  local i now
  for ((i = 0; i < 40; i++)); do
    settle 4
    now=$(screen)
    case "$now" in
      *"trust this folder"*) tmux send-keys -t $T Down Enter ;;
      *"Choose the text style"* | *"Do you want to use this API key"* | *"Press Enter to continue"*)
        tmux send-keys -t $T Enter ;;
      *"shift+tab to cycle"*) return 0 ;;
    esac
  done
  echo "입력줄이 뜨지 않았습니다" >&2
  return 1
}

# $1 = 결과 이름
keep() {
  screen > "$OUT/capture-$1.txt"
  cp "$S/samples.jsonl" "$OUT/samples-$1.jsonl"
}

# 줄을 찍고(모델 호출은 닿지 않으므로 Esc로 끊는다) 가만해질 때까지 기다린다.
lines() {
  tmux send-keys -t $T '! ./lines.sh' Enter
  sleep 3
  tmux send-keys -t $T Escape
  settle 10
}

# 1) 닿는 범위 그대로: 창 크기를 바꿔 가며 영역의 크기와 자리
start "0,0,0" || exit 1
lines
keep reach-100x30
for size in "160 50" "220 70" "100 44" "60 20" "100 30"; do
  set -- $size
  tmux resize-window -t $T -x "$1" -y "$2"
  settle 8
  keep "reach-$1x$2-resized"
done

# 2) 아래로 12행 늘림: 입력줄 뭉치와 창 아랫변
start "12,0,0" || exit 1
lines
keep below

# 3) 아래 12행, 왼쪽 10열, 위 4행 늘림: 닿는 범위 밖
start "12,10,4" || exit 1
lines
keep grown

tmux kill-session -t $T 2>/dev/null
python3 "$HERE/check.py" "$OUT" | tee "$OUT/check.txt"
