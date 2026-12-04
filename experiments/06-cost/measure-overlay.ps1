# 4단계 판정(docs/05의 4.4.1): 오버레이를 띄우지 않은 기준 구간과, 오버레이를 띄운 유휴 구간의 CPU 시간·메모리를 일정 간격으로 적는다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File measure-overlay.ps1 -Exe <nyang-overlay.exe> -Hwnd <테스트 WT 창 핸들(10진수)> -Label <조건 이름>
#         [-BaselineMinutes 5] [-Minutes 30] [-WarmupSeconds 20] [-IntervalSeconds 30] [-Json results-overlay-<조건 이름>.json]
#         [-BeforeStart <명령>] [-AfterStart <명령>]
#       -BeforeStart는 기준 구간이 끝나고 오버레이를 띄우기 직전에, -AfterStart는 띄우고 5초 뒤에 실행할 PowerShell 명령이다.
#       탭 2개 조건에서 오버레이가 첫 탭의 분할 창을 한 번 본 뒤 둘째 탭으로 옮기는 데 쓴다(오버레이는 보인 적 있는 탭만 탭 머리로 기억한다).
# 전제: 테스트 창은 사용자의 WT와 다른 프로세스(포터블 WT)다. 오버레이는 NYANG_ONLY_HWND로 그 창에만 붙이고, 끝나면 이 스크립트가 띄운 프로세스 트리만 끝낸다.
#       측정하는 동안 PC가 절전에 들거나 화면이 꺼지지 않도록 SetThreadExecutionState를 건다. 이 스크립트가 끝나면 풀린다.
# CPU는 코어 1개 기준(CPU 시간 / 경과 시간)이다. 오버레이는 실행 파일과 그 자손(웹뷰) 프로세스 전체의 합과 실행 파일만을 따로 적는다.
param(
    [Parameter(Mandatory)][string]$Exe,
    [Parameter(Mandatory)][long]$Hwnd,
    [Parameter(Mandatory)][string]$Label,
    [double]$BaselineMinutes = 5,
    [double]$Minutes = 30,
    [int]$WarmupSeconds = 20,
    [int]$IntervalSeconds = 30,
    [string]$Json,
    [string]$BeforeStart,
    [string]$AfterStart
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Json) { $Json = Join-Path $here "results-overlay-$Label.json" }

if (-not ('NyangCost.W' -as [type])) { Add-Type -Namespace NyangCost -Name W -MemberDefinition @'
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);
[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int cb);
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
'@ }
[void][NyangCost.W]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
# ES_CONTINUOUS(0x80000000) | ES_SYSTEM_REQUIRED(0x1) | ES_DISPLAY_REQUIRED(0x2)
[void][NyangCost.W]::SetThreadExecutionState([uint32]2147483651)

$hw = [IntPtr]$Hwnd
$wtPid = [uint32]0
[void][NyangCost.W]::GetWindowThreadProcessId($hw, [ref]$wtPid)
if ($wtPid -eq 0) { throw "창 $Hwnd 을 찾지 못했습니다" }
$wt = Get-Process -Id $wtPid
$frame = New-Object NyangCost.W+RECT
[void][NyangCost.W]::DwmGetWindowAttribute($hw, 9, [ref]$frame, 16)

# 한 프로세스와 그 자손의 PID. 웹뷰는 실행 파일의 자식(브라우저 프로세스)과 그 자식들이다
function Get-Tree([uint32]$Root) {
    $all = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId)
    $tree = @($Root)
    $queue = New-Object System.Collections.Queue
    $queue.Enqueue($Root)
    while ($queue.Count -gt 0) {
        $p = $queue.Dequeue()
        foreach ($c in $all) {
            if ($c.ParentProcessId -eq $p -and $tree -notcontains $c.ProcessId) { $tree += $c.ProcessId; $queue.Enqueue($c.ProcessId) }
        }
    }
    $tree
}

# 끝난 프로세스의 CPU 시간도 잃지 않도록 PID마다 마지막으로 본 값을 남긴다
$lastCpu = @{}
function Read-Tree([uint32[]]$Pids) {
    $mem = 0.0; $alive = 0
    foreach ($id in $Pids) {
        $p = Get-Process -Id $id -ErrorAction SilentlyContinue
        if (-not $p) { continue }
        $alive++
        $lastCpu[$id] = $p.TotalProcessorTime.TotalSeconds
        $mem += $p.PrivateMemorySize64 / 1MB
    }
    $cpu = 0.0
    foreach ($v in $lastCpu.Values) { $cpu += $v }
    [pscustomobject]@{ Cpu = $cpu; PrivateMB = $mem; Alive = $alive }
}

$samples = New-Object System.Collections.ArrayList
$clock = [Diagnostics.Stopwatch]::StartNew()
function Add-Sample([string]$Phase, $Overlay, $OverlayPid) {
    $wt.Refresh()
    $exeCpu = $null
    if ($OverlayPid) {
        $o = Get-Process -Id $OverlayPid -ErrorAction SilentlyContinue
        if ($o) { $exeCpu = $o.TotalProcessorTime.TotalSeconds }
    }
    $s = [pscustomobject]@{
        Phase = $Phase
        T = [Math]::Round($clock.Elapsed.TotalSeconds, 1)
        WtCpu = $wt.TotalProcessorTime.TotalSeconds
        WtPrivateMB = [Math]::Round($wt.PrivateMemorySize64 / 1MB, 2)
        WtHandles = $wt.HandleCount
        OverlayCpu = if ($Overlay) { [Math]::Round($Overlay.Cpu, 3) } else { $null }
        OverlayExeCpu = if ($null -ne $exeCpu) { [Math]::Round($exeCpu, 3) } else { $null }
        OverlayPrivateMB = if ($Overlay) { [Math]::Round($Overlay.PrivateMB, 1) } else { $null }
        OverlayProcs = if ($Overlay) { $Overlay.Alive } else { $null }
    }
    [void]$samples.Add($s)
    $s
}

# 구간의 첫 표본과 끝 표본으로 CPU 비율(코어 1개 기준, %)과 WT 메모리 변화를 낸다
function Get-Summary([string]$Phase) {
    $p = @($samples | Where-Object { $_.Phase -eq $Phase })
    if ($p.Count -lt 2) { return $null }
    $a = $p[0]; $b = $p[-1]
    $sec = $b.T - $a.T
    $r = [ordered]@{
        Seconds = $sec
        Samples = $p.Count
        WtCpuPercent = [Math]::Round(100 * ($b.WtCpu - $a.WtCpu) / $sec, 3)
        WtPrivateMBStart = $a.WtPrivateMB
        WtPrivateMBEnd = $b.WtPrivateMB
        WtPrivateMBMin = ($p | Measure-Object WtPrivateMB -Minimum).Minimum
        WtPrivateMBMax = ($p | Measure-Object WtPrivateMB -Maximum).Maximum
        WtPrivateMBPerMinute = [Math]::Round(60 * ($b.WtPrivateMB - $a.WtPrivateMB) / $sec, 4)
        WtHandles = "$($a.WtHandles) -> $($b.WtHandles)"
    }
    if ($null -ne $a.OverlayCpu) {
        $r.OverlayCpuPercent = [Math]::Round(100 * ($b.OverlayCpu - $a.OverlayCpu) / $sec, 3)
        $r.OverlayExeCpuPercent = [Math]::Round(100 * ($b.OverlayExeCpu - $a.OverlayExeCpu) / $sec, 3)
        $r.OverlayPrivateMB = "$($a.OverlayPrivateMB) -> $($b.OverlayPrivateMB)"
        $r.OverlayProcs = "$($a.OverlayProcs) -> $($b.OverlayProcs)"
    }
    [pscustomobject]$r
}

function Wait-Phase([string]$Phase, [double]$Seconds, [scriptblock]$Read) {
    $end = $clock.Elapsed.TotalSeconds + $Seconds
    while ($true) {
        $s = & $Read
        Write-Host ("{0} t={1}s wt={2:N2}MB overlayCpu={3}" -f $Phase, $s.T, $s.WtPrivateMB, $s.OverlayCpu)
        $left = $end - $clock.Elapsed.TotalSeconds
        if ($left -le 0.5) { break }
        Start-Sleep -Milliseconds ([int](1000 * [Math]::Min($IntervalSeconds, $left)))
    }
}

# 1. 기준: 오버레이 없이
Wait-Phase 'baseline' (60 * $BaselineMinutes) { Add-Sample 'baseline' $null $null }

# 2. 오버레이를 이 창에만 붙여 띄운다
$logDir = Join-Path ([IO.Path]::GetTempPath()) "nyang-cost-$Label-$PID"
New-Item -ItemType Directory -Force $logDir | Out-Null
$errLog = Join-Path $logDir 'overlay.err.log'
if ($BeforeStart) { & ([scriptblock]::Create($BeforeStart)); Start-Sleep -Seconds 2 }
$env:NYANG_ONLY_HWND = "$Hwnd"
$overlay = Start-Process -FilePath $Exe -ArgumentList "--log-dir `"$logDir`"" -RedirectStandardError $errLog -RedirectStandardOutput (Join-Path $logDir 'overlay.out.log') -PassThru -WindowStyle Hidden
Remove-Item Env:NYANG_ONLY_HWND
if ($AfterStart) { Start-Sleep -Seconds 5; & ([scriptblock]::Create($AfterStart)) }
Start-Sleep -Seconds $WarmupSeconds
try {
    $tree = Get-Tree ([uint32]$overlay.Id)
    Wait-Phase 'overlay' (60 * $Minutes) {
        $tree = Get-Tree ([uint32]$overlay.Id)
        Add-Sample 'overlay' (Read-Tree $tree) $overlay.Id
    }
} finally {
    & taskkill.exe /PID $overlay.Id /T /F | Out-Null
}

$log = @(Get-Content $errLog -Encoding UTF8 -ErrorAction SilentlyContinue | ForEach-Object { [string]$_ })
$roomsLines = @(Get-Content (Join-Path $logDir 'broker.jsonl') -Encoding UTF8 -ErrorAction SilentlyContinue | Where-Object { $_ -match '"type":"rooms"' })
$result = [ordered]@{
    Date = (Get-Date).ToString('yyyy-MM-dd HH:mm')
    Label = $Label
    Environment = [ordered]@{
        WtVersion = $wt.MainModule.FileVersionInfo.ProductVersion
        WtPid = $wtPid
        Dpi = [NyangCost.W]::GetDpiForWindow($hw)
        Frame = '{0},{1},{2}x{3}' -f $frame.L, $frame.T, ($frame.R - $frame.L), ($frame.B - $frame.T)
        LogicalCores = [Environment]::ProcessorCount
        OverlayExe = (Get-Item $Exe).Name
        OverlayExeWritten = (Get-Item $Exe).LastWriteTime.ToString('yyyy-MM-dd HH:mm')
        WarmupSeconds = $WarmupSeconds
        IntervalSeconds = $IntervalSeconds
        BeforeStart = $BeforeStart
        AfterStart = $AfterStart
    }
    Baseline = Get-Summary 'baseline'
    Overlay = Get-Summary 'overlay'
    Refinds = @($log | Where-Object { $_ -match '다시 찾았습니다' }).Count
    RoomsMessages = $roomsLines.Count
    OverlayLog = $log
    Samples = $samples
}
$result | ConvertTo-Json -Depth 6 | Set-Content -Path $Json -Encoding UTF8
Write-Host "기록: $Json"
$result.Baseline | Format-List | Out-String | Write-Host
$result.Overlay | Format-List | Out-String | Write-Host
