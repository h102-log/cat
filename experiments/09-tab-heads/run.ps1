# 4단계 실험 항목 9: 탭 머리(TabItem)를 UIA로 읽을 수 있는지, 탭을 바꾸고 옮기고 닫을 때 어떻게 보이는지 적는다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Hwnd <테스트 창 핸들> -Window <wt 창 이름> [-Wt <wt.exe 경로>]
#         [-OtherX 3900 -OtherY 60] [-Json results.json]
# 전제: 테스트 창은 탭 하나(분할 창 2×2)로 시작하고 전경이다. WT 설정에 moveTab backward 단축키 ctrl+alt+shift+b가 있다(README "재현").
#       단축키(탭 옮기기, F11)는 테스트 창이 전경일 때만 보낸다. 전경이 아니면 보내지 않고 Sent=false로 적는다.
# -OtherX/-OtherY를 주면 창을 그 화면 좌표(배율이 다른 모니터)로 옮겼다가 되돌리며 탭 머리 높이를 적는다.
# 단계마다 (1) FindAll로 새로 찾은 탭 머리·분할 창과 (2) 그전 단계까지 잡아 둔 요소를 다시 읽은 값을 함께 적는다.
param(
    [Parameter(Mandatory)][long]$Hwnd, [Parameter(Mandatory)][string]$Window, [string]$Wt = 'wt',
    [int]$OtherX = [int]::MinValue, [int]$OtherY = 0, [int]$SettleMs = 1500, [string]$Json
)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
if (-not $Json) { $Json = Join-Path $PSScriptRoot 'results.json' }
Add-Type -Namespace NyangTab -Name W -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int cb);
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
'@
[void][NyangTab.W]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))  # dump.ps1과 같은 물리 픽셀 좌표계
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
$termCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'TermControl')
$tabCond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)
$bothCond = New-Object System.Windows.Automation.OrCondition($termCond, $tabCond)
$hw = [IntPtr]$Hwnd
$root = $AE::FromHandle($hw)

# 사각형은 오버레이의 방 좌표와 같게 WT 창 경계(DWMWA_EXTENDED_FRAME_BOUNDS = 9)의 왼쪽 위 기준으로 적는다
function Get-Frame {
    $r = New-Object NyangTab.W+RECT
    [void][NyangTab.W]::DwmGetWindowAttribute($hw, 9, [ref]$r, 16)
    $r
}
function Read-Element($el, $frame) {
    $rid = try { $el.GetRuntimeId() -join '.' } catch { 'ERR' }
    $o = [ordered]@{ Rid = $rid; Name = $null; Rect = 'ERR'; Offscreen = $null; Selected = $null }
    try {
        $c = $el.Current
        $b = $c.BoundingRectangle
        $o.Name = $c.Name
        $o.Rect = if ($b.IsEmpty) { 'empty' } else { '{0},{1},{2},{3}' -f ([int]$b.X - $frame.L), ([int]$b.Y - $frame.T), [int]$b.Width, [int]$b.Height }
        $o.Offscreen = $c.IsOffscreen
        $p = $null
        if ($el.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$p)) { $o.Selected = $p.Current.IsSelected }
    } catch { }
    [pscustomobject]$o
}
function Send-Keys([byte[]]$keys) {
    if ([NyangTab.W]::GetForegroundWindow() -ne $hw) { return $false }
    foreach ($k in $keys) { [NyangTab.W]::keybd_event($k, 0, 0, [UIntPtr]::Zero) }
    for ($i = $keys.Count - 1; $i -ge 0; $i--) { [NyangTab.W]::keybd_event($keys[$i], 0, 2, [UIntPtr]::Zero) }
    $true
}
# wt 명령은 곧바로 돌아오고 창에는 조금 뒤에 반영된다. 조건이 맞을 때까지(최대 10초) 기다린 뒤 한 번 더 쉰다
function Invoke-Wt([string]$arguments, [scriptblock]$until) {
    Start-Process -FilePath $Wt -ArgumentList "-w $Window $arguments" | Out-Null
    $limit = [Diagnostics.Stopwatch]::StartNew()
    while ($limit.ElapsedMilliseconds -lt 10000 -and -not (& $until)) { Start-Sleep -Milliseconds 200 }
    Start-Sleep -Milliseconds $SettleMs
}
function Get-TabCount { @($root.FindAll($Scope::Descendants, $tabCond)).Count }
# 왼쪽부터 센 선택된 탭의 번호. 없으면 -1
function Get-SelectedIndex {
    $sorted = @($root.FindAll($Scope::Descendants, $tabCond) | Sort-Object { $_.Current.BoundingRectangle.X })
    for ($i = 0; $i -lt $sorted.Count; $i++) {
        $p = $null
        if ($sorted[$i].TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$p) -and $p.Current.IsSelected) { return $i }
    }
    -1
}
function Get-Enc([string]$command) { [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command)) }

$heldTabs = [ordered]@{}; $heldPanes = [ordered]@{}
$steps = New-Object System.Collections.Generic.List[object]
function Add-Step($label, $sent) {
    $frame = Get-Frame
    # 잡아 둔 요소를 먼저 읽는다. 추적기가 주기마다 하는 일과 같다
    $againTabs = @($heldTabs.Values | ForEach-Object { Read-Element $_ $frame })
    $againPanes = @($heldPanes.Values | ForEach-Object { Read-Element $_ $frame })
    $tabs = @($root.FindAll($Scope::Descendants, $tabCond))
    $panes = @($root.FindAll($Scope::Descendants, $termCond))
    $both = @($root.FindAll($Scope::Descendants, $bothCond)).Count
    $freshTabs = @($tabs | ForEach-Object { Read-Element $_ $frame })
    $freshPanes = @($panes | ForEach-Object { Read-Element $_ $frame })
    foreach ($el in $tabs) { $rid = $el.GetRuntimeId() -join '.'; if (-not $heldTabs.Contains($rid)) { $heldTabs[$rid] = $el } }
    foreach ($el in $panes) { $rid = $el.GetRuntimeId() -join '.'; if (-not $heldPanes.Contains($rid)) { $heldPanes[$rid] = $el } }
    $steps.Add([pscustomobject]@{
            Step = $label; Sent = $sent; Dpi = [NyangTab.W]::GetDpiForWindow($hw)
            Frame = ('{0},{1},{2},{3}' -f $frame.L, $frame.T, ($frame.R - $frame.L), ($frame.B - $frame.T))
            OneFindAllCount = $both; Tabs = $freshTabs; Panes = $freshPanes; HeldTabs = $againTabs; HeldPanes = $againPanes
        })
    Write-Host ('== {0} sent={1} dpi={2} oneFindAll={3}' -f $label, $sent, [NyangTab.W]::GetDpiForWindow($hw), $both)
    foreach ($t in $freshTabs) { Write-Host ("  tab  {0} '{1}' rect={2} selected={3}" -f $t.Rid, $t.Name, $t.Rect, $t.Selected) }
    Write-Host ('  panes ' + (($freshPanes | ForEach-Object { "$($_.Rid) $($_.Rect)" }) -join ' | '))
    foreach ($t in $againTabs) { Write-Host ("  held tab  {0} rect={1} selected={2} offscreen={3}" -f $t.Rid, $t.Rect, $t.Selected, $t.Offscreen) }
    Write-Host ('  held panes ' + (($againPanes | ForEach-Object { "$($_.Rid) $($_.Rect)" }) -join ' | '))
}

$pane = '--colorScheme "One Half Light"'
Add-Step 'one-tab' $null

# 탭 2: 150초 뒤 스스로 닫힌다. 새 탭이 선택되면서 탭 1의 분할 창이 UIA에서 빠진다
$count = Get-TabCount
Invoke-Wt "nt $pane --title t2 powershell -NoProfile -EncodedCommand $(Get-Enc 'Start-Sleep -Seconds 150; exit 0')" { (Get-TabCount) -eq $count + 1 }
Add-Step 'tab2-new' $null
Invoke-Wt 'ft -t 0' { (Get-SelectedIndex) -eq 0 }
Add-Step 'focus-tab-0' $null

# 탭 3: 60초 뒤 스스로 닫힌다. 맨 앞으로 두 번 옮긴다
$count = Get-TabCount
Invoke-Wt "nt $pane --title t3 powershell -NoProfile -EncodedCommand $(Get-Enc 'Start-Sleep -Seconds 60; exit 0')" { (Get-TabCount) -eq $count + 1 }
$t3 = [Diagnostics.Stopwatch]::StartNew()
Add-Step 'tab3-new' $null
foreach ($i in 1, 2) {
    $sent = Send-Keys ([byte[]]@(0x11, 0x12, 0x10, 0x42))   # Ctrl+Alt+Shift+B = moveTab backward
    Start-Sleep -Milliseconds $SettleMs
    Add-Step "tab3-move-backward-$i" $sent
}
Invoke-Wt 'ft -t 1' { (Get-SelectedIndex) -eq 1 }
Add-Step 'focus-tab-1' $null

# 배율이 다른 모니터로 옮겼다가 되돌린다. NOSIZE(1) | NOZORDER(4) | NOACTIVATE(0x10)
if ($OtherX -ne [int]::MinValue) {
    $origin = New-Object NyangTab.W+RECT
    [void][NyangTab.W]::GetWindowRect($hw, [ref]$origin)
    [void][NyangTab.W]::SetWindowPos($hw, [IntPtr]::Zero, $OtherX, $OtherY, 0, 0, 0x15)
    Start-Sleep -Milliseconds $SettleMs
    Add-Step 'other-monitor' $null
    [void][NyangTab.W]::SetWindowPos($hw, [IntPtr]::Zero, $origin.L, $origin.T, 0, 0, 0x15)
    Start-Sleep -Milliseconds $SettleMs
    Add-Step 'home-monitor' $null
}

# 전체 화면(F11)에서는 탭 줄이 사라진다
$sent = Send-Keys ([byte[]]@(0x7A))
Start-Sleep -Milliseconds $SettleMs
Add-Step 'fullscreen-on' $sent
$sent = Send-Keys ([byte[]]@(0x7A))
Start-Sleep -Milliseconds $SettleMs
Add-Step 'fullscreen-off' $sent

# 탭 3이 닫힌 뒤: 닫힌 탭의 요소가 어떻게 읽히는지
$wait = 66000 - $t3.ElapsedMilliseconds
if ($wait -gt 0) { Start-Sleep -Milliseconds $wait }
Add-Step 'tab3-closed' $null

[pscustomobject]@{
    Date    = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    Hwnd    = $Hwnd
    AllSent = -not ($steps | Where-Object { $_.Sent -eq $false })
    Steps   = $steps
} | ConvertTo-Json -Depth 6 | Set-Content -Path $Json -Encoding UTF8
"-> $Json"
