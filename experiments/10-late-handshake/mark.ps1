# 5단계 실험 항목 10: 대상 프로세스의 콘솔에 밖에서 붙어 제목에 표식을 잠깐 쓰고 되돌린다(늦은 handshake의 도우미가 할 일).
# 이 스크립트는 자기 콘솔을 떼고 대상 콘솔에 붙으므로 별도 powershell 프로세스로 실행한다(run.ps1이 그렇게 띄운다).
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File mark.ps1 -ProcessId <pid> -Marker nyang:10ab10ab -Out <결과 json> [-HoldMs 2000] [-PollMs 20]
# 붙은 동안 제목이 표식이 아니게 되면(Claude Code가 제 제목을 다시 쓰면) 그 제목을 기억하고 표식을 다시 쓴다.
# 끝날 때 제목이 아직 표식이면 마지막으로 기억한 제목으로 되돌린다. 표준 출력에는 아무것도 쓰지 않는다(붙은 콘솔에 찍히지 않게).
param(
    [Parameter(Mandatory)][uint32]$ProcessId,
    [Parameter(Mandatory)][string]$Marker,
    [Parameter(Mandatory)][string]$Out,
    [int]$HoldMs = 2000,
    [int]$PollMs = 20
)

Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class NyangMark {
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool FreeConsole();
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint pid);
    [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern uint GetConsoleTitleW(StringBuilder sb, uint size);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool SetConsoleTitleW(string title);
    [DllImport("kernel32.dll")] static extern bool SetConsoleCtrlHandler(IntPtr handler, bool add);

    static long Now() { return DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(); }
    static string Title() { var sb = new StringBuilder(1024); GetConsoleTitleW(sb, 1024); return sb.ToString(); }

    public static long Hwnd, SetAt, EndAt;
    public static int AttachError;
    public static string Before, After, Restored;
    public static List<string> Overwrites = new List<string>();

    public static bool Run(uint pid, string marker, int holdMs, int pollMs) {
        // 붙은 콘솔에서 Ctrl+C가 눌려도 제목을 되돌릴 때까지 끝나지 않게 한다
        SetConsoleCtrlHandler(IntPtr.Zero, true);
        FreeConsole();
        if (!AttachConsole(pid)) { AttachError = Marshal.GetLastWin32Error(); return false; }
        Hwnd = GetAncestor(GetConsoleWindow(), 3).ToInt64(); // GA_ROOTOWNER
        Before = Title();
        string original = Before;
        SetAt = Now();
        SetConsoleTitleW(marker);
        while (Now() - SetAt < holdMs) {
            Thread.Sleep(pollMs);
            string t = Title();
            if (t != marker) {
                Overwrites.Add((Now() - SetAt) + "\t" + t);
                original = t;
                SetConsoleTitleW(marker);
            }
        }
        if (Title() == marker) { SetConsoleTitleW(original); Restored = original; }
        EndAt = Now();
        Thread.Sleep(100);
        After = Title();
        return true;
    }
}
"@

$ok = [NyangMark]::Run($ProcessId, $Marker, $HoldMs, $PollMs)
[pscustomobject]@{
    Attached = $ok; AttachError = [NyangMark]::AttachError; ProcessId = $ProcessId; Marker = $Marker; HoldMs = $HoldMs; PollMs = $PollMs
    Hwnd = [NyangMark]::Hwnd; SetAt = [NyangMark]::SetAt; EndAt = [NyangMark]::EndAt
    Before = [NyangMark]::Before; Restored = [NyangMark]::Restored; After = [NyangMark]::After
    Overwrites = @([NyangMark]::Overwrites | ForEach-Object { $p = $_ -split "`t", 2; [pscustomobject]@{ Ms = [int]$p[0]; Title = $p[1] } })
} | ConvertTo-Json -Depth 4 | Set-Content -Path $Out -Encoding UTF8
