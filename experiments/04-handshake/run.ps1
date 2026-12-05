# 1단계 실험 항목 4: SessionStart hook의 terminalSequence(OSC 2)로 쓴 세션 표식이 UIA HelpText에 나타나는지, 언제·얼마나 오래 보이는지 잰다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 [-Runs 20] [-Window nyang-exp1] [-Dir <claude 작업 폴더>] [-Settings <hook 설정 파일>] [-Wt <wt.exe>]
# 회차마다 테스트 창에 분할 창을 열어 claude --settings <hook 설정>을 띄우고, 새 분할 창의 HelpText를 50ms마다 읽은 뒤 그 claude만 종료한다.
# -Wt에 포터블 WT의 wt.exe를 주면 그 WT로 분할 창을 열고, 그 폴더에서 뜬 WT 프로세스의 창만 읽는다(WT 회귀 검사, docs/05의 5.5.1).
# 주지 않으면 PATH의 wt를 부르고 모든 WT 창을 읽는다(처음 실험과 같음).
param(
    [int]$Runs = 20,
    [string]$Window = 'nyang-exp1',
    [string]$Dir = (Get-Location).Path,
    [string]$Settings,
    [int]$TimeoutSec = 15,
    [int]$HoldSec = 3,
    [string]$Json,
    [string]$Wt
)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
function New-ClassCondition($cls) { New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, $cls) }
$wtExe = 'wt'
$wtDir = $null
if ($Wt) { $wtExe = (Resolve-Path $Wt).Path; $wtDir = Split-Path -Parent $wtExe }
# [이유] -Wt를 주면 사용자가 쓰는 WT의 창은 읽지 않는다. 매번 FindAll로 분할 창을 찾으면 그 WT의 메모리가 늘기 때문이다(CLAUDE.md "실험으로 확인된 구현 제약").
function Test-TestWindow($w) {
    if (-not $wtDir) { return $true }
    $p = Get-Process -Id $w.Current.ProcessId -ErrorAction SilentlyContinue
    return [bool]($p -and $p.Path -and $p.Path.StartsWith($wtDir))
}
function Get-TermControls {
    foreach ($w in $AE::RootElement.FindAll($Scope::Children, (New-ClassCondition 'CASCADIA_HOSTING_WINDOW_CLASS'))) {
        if (-not (Test-TestWindow $w)) { continue }
        foreach ($p in $w.FindAll($Scope::Descendants, (New-ClassCondition 'TermControl'))) {
            [pscustomobject]@{ Rid = $p.GetRuntimeId() -join '.'; El = $p }
        }
    }
}
function Get-ClaudePids { @(Get-Process claude -ErrorAction SilentlyContinue | ForEach-Object Id) }
function Get-Now { [DateTimeOffset]::Now.ToUnixTimeMilliseconds() }  # hook.mjs의 Date.now()와 같은 기준

$hookLog = Join-Path $env:TEMP "nyang-exp4-$PID.jsonl"
if (-not $Settings) {
    $Settings = Join-Path $env:TEMP "nyang-exp4-settings-$PID.json"
    $hookCmd = 'node "' + ((Join-Path $PSScriptRoot 'hook.mjs') -replace '\\', '/') + '"'
    @{ hooks = @{ SessionStart = @(@{ hooks = @(@{ type = 'command'; command = $hookCmd }) }) } } |
        ConvertTo-Json -Depth 6 | Set-Content -Encoding ASCII $Settings
}
"hook settings: $Settings"
"hook log: $hookLog"

$results = @()
for ($i = 1; $i -le $Runs; $i++) {
    $marker = "nyang-exp4-$PID-$i"
    # [이유] WT의 새 분할 창은 wt를 부른 쪽의 환경 변수를 물려받지 않아 hook용 변수를 래퍼 안에서 설정한다.
    #        래퍼와 EncodedCommand를 쓰는 이유는 항목 3 run.ps1과 같다(강제 종료 후 창 닫기, wt의 ';' 구분자).
    $cmd = "`$env:NYANG_EXP4_LOG='$hookLog'; `$env:NYANG_EXP4_RUN='$i'; claude --settings '$Settings'; exit 0 # $marker"
    $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
    $beforeRids = @(Get-TermControls | ForEach-Object Rid)
    $beforeClaude = Get-ClaudePids

    $launch = Get-Now
    & $wtExe -w $Window sp -d $Dir --title "exp4-t$i" powershell -NoProfile -EncodedCommand $enc

    $new = $null
    while (-not $new -and (Get-Now) - $launch -lt $TimeoutSec * 1000) {
        Start-Sleep -Milliseconds 50
        $new = Get-TermControls | Where-Object { $beforeRids -notcontains $_.Rid } | Select-Object -First 1
    }

    $timeline = New-Object System.Collections.Generic.List[object]
    $tagFirst = $null; $tagLast = $null; $tagSeen = $null
    $polls = 0; $pollStart = Get-Now
    if ($new) {
        $last = $null
        while ((Get-Now) - $launch -lt $TimeoutSec * 1000) {
            try { $help = $new.El.Current.HelpText } catch { break }
            $now = Get-Now
            $polls++
            if ($help -ne $last) { $timeline.Add([pscustomobject]@{ Ms = $now - $launch; HelpText = $help }); $last = $help }
            if ($help -like 'nyang:*') {
                if (-not $tagFirst) { $tagFirst = $now; $tagSeen = $help }
                $tagLast = $now
            }
            if ($tagFirst -and $now - $tagFirst -ge $HoldSec * 1000) { break }
            Start-Sleep -Milliseconds 50
        }
    }
    $pollEnd = Get-Now

    $killed = @()
    foreach ($cpid in (Get-ClaudePids | Where-Object { $beforeClaude -notcontains $_ })) {
        $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$cpid"
        $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($proc.ParentProcessId)"
        if ($parent.CommandLine -like "*$enc*") { taskkill /T /F /PID $cpid | Out-Null; $killed += $cpid }
    }
    $closed = $false
    for ($k = 0; $k -lt 40 -and $new; $k++) {
        Start-Sleep -Milliseconds 250
        if (@(Get-TermControls | ForEach-Object Rid) -notcontains $new.Rid) { $closed = $true; break }
    }

    $hook = $null
    if (Test-Path $hookLog) {
        $hook = Get-Content $hookLog -Encoding UTF8 | ForEach-Object { $_ | ConvertFrom-Json } | Where-Object { $_.run -eq "$i" } | Select-Object -First 1
    }
    $hookMs = $null; $hookTag = $null; $wtSession = $null; $latency = $null; $visible = $null
    if ($hook) { $hookMs = [int64]$hook.t - $launch; $hookTag = $hook.tag; $wtSession = $hook.wtSession }
    if ($hook -and $tagFirst) { $latency = $tagFirst - [int64]$hook.t }
    if ($tagFirst) { $visible = $tagLast - $tagFirst }
    $r = [pscustomobject]@{
        Run          = $i
        HookMs       = $hookMs
        HookTag      = $hookTag
        WtSession    = $wtSession
        SeenTag      = $tagSeen
        LatencyMs    = $latency
        VisibleMs    = $visible
        PollMs       = if ($polls) { [math]::Round(($pollEnd - $pollStart) / $polls) } else { $null }
        TagPersisted = [bool]($tagFirst -and $timeline[$timeline.Count - 1].HelpText -like 'nyang:*')
        Pass         = [bool]($hookTag -and $tagSeen -eq $hookTag -and $null -ne $latency -and $latency -le 1000)
        Killed       = $killed -join ','
        PaneClosed   = $closed
        Timeline     = $timeline.ToArray()  # PS 5.1에서 @(List[object])는 'Argument types do not match' 예외
    }
    $results += $r
    "run $i pass=$($r.Pass) hook=$($r.HookMs)ms latency=$($r.LatencyMs)ms visible=$($r.VisibleMs)ms poll=$($r.PollMs)ms persisted=$($r.TagPersisted) tag=$($r.HookTag) seen=$tagSeen wt=$($r.WtSession) closed=$closed"
    $timeline | ForEach-Object { "    {0}ms help='{1}'" -f $_.Ms, $_.HelpText }
}

$pass = @($results | Where-Object Pass).Count
"summary: $pass / $Runs pass (합격 기준: 감지율 95% 이상, 지연 1초 이하)"
if ($Json) { ConvertTo-Json $results -Depth 5 | Set-Content -Encoding UTF8 $Json }
