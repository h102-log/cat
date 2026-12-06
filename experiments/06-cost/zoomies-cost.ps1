# 우다다 동안의 비용(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2): 오버레이를 테스트 창에만 붙여 띄우고,
# 쉬는 구간과 고양이 한 마리가 우다다하는 구간의 CPU를 잰다. 마우스·키보드 입력은 넣지 않는다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File zoomies-cost.ps1 -Exe <nyang-overlay.exe> -Hwnd <테스트 WT 창 핸들(10진수)>
#         -Settings <hook 설정 파일> [-SessionId <그 창에 이미 떠 있는 Claude Code 세션의 id>] [-Seconds 20] [-Json results-zoomies-cost.json]
# 구간: resting(보내는 것 없음) → zoomies-1 → zoomies-2. 우다다는 이 오버레이의 hook 주소에 PreToolUse를 직접 보내 만든다
#       (소음은 한 번에 15 오르고 초당 5 내리며 30 이상이면 우다다. 처음에 7번, 그 뒤 2.5초마다 한 번). 세션에는 아무것도 치지 않는다.
# 전제: 테스트 창은 사용자의 WT와 다른 프로세스(포터블 WT)이고, 분할 창 가운데 적어도 하나가 idle-session.ps1로 -Settings 파일을
#       기다린다(idle-window.ps1). -SessionId 없이 부르면 오버레이가 설정 파일을 쓴 뒤 뜨는 세션 가운데 처음 알려진 것을 쓰고 그 id를 출력한다.
#       같은 창에서 다른 빌드를 이어서 잴 때는 그 id를 -SessionId로 준다. 새로 띄운 오버레이는 이미 떠 있는 세션을 모르므로
#       UserPromptSubmit을 한 번 보내 늦은 handshake로 방과 짝짓고 곧바로 Stop을 보낸다(방과 짝지어지지 않은 새 세션도 같다).
#       오버레이는 NYANG_ONLY_HWND로 그 창에만 붙이고 --settings를 주어 저장한 주소·자리를 읽지도 쓰지도 않게 한다.
#       WEBVIEW2_USER_DATA_FOLDER를 따로 준다. 주지 않으면 같은 PC에 떠 있는 다른 오버레이의 웹뷰 브라우저 프로세스에 얹혀
#       이 오버레이의 자손에 웹뷰가 없고 실행 파일 몫만 재어진다(2026-12-06).
#       테스트 창은 활성화하지 않고 다시 보이게 해 맨 위로만 올린다. 끝나면 활성화 없이 최소화하고 이 스크립트가 띄운 프로세스 트리만 끝낸다.
# CPU는 코어 1개 기준(CPU 시간 / 경과 시간)이다. 오버레이는 실행 파일과 그 자손(웹뷰) 프로세스 전체의 합과 실행 파일만을 따로 적는다(measure-overlay.ps1과 같은 기준).
param(
    [Parameter(Mandatory)][string]$Exe,
    [Parameter(Mandatory)][long]$Hwnd,
    [Parameter(Mandatory)][string]$Settings,
    [string]$SessionId,
    [int]$Seconds = 20,
    [string]$Json
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Json) { $Json = Join-Path $here 'results-zoomies-cost.json' }

if (-not ('NyangZoomiesCost.M' -as [type])) { Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text; using System.Diagnostics; using System.Net;
namespace NyangZoomiesCost {
public static class M {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO i);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int cb);

  public static Stopwatch Clock = Stopwatch.StartNew();
  public static double Now() { return Clock.Elapsed.TotalMilliseconds; }
  public static void Aware() { SetProcessDpiAwarenessContext(new IntPtr(-4)); }
  // 마지막 입력 뒤로 지난 초
  public static double IdleSeconds() { var i = new LASTINPUTINFO(); i.cbSize = 8; GetLastInputInfo(ref i); return unchecked((uint)Environment.TickCount - i.dwTime) / 1000.0; }
  public static uint PidOf(long h) { uint p; GetWindowThreadProcessId(new IntPtr(h), out p); return p; }
  public static int[] Frame(long h) { RECT r; DwmGetWindowAttribute(new IntPtr(h), 9, out r, 16); return new[] { r.L, r.T, r.R - r.L, r.B - r.T }; }
  public static long RootAt(int x, int y) { POINT p; p.X = x; p.Y = y; return GetAncestor(WindowFromPoint(p), 2).ToInt64(); }
  // 활성화하지 않고 z-order만 바꾼다(SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
  public static void Raise(long h) { SetWindowPos(new IntPtr(h), new IntPtr(-1), 0, 0, 0, 0, 0x13); SetWindowPos(new IntPtr(h), new IntPtr(-2), 0, 0, 0, 0, 0x13); }
  // hook 주소에 사건 하나를 보낸다. 상태 코드를 낸다
  public static int Post(string url, string token, string body) {
    var req = (HttpWebRequest)WebRequest.Create(url);
    req.Method = "POST"; req.Proxy = null; req.Timeout = 2000; req.ContentType = "application/json"; req.Headers["X-Nyang-Token"] = token;
    var bytes = Encoding.UTF8.GetBytes(body);
    using (var s = req.GetRequestStream()) s.Write(bytes, 0, bytes.Length);
    using (var res = (HttpWebResponse)req.GetResponse()) return (int)res.StatusCode;
  }
}
}
'@ }
[NyangZoomiesCost.M]::Aware()
$M = [NyangZoomiesCost.M]

$wtPid = $M::PidOf($Hwnd)
if ($wtPid -eq 0) { throw "창 $Hwnd 을 찾지 못했습니다" }
$wt = Get-Process -Id $wtPid

# 한 프로세스와 그 자손의 PID와 종류(웹뷰의 --type). 웹뷰는 실행 파일의 자식(브라우저 프로세스)과 그 자식들이다
function Get-Tree([uint32]$Root) {
    $all = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CommandLine)
    $tree = [ordered]@{ "$Root" = 'exe' }
    $queue = New-Object System.Collections.Queue
    $queue.Enqueue($Root)
    while ($queue.Count -gt 0) {
        $p = $queue.Dequeue()
        foreach ($c in $all) {
            if ($c.ParentProcessId -ne $p -or $tree.Contains("$($c.ProcessId)")) { continue }
            $tree["$($c.ProcessId)"] = if ($c.CommandLine -match '--type=(\S+)') { $Matches[1] } else { 'browser' }
            $queue.Enqueue($c.ProcessId)
        }
    }
    $tree
}
# 지금의 CPU 시간: 오버레이 트리의 프로세스별, WT
function Read-Cpu($Tree) {
    $procs = @{}
    foreach ($id in $Tree.Keys) {
        $p = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue
        if ($p) { $procs[$id] = [pscustomobject]@{ Kind = $Tree[$id]; Cpu = $p.TotalProcessorTime.TotalSeconds } }
    }
    $wt.Refresh()
    [pscustomobject]@{ T = $M::Now() / 1000; Procs = $procs; Wt = $wt.TotalProcessorTime.TotalSeconds }
}
# 두 번 읽은 값의 차이를 코어 1개 기준 %로 낸다
function Compare-Cpu($A, $B) {
    $sec = $B.T - $A.T
    $total = 0.0; $exe = 0.0; $kinds = @{}
    foreach ($id in $B.Procs.Keys) {
        if (-not $A.Procs.ContainsKey($id)) { continue }
        $d = $B.Procs[$id].Cpu - $A.Procs[$id].Cpu
        $total += $d
        $kind = $B.Procs[$id].Kind
        if ($kind -eq 'exe') { $exe += $d }
        $kinds[$kind] = [double]$kinds[$kind] + $d
    }
    $by = [ordered]@{}
    foreach ($k in ($kinds.Keys | Sort-Object)) { $by[$k] = [Math]::Round(100 * $kinds[$k] / $sec, 3) }
    [ordered]@{
        Seconds = [Math]::Round($sec, 1)
        OverlayCpuPercent = [Math]::Round(100 * $total / $sec, 3)
        OverlayExeCpuPercent = [Math]::Round(100 * $exe / $sec, 3)
        ByProcessKind = $by
        WtCpuPercent = [Math]::Round(100 * ($B.Wt - $A.Wt) / $sec, 3)
    }
}
# 오버레이가 쓰는 broker.jsonl의 session 줄. 오버레이가 연 채로 읽는다
function Read-Sessions([string]$LogDir) {
    $path = Join-Path $LogDir 'broker.jsonl'
    if (-not (Test-Path $path)) { return @() }
    $fs = New-Object IO.FileStream($path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
    try { $text = (New-Object IO.StreamReader($fs, [Text.Encoding]::UTF8)).ReadToEnd() } finally { $fs.Dispose() }
    @($text -split "`n" | Where-Object { $_ -match '"type":"session"' } | ForEach-Object { ($_ | ConvertFrom-Json).state } | Where-Object { -not $SessionId -or $_.session_id -eq $SessionId })
}

$logDir = Join-Path ([IO.Path]::GetTempPath()) "nyang-zoomies-cost-$PID"
New-Item -ItemType Directory -Force $logDir | Out-Null
Remove-Item $Settings -ErrorAction SilentlyContinue
# 활성화하지 않고 다시 보이게 한 뒤(SW_SHOWNOACTIVATE) 맨 위로 올린다
[void]$M::ShowWindow([IntPtr]$Hwnd, 4)
Start-Sleep -Milliseconds 500
$M::Raise($Hwnd)
$env:NYANG_ONLY_HWND = "$Hwnd"
$env:NYANG_DATA_DIR = (Join-Path $logDir 'data')
$env:WEBVIEW2_USER_DATA_FOLDER = (Join-Path $logDir 'webview')
$overlayArgs = "--log-dir `"$logDir`" --settings `"$Settings`""
$overlay = Start-Process -FilePath $Exe -ArgumentList $overlayArgs -RedirectStandardError (Join-Path $logDir 'overlay.err.log') -RedirectStandardOutput (Join-Path $logDir 'overlay.out.log') -PassThru -WindowStyle Hidden
Remove-Item Env:NYANG_ONLY_HWND, Env:NYANG_DATA_DIR, Env:WEBVIEW2_USER_DATA_FOLDER

$result = [ordered]@{ Date = (Get-Date).ToString('yyyy-MM-dd HH:mm') }
$phases = [ordered]@{}
$sent = 0
try {
    for ($i = 0; $i -lt 40 -and -not (Test-Path $Settings); $i++) { Start-Sleep -Milliseconds 250 }
    # 오버레이가 파일을 다 쓰기 전에 읽지 않도록 조금 더 기다린다
    Start-Sleep -Milliseconds 800
    $hook = (Get-Content $Settings -Raw | ConvertFrom-Json).hooks.Stop[0].hooks[0]
    $url = $hook.url; $token = $hook.headers.'X-Nyang-Token'
    function Send-Hook([string]$Name) { [void]$M::Post($url, $token, ('{"session_id":"' + $SessionId + '","hook_event_name":"' + $Name + '"}')) }
    function Wait-Paired([int]$Tries) {
        for ($i = 0; $i -lt $Tries; $i++) {
            $now = @(Read-Sessions $logDir | Where-Object { $_.pane }) | Select-Object -Last 1
            if ($now) { return $now }
            Start-Sleep -Milliseconds 500
        }
    }

    $late = [bool]$SessionId
    if (-not $SessionId) {
        # 설정 파일이 생기면 뜨는 세션 가운데 이 오버레이에 처음 알려진 것
        for ($i = 0; $i -lt 180 -and -not $SessionId; $i++) {
            Start-Sleep -Milliseconds 500
            $first = @(Read-Sessions $logDir) | Select-Object -First 1
            if ($first) { $SessionId = $first.session_id }
        }
        if (-not $SessionId) { throw '세션이 뜨지 않았습니다' }
        Write-Host "세션 $SessionId"
    }
    $paired = if ($late) { $null } else { Wait-Paired 10 }
    if (-not $paired) {
        # 늦은 handshake: 깨우는 hook 하나로 세션을 알리고 방과 짝지어질 때까지 기다린다
        $late = $true
        Send-Hook 'UserPromptSubmit'
        $paired = Wait-Paired 40
        Send-Hook 'Stop'
    }
    if (-not $paired) { throw '세션이 방과 짝지어지지 않았습니다' }
    # 세션이 쉬는 그림이 될 때까지
    Start-Sleep -Seconds 15

    $tree = Get-Tree ([uint32]$overlay.Id)
    if (@($tree.Values | Where-Object { $_ -eq 'renderer' }).Count -eq 0) { throw '오버레이의 자손에 웹뷰 렌더러가 없습니다' }
    $frame = $M::Frame($Hwnd)
    # 테스트 창이 방 하나의 가운데에서 맨 위에 보이는지
    function Test-OnTop { $M::RootAt(($frame[0] + [int]($frame[2] / 4)), ($frame[1] + [int]($frame[3] / 4))) -eq $Hwnd }

    function Measure-Phase([string]$Name, [scriptblock]$Action) {
        Write-Host "$Name ..."
        $a = Read-Cpu $tree
        & $Action
        $b = Read-Cpu $tree
        $r = Compare-Cpu $a $b
        $r.NoInputDuringPhase = ($M::IdleSeconds() -ge $r.Seconds)
        $r.TestWindowOnTop = [bool](Test-OnTop)
        $r.TestWindowForeground = ($M::GetForegroundWindow().ToInt64() -eq $Hwnd)
        $last = @(Read-Sessions $logDir) | Select-Object -Last 1
        $r.ZoomiesAtEnd = [bool]$last.zoomies
        $phases[$Name] = $r
        Write-Host ("  오버레이 {0}% (실행 파일만 {1}%)" -f $r.OverlayCpuPercent, $r.OverlayExeCpuPercent)
    }

    Measure-Phase 'resting' { Start-Sleep -Seconds $Seconds }
    1..7 | ForEach-Object { Send-Hook 'PreToolUse' }
    Send-Hook 'Stop'
    $sent += 7
    Start-Sleep -Milliseconds 1000
    foreach ($round in 1, 2) {
        Measure-Phase "zoomies-$round" {
            $until = $M::Now() + 1000 * $Seconds
            while ($M::Now() -lt $until) { Send-Hook 'PreToolUse'; $script:sent++; Start-Sleep -Milliseconds 2500 }
        }
    }
    Send-Hook 'Stop'

    $result.Environment = [ordered]@{
        WtVersion = $wt.MainModule.FileVersionInfo.ProductVersion
        Frame = '{0},{1},{2}x{3}' -f $frame[0], $frame[1], $frame[2], $frame[3]
        RefreshHz = @(Get-CimInstance Win32_VideoController | ForEach-Object { $_.CurrentRefreshRate })
        LogicalCores = [Environment]::ProcessorCount
        OverlayExe = (Get-Item $Exe).Name
        OverlayExeWritten = (Get-Item $Exe).LastWriteTime.ToString('yyyy-MM-dd HH:mm')
        OverlayProcesses = @($tree.Values)
        SecondsPerPhase = $Seconds
        PreToolUseSent = $sent
        PairedByLateHandshake = $late
    }
} finally {
    # 활성화하지 않고 최소화한다(SW_SHOWMINNOACTIVE)
    [void]$M::ShowWindow([IntPtr]$Hwnd, 7)
    & taskkill.exe /PID $overlay.Id /T /F | Out-Null
}
$result.Phases = $phases
$result | ConvertTo-Json -Depth 6 | Set-Content -Path $Json -Encoding UTF8
Write-Host "기록: $Json"
