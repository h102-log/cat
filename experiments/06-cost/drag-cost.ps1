# 고양이 끌기의 비용(specs/2026-12-05-cat-drag.md A13): 오버레이를 테스트 창에만 붙여 띄우고, 마우스를 가만둔 구간·움직이는 구간·고양이를 쥐고 끄는 구간의 CPU를 잰다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File drag-cost.ps1 -Exe <nyang-overlay.exe> -Hwnd <테스트 WT 창 핸들(10진수)>
#         [-Seconds 30] [-WarmupSeconds 75] [-Json results-drag-cost.json]
#         [-MoveHz 125] [-FastHz 1000] [-SessionIds <그 창에 이미 떠 있는 Claude Code 세션 id들>]
# 구간: still(주입 없음) → move(초당 MoveHz회로 원을 그림) → move-outside(초당 MoveHz회, 고양이 구역 밖) → move-fast(초당 FastHz회)
#       → drag(첫 방의 고양이를 쥐고 초당 MoveHz회로 원을 그림).
#       원은 첫 방의 가운데를 2초에 한 바퀴 돈다. 그 아래쪽 일부는 고양이 구역(칸을 사방으로 한 칸 넓힌 곳)을 지난다.
#       move-outside의 원은 방 위쪽 절반 안이라 구역에 들지 않는다(specs/2026-12-06-cursor-proximity.md A12에서 더함).
#       커서 따라오기(specs/2026-12-06-cursor-follow.md D1)부터는 구역이 방 전체라 이 원도 구역 안이다. 이름은 견주려고 그대로 둔다.
#       앞의 WarmupSeconds는 쉬는 고양이가 멈출 때(1분)까지 기다리는 시간이다. 그 뒤 사람의 입력이 1.5초 멎기를 기다린 뒤 넣는다.
#       results-drag-cost-64hz.json은 이동 사이를 Sleep(8)로 쉬던 첫 실행의 기록이다(실제로는 초당 64회만 보내졌다).
# 전제: 테스트 창은 사용자의 WT와 다른 프로세스(포터블 WT)이고 방의 고양이는 처음 기본 자리(아랫변 가운데)에 있다.
#       오버레이는 NYANG_ONLY_HWND로 그 창에만 붙이고 --settings를 주어 저장한 주소·자리를 읽지도 쓰지도 않게 한다. 끝나면 이 스크립트가 띄운 프로세스 트리만 끝낸다.
#       실제 커서를 움직이고 왼쪽 단추를 누른다(SendInput). 재는 동안 사람은 마우스를 건드리지 않는다.
#       세션이 없는 방의 고양이는 수면(A1)이라 커서에 반응하지 않는다. -SessionIds를 주면 새로 띄운 오버레이에 그 세션마다
#       UserPromptSubmit과 Stop을 보내 늦은 handshake로 방과 짝짓고 쉬는(A2) 고양이로 잰다(zoomies-cost.ps1과 같은 방법).
#       WEBVIEW2_USER_DATA_FOLDER를 따로 준다. 주지 않으면 같은 PC에 떠 있는 다른 오버레이의 웹뷰 브라우저 프로세스에 얹혀
#       실행 파일 몫만 재어진다(zoomies-cost.ps1).
#       테스트 창은 활성화하지 않고 맨 위로만 올린다. 끝나면 맨 아래로 내리고 커서를 처음 자리로 되돌린다.
# CPU는 코어 1개 기준(CPU 시간 / 경과 시간)이다. 오버레이는 실행 파일과 그 자손(웹뷰) 프로세스 전체의 합과 실행 파일만을 따로 적는다(measure-overlay.ps1과 같은 기준).
param(
    [Parameter(Mandatory)][string]$Exe,
    [Parameter(Mandatory)][long]$Hwnd,
    [int]$Seconds = 30,
    [int]$WarmupSeconds = 75,
    [int]$MoveHz = 125,
    [int]$FastHz = 1000,
    [string[]]$SessionIds = @(),
    [string]$Json
)

$ErrorActionPreference = 'Stop'
# [이유] powershell -File로 넘긴 a,b는 문자열 하나로 들어온다
$SessionIds = @($SessionIds | ForEach-Object { $_ -split ',' } | Where-Object { $_ })
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Json) { $Json = Join-Path $here 'results-drag-cost.json' }

if (-not ('NyangDragCost.M' -as [type])) { Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Diagnostics;
namespace NyangDragCost {
public static class M {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public UIntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public MOUSEINPUT mi; }
  [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO i);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int cb);
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
  [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint ms);

  public static void Aware() { SetProcessDpiAwarenessContext(new IntPtr(-4)); }
  // 마지막 입력(주입한 것도 포함) 뒤로 지난 초
  public static double IdleSeconds() { var i = new LASTINPUTINFO(); i.cbSize = 8; GetLastInputInfo(ref i); return unchecked((uint)Environment.TickCount - i.dwTime) / 1000.0; }
  public static int[] Cursor() { POINT p; GetCursorPos(out p); return new[] { p.X, p.Y }; }
  public static uint PidOf(long h) { uint p; GetWindowThreadProcessId(new IntPtr(h), out p); return p; }
  public static int[] Frame(long h) { RECT r; DwmGetWindowAttribute(new IntPtr(h), 9, out r, 16); return new[] { r.L, r.T, r.R - r.L, r.B - r.T }; }
  public static long RootAt(int x, int y) { POINT p; p.X = x; p.Y = y; return GetAncestor(WindowFromPoint(p), 2).ToInt64(); }
  // 활성화하지 않고 z-order만 바꾼다(SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
  public static void Raise(long h) { SetWindowPos(new IntPtr(h), new IntPtr(-1), 0, 0, 0, 0, 0x13); SetWindowPos(new IntPtr(h), new IntPtr(-2), 0, 0, 0, 0, 0x13); }
  public static void Lower(long h) { SetWindowPos(new IntPtr(h), new IntPtr(1), 0, 0, 0, 0, 0x13); }
  // 그 프로세스의 창 가운데 제목이 title인 것
  public static long WindowOf(uint pid, string title) {
    long found = 0;
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p == pid) { var s = new StringBuilder(256); GetWindowTextW(h, s, 256); if (s.ToString() == title) { found = h.ToInt64(); return false; } }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  static void Send(uint flags, int dx, int dy) {
    var input = new INPUT[1]; input[0].type = 0; input[0].mi.dx = dx; input[0].mi.dy = dy; input[0].mi.dwFlags = flags;
    SendInput(1, input, Marshal.SizeOf(typeof(INPUT)));
  }
  // 가상 화면 전체 기준의 절대 좌표로 옮긴다(MOVE | ABSOLUTE | VIRTUALDESK)
  public static void MoveTo(int x, int y) {
    int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
    Send(0x0001 | 0x8000 | 0x4000, (int)Math.Ceiling((x - vx) * 65536.0 / vw), (int)Math.Ceiling((y - vy) * 65536.0 / vh));
  }
  public static void Down() { Send(0x0002, 0, 0); }
  public static void Up() { Send(0x0004, 0, 0); }
  public static void Glide(int x, int y, int steps, int stepMs) {
    var from = Cursor();
    timeBeginPeriod(1);
    try { for (int i = 1; i <= steps; i++) { MoveTo(from[0] + (x - from[0]) * i / steps, from[1] + (y - from[1]) * i / steps); Thread.Sleep(stepMs); } }
    finally { timeEndPeriod(1); }
  }
  // seconds 동안 (cx, cy)를 2초에 한 바퀴 돌며 초당 hz회 이동을 보낸다. 보낸 이동 수를 낸다.
  // 이동 사이는 Sleep 없이 시계만 보며 기다린다. 창이 가려진 프로세스의 Sleep(8)은 15.6ms마다 깨어나 초당 64회밖에 보내지 못했다(2026-12-05)
  public static int Circle(int cx, int cy, int radius, double seconds, int hz) {
    int n = 0; var clock = Stopwatch.StartNew(); double next = 0;
    while (clock.Elapsed.TotalSeconds < seconds) {
      double a = clock.Elapsed.TotalSeconds * Math.PI;
      MoveTo(cx + (int)(radius * Math.Cos(a)), cy + (int)(radius * Math.Sin(a)));
      n++;
      next += 1000.0 / hz;
      while (clock.Elapsed.TotalMilliseconds < next) { Thread.SpinWait(50); }
    }
    return n;
  }
  public static int Post(string url, string token, string body) {
    var req = (System.Net.HttpWebRequest)System.Net.WebRequest.Create(url);
    req.Method = "POST"; req.Proxy = null; req.Timeout = 2000; req.ContentType = "application/json"; req.Headers["X-Nyang-Token"] = token;
    var bytes = Encoding.UTF8.GetBytes(body);
    using (var s = req.GetRequestStream()) s.Write(bytes, 0, bytes.Length);
    using (var res = (System.Net.HttpWebResponse)req.GetResponse()) return (int)res.StatusCode;
  }
}
}
'@ }
[NyangDragCost.M]::Aware()

$wtPid = [NyangDragCost.M]::PidOf($Hwnd)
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

$clock = [Diagnostics.Stopwatch]::StartNew()
# 지금의 CPU 시간: 오버레이 트리의 프로세스별, WT
function Read-Cpu($Overlay) {
    $tree = Get-Tree ([uint32]$Overlay.Id)
    $procs = @{}
    foreach ($id in $tree.Keys) {
        $p = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue
        if ($p) { $procs[$id] = [pscustomobject]@{ Kind = $tree[$id]; Cpu = $p.TotalProcessorTime.TotalSeconds } }
    }
    $wt.Refresh()
    [pscustomobject]@{ T = $clock.Elapsed.TotalSeconds; Procs = $procs; Wt = $wt.TotalProcessorTime.TotalSeconds }
}

# 두 번 읽은 값의 차이를 코어 1개 기준 %로 낸다
function Compare-Cpu($A, $B) {
    $sec = $B.T - $A.T
    $total = 0.0; $exe = 0.0
    $kinds = @{}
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

# 오버레이가 쓰는 broker.jsonl의 rooms 줄(이 창). 오버레이가 연 채로 읽는다
function Read-Rooms([string]$LogDir) {
    $path = Join-Path $LogDir 'broker.jsonl'
    if (-not (Test-Path $path)) { return @() }
    $fs = New-Object IO.FileStream($path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
    try { $text = (New-Object IO.StreamReader($fs, [Text.Encoding]::UTF8)).ReadToEnd() } finally { $fs.Dispose() }
    @($text -split "`n" | Where-Object { $_ -match '"type":"rooms"' } | ForEach-Object { $_ | ConvertFrom-Json } | Where-Object { $_.state.window -eq $Hwnd })
}

$logDir = Join-Path ([IO.Path]::GetTempPath()) "nyang-drag-cost-$PID"
New-Item -ItemType Directory -Force $logDir | Out-Null
[NyangDragCost.M]::Raise($Hwnd)
$env:NYANG_ONLY_HWND = "$Hwnd"
$env:NYANG_DATA_DIR = (Join-Path $logDir 'data')
$env:WEBVIEW2_USER_DATA_FOLDER = (Join-Path $logDir 'webview')
# --settings를 주면 오버레이가 실행마다 새 주소로 뜨고 hook 설치를 묻지 않으며, 놓은 자리도 저장하지 않는다(specs/2026-12-05-cat-drag.md D8)
$overlayArgs = "--log-dir `"$logDir`" --settings `"$(Join-Path $logDir 'claude-settings.json')`""
$overlay = Start-Process -FilePath $Exe -ArgumentList $overlayArgs -RedirectStandardError (Join-Path $logDir 'overlay.err.log') -RedirectStandardOutput (Join-Path $logDir 'overlay.out.log') -PassThru -WindowStyle Hidden
Remove-Item Env:NYANG_ONLY_HWND, Env:NYANG_DATA_DIR, Env:WEBVIEW2_USER_DATA_FOLDER

$down = $false
$cursor0 = [NyangDragCost.M]::Cursor()
$phases = [ordered]@{}
$paired = @()
try {
    if ($SessionIds.Count -gt 0) {
        $settingsPath = Join-Path $logDir 'claude-settings.json'
        for ($i = 0; $i -lt 40 -and -not (Test-Path $settingsPath); $i++) { Start-Sleep -Milliseconds 250 }
        # 오버레이가 파일을 다 쓰기 전에 읽지 않도록 조금 더 기다린다
        Start-Sleep -Milliseconds 800
        $hook = (Get-Content $settingsPath -Raw | ConvertFrom-Json).hooks.Stop[0].hooks[0]
        # [이유] 브로커가 그 창의 방을 알기 전에 깨우면 늦은 handshake가 빈 방을 찾지 못해 표식을 쓰지 않는다(marked: false)
        for ($i = 0; $i -lt 80; $i++) {
            $known = @(Read-Rooms $logDir | Where-Object { @($_.state.rooms).Count -gt 0 })
            if ($known.Count -gt 0) { break }
            Start-Sleep -Milliseconds 250
        }
        Start-Sleep -Milliseconds 500
        foreach ($id in $SessionIds) {
            foreach ($name in 'UserPromptSubmit', 'Stop') {
                [void][NyangDragCost.M]::Post($hook.url, $hook.headers.'X-Nyang-Token', ('{"session_id":"' + $id + '","hook_event_name":"' + $name + '"}'))
                Start-Sleep -Milliseconds 1500
            }
        }
        # 늦은 handshake로 방과 짝지어진 세션
        for ($i = 0; $i -lt 40; $i++) {
            $path = Join-Path $logDir 'broker.jsonl'
            $fs = New-Object IO.FileStream($path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
            try { $text = (New-Object IO.StreamReader($fs, [Text.Encoding]::UTF8)).ReadToEnd() } finally { $fs.Dispose() }
            $paired = @($text -split "`n" | Where-Object { $_ -match '"type":"session"' } | ForEach-Object { ($_ | ConvertFrom-Json).state } |
                Where-Object { $_.pane -and $SessionIds -contains $_.session_id } | ForEach-Object { $_.session_id } | Sort-Object -Unique)
            if ($paired.Count -eq $SessionIds.Count) { break }
            Start-Sleep -Milliseconds 500
        }
        Write-Host "짝지어진 세션 $($paired.Count)/$($SessionIds.Count)"
    }
    Write-Host "쉬는 고양이가 멈출 때까지 $WarmupSeconds 초 기다립니다"
    Start-Sleep -Seconds $WarmupSeconds
    $rooms = @(Read-Rooms $logDir)
    if ($rooms.Count -eq 0 -or @($rooms[-1].state.rooms).Count -eq 0) { throw '방이 없습니다' }
    $room = @($rooms[-1].state.rooms)[0]
    if ($room.at) { throw '첫 방의 고양이가 기본 자리에 있지 않습니다' }
    $frame = [NyangDragCost.M]::Frame($Hwnd)
    $overlayWindow = [NyangDragCost.M]::WindowOf([uint32]$overlay.Id, 'nyang-overlay')
    $dpi = [NyangDragCost.M]::GetDpiForWindow([IntPtr]$overlayWindow)
    # 칸 크기와 기본 자리: overlay/src/place.rs의 scale·home과 같은 식
    $size = 48 * [Math]::Max(1, [int][Math]::Floor(($dpi + 48) / 96))
    $cx = $frame[0] + $room.rect.x + [int]($room.rect.w / 2); $cy = $frame[1] + $room.rect.y + [int]($room.rect.h / 2)
    $radius = [Math]::Max(20, [Math]::Min(250, [int]([Math]::Min($room.rect.w, $room.rect.h) / 2) - $size))
    $catX = $frame[0] + $room.rect.x + [int][Math]::Floor(($room.rect.w - $size) * 0.5) + [int]($size / 2)
    $catY = $frame[1] + $room.rect.y + ($room.rect.h - $size) + [int]($size / 2)
    # 구역 밖의 원: 방 위쪽 절반 안. 구역 위쪽 변은 칸 위로 한 칸(overlay/src/place.rs의 zone)
    $cyOut = $frame[1] + $room.rect.y + [int]($room.rect.h / 4)
    $radiusOut = [Math]::Max(10, [Math]::Min($radius, [int]($room.rect.h / 4) - 10))
    if ($cyOut + $radiusOut -ge $frame[1] + $room.rect.y + $room.rect.h - 2 * $size) { throw '방이 낮아 구역 밖의 원을 그릴 수 없습니다' }
    foreach ($point in @(@($cx, $cy), @($catX, $catY), @($cx, $cyOut))) {
        if ([NyangDragCost.M]::RootAt($point[0], $point[1]) -ne $Hwnd) { throw "테스트 창이 $($point -join ',')에서 다른 창에 가려 있습니다" }
    }

    function Measure-Phase([string]$Name, [scriptblock]$Action) {
        Write-Host "$Name ..."
        # 넣기 직전에 테스트 창이 그 자리에 보이는지 다시 본다(사용자가 검증 중에 창을 최소화한 적이 있다)
        if ([NyangDragCost.M]::RootAt($cx, $cy) -ne $Hwnd) { throw "$Name 직전에 테스트 창이 가려졌거나 최소화돼 넣지 않았습니다" }
        $linesBefore = @(Read-Rooms $logDir).Count
        $foreground = ([NyangDragCost.M]::GetForegroundWindow().ToInt64() -eq $Hwnd)
        $a = Read-Cpu $overlay
        $moves = & $Action
        $b = Read-Cpu $overlay
        $r = Compare-Cpu $a $b
        $r.InjectedMoves = $moves
        $r.InjectedMovesPerSecond = if ($moves) { [Math]::Round($moves / $Seconds, 1) } else { 0 }
        $after = @(Read-Rooms $logDir | Select-Object -Skip $linesBefore)
        $r.RoomsMessages = $after.Count
        $r.RoomsMessagesPerSecond = [Math]::Round($after.Count / $r.Seconds, 1)
        $r.HeldMessages = @($after | Where-Object { @($_.state.rooms | Where-Object { $_.held }).Count }).Count
        $r.TestWindowForeground = $foreground
        # 주입하지 않은 구간에 사람의 입력이 없었는지: 마지막 입력이 구간보다 오래됐으면 없었던 것이다
        if (-not $moves) { $r.NoInputDuringPhase = ([NyangDragCost.M]::IdleSeconds() -ge $r.Seconds) }
        $phases[$Name] = $r
        Write-Host ("  오버레이 {0}% (실행 파일만 {1}%), 주입한 이동 초당 {2}회, rooms 메시지 초당 {3}회" -f $r.OverlayCpuPercent, $r.OverlayExeCpuPercent, $r.InjectedMovesPerSecond, $r.RoomsMessagesPerSecond)
    }

    Measure-Phase 'still' { Start-Sleep -Seconds $Seconds; 0 }
    # 사람의 입력이 1.5초 멎은 뒤에 넣는다. 90초 안에 멎지 않으면 넣지 않고 끝낸다
    $waited = [Diagnostics.Stopwatch]::StartNew()
    while ([NyangDragCost.M]::IdleSeconds() -lt 1.5) {
        if ($waited.Elapsed.TotalSeconds -gt 90) { throw '사람의 입력이 90초 동안 멎지 않아 넣지 않았습니다' }
        Start-Sleep -Milliseconds 200
    }
    [NyangDragCost.M]::MoveTo($cx + $radius, $cy); Start-Sleep -Milliseconds 100
    Measure-Phase 'move' { [NyangDragCost.M]::Circle($cx, $cy, $radius, $Seconds, $MoveHz) }
    [NyangDragCost.M]::MoveTo($cx + $radiusOut, $cyOut); Start-Sleep -Milliseconds 100
    Measure-Phase 'move-outside' { [NyangDragCost.M]::Circle($cx, $cyOut, $radiusOut, $Seconds, $MoveHz) }
    [NyangDragCost.M]::MoveTo($cx + $radius, $cy); Start-Sleep -Milliseconds 100
    Measure-Phase 'move-fast' { [NyangDragCost.M]::Circle($cx, $cy, $radius, $Seconds, $FastHz) }
    # 고양이 칸 가운데를 눌러 원의 시작점까지 끈 뒤 원을 그린다
    [NyangDragCost.M]::MoveTo($catX, $catY); Start-Sleep -Milliseconds 100
    [NyangDragCost.M]::Down(); $down = $true; Start-Sleep -Milliseconds 100
    [NyangDragCost.M]::Glide($cx + $radius, $cy, 20, 10)
    Measure-Phase 'drag' { [NyangDragCost.M]::Circle($cx, $cy, $radius, $Seconds, $MoveHz) }
    [NyangDragCost.M]::Up(); $down = $false
    Start-Sleep -Milliseconds 500
    $last = @(@(Read-Rooms $logDir)[-1].state.rooms)[0]
} finally {
    if ($down) { [NyangDragCost.M]::Up() }
    [NyangDragCost.M]::MoveTo($cursor0[0], $cursor0[1])
    [NyangDragCost.M]::Lower($Hwnd)
    & taskkill.exe /PID $overlay.Id /T /F | Out-Null
}

$result = [ordered]@{
    Date = (Get-Date).ToString('yyyy-MM-dd HH:mm')
    Environment = [ordered]@{
        WtVersion = $wt.MainModule.FileVersionInfo.ProductVersion
        Dpi = $dpi
        Frame = '{0},{1},{2}x{3}' -f $frame[0], $frame[1], $frame[2], $frame[3]
        Rooms = @($rooms[-1].state.rooms).Count
        LogicalCores = [Environment]::ProcessorCount
        OverlayExe = (Get-Item $Exe).Name
        OverlayExeWritten = (Get-Item $Exe).LastWriteTime.ToString('yyyy-MM-dd HH:mm')
        WarmupSeconds = $WarmupSeconds
        SecondsPerPhase = $Seconds
        CircleRadiusPx = $radius
        OutsideCircle = '{0},{1} r{2}' -f $cx, $cyOut, $radiusOut
        CellPx = $size
        PairedSessions = '{0}/{1}' -f $paired.Count, $SessionIds.Count
    }
    Phases = $phases
    DroppedCat = [ordered]@{ Held = [bool]$last.held; At = if ($last.at) { "$($last.at.x),$($last.at.y)" } else { $null } }
}
$result | ConvertTo-Json -Depth 6 | Set-Content -Path $Json -Encoding UTF8
Write-Host "기록: $Json"
