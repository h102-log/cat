# 5단계 실험 항목 10의 테스트 창을 연다: 포터블 WT에 분할 창 2×2를 열어 p1·p4는 PowerShell, p2·p3은 대화형 claude 세션으로 둔다.
# 분할 창마다 PID를 <Work>\<이름>.pid에 적는다. 창 핸들과 WT 프로세스 ID를 출력한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File window.ps1 -Wt <포터블 wt.exe> -Dir <신뢰된 작업 폴더> -Work <PID 파일을 둘 폴더> [-Window nyang-exp10] [-Settings <hook 설정 파일>]
# -Settings를 주면 두 세션을 `claude --settings <파일>`로 띄운다(구현을 실제 창에서 확인할 때 쓴다. 실험에서는 주지 않았다).
# 전제: -Wt는 사용자가 쓰는 WT와 다른 프로세스가 되는 포터블 사본이다(experiments/09-tab-heads/README.md "환경").
param(
    [Parameter(Mandatory)][string]$Wt,
    [Parameter(Mandatory)][string]$Dir,
    [Parameter(Mandatory)][string]$Work,
    [string]$Window = 'nyang-exp10',
    [string]$Settings
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Work | Out-Null
$wtDir = Split-Path -Parent (Resolve-Path $Wt)
function Get-TestWindows {
    $pids = @(Get-CimInstance Win32_Process -Filter "Name='WindowsTerminal.exe'" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($wtDir) } | ForEach-Object { $_.ProcessId })
    if ($pids.Count -eq 0) { return @() }
    @(Get-Process -Id $pids -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [pscustomobject]@{ Hwnd = [long]$_.MainWindowHandle; Pid = $_.Id } })
}
$before = @(Get-TestWindows | ForEach-Object { $_.Hwnd })

$script = Join-Path $PSScriptRoot 'pane.ps1'
function Get-Pane($name, [switch]$claude) {
    $a = @('powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass')
    if (-not $claude) { $a += '-NoExit' }
    $a += @('-File', $script, '-Name', $name, '-Work', $Work)
    if ($claude) { $a += @('-Dir', $Dir, '-Claude') }
    if ($claude -and $Settings) { $a += @('-Settings', $Settings) }
    $a
}
$p1 = Get-Pane p1; $p2 = Get-Pane p2 -claude; $p3 = Get-Pane p3 -claude; $p4 = Get-Pane p4
# 2×2: 왼쪽 위 p1 → 오른쪽 p2(세로 분할) → 오른쪽 아래 p4 → 왼쪽으로 옮겨 왼쪽 아래 p3. move-focus가 없으면 3+1 배치가 된다(뼈대 스펙 R12)
& $Wt -w $Window new-tab --title p1 @p1 ';' split-pane -V --title p2 @p2 ';' split-pane -H --title p4 @p4 ';' move-focus left ';' split-pane -H --title p3 @p3

$hwnd = $null
for ($i = 0; $i -lt 40 -and -not $hwnd; $i++) {
    Start-Sleep -Milliseconds 250
    $hwnd = Get-TestWindows | Where-Object { $before -notcontains $_.Hwnd } | Select-Object -First 1
}
if (-not $hwnd) { throw '테스트 창을 찾지 못했습니다' }
[pscustomobject]@{ Hwnd = $hwnd.Hwnd; Pid = $hwnd.Pid }
