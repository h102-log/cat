# 4단계 실험 항목 9: 탭 머리의 사각형을 주기마다 읽으면 WT 메모리가 느는지 잰다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File poll.ps1 -Hwnd <테스트 창 핸들> [-Seconds 240] [-IntervalMs 250] [-SampleSec 30] [-Json results-poll.json]
# 요소는 처음에 FindAll 한 번으로 찾아 두고 그 뒤에는 읽기만 한다(항목 6의 -Reuse와 같은 방식). TextPattern은 쓰지 않는다.
# 세 구간을 차례로 돈다. none: 읽지 않음 → panes: 분할 창의 사각형과 HelpText → panes+tabs: 거기에 탭 머리의 사각형.
# 메모리와 CPU는 -Hwnd 창을 가진 WT 프로세스 하나만 잰다(작업 중인 다른 WT를 섞지 않으려는 것).
param([Parameter(Mandatory)][long]$Hwnd, [int]$Seconds = 240, [int]$IntervalMs = 250, [int]$SampleSec = 30, [string]$Json)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
if (-not $Json) { $Json = Join-Path $PSScriptRoot 'results-poll.json' }
Add-Type -Namespace NyangPoll -Name W -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
'@
[void][NyangPoll.W]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$termCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'TermControl')
$tabCond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)
$bothCond = New-Object System.Windows.Automation.OrCondition($termCond, $tabCond)

$hw = [IntPtr]$Hwnd
[uint32]$wtPid = 0
[void][NyangPoll.W]::GetWindowThreadProcessId($hw, [ref]$wtPid)
$found = @($AE::FromHandle($hw).FindAll([System.Windows.Automation.TreeScope]::Descendants, $bothCond))
$panes = @($found | Where-Object { $_.Current.ClassName -eq 'TermControl' })
$tabs = @($found | Where-Object { $_.Current.ClassName -ne 'TermControl' })
"wtPid=$wtPid panes=$($panes.Count) tabs=$($tabs.Count)"

$sw = [Diagnostics.Stopwatch]::StartNew()
$samples = New-Object System.Collections.Generic.List[object]
$script:ticks = 0; $script:reads = 0; $script:errors = 0
function Get-Sample($phase) {
    $wt = Get-Process -Id $wtPid
    $self = Get-Process -Id $PID
    $s = [pscustomobject]@{
        T = [math]::Round($sw.Elapsed.TotalSeconds, 1); Phase = $phase
        WtPrivateMB = [math]::Round($wt.PrivateMemorySize64 / 1MB, 2); WtWorkingSetMB = [math]::Round($wt.WorkingSet64 / 1MB, 2)
        WtHandles = $wt.HandleCount; WtCpuSec = [math]::Round($wt.TotalProcessorTime.TotalSeconds, 2)
        SelfCpuSec = [math]::Round($self.TotalProcessorTime.TotalSeconds, 2)
        Ticks = $script:ticks; Reads = $script:reads; Errors = $script:errors
    }
    '{0,7}s {1,-10} wtPriv={2}MB wtWS={3}MB wtHandles={4} wtCpu={5}s selfCpu={6}s ticks={7} reads={8} errors={9}' -f `
        $s.T, $s.Phase, $s.WtPrivateMB, $s.WtWorkingSetMB, $s.WtHandles, $s.WtCpuSec, $s.SelfCpuSec, $s.Ticks, $s.Reads, $s.Errors | Write-Host
    $samples.Add($s)
}
function Invoke-Poll($phase) {
    try {
        if ($phase -ne 'none') {
            foreach ($p in $panes) { $c = $p.Current; $null = $c.BoundingRectangle; $null = $c.HelpText; $script:reads++ }
        }
        if ($phase -eq 'panes+tabs') {
            foreach ($t in $tabs) { $null = $t.Current.BoundingRectangle; $script:reads++ }
        }
    } catch { $script:errors++ }
    $script:ticks++
}

foreach ($phase in 'none', 'panes', 'panes+tabs') {
    $end = $sw.Elapsed.TotalSeconds + $Seconds
    $nextSample = $sw.Elapsed.TotalSeconds
    while ($sw.Elapsed.TotalSeconds -lt $end) {
        if ($sw.Elapsed.TotalSeconds -ge $nextSample) { Get-Sample $phase; $nextSample += $SampleSec }
        Invoke-Poll $phase
        Start-Sleep -Milliseconds $IntervalMs
    }
    Get-Sample "$phase-end"
}

# 구간별 요약: 전용 메모리의 처음과 끝, 분당 증가
$summary = foreach ($phase in 'none', 'panes', 'panes+tabs') {
    $rows = @($samples | Where-Object { $_.Phase -eq $phase -or $_.Phase -eq "$phase-end" })
    $first = $rows[0]; $last = $rows[$rows.Count - 1]
    $minutes = ($last.T - $first.T) / 60
    [pscustomobject]@{
        Phase = $phase; Minutes = [math]::Round($minutes, 2)
        PrivateStartMB = $first.WtPrivateMB; PrivateEndMB = $last.WtPrivateMB
        PrivateMBPerMin = [math]::Round(($last.WtPrivateMB - $first.WtPrivateMB) / $minutes, 3)
        WtCpuSec = [math]::Round($last.WtCpuSec - $first.WtCpuSec, 2); SelfCpuSec = [math]::Round($last.SelfCpuSec - $first.SelfCpuSec, 2)
    }
}
$summary | Format-Table -AutoSize | Out-String | Write-Host
[pscustomobject]@{
    Date = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'); Hwnd = $Hwnd; WtPid = $wtPid; Panes = $panes.Count; Tabs = $tabs.Count
    Seconds = $Seconds; IntervalMs = $IntervalMs; SampleSec = $SampleSec; Summary = $summary; Samples = $samples
} | ConvertTo-Json -Depth 5 | Set-Content -Path $Json -Encoding UTF8
"-> $Json"
