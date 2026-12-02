# 항목 4 후속: hook 설정 위치(프로젝트 .claude/settings.json, 로컬 .claude/settings.local.json)별로 terminalSequence가 반영되는지 확인한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File hook-location.ps1 -Dir <이미 신뢰한 저장소 루트> [-Runs 2]
# Dir\.claude에 설정 파일을 하나씩 잠깐 만들고 run.ps1(빈 --settings)로 claude를 띄운 뒤 지운다.
# hook은 NYANG_EXP4_RUN이 있는 세션, 즉 run.ps1이 띄운 claude에서만 hook.mjs를 실행한다.
param([Parameter(Mandatory)][string]$Dir, [int]$Runs = 2)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
$claudeDir = Join-Path $Dir '.claude'
$files = 'settings.json', 'settings.local.json'
foreach ($f in $files) { if (Test-Path (Join-Path $claudeDir $f)) { throw "$(Join-Path $claudeDir $f) 이(가) 이미 있어 덮어쓰지 않음" } }

$hookPath = (Join-Path $PSScriptRoot 'hook.mjs') -replace '\\', '/'
# [이유] Git Bash가 있으면 Windows의 command hook은 bash로 실행된다(hooks 문서). 그래서 조건문을 bash 문법으로 쓴다.
$cmd = 'if [ -n "$NYANG_EXP4_RUN" ]; then node "' + $hookPath + '"; fi'
$json = @{ hooks = @{ SessionStart = @(@{ hooks = @(@{ type = 'command'; command = $cmd }) }) } } | ConvertTo-Json -Depth 6
$empty = Join-Path $env:TEMP "nyang-exp4-empty-$PID.json"
Set-Content -Encoding ASCII $empty '{}'
$createdDir = -not (Test-Path $claudeDir)

try {
    foreach ($f in $files) {
        $path = Join-Path $claudeDir $f
        New-Item -ItemType Directory -Force $claudeDir | Out-Null
        Set-Content -Encoding ASCII $path $json
        try {
            "== $f =="
            # run.ps1은 hook 로그 이름에 자기 PID를 쓰므로 위치마다 별도 프로세스로 실행한다
            powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'run.ps1') -Runs $Runs -Dir $Dir -Settings $empty |
                Where-Object { $_ -match '^(run |summary|hook log)' }
        } finally { Remove-Item $path }
    }
} finally {
    if ($createdDir -and (Test-Path $claudeDir) -and -not (Get-ChildItem $claudeDir)) { Remove-Item $claudeDir }
    Remove-Item $empty
}
