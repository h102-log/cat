# 유휴 CPU 스펙 A4(specs/2026-12-04-overlay-idle-cpu.md): 가만둔 뒤 분할선을 옮기면 오버레이가 1.5초 안에 따라가는지 잰다.
# 오버레이를 테스트 창에만 붙여 띄우고, 회차마다 -QuietSeconds 동안 가만둔 뒤(폴링이 1초로 늦춰진 상태) 분할선을 한 번 옮기고,
# 이어서 -AgainMs 뒤에 한 번 더 옮긴다(변화 직후라 250ms로 돌아온 상태). 옮긴 시각부터, 브로커 로그(broker.jsonl)에 바뀐 방
# 사각형(`rooms`)이 찍힌 시각까지를 적는다. 웹뷰는 그 메시지를 받은 다음 8fps 틱(125ms 안)에 다시 그린다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File follow-divider.ps1 -Exe <nyang-overlay.exe> -Hwnd <테스트 창>
#         [-Rounds 5] [-QuietSeconds 8] [-AgainMs 1000] [-Json results-follow.json]
# 분할선은 WT 기본 단축키 Alt+Shift+→/←(분할 창 크기 조절)로 옮기고, 키는 테스트 창이 전경일 때만 보낸다. 회차마다 방향을 바꿔 제자리로 돌아온다.
# 전제: 테스트 창은 사용자의 WT와 다른 프로세스(포터블 WT)다. 끝나면 이 스크립트가 띄운 오버레이 트리만 끝낸다.
param(
    [Parameter(Mandatory)][string]$Exe,
    [Parameter(Mandatory)][long]$Hwnd,
    [int]$Rounds = 5,
    [int]$QuietSeconds = 8,
    [int]$AgainMs = 1000,
    [int]$WarmupSeconds = 15,
    [string]$Json
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Json) { $Json = Join-Path $here 'results-follow.json' }

if (-not ('NyangFollow.K' -as [type])) { Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace NyangFollow {
public static class K {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public InputUnion u; }
    [StructLayout(LayoutKind.Explicit)] struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
    static INPUT Key(ushort vk, uint flags) { var i = new INPUT(); i.type = 1; i.u.ki.vk = vk; i.u.ki.flags = flags; return i; }
    static void Send(INPUT[] a) { SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))); }
    // Alt+Shift+방향키(방향키는 확장 키)
    public static void AltShift(ushort arrow) {
        Send(new[] { Key(0x12, 0), Key(0x10, 0), Key(arrow, 1), Key(arrow, 1 | 2), Key(0x10, 2), Key(0x12, 2) });
    }
    // [이유] 백그라운드 프로세스의 SetForegroundWindow는 막힐 수 있다. 직전에 입력을 보낸 프로세스는 허용되므로 Alt를 눌렀다 떼며 호출한다.
    public static bool Activate(IntPtr h) {
        Send(new[] { Key(0x12, 0) });
        bool ok = SetForegroundWindow(h);
        Send(new[] { Key(0x12, 2) });
        return ok;
    }
}
}
'@ }

$hw = [IntPtr]$Hwnd
function Now-Ms { [DateTimeOffset]::Now.ToUnixTimeMilliseconds() }
function Assert-Foreground {
    if ([NyangFollow.K]::GetForegroundWindow() -eq $hw) { return $true }
    [void][NyangFollow.K]::Activate($hw)
    Start-Sleep -Milliseconds 300
    return ([NyangFollow.K]::GetForegroundWindow() -eq $hw)
}

$logDir = Join-Path ([IO.Path]::GetTempPath()) "nyang-follow-$PID"
New-Item -ItemType Directory -Force $logDir | Out-Null
$broker = Join-Path $logDir 'broker.jsonl'
$env:NYANG_ONLY_HWND = "$Hwnd"
# --settings를 주어야 오버레이가 전처럼 실행마다 새 주소로 뜨고, hook을 설치할지 묻는 상자도 띄우지 않는다(specs/2026-12-05-overlay-install-tray.md D7)
$overlay = Start-Process -FilePath $Exe -ArgumentList "--log-dir `"$logDir`" --settings `"$(Join-Path $logDir 'claude-settings.json')`"" -RedirectStandardError (Join-Path $logDir 'overlay.err.log') `
    -RedirectStandardOutput (Join-Path $logDir 'overlay.out.log') -PassThru -WindowStyle Hidden
Remove-Item Env:NYANG_ONLY_HWND

# 브로커 로그에서 at 이후 처음 찍힌 이 창의 rooms 메시지(바뀐 사각형)의 시각. 없으면 $null
function Find-Rooms([long]$At) {
    foreach ($line in @(Get-Content $broker -Encoding UTF8 -ErrorAction SilentlyContinue)) {
        if ($line -notmatch '"type":"rooms"') { continue }
        $m = $line | ConvertFrom-Json
        if ($m.t -gt $At -and $m.state.window -eq $Hwnd) { return [long]$m.t }
    }
    return $null
}
function Move-Divider([string]$Kind, [uint16]$Arrow) {
    if (-not (Assert-Foreground)) { return [ordered]@{ Kind = $Kind; Skipped = 'test window not foreground' } }
    $sent = Now-Ms
    [NyangFollow.K]::AltShift($Arrow)
    $seen = $null
    while ($null -eq $seen -and (Now-Ms) - $sent -lt 5000) { Start-Sleep -Milliseconds 50; $seen = Find-Rooms $sent }
    $delay = if ($null -ne $seen) { $seen - $sent } else { $null }
    Write-Host ('{0,-6} sent={1} delay={2}ms' -f $Kind, $sent, $delay)
    return [ordered]@{ Kind = $Kind; Sent = $sent; Seen = $seen; DelayMs = $delay }
}

$moves = @()
try {
    Start-Sleep -Seconds $WarmupSeconds
    for ($r = 1; $r -le $Rounds; $r++) {
        # 회차마다 오른쪽으로 갔다가(→) 왼쪽으로 돌아온다(←)
        $arrows = if ($r % 2) { @(0x27, 0x25) } else { @(0x25, 0x27) }
        Start-Sleep -Seconds $QuietSeconds
        $moves += Move-Divider 'quiet' $arrows[0]
        Start-Sleep -Milliseconds $AgainMs
        $moves += Move-Divider 'again' $arrows[1]
    }
} finally {
    & taskkill.exe /PID $overlay.Id /T /F | Out-Null
}

$ok = @($moves | Where-Object { $null -ne $_.DelayMs })
$result = [ordered]@{
    Date = (Get-Date).ToString('yyyy-MM-dd HH:mm')
    Exe = Split-Path -Leaf $Exe
    QuietSeconds = $QuietSeconds
    AgainMs = $AgainMs
    Moves = $moves
    QuietMaxMs = (@($ok | Where-Object { $_.Kind -eq 'quiet' } | ForEach-Object { $_.DelayMs }) | Measure-Object -Maximum).Maximum
    AgainMaxMs = (@($ok | Where-Object { $_.Kind -eq 'again' } | ForEach-Object { $_.DelayMs }) | Measure-Object -Maximum).Maximum
    Missed = @($moves).Count - $ok.Count
}
$result | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 $Json
'quiet max={0}ms again max={1}ms missed={2}' -f $result.QuietMaxMs, $result.AgainMaxMs, $result.Missed
