# 5단계 실험 항목 10의 분할 창 하나. 제 PID를 <Work>\<Name>.pid에 적고, -Claude면 대화형 claude 세션을 띄운다.
# 세션이 끝나면 분할 창도 닫히도록 exit 0으로 끝낸다. -Claude가 아니면 셸로 남는다(window.ps1이 -NoExit로 띄운다).
param(
    [Parameter(Mandatory)][string]$Name,
    [Parameter(Mandatory)][string]$Work,
    [string]$Dir,
    [switch]$Claude,
    [string]$ClaudeArgs = '--model haiku',
    # hook 설정 파일. 주면 세션을 `claude --settings <파일>`로 띄운다(구현을 실제 창에서 확인할 때 쓴다. 실험에서는 주지 않았다)
    [string]$Settings
)
Set-Content -Path (Join-Path $Work "$Name.pid") -Value $PID -Encoding ASCII
if (-not $Claude) { return }
# [이유] Claude Code 세션 안에서 띄운 WT는 CLAUDE* 환경 변수를 물려받아 자식 세션으로 뜬다(08-interrupt-recovery/start-session.ps1과 같은 이유)
Remove-Item Env:CLAUDE* -ErrorAction SilentlyContinue
Set-Location $Dir
if ($Settings) { $ClaudeArgs += " --settings `"$Settings`"" }
Invoke-Expression "claude $ClaudeArgs"
exit 0
