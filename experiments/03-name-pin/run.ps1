# 1단계 실험 항목 3: --title로 연 분할 창의 UIA Name이 Claude Code가 제목을 바꾼 뒤에도 유지되는지 확인한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 [-Runs 10] [-Window nyang-exp1] [-Dir <claude 작업 폴더>]
# 회차마다 테스트 창에 분할 창을 열어 claude를 띄우고, 제목이 바뀐 뒤 HoldSec 동안 Name을 지켜본 다음 그 claude만 종료한다.
param(
    [int]$Runs = 10,
    [string]$Window = 'nyang-exp1',
    [string]$Dir = (Get-Location).Path,
    [int]$TimeoutSec = 30,
    [int]$HoldSec = 3,
    [string]$Json
)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
function New-ClassCondition($cls) { New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, $cls) }

function Get-TermControls {
    foreach ($w in $AE::RootElement.FindAll($Scope::Children, (New-ClassCondition 'CASCADIA_HOSTING_WINDOW_CLASS'))) {
        foreach ($p in $w.FindAll($Scope::Descendants, (New-ClassCondition 'TermControl'))) {
            [pscustomobject]@{ Rid = $p.GetRuntimeId() -join '.'; El = $p }
        }
    }
}
function Get-ClaudePids { @(Get-Process claude -ErrorAction SilentlyContinue | ForEach-Object Id) }

$results = @()
for ($i = 1; $i -le $Runs; $i++) {
    $title = "nyang:t$i"
    $marker = "nyang-exp3-$PID-$i"
    # [이유] claude를 바로 띄우면 강제 종료 시 0이 아닌 종료 코드로 끝나 분할 창이 닫히지 않는다(closeOnExit 기본값 automatic).
    #        래퍼 PowerShell이 claude 종료 뒤 exit 0으로 끝나게 해 창이 닫히게 한다. ';'는 wt 명령 구분자라 EncodedCommand로 넘긴다.
    $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes("claude; exit 0 # $marker"))
    $beforeRids = @(Get-TermControls | ForEach-Object Rid)
    $beforeClaude = Get-ClaudePids

    $sw = [Diagnostics.Stopwatch]::StartNew()
    & wt -w $Window sp -d $Dir --title $title powershell -NoProfile -EncodedCommand $enc

    $new = $null
    while (-not $new -and $sw.Elapsed.TotalSeconds -lt $TimeoutSec) {
        Start-Sleep -Milliseconds 250
        $new = Get-TermControls | Where-Object { $beforeRids -notcontains $_.Rid } | Select-Object -First 1
    }
    $el = if ($new) { $new.El } else { $null }

    $obs = New-Object System.Collections.Generic.List[string]
    $foundMs = $null; $changedMs = $null; $names = @(); $help = $null
    if ($el) {
        $foundMs = $sw.ElapsedMilliseconds
        $last = $null
        while ($sw.Elapsed.TotalSeconds -lt $TimeoutSec) {
            try { $c = $el.Current; $name = $c.Name; $help = $c.HelpText } catch { $obs.Add(("{0}ms element gone" -f $sw.ElapsedMilliseconds)); break }
            $names += $name
            $key = "$name|$help"
            if ($key -ne $last) { $obs.Add(("{0}ms name='{1}' help='{2}'" -f $sw.ElapsedMilliseconds, $name, $help)); $last = $key }
            if (-not $changedMs -and $help -ne $title) { $changedMs = $sw.ElapsedMilliseconds }
            if ($changedMs -and ($sw.ElapsedMilliseconds - $changedMs) -ge $HoldSec * 1000) { break }
            Start-Sleep -Milliseconds 250
        }
    }

    # 이번 회차의 래퍼 PowerShell(명령줄에 marker 포함)이 부모인 claude만 종료한다
    $killed = @()
    foreach ($cpid in (Get-ClaudePids | Where-Object { $beforeClaude -notcontains $_ })) {
        $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$cpid"
        $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($proc.ParentProcessId)"
        if ($parent.CommandLine -like "*$enc*") { taskkill /T /F /PID $cpid | Out-Null; $killed += $cpid }
    }
    # 다음 회차가 이 분할 창을 새 창으로 오인하지 않도록 닫힐 때까지(최대 10초) 기다린다
    $closed = $false
    for ($k = 0; $k -lt 40 -and $new; $k++) {
        Start-Sleep -Milliseconds 250
        if (@(Get-TermControls | ForEach-Object Rid) -notcontains $new.Rid) { $closed = $true; break }
    }

    $distinctNames = @($names | Select-Object -Unique)
    $r = [pscustomobject]@{
        Run          = $i
        Title        = $title
        FoundMs      = $foundMs
        TitleChangedMs = $changedMs
        LastHelpText = $help
        Names        = $distinctNames -join ' / '
        Pass         = [bool]($changedMs -and $distinctNames.Count -eq 1 -and $distinctNames[0] -eq $title)
        KilledPids   = $killed -join ','
        PaneClosed   = $closed
        Observations = @($obs)
    }
    $results += $r
    "run $i pass=$($r.Pass) found=$($foundMs)ms titleChanged=$($changedMs)ms names='$($r.Names)' lastHelp='$help' killed=$($r.KilledPids) closed=$closed"
    $obs | ForEach-Object { "    $_" }
}

$pass = @($results | Where-Object Pass).Count
"summary: $pass / $Runs pass (합격 기준: 10회 중 10회)"
if ($Json) { ConvertTo-Json $results -Depth 4 | Set-Content -Encoding UTF8 $Json }
