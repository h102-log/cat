# 1단계 실험 항목 2: 테스트 창을 배율이 다른 모니터 사이로 옮길 때마다 TermControl 사각형을 픽셀과 대조한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File watch.ps1 [-PaneName p1] [-Minutes 5] [-Json out.json]
# 창 위치·DPI가 바뀐 뒤 SettleMs 동안 그대로이면 항목 1의 dump.ps1 → verify-edges.ps1을 실행해 최대 오차를 기록한다.
# -Moves "x,y;x,y"를 주면 대조가 끝날 때마다 창을 다음 좌표(GetWindowRect 기준 좌상단)로 옮기고, 마지막에 원래 자리로 되돌린 뒤 끝낸다.
param([string]$PaneName = 'p1', [double]$Minutes = 5, [int]$SettleMs = 1000, [string]$Moves, [string]$Json)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Namespace Nyang -Name Win32 -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
'@
[void][Nyang.Win32]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]

# 분할 창 Name으로 테스트 창을 찾는다(항목 1의 2×2 창은 p1~p4)
$hwnd = $null
$wtCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'CASCADIA_HOSTING_WINDOW_CLASS')
$paneCond = New-Object System.Windows.Automation.AndCondition(
    (New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'TermControl')),
    (New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $PaneName)))
foreach ($w in $AE::RootElement.FindAll($Scope::Children, $wtCond)) {
    if ($w.FindFirst($Scope::Descendants, $paneCond)) { $hwnd = [IntPtr]$w.Current.NativeWindowHandle; break }
}
if (-not $hwnd) { throw "Name='$PaneName'인 분할 창을 가진 WT 창이 없음" }
$hwndText = '0x{0:X}' -f $hwnd.ToInt64()
$dumpPs = Join-Path $PSScriptRoot '..\01-uia-tree-dump\dump.ps1'
$verifyPs = Join-Path $PSScriptRoot '..\01-uia-tree-dump\verify-edges.ps1'
$tmp = Join-Path $env:TEMP "nyang-exp2-$PID.json"
"watching $hwndText for $Minutes min. 창을 다른 모니터로 옮기고 1초 이상 멈추면 대조합니다."

$queue = New-Object System.Collections.Generic.Queue[string]
if ($Moves) {
    $wr = New-Object Nyang.Win32+RECT
    [void][Nyang.Win32]::GetWindowRect($hwnd, [ref]$wr)
    foreach ($m in ($Moves -split ';') + "$($wr.L),$($wr.T)") { $queue.Enqueue($m) }
    "moves: $($queue.ToArray() -join ' -> ') (마지막은 원래 자리)"
}
$records = New-Object System.Collections.Generic.List[object]
$sw = [Diagnostics.Stopwatch]::StartNew()
$last = $null; $changedAt = 0; $verified = $null
try {
    while ($sw.Elapsed.TotalMinutes -lt $Minutes) {
        $r = New-Object Nyang.Win32+RECT
        [void][Nyang.Win32]::DwmGetWindowAttribute($hwnd, 9, [ref]$r, 16)  # 9 = DWMWA_EXTENDED_FRAME_BOUNDS
        $dpi = [Nyang.Win32]::GetDpiForWindow($hwnd)
        if ($dpi -eq 0) { 'test window closed'; break }
        $state = "dpi=$dpi frame=$($r.L),$($r.T),$($r.R - $r.L),$($r.B - $r.T)"
        $now = $sw.ElapsedMilliseconds
        if ($state -ne $last) { $last = $state; $changedAt = $now }
        elseif ($state -ne $verified -and $now - $changedAt -ge $SettleMs) {
            powershell -NoProfile -ExecutionPolicy Bypass -File $dumpPs -Json $tmp | Out-Null
            $out = @(powershell -NoProfile -ExecutionPolicy Bypass -File $verifyPs -Json $tmp -Hwnd $hwndText)
            $m = $out | Select-String 'worst \|offset\| = (\d+)' | Select-Object -First 1
            $worst = if ($m) { [int]$m.Matches[0].Groups[1].Value } else { $null }
            $bad = @($out | Where-Object { $_ -match 'offset=(none|-?[1-9])' })
            $rec = [pscustomobject]@{ AtSec = [math]::Round($now / 1000, 1); Dpi = $dpi; State = $state; WorstPx = $worst; NonZeroEdges = $bad }
            $records.Add($rec)
            '{0,6}s {1} worst={2}px' -f $rec.AtSec, $state, $worst
            $bad | ForEach-Object { "        $_" }
            $verified = $state
            if ($Moves) {
                if ($queue.Count -eq 0) { break }
                $x, $y = $queue.Dequeue() -split ',' | ForEach-Object { [int]$_ }
                [void][Nyang.Win32]::SetWindowPos($hwnd, [IntPtr]::Zero, $x, $y, 0, 0, 0x15)  # SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE
                '{0,6}s move to {1},{2}' -f [math]::Round($sw.ElapsedMilliseconds / 1000, 1), $x, $y
            }
        }
        Start-Sleep -Milliseconds 250
    }
} finally { Remove-Item $tmp -ErrorAction SilentlyContinue }

''
$records.ToArray() | Group-Object Dpi | ForEach-Object {
    $w = ($_.Group | Measure-Object WorstPx -Maximum).Maximum
    "dpi=$($_.Name): 대조 $($_.Count)회, 최대 오차 ${w}px (합격 기준: 2 이하)"
}
if ($Json) { ConvertTo-Json $records.ToArray() -Depth 4 | Set-Content -Encoding UTF8 $Json }
