# 1단계 실험 항목 1: 열린 WT 창마다 분할 창(TermControl)의 UIA 속성을 출력한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File dump.ps1 [-Json out.json]
param([string]$Json)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Namespace Nyang -Name Win32 -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
'@
# [이유] Windows PowerShell 5.1은 기본이 DPI-unaware라 150% 모니터의 좌표가 축소되어 나온다(2026-12-02 실측).
#        물리 픽셀 좌표를 받으려면 UIA를 부르기 전에 Per-Monitor-V2(-4)로 바꿔야 한다.
if (-not [Nyang.Win32]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))) { Write-Warning 'Per-Monitor-V2 DPI 인식 설정 실패' }

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
function New-ClassCondition($cls) { New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, $cls) }
function Format-Rect($r) { if ($r.IsEmpty) { 'empty' } else { '{0},{1},{2},{3}' -f $r.X, $r.Y, $r.Width, $r.Height } }

$wins = $AE::RootElement.FindAll($Scope::Children, (New-ClassCondition 'CASCADIA_HOSTING_WINDOW_CLASS'))
$result = @(foreach ($w in $wins) {
    $hwnd = [IntPtr]$w.Current.NativeWindowHandle
    $fb = New-Object Nyang.Win32+RECT
    [void][Nyang.Win32]::DwmGetWindowAttribute($hwnd, 9, [ref]$fb, 16)  # 9 = DWMWA_EXTENDED_FRAME_BOUNDS
    $panes = $w.FindAll($Scope::Descendants, (New-ClassCondition 'TermControl'))
    [pscustomobject]@{
        Hwnd        = '0x{0:X}' -f $hwnd.ToInt64()
        Title       = $w.Current.Name
        Dpi         = [Nyang.Win32]::GetDpiForWindow($hwnd)
        FrameBounds = '{0},{1},{2},{3}' -f $fb.L, $fb.T, ($fb.R - $fb.L), ($fb.B - $fb.T)
        Panes       = @(foreach ($p in $panes) {
            $c = $p.Current
            [pscustomobject]@{
                Rect      = Format-Rect $c.BoundingRectangle
                Focus     = $c.HasKeyboardFocus
                Offscreen = $c.IsOffscreen
                Name      = $c.Name
                HelpText  = $c.HelpText
                RuntimeId = $p.GetRuntimeId() -join '.'
            }
        })
    }
})

$f = $AE::FocusedElement.Current
"focused: cls=$($f.ClassName) name='$($f.Name)'"
foreach ($w in $result) {
    "window $($w.Hwnd) dpi=$($w.Dpi) frame=$($w.FrameBounds) panes=$($w.Panes.Count) title='$($w.Title)'"
    $i = 0
    foreach ($p in $w.Panes) {
        $i++
        "  #$i rect=$($p.Rect) focus=$($p.Focus) offscreen=$($p.Offscreen) name='$($p.Name)' help='$($p.HelpText)' rid=$($p.RuntimeId)"
    }
}
if ($Json) { ConvertTo-Json $result -Depth 4 | Set-Content -Encoding UTF8 $Json }
