# 1단계 실험 항목 5: 분할 창 기하가 바뀔 때 어떤 신호가 언제 오는지 기록한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File track.ps1 [-PaneName p1] [-Minutes 5] [-Log out.log]
# 세 가지를 같은 시계(ms)로 기록한다.
#   win  : WT 프로세스로 범위를 좁힌 SetWinEventHook (CREATE/DESTROY/SHOW/HIDE/REORDER/LOCATIONCHANGE, 캐럿·커서 제외)
#   uia  : 테스트 창 하위의 UIA StructureChanged, BoundingRectangle·IsOffscreen 속성 변경
#   pane : 50ms 폴링으로 본 분할 창 목록(RuntimeId, 사각형, IsOffscreen)이 바뀐 시점 — 변화 시점의 기준
param([string]$PaneName = 'p1', [double]$Minutes = 5, [int]$PollMs = 50, [string]$Log)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Namespace Nyang -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);'
[void][Nyang.Dpi]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase

# [이유] UIA·WinEvent 콜백은 다른 스레드에서 불리는데, PowerShell 스크립트 블록은 그 스레드에서 실행할 수 없다.
#        그래서 콜백은 C#에서 큐에 넣기만 하고 PowerShell이 큐를 비운다. (Add-Type은 C# 5라 $"" 등을 쓰지 않는다)
Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Automation;

public static class NyangTrack {
    public static readonly ConcurrentQueue<string> Q = new ConcurrentQueue<string>();
    static readonly Stopwatch Sw = Stopwatch.StartNew();
    public static long Ms { get { return Sw.ElapsedMilliseconds; } }

    delegate void WinEventProc(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time);
    [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, WinEventProc proc, uint pid, uint tid, uint flags);
    [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint min, uint max);
    [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }
    static WinEventProc keep;  // GC가 대리자를 수거하지 않도록 붙잡아 둔다

    public static void StartWinEvents(uint pid) {
        var t = new Thread(() => {
            keep = (h, ev, hwnd, idObject, idChild, th, time) => {
                if (idObject == -8 || idObject == -9) return;  // OBJID_CARET, OBJID_CURSOR
                if (ev > 0x8004 && ev != 0x800B) return;
                Q.Enqueue(Ms + " win ev=0x" + ev.ToString("X4") + " hwnd=0x" + hwnd.ToInt64().ToString("X") + " obj=" + idObject + " child=" + idChild);
            };
            SetWinEventHook(0x8000, 0x800B, IntPtr.Zero, keep, pid, 0, 0x0002);  // WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS
            MSG m;
            while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { }
        });
        t.IsBackground = true;
        t.Start();
    }

    public static void StartUia(AutomationElement root) {
        Automation.AddStructureChangedEventHandler(root, TreeScope.Subtree, (s, e) => {
            Q.Enqueue(Ms + " uia struct " + e.StructureChangeType + " rid=" + string.Join(".", e.GetRuntimeId() ?? new int[0]));
        });
        Automation.AddAutomationPropertyChangedEventHandler(root, TreeScope.Subtree, (s, e) => {
            var el = s as AutomationElement;
            string rid = el == null ? "" : string.Join(".", el.GetRuntimeId());
            Q.Enqueue(Ms + " uia prop " + e.Property.ProgrammaticName + " rid=" + rid + " new=" + e.NewValue);
        }, AutomationElement.BoundingRectangleProperty, AutomationElement.IsOffscreenProperty);
    }
}
'@

$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
$wtCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'CASCADIA_HOSTING_WINDOW_CLASS')
$tcCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'TermControl')
$paneCond = New-Object System.Windows.Automation.AndCondition($tcCond,
    (New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $PaneName)))
$win = $null
foreach ($w in $AE::RootElement.FindAll($Scope::Children, $wtCond)) {
    if ($w.FindFirst($Scope::Descendants, $paneCond)) { $win = $w; break }
}
if (-not $win) { throw "Name='$PaneName'인 분할 창을 가진 WT 창이 없음" }
$wtPid = [uint32]$win.Current.ProcessId

[NyangTrack]::StartWinEvents($wtPid)
[NyangTrack]::StartUia($win)

function Write-Line($line) { $line; if ($Log) { Add-Content -Encoding UTF8 $Log $line } }
function Get-PaneState {
    $parts = foreach ($p in $win.FindAll($Scope::Descendants, $tcCond)) {
        $c = $p.Current
        $r = $c.BoundingRectangle
        $rect = if ($r.IsEmpty) { 'empty' } else { '{0},{1},{2},{3}' -f $r.X, $r.Y, $r.Width, $r.Height }
        '{0}:{1}@{2}{3}' -f ($p.GetRuntimeId() -join '.'), $c.Name, $rect, $(if ($c.IsOffscreen) { '(off)' } else { '' })
    }
    "n=$(@($parts).Count) " + (@($parts) -join ' ')
}

if ($Log) { Set-Content -Encoding UTF8 $Log '' }
Write-Line ("{0} start unix={1} hwnd=0x{2:X} pid={3} minutes={4}" -f [NyangTrack]::Ms, [DateTimeOffset]::Now.ToUnixTimeMilliseconds(), $win.Current.NativeWindowHandle, $wtPid, $Minutes)
$last = $null
$end = [NyangTrack]::Ms + $Minutes * 60000
while ([NyangTrack]::Ms -lt $end) {
    try { $state = Get-PaneState } catch { $state = 'error: ' + $_.Exception.GetType().Name }
    if ($state -ne $last) { Write-Line ("{0} pane {1}" -f [NyangTrack]::Ms, $state); $last = $state }
    $item = $null
    while ([NyangTrack]::Q.TryDequeue([ref]$item)) { Write-Line $item }
    Start-Sleep -Milliseconds $PollMs
}
Write-Line ("{0} end" -f [NyangTrack]::Ms)
