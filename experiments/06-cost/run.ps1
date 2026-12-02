# 1단계 실험 항목 6: UIA 폴링을 오래 돌릴 때 폴러 CPU와 WT 메모리를 기록한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 [-Minutes 30] [-BaselineMinutes 5] [-IntervalMs 250] [-SampleSec 30] [-Reuse] [-Json out.json]
# 처음 BaselineMinutes 동안은 폴링 없이 재고, 이어서 Minutes 동안 폴링한다.
# 폴링 1회 = 모든 WT 창의 TermControl을 FindAll로 다시 찾아 각 사각형·HelpText를 읽기. TextPattern은 쓰지 않는다.
# -GcEvery N: 폴링 N회마다 GC를 강제해 .NET이 붙잡은 UIA 요소 참조를 놓게 한다(WT 메모리 증가가 클라이언트 쪽 참조 때문인지 가르는 용도).
# -Reuse: TermControl은 처음 한 번만 찾아 두고 폴링마다 그 요소의 사각형·HelpText만 읽는다. 읽기에 실패하면 다음 회차에 다시 찾는다.
param([double]$Minutes = 30, [double]$BaselineMinutes = 5, [int]$IntervalMs = 250, [int]$SampleSec = 30, [int]$GcEvery = 0, [switch]$Reuse, [string]$Json)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Namespace Nyang -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);'
[void][Nyang.Dpi]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))  # dump.ps1과 같은 조건
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
$wtCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'CASCADIA_HOSTING_WINDOW_CLASS')
$tcCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'TermControl')

$wtPids = @(Get-Process WindowsTerminal | ForEach-Object Id)
$cores = [Environment]::ProcessorCount
$sw = [Diagnostics.Stopwatch]::StartNew()
$script:panes = 0; $script:errors = 0; $ticks = 0
$script:held = $null; $script:finds = 0
$tickMs = New-Object System.Collections.Generic.List[double]
$samples = New-Object System.Collections.Generic.List[object]

function Get-Sample($phase) {
    $wt = @($wtPids | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue })
    $self = Get-Process -Id $PID
    $s = [pscustomobject]@{
        T              = [math]::Round($sw.Elapsed.TotalSeconds, 1)
        Phase          = $phase
        WtPrivateMB    = [math]::Round(($wt | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB, 1)
        WtWorkingSetMB = [math]::Round(($wt | Measure-Object WorkingSet64 -Sum).Sum / 1MB, 1)
        WtHandles      = ($wt | Measure-Object HandleCount -Sum).Sum
        WtCpuSec       = [math]::Round(($wt | ForEach-Object { $_.TotalProcessorTime.TotalSeconds } | Measure-Object -Sum).Sum, 2)
        SelfCpuSec     = [math]::Round($self.TotalProcessorTime.TotalSeconds, 2)
        SelfPrivateMB  = [math]::Round($self.PrivateMemorySize64 / 1MB, 1)
        Ticks          = $ticks
        Panes          = $script:panes
        Errors         = $script:errors
    }
    '{0,7}s {1,-8} wtPriv={2}MB wtWS={3}MB wtHandles={4} wtCpu={5}s selfCpu={6}s selfPriv={7}MB ticks={8} panes={9} errors={10}' -f `
        $s.T, $s.Phase, $s.WtPrivateMB, $s.WtWorkingSetMB, $s.WtHandles, $s.WtCpuSec, $s.SelfCpuSec, $s.SelfPrivateMB, $s.Ticks, $s.Panes, $s.Errors | Write-Host
    $s
}

function Invoke-Poll {
    $n = 0
    try {
        if ($Reuse) {
            if (-not $script:held) {
                $script:held = @(foreach ($w in $AE::RootElement.FindAll($Scope::Children, $wtCond)) { $w.FindAll($Scope::Descendants, $tcCond) })
                $script:finds++
            }
            foreach ($p in $script:held) {
                $c = $p.Current
                $null = $c.BoundingRectangle
                $null = $c.HelpText
                $n++
            }
        } else {
            foreach ($w in $AE::RootElement.FindAll($Scope::Children, $wtCond)) {
                foreach ($p in $w.FindAll($Scope::Descendants, $tcCond)) {
                    $c = $p.Current
                    $null = $c.BoundingRectangle
                    $null = $c.HelpText
                    $n++
                }
            }
        }
    } catch { $script:errors++; $script:held = $null }  # 읽는 사이 분할 창이 닫히면 이번 회차만 건너뛴다
    $script:panes = $n
}

"cores=$cores wtPids=$($wtPids -join ',') baseline=${BaselineMinutes}m polling=${Minutes}m interval=${IntervalMs}ms gcEvery=$GcEvery reuse=$Reuse"
$baseEnd = $BaselineMinutes * 60
$total = ($BaselineMinutes + $Minutes) * 60
$nextSample = 0
$transitioned = $false
while ($sw.Elapsed.TotalSeconds -lt $total) {
    $t = $sw.Elapsed.TotalSeconds
    $phase = if ($t -lt $baseEnd) { 'baseline' } else { 'polling' }
    if ($phase -eq 'polling' -and -not $transitioned) {
        $samples.Add((Get-Sample 'switch')); $transitioned = $true; $nextSample = $t + $SampleSec
    }
    if ($t -ge $nextSample) { $samples.Add((Get-Sample $phase)); $nextSample += $SampleSec }
    if ($phase -eq 'polling') {
        $t0 = $sw.Elapsed.TotalMilliseconds
        Invoke-Poll
        $dt = $sw.Elapsed.TotalMilliseconds - $t0
        $tickMs.Add($dt); $ticks++
        if ($GcEvery -gt 0 -and $ticks % $GcEvery -eq 0) { [GC]::Collect(); [GC]::WaitForPendingFinalizers(); [GC]::Collect() }
        $rest = [int]($IntervalMs - $dt)
        if ($rest -gt 0) { Start-Sleep -Milliseconds $rest }
    } else {
        Start-Sleep -Milliseconds $IntervalMs
    }
}
$samples.Add((Get-Sample 'end'))

# 구간별 요약: CPU%는 한 코어 기준과 전체(코어 수로 나눔) 둘 다 낸다
$all = $samples.ToArray()
$switch = $all | Where-Object Phase -eq 'switch' | Select-Object -First 1
$first = $all[0]; $last = $all[-1]
function Get-Span($a, $b, $name) {
    $wall = $b.T - $a.T
    [pscustomobject]@{
        Span              = $name
        WallSec           = $wall
        SelfCpuPctOneCore = [math]::Round(($b.SelfCpuSec - $a.SelfCpuSec) / $wall * 100, 3)
        SelfCpuPctTotal   = [math]::Round(($b.SelfCpuSec - $a.SelfCpuSec) / $wall * 100 / $cores, 3)
        WtCpuPctOneCore   = [math]::Round(($b.WtCpuSec - $a.WtCpuSec) / $wall * 100, 3)
        WtPrivateDeltaMB  = [math]::Round($b.WtPrivateMB - $a.WtPrivateMB, 1)
        WtHandlesDelta    = $b.WtHandles - $a.WtHandles
    }
}
$spans = @((Get-Span $first $switch 'baseline'), (Get-Span $switch $last 'polling'))
$sorted = @($tickMs.ToArray() | Sort-Object)
$tick = [pscustomobject]@{
    Count = $sorted.Count
    AvgMs = [math]::Round(($sorted | Measure-Object -Average).Average, 1)
    P95Ms = [math]::Round($sorted[[int][math]::Ceiling(($sorted.Count - 1) * 0.95)], 1)
    MaxMs = [math]::Round($sorted[-1], 1)
}
''
$spans | Format-Table -AutoSize | Out-String -Width 200
"poll: count=$($tick.Count) avg=$($tick.AvgMs)ms p95=$($tick.P95Ms)ms max=$($tick.MaxMs)ms errors=$($script:errors) finds=$($script:finds)"
if ($Json) {
    [pscustomobject]@{ Cores = $cores; IntervalMs = $IntervalMs; GcEvery = $GcEvery; Reuse = [bool]$Reuse; Finds = $script:finds; Spans = $spans; Poll = $tick; Samples = $all } |
        ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $Json
}
