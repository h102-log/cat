# 유휴 비용 측정(specs/2026-12-04-overlay-idle-cpu.md D2)의 테스트 창을 연다: 포터블 WT에 분할 창 2×2를 열고,
# 분할 창마다 idle-session.ps1을 띄운 뒤 창 경계를 -Frame에 맞춘다. 창 핸들과 WT 프로세스 ID를 출력한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File idle-window.ps1 -Wt <포터블 wt.exe> -Settings <hook 설정 파일> -Dir <작업 폴더>
#         [-Window nyang-cost] [-Frame 298,200,1734,1207]
# 전제: -Wt는 사용자가 쓰는 WT와 다른 프로세스가 되는 포터블 사본이다(experiments/09-tab-heads/README.md "환경").
param(
    [Parameter(Mandatory)][string]$Wt,
    [Parameter(Mandatory)][string]$Settings,
    [Parameter(Mandatory)][string]$Dir,
    [string]$Window = 'nyang-cost',
    [int[]]$Frame = @(298, 200, 1734, 1207)
)
$ErrorActionPreference = 'Stop'
if (-not ('NyangIdle.W' -as [type])) { Add-Type -Namespace NyangIdle -Name W -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
[DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool repaint);
[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int cb);
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
'@ }
[void][NyangIdle.W]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))

$wtDir = Split-Path -Parent (Resolve-Path $Wt)
function Get-TestWindows {
    $pids = @(Get-CimInstance Win32_Process -Filter "Name='WindowsTerminal.exe'" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($wtDir) } | ForEach-Object { $_.ProcessId })
    if ($pids.Count -eq 0) { return @() }
    @(Get-Process -Id $pids -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [pscustomobject]@{ Hwnd = [long]$_.MainWindowHandle; Pid = $_.Id } })
}
$before = @(Get-TestWindows | ForEach-Object { $_.Hwnd })

# [이유] 오버레이를 띄우기 전이라 세션은 hook 설정 파일이 생길 때까지 기다린다(idle-session.ps1). 남은 파일이 있으면 지난 측정의 포트를 쓰게 되므로 지운다.
Remove-Item $Settings -ErrorAction SilentlyContinue
$session = Join-Path $PSScriptRoot 'idle-session.ps1'
$pane = @('powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $session, '-Settings', $Settings, '-Dir', $Dir)
# 2×2: 왼쪽 위 → 오른쪽(세로 분할) → 오른쪽 아래 → 왼쪽으로 옮겨 왼쪽 아래. move-focus가 없으면 3+1 배치가 된다(뼈대 스펙 R12)
& $Wt -w $Window new-tab --title p1 @pane ';' split-pane -V --title p2 @pane ';' split-pane -H --title p4 @pane ';' move-focus left ';' split-pane -H --title p3 @pane

$hwnd = $null
for ($i = 0; $i -lt 40 -and -not $hwnd; $i++) {
    Start-Sleep -Milliseconds 250
    $hwnd = Get-TestWindows | Where-Object { $before -notcontains $_.Hwnd } | Select-Object -First 1
}
if (-not $hwnd) { throw '테스트 창을 찾지 못했습니다' }
Start-Sleep -Seconds 1

# 창 경계(DWM 확장 프레임)를 -Frame에 맞춘다. GetWindowRect에는 보이지 않는 크기 조절 테두리가 더 붙어 있다
$h = [IntPtr]$hwnd.Hwnd
$win = New-Object NyangIdle.W+RECT; $ext = New-Object NyangIdle.W+RECT
[void][NyangIdle.W]::GetWindowRect($h, [ref]$win)
[void][NyangIdle.W]::DwmGetWindowAttribute($h, 9, [ref]$ext, 16)
$l = $ext.L - $win.L; $t = $ext.T - $win.T; $r = $win.R - $ext.R; $b = $win.B - $ext.B
[void][NyangIdle.W]::MoveWindow($h, $Frame[0] - $l, $Frame[1] - $t, $Frame[2] + $l + $r, $Frame[3] + $t + $b, $true)
Start-Sleep -Milliseconds 500
[void][NyangIdle.W]::DwmGetWindowAttribute($h, 9, [ref]$ext, 16)
[pscustomobject]@{ Hwnd = $hwnd.Hwnd; Pid = $hwnd.Pid; Frame = '{0},{1},{2}x{3}' -f $ext.L, $ext.T, ($ext.R - $ext.L), ($ext.B - $ext.T) }
