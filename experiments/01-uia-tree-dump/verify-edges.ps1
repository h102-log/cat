# 1단계 실험 항목 1 검증: dump.ps1이 낸 TermControl 사각형을 WT 창이 실제로 그린 픽셀과 대조한다.
# 사용: dump.ps1 -Json d.json 실행 후 verify-edges.ps1 -Json d.json -Hwnd 0x21093C [-Png out.png]
# 각 변의 중점에서 경계 바깥 3px | 안쪽 3px 색을 찍고, 실제 색 경계가 UIA 경계에서 몇 px 떨어졌는지(offset) 계산한다.
param([Parameter(Mandatory)][string]$Json, [Parameter(Mandatory)][string]$Hwnd, [string]$Png)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Namespace Nyang -Name Win32 -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
'@
[void][Nyang.Win32]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))  # dump.ps1과 같은 물리 픽셀 좌표계
Add-Type -AssemblyName System.Drawing

$all = Get-Content $Json -Raw -Encoding UTF8 | ConvertFrom-Json
$w = $all | Where-Object { $_.Hwnd -eq $Hwnd }
if (-not $w) { throw "창 $Hwnd 이(가) $Json 에 없음" }
# [이유] 화면 캡처(CopyFromScreen)는 WT가 다른 창에 가려지면 그 창을 찍는다(2026-12-02 실제로 발생).
#        PrintWindow(PW_RENDERFULLCONTENT=2)는 가려져도 WT 창 내용만 그린다. 비트맵 원점은 GetWindowRect의 좌상단.
$hw = [IntPtr][int64]$Hwnd
$wr = New-Object Nyang.Win32+RECT
[void][Nyang.Win32]::GetWindowRect($hw, [ref]$wr)
$ox = $wr.L; $oy = $wr.T
$bmp = New-Object System.Drawing.Bitmap ($wr.R - $wr.L), ($wr.B - $wr.T)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [Nyang.Win32]::PrintWindow($hw, $hdc, 2)
$g.ReleaseHdc($hdc)
if (-not $ok) { throw 'PrintWindow 실패' }

function Get-Px($x, $y) {
    $bx = $x - $ox; $by = $y - $oy
    if ($bx -lt 0 -or $by -lt 0 -or $bx -ge $bmp.Width -or $by -ge $bmp.Height) { return '------' }
    $c = $bmp.GetPixel($bx, $by)
    '{0:X2}{1:X2}{2:X2}' -f $c.R, $c.G, $c.B
}
# $edge: UIA 경계(안쪽 첫 픽셀 또는 바깥 첫 픽셀의 좌표), $dir: 안쪽 방향(+1/-1), $at: 좌표 -> 색
function Measure-Edge([int]$edge, [int]$dir, $at) {
    $inside = if ($dir -gt 0) { $edge } else { $edge - 1 }
    $ref = & $at ($inside + 2 * $dir)
    $actual = $null
    for ($k = 1; $k -ge -3; $k--) {
        if ((& $at ($inside + $k * $dir)) -ne $ref) { $actual = $k + 1; break }
    }
    $strip = (-3..-1 | ForEach-Object { & $at ($inside + $_ * $dir) }) -join ' '
    $strip += ' | ' + ((0..2 | ForEach-Object { & $at ($inside + $_ * $dir) }) -join ' ')
    [pscustomobject]@{ Offset = $actual; Strip = $strip }
}

$worst = 0
$i = 0
foreach ($p in $w.Panes) {
    $i++
    $L, $T, $W_, $H = $p.Rect -split ',' | ForEach-Object { [int]$_ }
    $R = $L + $W_; $B = $T + $H; $cx = $L + [int]($W_ / 2); $cy = $T + [int]($H / 2)
    "#$i name='$($p.Name)' rect=$($p.Rect)"
    $edges = [ordered]@{
        left   = Measure-Edge $L 1 { param($x) Get-Px $x $cy }
        right  = Measure-Edge $R -1 { param($x) Get-Px $x $cy }
        top    = Measure-Edge $T 1 { param($y) Get-Px $cx $y }
        bottom = Measure-Edge $B -1 { param($y) Get-Px $cx $y }
    }
    foreach ($k in $edges.Keys) {
        $e = $edges[$k]
        $o = if ($null -eq $e.Offset) { 'none' } else { $e.Offset }
        if ($null -eq $e.Offset) { $worst = [Math]::Max($worst, 99) } else { $worst = [Math]::Max($worst, [Math]::Abs($e.Offset)) }
        '  {0,-6} offset={1,-4} {2}' -f $k, $o, $e.Strip
    }
}
"worst |offset| = $worst px (합격 기준: 2 이하, none = 경계 근처에 색 변화 없음)"

if ($Png) {
    $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::Magenta), 1
    foreach ($p in $w.Panes) {
        $L, $T, $W_, $H = $p.Rect -split ',' | ForEach-Object { [int]$_ }
        $g.DrawRectangle($pen, $L - $ox, $T - $oy, $W_ - 1, $H - 1)
    }
    $bmp.Save($Png, [System.Drawing.Imaging.ImageFormat]::Png)
    "saved $Png"
}
