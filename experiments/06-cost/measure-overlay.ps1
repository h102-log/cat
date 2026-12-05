# 4단계 판정(docs/05의 4.4.1): 오버레이를 띄우지 않은 기준 구간과, 오버레이를 띄운 유휴 구간의 CPU 시간·메모리를 일정 간격으로 적는다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File measure-overlay.ps1 -Exe <nyang-overlay.exe> -Hwnd <테스트 WT 창 핸들(10진수)> -Label <조건 이름>
#         [-BaselineMinutes 5] [-Minutes 30] [-WarmupSeconds 20] [-IntervalSeconds 30] [-Json results-overlay-<조건 이름>.json]
#         [-BeforeStart <명령>] [-AfterStart <명령>] [-Settings <hook 설정 파일>]
#       -BeforeStart는 기준 구간이 끝나고 오버레이를 띄우기 직전에, -AfterStart는 띄우고 5초 뒤에 실행할 PowerShell 명령이다.
#       탭 2개 조건에서 오버레이가 첫 탭의 분할 창을 한 번 본 뒤 둘째 탭으로 옮기는 데 쓴다(오버레이는 보인 적 있는 탭만 탭 머리로 기억한다).
#       -Settings를 주면 오버레이가 그 파일에 hook 설정을 쓴다. idle-window.ps1로 연 분할 창의 세션이 그 파일을 기다렸다가 뜬다.
#       주지 않으면 로그 폴더에 쓴다(쓰는 세션은 없다).
# 기록에는 표본마다 테스트 창이 전경이었는지, 오버레이 구간의 프로세스별·실행 파일 스레드별 CPU, 분할 창과 짝지어진 세션 수가 들어간다.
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
    [string]$AfterStart,
    [string]$Settings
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
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("kernel32.dll")] public static extern IntPtr OpenThread(uint access, bool inherit, uint id);
[DllImport("kernel32.dll")] public static extern int GetThreadDescription(IntPtr h, out IntPtr desc);
[DllImport("kernel32.dll")] public static extern IntPtr LocalFree(IntPtr p);
[DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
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
        Foreground = ([NyangCost.W]::GetForegroundWindow() -eq $hw)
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
        ForegroundSamples = @($p | Where-Object { $_.Foreground }).Count
    }
    if ($null -ne $a.OverlayCpu) {
        $r.OverlayCpuPercent = [Math]::Round(100 * ($b.OverlayCpu - $a.OverlayCpu) / $sec, 3)
        $r.OverlayExeCpuPercent = [Math]::Round(100 * ($b.OverlayExeCpu - $a.OverlayExeCpu) / $sec, 3)
        $r.OverlayPrivateMB = "$($a.OverlayPrivateMB) -> $($b.OverlayPrivateMB)"
        $r.OverlayProcs = "$($a.OverlayProcs) -> $($b.OverlayProcs)"
    }
    [pscustomobject]$r
}

# 오버레이 트리의 프로세스별 CPU 시간(종류는 웹뷰의 --type)과 실행 파일의 스레드별 CPU 시간(이름은 스레드 설명). 구간의 처음과 끝에 찍어 뺀다
function Get-Breakdown([uint32[]]$Pids, [uint32]$ExePid) {
    $procs = @{}
    foreach ($c in @(Get-CimInstance Win32_Process -Property ProcessId, Name, CommandLine | Where-Object { $Pids -contains $_.ProcessId })) {
        $p = Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue
        if (-not $p) { continue }
        $kind = if ($c.ProcessId -eq $ExePid) { 'exe' } elseif ($c.CommandLine -match '--type=(\S+)') {
            $t = $Matches[1]; if ($c.CommandLine -match '--utility-sub-type=(\S+)') { "$t $($Matches[1])" } else { $t }
        } else { 'browser' }
        $procs["$($c.ProcessId)"] = [pscustomobject]@{ Kind = $kind; Cpu = $p.TotalProcessorTime.TotalSeconds }
    }
    $threads = @{}
    $exe = Get-Process -Id $ExePid -ErrorAction SilentlyContinue
    if ($exe) {
        foreach ($t in $exe.Threads) {
            $name = ''
            $h = [NyangCost.W]::OpenThread(0x0800, $false, [uint32]$t.Id)  # THREAD_QUERY_LIMITED_INFORMATION
            if ($h -ne [IntPtr]::Zero) {
                $d = [IntPtr]::Zero
                if ([NyangCost.W]::GetThreadDescription($h, [ref]$d) -ge 0 -and $d -ne [IntPtr]::Zero) {
                    $name = [Runtime.InteropServices.Marshal]::PtrToStringUni($d); [void][NyangCost.W]::LocalFree($d)
                }
                [void][NyangCost.W]::CloseHandle($h)
            }
            $cpu = try { $t.TotalProcessorTime.TotalSeconds } catch { $null }
            $threads["$($t.Id)"] = [pscustomobject]@{ Name = $name; Cpu = $cpu }
        }
    }
    [pscustomobject]@{ T = $clock.Elapsed.TotalSeconds; Procs = $procs; Threads = $threads }
}

# 두 번 찍은 내역의 차이를 코어 1개 기준 %로 낸다. 실행 파일 스레드는 0.01%p 넘게 쓴 것만 남긴다
function Compare-Breakdown($A, $B) {
    $sec = $B.T - $A.T
    $procs = foreach ($k in $B.Procs.Keys) {
        if (-not $A.Procs.ContainsKey($k)) { continue }
        [pscustomobject]@{ Pid = [int]$k; Kind = $B.Procs[$k].Kind; CpuPercent = [Math]::Round(100 * ($B.Procs[$k].Cpu - $A.Procs[$k].Cpu) / $sec, 3) }
    }
    $threads = foreach ($k in $B.Threads.Keys) {
        if (-not $A.Threads.ContainsKey($k) -or $null -eq $B.Threads[$k].Cpu -or $null -eq $A.Threads[$k].Cpu) { continue }
        $v = [Math]::Round(100 * ($B.Threads[$k].Cpu - $A.Threads[$k].Cpu) / $sec, 3)
        if ($v -gt 0.01) { [pscustomobject]@{ Tid = [int]$k; Name = $B.Threads[$k].Name; CpuPercent = $v } }
    }
    [ordered]@{
        Seconds = [Math]::Round($sec, 1)
        Processes = @($procs | Sort-Object CpuPercent -Descending)
        ExeThreads = @($threads | Sort-Object CpuPercent -Descending)
    }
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
# --settings는 늘 준다. 그래야 오버레이가 전처럼 실행마다 새 주소로 뜨고, hook을 설치할지 묻는 상자도 띄우지 않는다(specs/2026-12-05-overlay-install-tray.md D7)
if (-not $Settings) { $Settings = Join-Path $logDir 'claude-settings.json' }
$overlayArgs = "--log-dir `"$logDir`" --settings `"$Settings`""
$overlay = Start-Process -FilePath $Exe -ArgumentList $overlayArgs -RedirectStandardError $errLog -RedirectStandardOutput (Join-Path $logDir 'overlay.out.log') -PassThru -WindowStyle Hidden
Remove-Item Env:NYANG_ONLY_HWND
if ($AfterStart) { Start-Sleep -Seconds 5; & ([scriptblock]::Create($AfterStart)) }
Start-Sleep -Seconds $WarmupSeconds
try {
    $tree = Get-Tree ([uint32]$overlay.Id)
    $breakdownStart = Get-Breakdown $tree $overlay.Id
    Wait-Phase 'overlay' (60 * $Minutes) {
        $tree = Get-Tree ([uint32]$overlay.Id)
        Add-Sample 'overlay' (Read-Tree $tree) $overlay.Id
    }
    $breakdown = Compare-Breakdown $breakdownStart (Get-Breakdown (Get-Tree ([uint32]$overlay.Id)) $overlay.Id)
} finally {
    & taskkill.exe /PID $overlay.Id /T /F | Out-Null
}

$log = @(Get-Content $errLog -Encoding UTF8 -ErrorAction SilentlyContinue | ForEach-Object { [string]$_ })
$brokerLines = @(Get-Content (Join-Path $logDir 'broker.jsonl') -Encoding UTF8 -ErrorAction SilentlyContinue)
$roomsLines = @($brokerLines | Where-Object { $_ -match '"type":"rooms"' })
# 세션마다 마지막 session 메시지의 pane이 비지 않았으면 짝지어진 것이다
$lastSession = @{}
foreach ($line in $brokerLines) {
    if ($line -notmatch '"type":"session"') { continue }
    $s = ($line | ConvertFrom-Json).state
    $lastSession[$s.session_id] = $s
}
$sessions = @($lastSession.Values)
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
    Sessions = $sessions.Count
    PairedSessions = @($sessions | Where-Object { $null -ne $_.pane }).Count
    Breakdown = $breakdown
    OverlayLog = $log
    Samples = $samples
}
$result | ConvertTo-Json -Depth 6 | Set-Content -Path $Json -Encoding UTF8
Write-Host "기록: $Json"
$result.Baseline | Format-List | Out-String | Write-Host
$result.Overlay | Format-List | Out-String | Write-Host
