#!/bin/bash
# 실험 11: 길이가 다른 줄 12개를 찍는다. 줄 N은 "NN" 뒤에 x를 이어 아래 길이를 채운다.
# Claude Code는 `!` 명령의 출력을 5칸 들여 그리므로 화면에서는 5열부터 시작한다.
for width in 96 70 62 88 40 75 96 66 81 20 93 64; do
  n=$(printf '%02d' "${i:=0}"); i=$((i + 1))
  printf '%s%s\n' "$n" "$(head -c $((width - 2)) < /dev/zero | tr '\0' x)"
done
