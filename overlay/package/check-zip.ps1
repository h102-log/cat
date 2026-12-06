# 포터블 ZIP을 저장소 밖 폴더에 풀어 확인한다(specs/2026-12-06-portable-zip-autostart.md A2–A4).
#   powershell -NoProfile -ExecutionPolicy Bypass -File overlay\package\check-zip.ps1 -Zip <ZIP> -Work <저장소 밖의 새 폴더>
# A2 ZIP 항목이 nyang-terminal/ 아래 nyang-overlay.exe, WebView2Loader.dll, README.txt 셋뿐인지
# A3 푼 실행 파일의 install(임시 CLAUDE_CONFIG_DIR·NYANG_DATA_DIR)이 종료 코드 0이고 SessionStart command hook이 푼 실행 파일을 가리키는지
# A4 푼 실행 파일을 띄워(어느 WT 창에도 붙지 않게 NYANG_ONLY_HWND=1) 트레이 메뉴의 항목을 읽고, "로그인할 때 시작"을 두 번 골라
#    Run 값과 체크 표시가 함께 켜지고 꺼지는지 본 뒤 "종료"로 끝낸다
# 주의: A4는 진짜 HKCU Run 키에 값 nyang-terminal을 잠깐 썼다 지운다. 그 값이 이미 있으면 A4를 하지 않는다(-SkipTray로 끌 수도 있다).
#       트레이 메뉴는 마우스 자리에 뜨므로 사용자 입력이 1.5초 멎은 뒤에 연다. 90초 안에 멎지 않으면 A4를 그만둔다.
#       Claude Code 사용자 설정은 건드리지 않는다(임시 CLAUDE_CONFIG_DIR).
param(
    [Parameter(Mandatory = $true)][string]$Zip,
    [Parameter(Mandatory = $true)][string]$Work,
    [switch]$SkipTray
)
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class NyangTray {
  [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowExW(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern IntPtr SendMessageW(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern int GetMenuItemCount(IntPtr m);
  [DllImport("user32.dll")] static extern uint GetMenuState(IntPtr m, uint item, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetMenuStringW(IntPtr m, uint item, StringBuilder s, int n, uint flags);
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO i);
  const uint MF_BYPOSITION = 0x400, MF_CHECKED = 0x8, MF_HILITE = 0x80, MF_SEPARATOR = 0x800;

  // 그 프로세스의 최상위 창 가운데 클래스가 cls인 것. visible이면 보이는 것만.
  public static long WindowOf(uint pid, string cls, bool visible) {
    IntPtr after = IntPtr.Zero;
    while (true) {
      after = FindWindowExW(IntPtr.Zero, after, cls, null);
      if (after == IntPtr.Zero) return 0;
      uint owner; GetWindowThreadProcessId(after, out owner);
      if (owner == pid && (!visible || IsWindowVisible(after))) return after.ToInt64();
    }
  }
  // tray-icon 크레이트의 알림 메시지(WM_USER_TRAYICON = 6002)에 오른쪽 단추를 뗐다고 실어 메뉴를 띄운다.
  public static void Open(long hidden) { PostMessageW(new IntPtr(hidden), 6002, IntPtr.Zero, new IntPtr(0x0205)); }
  public static void Key(long popup, int vk) { PostMessageW(new IntPtr(popup), 0x0100, new IntPtr(vk), IntPtr.Zero); }
  static IntPtr Menu(long popup) { return SendMessageW(new IntPtr(popup), 0x01E1, IntPtr.Zero, IntPtr.Zero); } // MN_GETHMENU
  // 항목마다 "글자", 체크된 것은 "글자 [v]", 구분선은 "---"
  public static string[] Items(long popup) {
    IntPtr m = Menu(popup);
    int n = GetMenuItemCount(m);
    var items = new string[Math.Max(n, 0)];
    for (int i = 0; i < n; i++) {
      uint state = GetMenuState(m, (uint)i, MF_BYPOSITION);
      if ((state & MF_SEPARATOR) != 0) { items[i] = "---"; continue; }
      var text = new StringBuilder(256);
      GetMenuStringW(m, (uint)i, text, text.Capacity, MF_BYPOSITION);
      items[i] = text.ToString() + ((state & MF_CHECKED) != 0 ? " [v]" : "");
    }
    return items;
  }
  public static bool Highlighted(long popup, int index) { return (GetMenuState(Menu(popup), (uint)index, MF_BYPOSITION) & MF_HILITE) != 0; }
  public static double IdleSeconds() { var i = new LASTINPUTINFO(); i.cbSize = 8; GetLastInputInfo(ref i); return unchecked((uint)Environment.TickCount - i.dwTime) / 1000.0; }
}
'@

$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
function Get-RunValue { (Get-ItemProperty -Path $runKey -Name 'nyang-terminal' -ErrorAction SilentlyContinue).'nyang-terminal' }
function Wait-Until([scriptblock]$Test, [double]$Seconds) {
    $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
    while ([DateTime]::UtcNow -lt $deadline) { $value = & $Test; if ($value) { return $value }; Start-Sleep -Milliseconds 50 }
    return $null
}
$results = [ordered]@{}

# A2
$entries = [System.IO.Compression.ZipFile]::OpenRead($Zip)
try { $names = @($entries.Entries | ForEach-Object { $_.FullName }) } finally { $entries.Dispose() }
$expected = @('nyang-terminal/README.txt', 'nyang-terminal/WebView2Loader.dll', 'nyang-terminal/nyang-overlay.exe')
$results.A2_entries = ($names | Sort-Object) -join ', '
$results.A2 = (@($names | Sort-Object) -join '|') -eq (@($expected | Sort-Object) -join '|')

# A3
if (Test-Path $Work) { throw "$Work 이(가) 이미 있습니다. 새 폴더를 주세요" }
$unzipped = Join-Path $Work 'unzipped'
[System.IO.Compression.ZipFile]::ExtractToDirectory($Zip, $unzipped)
$exe = Join-Path $unzipped 'nyang-terminal\nyang-overlay.exe'
$env:CLAUDE_CONFIG_DIR = Join-Path $Work 'claude'
$env:NYANG_DATA_DIR = Join-Path $Work 'data'
New-Item -ItemType Directory -Force $env:CLAUDE_CONFIG_DIR, $env:NYANG_DATA_DIR | Out-Null
# release 빌드는 창 서브시스템이라 & 로 부르면 기다리지 않는다.
$install = Start-Process -FilePath $exe -ArgumentList 'install' -Wait -PassThru -WindowStyle Hidden
$settings = Get-Content -Raw -Encoding UTF8 (Join-Path $env:CLAUDE_CONFIG_DIR 'settings.json') | ConvertFrom-Json
$command = [string]$settings.hooks.SessionStart[0].hooks[0].command
$results.A3_exit = $install.ExitCode
$results.A3_command = $command
$results.A3 = ($install.ExitCode -eq 0) -and ($command -eq $exe)

# A4
if ($SkipTray) {
    $results.A4 = 'skipped (-SkipTray)'
} elseif ($null -ne (Get-RunValue)) {
    $results.A4 = 'skipped (Run 값 nyang-terminal이 이미 있음)'
} else {
    $env:NYANG_ONLY_HWND = '1'
    $overlay = Start-Process -FilePath $exe -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $Work 'overlay.out.log') -RedirectStandardError (Join-Path $Work 'overlay.err.log')
    $id = [uint32]$overlay.Id
    $steps = New-Object System.Collections.Generic.List[string]
    # 메뉴를 띄워 항목을 읽고, 고를 항목이 있으면 아래 화살표로 옮겨 Enter. 고를 항목이 밝혀지지 않으면 Esc로 닫는다.
    function Use-Menu([int]$Downs, [int]$Index) {
        if (-not (Wait-Until { [NyangTray]::WindowOf($id, '#32768', $true) -eq 0 } 3)) { throw '앞의 트레이 메뉴가 닫히지 않았습니다' }
        if (-not (Wait-Until { [NyangTray]::IdleSeconds() -ge 1.5 } 90)) { throw '사용자 입력이 멎지 않아 트레이 메뉴를 열지 않았습니다' }
        [NyangTray]::Open($hidden)
        $popup = Wait-Until { $h = [NyangTray]::WindowOf($id, '#32768', $true); if ($h) { $h } } 3
        if (-not $popup) { throw '트레이 메뉴가 뜨지 않았습니다' }
        $items = ([NyangTray]::Items($popup)) -join ' | '
        if ($Downs -eq 0) { [NyangTray]::Key($popup, 0x1B); return $items }
        for ($i = 0; $i -lt $Downs; $i++) { [NyangTray]::Key($popup, 0x28); Start-Sleep -Milliseconds 80 }
        Start-Sleep -Milliseconds 80
        if (-not [NyangTray]::Highlighted($popup, $Index)) { [NyangTray]::Key($popup, 0x1B); throw "메뉴의 $Index 번째 항목이 골라지지 않았습니다: $items" }
        [NyangTray]::Key($popup, 0x0D)
        return $items
    }
    try {
        $hidden = Wait-Until { [NyangTray]::WindowOf($id, 'tray_icon_app', $false) } 15
        if (-not $hidden) { throw '트레이 창이 생기지 않았습니다' }
        $results.A4_menu_before = Use-Menu 0 0
        Use-Menu 3 3 | Out-Null
        $results.A4_run_on = Wait-Until { Get-RunValue } 3
        $results.A4_menu_on = Use-Menu 0 0
        Use-Menu 3 3 | Out-Null
        $results.A4_run_off_gone = [bool](Wait-Until { $null -eq (Get-RunValue) } 3)
        $results.A4_menu_off = Use-Menu 0 0
        Use-Menu 4 5 | Out-Null
        $results.A4_quit = $overlay.WaitForExit(10000)
        $menu = 'Claude Code hook 설치 | Claude Code hook 제거 | --- | 로그인할 때 시작 | --- | 종료'
        $results.A4 = ($results.A4_menu_before -eq $menu) -and ($results.A4_run_on -eq "`"$exe`"") -and
            ($results.A4_menu_on -eq $menu.Replace('로그인할 때 시작', '로그인할 때 시작 [v]')) -and $results.A4_run_off_gone -and
            ($results.A4_menu_off -eq $menu) -and $results.A4_quit
    } catch {
        $results.A4 = $false
        $results.A4_error = $_.Exception.Message
    } finally {
        # 이 실행이 쓴 Run 값만 지우고, 남은 오버레이(웹뷰 포함)는 이 PID의 트리만 끝낸다.
        if ((Get-RunValue) -eq "`"$exe`"") { Remove-ItemProperty -Path $runKey -Name 'nyang-terminal' }
        if (-not $overlay.HasExited) { & taskkill.exe /PID $id /T /F | Out-Null }
    }
}

[pscustomobject]$results | Format-List
