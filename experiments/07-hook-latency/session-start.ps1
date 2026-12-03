# 2단계 실험 항목 7 (후속): 대화형 claude 세션을 차례로 띄워 SessionStart command hook에 걸린 시간을 잰다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File session-start.ps1 -Settings "<설정1>,<설정2>,..." -Log <브로커의 broker.jsonl> -Dir <claude 작업 폴더> -DebugDir <로그를 둘 폴더> [-StartAt 1] [-Fullscreen]
# 브로커(cat-broker run --log-dir <폴더> --settings <파일>)를 먼저 띄워 둔다. 설정 파일은 회차 순서대로 적고, 이름은 settings-<이름>.json 꼴로 둔다.
# 걸린 시간은 Claude Code가 --debug-file 로그에 적는 "finished with status N (NNms)"에서 읽는다. 프롬프트를 보내지 않으므로 모델 호출은 없다.
param(
    [Parameter(Mandatory)][string]$Settings,
    [Parameter(Mandatory)][string]$Log,
    [Parameter(Mandatory)][string]$Dir,
    [Parameter(Mandatory)][string]$DebugDir,
    [int]$StartAt = 1,
    # CLAUDE_CODE_NO_FLICKER=1로 전체 화면 모드를 강제하고, "fullscreen boot canary: healthy"가 찍힐 때까지(최대 30초) 세션을 둔다.
    [switch]$Fullscreen
)

function Get-Rows { if (Test-Path $Log) { Get-Content $Log -Encoding UTF8 | Where-Object { $_ } | ForEach-Object { $_ | ConvertFrom-Json } } }
# 명령줄에 이 실험의 설정 파일 경로가 들어 있는 claude만 찾는다. 사용자가 쓰는 세션을 끝내지 않기 위해서다.
function Get-TestClaude([string]$File) {
    Get-CimInstance Win32_Process -Filter "Name='claude.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($File) }
}

$n = $StartAt - 1
# powershell -File로 부르면 "a,b,c"가 문자열 하나로 들어온다.
foreach ($file in ($Settings -split ',')) {
    $n++
    $name = [IO.Path]::GetFileNameWithoutExtension($file) -replace '^settings-', ''
    $debug = Join-Path $DebugDir "debug-$n-$name.txt"
    $before = @(Get-Rows | Where-Object { $_.event -eq 'SessionStart' } | ForEach-Object session)

    $force = if ($Fullscreen) { "`$env:CLAUDE_CODE_NO_FLICKER='1'; " } else { '' }
    # CLAUDE* 환경 변수를 지우는 이유는 08-interrupt-recovery/start-session.ps1과 같다.
    $cmd = "Remove-Item Env:CLAUDE* -ErrorAction SilentlyContinue; ${force}claude --model haiku --settings '$file' --debug-file '$debug'; exit 0"
    $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
    # 2026-12-03 이탈: 저장소 관례(wt -w nyang-exp1)와 달리 Windows Terminal 밖의 숨김 콘솔(conhost.exe)에서 띄운다.
    # [이유] 같은 날 11:12:54에 08-interrupt-recovery/start-session.ps1이 `wt -w nyang-exp1 sp`를 부른 때와 같은 시각에
    #        WindowsTerminal.exe가 충돌했고(이벤트 로그: TerminalApp.dll, 0xc0000005), 같은 프로세스에 있던 사용자의 세션까지 끊겼다.
    #        이 측정은 분할 창이 필요 없으므로 WT를 건드리지 않는다. 숨김 콘솔에서도 같은 현상이 재현됐다(README "결과").
    $console = Start-Process conhost.exe -ArgumentList "powershell.exe -NoProfile -EncodedCommand $enc" -WorkingDirectory $Dir -WindowStyle Hidden -PassThru

    $registered = $null
    for ($i = 0; $i -lt 80 -and -not $registered; $i++) {
        Start-Sleep -Milliseconds 250
        $registered = Get-Rows | Where-Object { $_.event -eq 'SessionStart' -and $before -notcontains $_.session } | Select-Object -First 1
    }
    Start-Sleep -Seconds 2
    $healthy = $false
    if ($Fullscreen) {
        for ($i = 0; $i -lt 120 -and -not $healthy; $i++) {
            Start-Sleep -Milliseconds 250
            $healthy = [bool](Select-String -Path $debug -Pattern 'fullscreen boot canary: healthy' -Quiet)
        }
    }

    $ms = '?'
    if (Test-Path $debug) {
        $line = Select-String -Path $debug -Pattern 'Hooks: SessionStart.*finished with status -?\d+ \((\d+)ms\)' | Select-Object -First 1
        if ($line) { $ms = $line.Matches[0].Groups[1].Value }
    }
    $targets = @(Get-TestClaude $file)
    "{0} {1,-6} hook={2}ms registered={3} canaryHealthy={4} claude={5}" -f $n, $name, $ms, [bool]$registered, $healthy, (($targets | ForEach-Object ProcessId) -join ',')
    foreach ($t in $targets) { Stop-Process -Id $t.ProcessId -Force -Confirm:$false }
    Start-Sleep -Seconds 2
    if (-not $console.HasExited) { Stop-Process -Id $console.Id -Force -Confirm:$false -ErrorAction SilentlyContinue }
}
