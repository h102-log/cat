# 1단계 실험 항목 5: track.ps1 로그와 drive.ps1 로그를 합쳐, 분할 창 상태 변화마다 가장 가까운 win·uia 신호와의 시차를 표로 낸다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File analyze.ps1 -Track track.log -Drive drive.log [-WindowMs 1000]
# 시차 = 신호 시각 − 폴러가 변화를 본 시각. 음수면 신호가 폴러보다 먼저 왔다는 뜻(폴러는 최대 50ms+조회 시간 늦게 본다).
param([Parameter(Mandatory)][string]$Track, [Parameter(Mandatory)][string]$Drive, [int]$WindowMs = 1000)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
$lines = Get-Content $Track -Encoding UTF8 | Where-Object { $_ -match '^\d+ ' }
$start = $lines | Where-Object { $_ -match '^(\d+) start unix=(\d+)' } | Select-Object -First 1
if (-not $start) { throw 'track 로그에 start 줄이 없음' }
$null = $start -match '^(\d+) start unix=(\d+)'
$ms0 = [int64]$Matches[1]; $unix0 = [int64]$Matches[2]
$ev = foreach ($l in $lines) {
    if ($l -match '^(\d+) (pane|win|uia) (.*)$') {
        [pscustomobject]@{ T = $unix0 + [int64]$Matches[1] - $ms0; Kind = $Matches[2]; Text = $Matches[3] }
    }
}
$actions = foreach ($l in (Get-Content $Drive -Encoding UTF8)) {
    if ($l -match '^(\d+) (\S+) ?(.*)$') { [pscustomobject]@{ T = [int64]$Matches[1]; Name = $Matches[2]; Detail = $Matches[3] } }
}

function Get-Nearest($kind, $t) {
    $c = $ev | Where-Object { $_.Kind -eq $kind -and [math]::Abs($_.T - $t) -le $WindowMs } |
        Sort-Object { [math]::Abs($_.T - $t) } | Select-Object -First 1
    if ($c) { '{0:+0;-0;0}ms {1}' -f ($c.T - $t), ($c.Text -replace '\s+', ' ').Substring(0, [math]::Min(60, $c.Text.Length)) } else { '-' }
}

'== 분할 창 상태 변화별 신호 =='
$rows = foreach ($p in ($ev | Where-Object Kind -eq 'pane')) {
    $act = $actions | Where-Object { $_.T -le $p.T } | Select-Object -Last 1
    $sinceAct = if ($act) { '{0} +{1}ms' -f $act.Name, ($p.T - $act.T) } else { '-' }
    $n = if ($p.Text -match '^n=(\d+)') { $Matches[1] } else { '?' }
    [pscustomobject]@{
        Since = $sinceAct
        Panes = $n
        Win   = Get-Nearest 'win' $p.T
        Uia   = Get-Nearest 'uia' $p.T
    }
}
$rows | Format-Table -AutoSize -Wrap | Out-String -Width 250

'== 조작별 요약 (다음 조작 전까지) =='
$rows = for ($i = 0; $i -lt $actions.Count; $i++) {
    $a = $actions[$i]
    $next = if ($i + 1 -lt $actions.Count) { $actions[$i + 1].T } else { [int64]::MaxValue }
    $in = @($ev | Where-Object { $_.T -ge $a.T -and $_.T -lt $next })
    $firstOf = { param($k) $x = $in | Where-Object Kind -eq $k | Select-Object -First 1; if ($x) { $x.T - $a.T } else { $null } }
    $lastPane = $in | Where-Object Kind -eq 'pane' | Select-Object -Last 1
    [pscustomobject]@{
        Action       = $a.Name
        Detail       = $a.Detail
        PaneChanges  = @($in | Where-Object Kind -eq 'pane').Count
        FirstPaneMs  = & $firstOf 'pane'
        LastPaneMs   = if ($lastPane) { $lastPane.T - $a.T } else { $null }
        WinEvents    = @($in | Where-Object Kind -eq 'win').Count
        FirstWinMs   = & $firstOf 'win'
        UiaEvents    = @($in | Where-Object Kind -eq 'uia').Count
        FirstUiaMs   = & $firstOf 'uia'
    }
}
$rows | Format-Table -AutoSize | Out-String -Width 250
