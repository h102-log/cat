# 5단계 실험 항목 10: 떠 있는 세션의 콘솔에 밖에서 붙어 쓴 표식이 그 분할 창의 HelpText에 보이는지 잰다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Hwnd <테스트 창 핸들> -Targets "<pid>=<분할 창 시작 제목>[,<pid>=<제목>...]"
#         [-Case idle] [-HoldMs 2000] [-PollMs 20] [-WatchMs 30] [-Json results-<Case>.json]
# 대상마다 mark.ps1을 숨은 창의 별도 프로세스로 함께 띄우고(표식은 nyang:10ab10a<번호>), 그동안 테스트 창의 분할 창(TermControl) 전부의
# HelpText를 -WatchMs마다 읽는다. TextPattern은 쓰지 않는다. 표식이 어느 분할 창에, 얼마 뒤에, 얼마나 끊기지 않고 보였는지와
# 끝난 뒤 제목이 돌아왔는지를 적는다.
param(
    [Parameter(Mandatory)][long]$Hwnd,
    [Parameter(Mandatory)][string]$Targets,
    [string]$Case = 'case',
    [int]$HoldMs = 2000,
    [int]$PollMs = 20,
    [int]$WatchMs = 30,
    [string]$Json
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
if (-not $Json) { $Json = Join-Path $PSScriptRoot "results-$Case.json" }
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$termCond = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'TermControl')
function Get-Now { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }

$panes = @($AE::FromHandle([IntPtr]$Hwnd).FindAll([System.Windows.Automation.TreeScope]::Descendants, $termCond) | ForEach-Object {
    [pscustomobject]@{ Element = $_; Name = $_.Current.Name; RuntimeId = ($_.GetRuntimeId() -join '.'); Last = $null }
})
if ($panes.Count -eq 0) { throw '분할 창을 찾지 못했습니다' }

$work = Join-Path ([IO.Path]::GetTempPath()) ("nyang-exp10-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $work | Out-Null
$mark = Join-Path $PSScriptRoot 'mark.ps1'
$jobs = @()
$n = 0
foreach ($pair in ($Targets -split ',')) {
    $procId, $name = $pair.Trim() -split '=', 2
    $n++
    $jobs += [pscustomobject]@{ ProcessId = [uint32]$procId; Pane = $name; Marker = "nyang:10ab10a$n"; Out = (Join-Path $work "mark-$n.json"); Process = $null }
}

# 표식을 쓰기 전의 제목
$before = @{}
foreach ($p in $panes) { $before[$p.Name] = $p.Element.Current.HelpText; $p.Last = $before[$p.Name] }

foreach ($j in $jobs) {
    $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$mark`" -ProcessId $($j.ProcessId) -Marker $($j.Marker) -Out `"$($j.Out)`" -HoldMs $HoldMs -PollMs $PollMs"
    $j.Process = Start-Process powershell -ArgumentList $arguments -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $work "out-$($j.Marker.Substring(6)).log") -RedirectStandardError (Join-Path $work "err-$($j.Marker.Substring(6)).log")
}

# 읽은 표본: 분할 창마다 (시각, HelpText가 표식인지), 제목이 바뀐 때의 기록
$samples = @{}
foreach ($p in $panes) { $samples[$p.Name] = New-Object System.Collections.Generic.List[object] }
$changes = New-Object System.Collections.Generic.List[object]
$errors = 0
$doneAt = $null
while ($true) {
    foreach ($p in $panes) {
        try { $title = $p.Element.Current.HelpText } catch { $errors++; continue }
        $t = Get-Now
        $samples[$p.Name].Add([pscustomobject]@{ T = $t; Title = $title })
        if ($title -ne $p.Last) { $changes.Add([pscustomobject]@{ T = $t; Pane = $p.Name; Title = $title }); $p.Last = $title }
    }
    if (-not $doneAt -and -not ($jobs | Where-Object { -not $_.Process.HasExited })) { $doneAt = Get-Now }
    # 도우미가 끝난 뒤 0.7초 더 읽어 되돌린 제목을 본다
    if ($doneAt -and (Get-Now) - $doneAt -ge 700) { break }
    Start-Sleep -Milliseconds $WatchMs
}

$results = foreach ($j in $jobs) {
    $m = if (Test-Path $j.Out) { Get-Content $j.Out -Raw -Encoding UTF8 | ConvertFrom-Json } else { $null }
    if (-not $m -or -not $m.Attached) { [pscustomobject]@{ ProcessId = $j.ProcessId; Pane = $j.Pane; Marker = $j.Marker; Attached = $false; Mark = $m }; continue }
    # 표식이 보인 분할 창
    $seenIn = @($panes | Where-Object { $name = $_.Name; @($samples[$name] | Where-Object { $_.Title -eq $j.Marker }).Count -gt 0 } | ForEach-Object { $_.Name })
    $mine = @($samples[$j.Pane] | Where-Object { $_.T -ge $m.SetAt -and $_.T -le $m.EndAt })
    $first = $mine | Where-Object { $_.Title -eq $j.Marker } | Select-Object -First 1
    $after = @($mine | Where-Object { $first -and $_.T -ge $first.T })
    # 처음 보인 뒤 표식이 아닌 표본이 이어진 가장 긴 구간
    $gap = 0; $longest = 0; $gapStart = $null
    foreach ($s in $after) {
        if ($s.Title -eq $j.Marker) { $gapStart = $null } else {
            if (-not $gapStart) { $gapStart = $s.T }
            $gap = $s.T - $gapStart + $WatchMs
            if ($gap -gt $longest) { $longest = $gap }
        }
    }
    $last = $samples[$j.Pane][$samples[$j.Pane].Count - 1]
    [pscustomobject]@{
        ProcessId = $j.ProcessId; Pane = $j.Pane; Marker = $j.Marker; Attached = $true
        HwndFromConsole = $m.Hwnd; HwndMatches = ($m.Hwnd -eq $Hwnd)
        SeenIn = $seenIn; SeenOnlyInOwnPane = ($seenIn.Count -eq 1 -and $seenIn[0] -eq $j.Pane)
        FirstSeenMs = if ($first) { $first.T - $m.SetAt } else { $null }
        SamplesAfterFirst = $after.Count; MarkerSamplesAfterFirst = @($after | Where-Object { $_.Title -eq $j.Marker }).Count
        LongestGapMs = $longest
        HeldMs = $m.EndAt - $m.SetAt
        Overwrites = @($m.Overwrites).Count
        ConsoleTitleBefore = $m.Before; ConsoleTitleRestored = $m.Restored; ConsoleTitleAfter = $m.After
        HelpTextBefore = $before[$j.Pane]; HelpTextAfter = $last.Title
        MarkerLeftBehind = ($last.Title -eq $j.Marker)
    }
}
$results | Select-Object Pane, Attached, HwndMatches, SeenOnlyInOwnPane, FirstSeenMs, SamplesAfterFirst, MarkerSamplesAfterFirst, LongestGapMs, Overwrites, MarkerLeftBehind | Format-Table -AutoSize | Out-String | Write-Host
[pscustomobject]@{
    Date = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'); Case = $Case; Hwnd = $Hwnd; HoldMs = $HoldMs; PollMs = $PollMs; WatchMs = $WatchMs
    Panes = @($panes | ForEach-Object { [pscustomobject]@{ Name = $_.Name; RuntimeId = $_.RuntimeId } })
    ReadErrors = $errors; Results = @($results); Changes = $changes
} | ConvertTo-Json -Depth 6 | Set-Content -Path $Json -Encoding UTF8
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
"-> $Json"
