# 유휴 비용 측정(specs/2026-12-04-overlay-idle-cpu.md D2)의 분할 창 하나. 오버레이가 hook 설정 파일을 쓸 때까지 기다렸다가
# 대화형 claude 세션을 띄우고, 아무것도 시키지 않은 채 둔다. 세션이 끝나면 분할 창도 닫히도록 exit 0으로 끝낸다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File idle-session.ps1 -Settings <hook 설정 파일> -Dir <작업 폴더> [-ClaudeArgs "--model haiku"]
# [이유] 오버레이보다 먼저 시작한 세션은 어느 창인지 몰라 짝지어지지 않는다(overlay/README.md "알려진 한계").
#        measure-overlay.ps1이 기준 구간 뒤에 오버레이를 띄우므로, 분할 창은 미리 열어 두고 세션만 그 뒤에 시작한다.
param(
    [Parameter(Mandatory)][string]$Settings,
    [Parameter(Mandatory)][string]$Dir,
    [string]$ClaudeArgs = '--model haiku'
)
while (-not (Test-Path $Settings)) { Start-Sleep -Seconds 1 }
# 오버레이가 파일을 다 쓰기 전에 읽지 않도록 조금 더 기다린다
Start-Sleep -Milliseconds 500
# [이유] Claude Code 세션 안에서 띄운 WT는 CLAUDE* 환경 변수를 물려받아 자식 세션으로 뜬다(08-interrupt-recovery/start-session.ps1과 같은 이유)
Remove-Item Env:CLAUDE* -ErrorAction SilentlyContinue
Set-Location $Dir
Invoke-Expression "claude $ClaudeArgs --settings '$Settings'"
exit 0
