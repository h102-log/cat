# 테스트 창(wt -w <Window>)에 분할 창을 열어 대화형 claude 세션을 띄운다. 세션이 끝나면 분할 창도 닫힌다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File start-session.ps1 -Settings <hook 설정> -Dir <작업 폴더> [-Title s1] [-Prompt "첫 프롬프트"] [-DebugFile <경로>] [-ClaudeArgs "--model haiku"]
param(
    [Parameter(Mandatory)][string]$Settings,
    [Parameter(Mandatory)][string]$Dir,
    [string]$Window = 'nyang-exp1',
    [string]$Title = 's1',
    [string]$Prompt,
    [string]$DebugFile,
    [string]$ClaudeArgs = '--model haiku'
)
# [이유] 이 스크립트를 Claude Code 세션 안에서 부르면 새 분할 창이 CLAUDE_CODE_CHILD_SESSION 등을 물려받아
#        transcript 저장이 꺼진 자식 세션으로 뜬다. 일반 사용자 세션과 같은 조건으로 띄우려고 지운다.
$cmd = "Remove-Item Env:CLAUDE* -ErrorAction SilentlyContinue; claude $ClaudeArgs --settings '$Settings'"
if ($DebugFile) { $cmd += " --debug-file '$DebugFile'" }
if ($Prompt) { $cmd += " '" + ($Prompt -replace "'", "''") + "'" }
$cmd += '; exit 0'
# [이유] wt는 명령줄의 ';'를 하위 명령 구분자로 읽으므로 EncodedCommand로 넘긴다(1단계 항목 3 run.ps1과 같은 이유).
$enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
& wt -w $Window sp -d $Dir --title $Title powershell -NoProfile -EncodedCommand $enc
