# 1단계 실험 항목 5의 남은 것: zoom(창 확대/축소 토글)을 켜고 끌 때 분할 창이 UIA에서 어떻게 보이는지 적는다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File zoom.ps1 -Hwnd <테스트 창 핸들> [-Toggles 6] [-Json results-zoom.json]
# 전제: 테스트 창의 WT 설정에 togglePaneZoom 단축키 ctrl+alt+shift+z가 있고(README "zoom" 절), 테스트 창이 전경이다.
#       단축키는 테스트 창이 전경일 때만 보낸다. 전경이 아니면 보내지 않고 Sent=false로 적는다.
# 토글마다 (1) FindAll로 새로 찾은 TermControl 목록과 (2) 시작할 때 잡아 둔 요소를 다시 읽은 값을 함께 적는다.
param([Parameter(Mandatory)][long]$Hwnd, [int]$Toggles = 6, [int]$SettleMs = 1200, [string]$Json)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
if (-not $Json) { $Json = Join-Path $PSScriptRoot 'results-zoom.json' }
Add-Type -Namespace NyangZoom -Name W -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int cb);
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
'@
[void][NyangZoom.W]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))  # dump.ps1과 같은 물리 픽셀 좌표계
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$termCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'TermControl')
$hw = [IntPtr]$Hwnd
$root = $AE::FromHandle($hw)

# 사각형은 오버레이의 방 좌표와 같게 WT 창 경계(DWMWA_EXTENDED_FRAME_BOUNDS = 9)의 왼쪽 위 기준으로 적는다
function Get-Frame {
    $r = New-Object NyangZoom.W+RECT
    [void][NyangZoom.W]::DwmGetWindowAttribute($hw, 9, [ref]$r, 16)
    $r
}
function Read-Pane($el, $frame) {
    $rid = try { $el.GetRuntimeId() -join '.' } catch { 'ERR' }
    try {
        $c = $el.Current
        $b = $c.BoundingRectangle
        $rect = if ($b.IsEmpty) { 'empty' } else { '{0},{1},{2},{3}' -f ([int]$b.X - $frame.L), ([int]$b.Y - $frame.T), [int]$b.Width, [int]$b.Height }
        [pscustomobject]@{ Rid = $rid; Rect = $rect; Offscreen = $c.IsOffscreen; Focus = $c.HasKeyboardFocus }
    } catch { [pscustomobject]@{ Rid = $rid; Rect = 'ERR'; Offscreen = $null; Focus = $null } }
}
function Find-Panes { @($root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $termCond)) }

# Ctrl+Alt+Shift+Z. 누른 순서의 반대로 뗀다
function Send-ZoomToggle {
    if ([NyangZoom.W]::GetForegroundWindow() -ne $hw) { return $false }
    $keys = 0x11, 0x12, 0x10, 0x5A
    foreach ($k in $keys) { [NyangZoom.W]::keybd_event([byte]$k, 0, 0, [UIntPtr]::Zero) }
    foreach ($k in ($keys[3], $keys[2], $keys[1], $keys[0])) { [NyangZoom.W]::keybd_event([byte]$k, 0, 2, [UIntPtr]::Zero) }
    $true
}

$held = Find-Panes
$steps = New-Object System.Collections.Generic.List[object]
function Add-Step($label, $sent) {
    $frame = Get-Frame
    $fresh = @(Find-Panes | ForEach-Object { Read-Pane $_ $frame })
    $again = @($held | ForEach-Object { Read-Pane $_ $frame })
    $steps.Add([pscustomobject]@{ Step = $label; Sent = $sent; Fresh = $fresh; Held = $again })
    '{0,-10} sent={1,-5} found={2} [{3}]' -f $label, $sent, $fresh.Count, (($fresh | ForEach-Object { "$($_.Rid) $($_.Rect)" }) -join ' | ') | Write-Host
    '{0,-10} held: [{1}]' -f '', (($again | ForEach-Object { "$($_.Rid) $($_.Rect) offscreen=$($_.Offscreen)" }) -join ' | ') | Write-Host
}

Add-Step 'start' $null
foreach ($i in 1..$Toggles) {
    $sent = Send-ZoomToggle
    Start-Sleep -Milliseconds $SettleMs
    Add-Step "toggle-$i" $sent
}

$first = @($steps[0].Fresh | ForEach-Object Rid)
$sameIds = $true
foreach ($s in $steps) { foreach ($p in $s.Fresh) { if ($first -notcontains $p.Rid) { $sameIds = $false } } }
$result = [pscustomobject]@{
    Date           = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    Hwnd           = $Hwnd
    Dpi            = [NyangZoom.W]::GetDpiForWindow($hw)
    Toggles        = $Toggles
    AllSent        = -not ($steps | Where-Object { $_.Sent -eq $false })
    NoNewRuntimeId = $sameIds
    Steps          = $steps
}
$result | ConvertTo-Json -Depth 6 | Set-Content -Path $Json -Encoding UTF8
"allSent=$($result.AllSent) noNewRuntimeId=$sameIds -> $Json"
