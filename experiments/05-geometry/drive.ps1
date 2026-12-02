# 1단계 실험 항목 5: 테스트 창에 기하 변화를 차례로 일으키고 각 조작 시각(Unix ms)을 기록한다. track.ps1을 먼저 띄워 두고 실행한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File drive.ps1 [-PaneName p1] [-Window nyang-exp1] [-Log out.log]
# 조작: 창 이동 → 창 크기 변경 → 분할선 이동(Alt+Shift+→/←) → 분할 생성·자동 종료 → 새 탭·탭 전환 → zoom 켜기·끄기 → 창 복원
# 키 입력은 보내기 직전에 전경 창이 테스트 창인지 확인하고, 아니면 보내지 않는다.
param([string]$PaneName = 'p1', [string]$Window = 'nyang-exp1', [int]$GapMs = 3000, [string]$Log)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class NyangInput {
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public InputUnion u; }
    [StructLayout(LayoutKind.Explicit)] struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }

    static INPUT Key(ushort vk, ushort scan, uint flags) {
        var i = new INPUT(); i.type = 1; i.u.ki.vk = vk; i.u.ki.scan = scan; i.u.ki.flags = flags; return i;
    }
    static void Send(INPUT[] a) { SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))); }
    static bool IsExtended(ushort vk) { return vk >= 0x21 && vk <= 0x28; }  // PgUp..Down(방향키)

    // 수식키를 누른 채 마지막 키를 한 번 누른다. 예: Combo(0x12, 0x10, 0x27) = Alt+Shift+→
    public static void Combo(params ushort[] vks) {
        var list = new System.Collections.Generic.List<INPUT>();
        foreach (var vk in vks) list.Add(Key(vk, 0, IsExtended(vk) ? 1u : 0u));
        for (int k = vks.Length - 1; k >= 0; k--) list.Add(Key(vks[k], 0, (IsExtended(vks[k]) ? 1u : 0u) | 2u));
        Send(list.ToArray());
    }
    public static void Type(string s) {
        var list = new System.Collections.Generic.List<INPUT>();
        foreach (var ch in s) { list.Add(Key(0, ch, 4)); list.Add(Key(0, ch, 4 | 2)); }  // KEYEVENTF_UNICODE (IME를 거치지 않음)
        Send(list.ToArray());
    }
    // [이유] 백그라운드 프로세스의 SetForegroundWindow는 막힐 수 있다. 직전에 입력을 보낸 프로세스는 허용되므로 Alt를 눌렀다 떼며 호출한다.
    public static bool Activate(IntPtr h) {
        Send(new[] { Key(0x12, 0, 0) });
        bool ok = SetForegroundWindow(h);
        Send(new[] { Key(0x12, 0, 2) });
        return ok;
    }
}
'@
[void][NyangInput]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
$wtCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'CASCADIA_HOSTING_WINDOW_CLASS')
$paneCond = New-Object System.Windows.Automation.AndCondition(
    (New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'TermControl')),
    (New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $PaneName)))
$hwnd = $null
foreach ($w in $AE::RootElement.FindAll($Scope::Children, $wtCond)) {
    if ($w.FindFirst($Scope::Descendants, $paneCond)) { $hwnd = [IntPtr]$w.Current.NativeWindowHandle; break }
}
if (-not $hwnd) { throw "Name='$PaneName'인 분할 창을 가진 WT 창이 없음" }

function Write-Action($name, $detail) {
    $line = '{0} {1} {2}' -f [DateTimeOffset]::Now.ToUnixTimeMilliseconds(), $name, $detail
    $line
    if ($Log) { Add-Content -Encoding UTF8 $Log $line }
}
function Wait-Gap { Start-Sleep -Milliseconds $GapMs }
function Get-Enc($s) { [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($s)) }
function Assert-Foreground {
    if ([NyangInput]::GetForegroundWindow() -eq $hwnd) { return $true }
    [void][NyangInput]::Activate($hwnd)
    Start-Sleep -Milliseconds 300
    return ([NyangInput]::GetForegroundWindow() -eq $hwnd)
}
function Send-Combo($name, [uint16[]]$vks) {
    if (Assert-Foreground) { Write-Action $name 'sent'; [NyangInput]::Combo($vks) }
    else { Write-Action $name 'skipped: test window not foreground' }
}

if ($Log) { Set-Content -Encoding UTF8 $Log '' }
$orig = New-Object NyangInput+RECT
[void][NyangInput]::GetWindowRect($hwnd, [ref]$orig)
Write-Action 'start' ('hwnd=0x{0:X} rect={1},{2},{3},{4}' -f $hwnd.ToInt64(), $orig.L, $orig.T, ($orig.R - $orig.L), ($orig.B - $orig.T))
$NOSIZE = 0x1; $NOMOVE = 0x2; $NOZORDER = 0x4; $NOACTIVATE = 0x10
Wait-Gap

Write-Action 'window-move' '+120px x'
[void][NyangInput]::SetWindowPos($hwnd, [IntPtr]::Zero, $orig.L + 120, $orig.T, 0, 0, $NOSIZE -bor $NOZORDER -bor $NOACTIVATE)
Wait-Gap
Write-Action 'window-resize' '+240x+120'
[void][NyangInput]::SetWindowPos($hwnd, [IntPtr]::Zero, 0, 0, ($orig.R - $orig.L) + 240, ($orig.B - $orig.T) + 120, $NOMOVE -bor $NOZORDER -bor $NOACTIVATE)
Wait-Gap

# 분할선 이동: p1(좌상, 분할 창 id 0)에 포커스를 두고 Alt+Shift+→ 3회, 이어서 ← 3회로 되돌린다
Write-Action 'focus-pane' 'wt focus-pane -t 0'
& wt -w $Window focus-pane -t 0
Start-Sleep -Milliseconds 1500
foreach ($k in 1..3) { Send-Combo 'pane-resize-right' @(0x12, 0x10, 0x27); Start-Sleep -Milliseconds 1500 }
foreach ($k in 1..3) { Send-Combo 'pane-resize-left' @(0x12, 0x10, 0x25); Start-Sleep -Milliseconds 1500 }
Wait-Gap

# 분할 생성: 새 분할 창은 6초 뒤 스스로 exit 0으로 끝나 닫힌다(closeOnExit automatic)
Write-Action 'split-create' 'p5, exits after 6s'
& wt -w $Window sp -V --title p5 powershell -NoProfile -EncodedCommand (Get-Enc 'Start-Sleep -Seconds 6; exit 0')
Start-Sleep -Milliseconds 9000

# 새 탭(15초 뒤 스스로 닫힘)으로 전환했다가 원래 탭으로 돌아온다
Write-Action 'tab-new' 't2, exits after 15s'
& wt -w $Window new-tab --title t2 powershell -NoProfile -EncodedCommand (Get-Enc 'Start-Sleep -Seconds 15; exit 0')
Wait-Gap
Write-Action 'tab-focus-0' 'wt focus-tab -t 0'
& wt -w $Window focus-tab -t 0
Start-Sleep -Milliseconds 14000

# zoom: 기본 단축키가 없어 명령 팔레트로 "창 확대/축소 토글"(WT 한국어 리소스의 togglePaneZoom 이름)을 실행한다
foreach ($state in 'on', 'off') {
    if (Assert-Foreground) {
        [NyangInput]::Combo([uint16[]]@(0x11, 0x10, 0x50))   # Ctrl+Shift+P
        Start-Sleep -Milliseconds 800
        [NyangInput]::Type('창 확대/축소 토글')
        Start-Sleep -Milliseconds 600
        Write-Action "zoom-$state" 'palette enter'
        [NyangInput]::Combo([uint16[]]@(0x0D))               # Enter
    } else { Write-Action "zoom-$state" 'skipped: test window not foreground' }
    Wait-Gap
}

Write-Action 'window-restore' 'original rect'
[void][NyangInput]::SetWindowPos($hwnd, [IntPtr]::Zero, $orig.L, $orig.T, ($orig.R - $orig.L), ($orig.B - $orig.T), $NOZORDER -bor $NOACTIVATE)
Wait-Gap
Write-Action 'end' ''
