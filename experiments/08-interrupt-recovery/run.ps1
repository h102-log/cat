# 2단계 실험 항목 8: Esc 중단과 강제 종료 뒤 브로커가 그 세션을 대기(idle) 또는 수면(removed)으로 되돌리는 데 걸리는 시간을 잰다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Settings <브로커가 만든 hook 설정> -Log <브로커의 broker.jsonl> -Dir <claude 작업 폴더> [-Esc 10] [-Kill 5] [-Json results.json] [-DebugDir <폴더>]
# 브로커(cat-broker run --log-dir <폴더> --settings <파일>)를 먼저 띄워 둔다.
# -DebugDir를 주면 세션마다 claude --debug-file 로그를 남긴다(항목 7의 hook 지연 측정 자료).
# 지연 = 브로커 로그의 상태 변화 시각 − 키를 써넣기 직전(또는 taskkill 직전) 시각. 둘 다 같은 PC의 Unix ms.
param(
    [Parameter(Mandatory)][string]$Settings,
    [Parameter(Mandatory)][string]$Log,
    [Parameter(Mandatory)][string]$Dir,
    [int]$Esc = 10,
    [int]$Kill = 5,
    [int]$TimeoutSec = 30,
    [string]$Json,
    [string]$DebugDir
)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
$keys = Join-Path $PSScriptRoot 'console-keys.ps1'
$LongCommand = 'Run exactly this with the shell tool: ping -n 60 127.0.0.1'

function Get-Now { [DateTimeOffset]::Now.ToUnixTimeMilliseconds() }
function Get-Rows { Get-Content $Log -Encoding UTF8 | ForEach-Object { $_ | ConvertFrom-Json } }
# $After 이후에 $Session이 $Test를 만족하는 첫 상태 기록을 기다린다.
function Wait-State([string]$Session, [int64]$After, [scriptblock]$Test) {
    $deadline = (Get-Now) + $TimeoutSec * 1000
    while ((Get-Now) -lt $deadline) {
        $hit = Get-Rows | Where-Object { $_.state -and $_.t -ge $After -and $_.state.session_id -eq $Session -and (& $Test $_.state) } | Select-Object -First 1
        if ($hit) { return $hit }
        Start-Sleep -Milliseconds 100
    }
}
# 그 시각 직전에 브로커가 알던 상태.
function Get-PhaseBefore([string]$Session, [int64]$At) {
    (Get-Rows | Where-Object { $_.state -and $_.t -lt $At -and $_.state.session_id -eq $Session } | Select-Object -Last 1).state.phase
}
function Send-Esc([int]$ClaudePid) {
    $out = & powershell -NoProfile -ExecutionPolicy Bypass -File $keys -ProcessId $ClaudePid -Keys Esc
    if ("$out" -match 'records at (\d+)') { [int64]$Matches[1] } else { throw "key send failed: $out" }
}
# 새 분할 창에 claude를 띄우고 브로커에 등록될 때까지 기다린다.
function Start-TestSession([string]$Title) {
    $before = @(Get-Rows | Where-Object { $_.event -eq 'SessionStart' } | ForEach-Object session)
    $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'start-session.ps1'), '-Settings', $Settings, '-Dir', $Dir, '-Title', $Title, '-Prompt', $LongCommand)
    if ($DebugDir) { $a += @('-DebugFile', (Join-Path $DebugDir "debug-$Title.txt")) }
    & powershell @a
    $deadline = (Get-Now) + $TimeoutSec * 1000
    while ((Get-Now) -lt $deadline) {
        Start-Sleep -Milliseconds 200
        $row = Get-Rows | Where-Object { $_.state -and $_.state.pid -and $before -notcontains $_.state.session_id } | Select-Object -First 1
        if ($row) { return [pscustomobject]@{ Session = $row.state.session_id; ClaudePid = [int]$row.state.pid } }
    }
    throw "session did not register: $Title"
}
function New-Result([string]$Kind, [int]$Run, [string]$During, $Recovered, [int64]$At) {
    $latency = if ($Recovered) { $Recovered.t - $At } else { $null }
    $r = [pscustomobject]@{
        Kind      = $Kind
        Run       = $Run
        During    = $During
        LatencyMs = $latency
        Pass      = [bool]($During -and $During -ne 'idle' -and $Recovered -and $latency -le 5000)
    }
    Write-Host "$Kind $Run during=$During latency=$($latency)ms pass=$($r.Pass)"
    $r
}

$results = @()

# [의도] Esc 중단은 회차마다 새 세션에서 잰다. 홀수 회차는 도구 실행 중에, 짝수 회차는 프롬프트 제출 직후(생각 중)를 노려 끊는다.
# [이유] 한 세션에서 되풀이했더니 5회차부터 모델이 도구를 부르지 않고 되물어 끊을 대상이 없었다(README "첫 시도").
#        키를 보내는 데 걸리는 시간 때문에 노린 때와 어긋날 수 있어, 결과에는 Esc 직전에 브로커가 알던 상태(During)를 적는다.
for ($i = 1; $i -le $Esc; $i++) {
    $target = if ($i % 2) { 'working' } else { 'thinking' }
    $s = Start-TestSession "exp8-esc$i"
    Wait-State $s.Session 0 { param($st) $st.phase -eq $target } | Out-Null
    if ($target -eq 'working') { Start-Sleep -Milliseconds 1500 }
    $at = Send-Esc $s.ClaudePid
    $idle = Wait-State $s.Session $at { param($st) $st.phase -eq 'idle' }
    $results += New-Result 'esc' $i (Get-PhaseBefore $s.Session $at) $idle $at
    # 생각 중에 끊으면 프롬프트가 입력창에 되돌아와 /exit를 칠 수 없으므로 프로세스를 끝내 정리한다.
    taskkill /F /PID $s.ClaudePid | Out-Null
    Start-Sleep -Seconds 2
}

# 강제 종료: 도구 실행 중에 taskkill /F 한다.
for ($i = 1; $i -le $Kill; $i++) {
    $s = Start-TestSession "exp8-kill$i"
    Wait-State $s.Session 0 { param($st) $st.phase -eq 'working' } | Out-Null
    Start-Sleep -Milliseconds 1500
    $at = Get-Now
    taskkill /F /PID $s.ClaudePid | Out-Null
    $gone = Wait-State $s.Session $at { param($st) $st.type -eq 'removed' }
    $results += New-Result 'kill' $i (Get-PhaseBefore $s.Session $at) $gone $at
    Start-Sleep -Seconds 2
}

$pass = @($results | Where-Object Pass).Count
"summary: $pass / $($results.Count) pass (합격 기준: 5초 안에 대기 또는 수면으로 복귀)"
if ($Json) { ConvertTo-Json $results -Depth 4 | Set-Content -Encoding UTF8 $Json }
