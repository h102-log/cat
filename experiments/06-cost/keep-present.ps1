# 측정 동안 사람 입력이 없으면 1분마다 마우스를 절대 좌표로 1px 옆에 갔다 제자리로 돌려(SendInput 두 번) 오버레이의 자리 비움(5분)을 막는다.
# 거리가 0인 상대 이동은 PC 유휴 시간만 초기화하고 저수준 마우스 훅에는 오지 않아, 오버레이가 키 입력(타자)으로 읽었다.
# 사람 입력이 50초 안에 있었으면 넣지 않는다. 클릭·휠·키 입력은 넣지 않는다. -Minutes 뒤 끝난다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File keep-present.ps1 -Log <기록 파일> [-Minutes 40]
#       measure-overlay.ps1과 함께 띄운다. 커서는 테스트 창 밖에 두어야 고양이가 커서에 반응하지 않는다(2026-12-07 30분 측정).
param([double]$Minutes = 40, [string]$Log)
Add-Type -Namespace Z5 -Name I -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
[StructLayout(LayoutKind.Sequential)] public struct LII { public uint cb; public uint t; }
[DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LII l);
[StructLayout(LayoutKind.Explicit, Size = 40)] public struct IN { [FieldOffset(0)] public uint type; [FieldOffset(8)] public int dx; [FieldOffset(12)] public int dy; [FieldOffset(16)] public uint data; [FieldOffset(20)] public uint flags; [FieldOffset(24)] public uint time; [FieldOffset(32)] public IntPtr extra; }
[DllImport("user32.dll")] public static extern uint SendInput(uint n, IN[] i, int cb);
[DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
[DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
[StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
public static double Idle() { var l = new LII(); l.cb = 8; GetLastInputInfo(ref l); return (unchecked((uint)Environment.TickCount - l.t)) / 1000.0; }
static IN Abs(int px, int py) {
  int l = GetSystemMetrics(76), t = GetSystemMetrics(77), w = GetSystemMetrics(78), h = GetSystemMetrics(79);
  var i = new IN(); i.type = 0; i.flags = 0x0001 | 0x8000 | 0x4000;
  i.dx = (int)Math.Round((px - l + 0.5) * 65536.0 / w); i.dy = (int)Math.Round((py - t + 0.5) * 65536.0 / h); return i;
}
public static string Nudge() {
  POINT p; GetCursorPos(out p);
  uint n = SendInput(2, new IN[] { Abs(p.X + 1, p.Y), Abs(p.X, p.Y) }, 40);
  System.Threading.Thread.Sleep(50);
  POINT q; GetCursorPos(out q);
  return String.Format("sent {0} at {1},{2} back {3},{4}", n, p.X, p.Y, q.X, q.Y);
}
'@
[void][Z5.I]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
$end = (Get-Date).AddMinutes($Minutes)
while ((Get-Date) -lt $end) {
    $idle = [Z5.I]::Idle()
    if ($idle -ge 50) { Add-Content $Log ("{0:HH:mm:ss} idle {1:N0}s {2}" -f (Get-Date), $idle, [Z5.I]::Nudge()) }
    else { Add-Content $Log ("{0:HH:mm:ss} idle {1:N0}s skip" -f (Get-Date), $idle) }
    Start-Sleep -Seconds 60
}
