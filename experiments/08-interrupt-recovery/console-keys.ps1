# 대상 프로세스의 콘솔 입력 버퍼에 키 입력을 써넣거나(-Text, -Keys), 콘솔 화면 글자를 읽는다(-Dump).
# 창 포커스를 건드리지 않는다. 이 스크립트는 자기 콘솔을 떼고 대상 콘솔에 붙으므로 별도 powershell 프로세스로 실행한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File console-keys.ps1 -ProcessId <pid> [-Text "글자"] [-Keys Esc,Enter] [-Dump]
# 키를 쓰면 "sent <레코드 수> records at <써넣기 직전 시각(Unix ms)>"를 출력한다.
param(
    [Parameter(Mandatory)][uint32]$ProcessId,
    [string]$Text,
    [string[]]$Keys,
    [switch]$Dump
)

Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class NyangConsole {
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool FreeConsole();
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sa, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);

    [StructLayout(LayoutKind.Explicit, CharSet = CharSet.Unicode)]
    struct INPUT_RECORD {
        [FieldOffset(0)] public ushort EventType;
        [FieldOffset(4)] public int bKeyDown;
        [FieldOffset(8)] public ushort wRepeatCount;
        [FieldOffset(10)] public ushort wVirtualKeyCode;
        [FieldOffset(12)] public ushort wVirtualScanCode;
        [FieldOffset(14)] public char UnicodeChar;
        [FieldOffset(16)] public uint dwControlKeyState;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool WriteConsoleInputW(IntPtr h, INPUT_RECORD[] buffer, uint length, out uint written);

    [StructLayout(LayoutKind.Sequential)] struct COORD { public short X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct SMALL_RECT { public short Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    struct CONSOLE_SCREEN_BUFFER_INFO { public COORD dwSize; public COORD dwCursorPosition; public ushort wAttributes; public SMALL_RECT srWindow; public COORD dwMaximumWindowSize; }
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetConsoleScreenBufferInfo(IntPtr h, out CONSOLE_SCREEN_BUFFER_INFO info);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool ReadConsoleOutputCharacterW(IntPtr h, [Out] char[] buffer, uint length, COORD start, out uint read);

    const uint GENERIC_READ = 0x80000000, GENERIC_WRITE = 0x40000000, SHARE_RW = 3, OPEN_EXISTING = 3;

    static void Attach(uint pid) {
        FreeConsole();
        if (!AttachConsole(pid)) throw new Exception("AttachConsole failed: " + Marshal.GetLastWin32Error());
    }

    public static uint Send(uint pid, ushort[] vks, char[] chars) {
        Attach(pid);
        IntPtr h = CreateFileW("CONIN$", GENERIC_READ | GENERIC_WRITE, SHARE_RW, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);
        if (h == new IntPtr(-1)) throw new Exception("CONIN$ open failed: " + Marshal.GetLastWin32Error());
        var records = new INPUT_RECORD[vks.Length * 2];
        for (int i = 0; i < vks.Length; i++) {
            for (int down = 1; down >= 0; down--) {
                var r = new INPUT_RECORD();
                r.EventType = 1; // KEY_EVENT
                r.bKeyDown = down;
                r.wRepeatCount = 1;
                r.wVirtualKeyCode = vks[i];
                r.UnicodeChar = chars[i];
                records[i * 2 + (1 - down)] = r;
            }
        }
        uint written;
        if (!WriteConsoleInputW(h, records, (uint)records.Length, out written)) throw new Exception("WriteConsoleInput failed: " + Marshal.GetLastWin32Error());
        CloseHandle(h);
        return written;
    }

    public static string Dump(uint pid) {
        Attach(pid);
        IntPtr h = CreateFileW("CONOUT$", GENERIC_READ | GENERIC_WRITE, SHARE_RW, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);
        if (h == new IntPtr(-1)) throw new Exception("CONOUT$ open failed: " + Marshal.GetLastWin32Error());
        CONSOLE_SCREEN_BUFFER_INFO info;
        if (!GetConsoleScreenBufferInfo(h, out info)) throw new Exception("GetConsoleScreenBufferInfo failed: " + Marshal.GetLastWin32Error());
        int width = info.dwSize.X;
        var sb = new StringBuilder();
        for (short y = info.srWindow.Top; y <= info.srWindow.Bottom; y++) {
            var buf = new char[width];
            uint read;
            ReadConsoleOutputCharacterW(h, buf, (uint)width, new COORD { X = 0, Y = y }, out read);
            sb.AppendLine(new string(buf, 0, (int)read).TrimEnd());
        }
        CloseHandle(h);
        return sb.ToString();
    }
}
"@

$named = @{ Esc = @(0x1B, 27); Enter = @(0x0D, 13); Tab = @(0x09, 9); Up = @(0x26, 0); Down = @(0x28, 0); CtrlC = @(0x43, 3) }
$vks = New-Object System.Collections.Generic.List[uint16]
$chars = New-Object System.Collections.Generic.List[char]
foreach ($c in [char[]]"$Text") { $vks.Add(0); $chars.Add($c) }
foreach ($k in $Keys) {
    if (-not $named.ContainsKey($k)) { throw "unknown key: $k" }
    $vks.Add([uint16]$named[$k][0]); $chars.Add([char]$named[$k][1])
}
if ($vks.Count) {
    $at = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    "sent $([NyangConsole]::Send($ProcessId, $vks.ToArray(), $chars.ToArray())) records at $at"
}
if ($Dump) { [NyangConsole]::Dump($ProcessId) }
