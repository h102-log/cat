# 실험 12의 Windows 판: hook 없이 Claude Code의 세션 상태 파일과 대화 기록만으로 hook 사건을 다시 만들 수 있는지, 얼마나 늦는지.
# run.sh(Linux, tmux)와 같은 각본을 Windows Terminal 탭에서 돌린다. 가짜 API(mock.mjs)를 쓰므로 모델 호출은 하지 않는다.
#
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Scratch <비어 있는 임시 폴더> [-Hooked 5] [-Control 3] [-Only text,bash]
#   회차마다 새 설정 폴더(CLAUDE_CONFIG_DIR)와 작업 폴더를 임시 폴더 안에 만들고, 사용자 설정(~/.claude)은 건드리지 않는다.
#   claude는 전용 테스트 창(wt -w nyang-exp12)의 새 탭에서 띄우고, 키는 실험 08의 console-keys.ps1로 그 콘솔에 써넣는다(창 포커스를 건드리지 않음).
#   회차마다의 기록은 results-windows\<회차>.jsonl, 가짜 API의 기록은 results-windows\mock.jsonl, 분석은 results-windows\analysis.txt·results.json.
#   필요한 것: node, claude, wt, Git for Windows(Claude Code의 Bash 도구), curl.exe(Windows 10 이상에 있음).
param(
    [Parameter(Mandatory)][string]$Scratch,
    [int]$Hooked = 5,
    [int]$Control = 3,
    [string]$Window = 'nyang-exp12',
    [string]$Only
)
$ErrorActionPreference = 'Stop'
# [이유] node가 쓰는 UTF-8 출력(각본 이름, 분석 표의 한글)을 콘솔 코드 페이지(CP949)로 읽지 않게 한다
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = $PSScriptRoot
$out = Join-Path $here 'results-windows'
$keys = (Resolve-Path (Join-Path $here '..\08-interrupt-recovery\console-keys.ps1')).Path
$mockPort = 18512
$recPort = 18513
New-Item -ItemType Directory -Force -Path $Scratch, $out | Out-Null
$Scratch = (Resolve-Path $Scratch).Path
$work = Join-Path $Scratch 'work'
$env:NO_PROXY = '127.0.0.1'

# Start-Process의 인자는 한 줄로 이어 붙여지므로 공백이 든 경로는 큰따옴표로 감싼다
function Q([string]$s) { '"' + $s + '"' }

Remove-Item (Join-Path $out 'mock.jsonl') -ErrorAction SilentlyContinue
$mock = Start-Process node -PassThru -NoNewWindow -ArgumentList @((Q "$here\mock.mjs"), $mockPort, (Q "$out\mock.jsonl"), (Q $work))
Start-Sleep -Milliseconds 500

# $Hooks = 기록기 포트를 hook으로 달지('none'이면 달지 않음)
function Invoke-Round([string]$Name, [string]$Hooks) {
    $R = Join-Path $Scratch $Name
    Remove-Item -Recurse -Force -Path $R, $work -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force -Path (Join-Path $R 'config'), $work | Out-Null
    # 가짜 API는 하나만 띄우고 작업 폴더 경로를 고정해 두었으므로 회차마다 같은 자리에 새로 만든다
    [IO.File]::WriteAllText((Join-Path $work 'a.txt'), "nyang exp12 line`n")
    [IO.File]::WriteAllText((Join-Path $work 'b.txt'), "nyang exp12 other`n")
    & node "$here\settings.mjs" "$R\settings.json" $Hooks
    $log = Join-Path $R 'log.jsonl'
    Remove-Item $log -ErrorAction SilentlyContinue
    $rec = Start-Process node -PassThru -NoNewWindow -ArgumentList @((Q "$here\record.mjs"), $recPort, (Q "$R\config"), (Q $log))
    Start-Sleep -Milliseconds 500

    # [이유] 이 스크립트를 Claude Code 세션 안에서 부르면 새 탭이 CLAUDE_CODE_CHILD_SESSION 등을 물려받으므로 CLAUDE*를 지운다(실험 08 start-session.ps1과 같음).
    #        ANTHROPIC*도 지워 사용자의 API 설정이 섞이지 않게 한다.
    # [이유] 강제 종료된 claude는 종료 코드가 0이 아니라 탭이 닫히지 않으므로 끝에 exit 0.
    # [이유] 키를 써넣을 콘솔은 상태 파일이 생기기 전(첫 실행 질문)에도 알아야 하므로, 같은 콘솔에 붙은 탭의 powershell 번호를 파일로 남긴다.
    $pidFile = Join-Path $R 'console.pid'
    $cmd = "Set-Content -Path '$pidFile' -Value `$PID; " +
        "Remove-Item Env:CLAUDE* -ErrorAction SilentlyContinue; Remove-Item Env:ANTHROPIC* -ErrorAction SilentlyContinue; " +
        "`$env:CLAUDE_CONFIG_DIR = '$R\config'; `$env:NO_PROXY = '127.0.0.1'; `$env:DISABLE_AUTOUPDATER = '1'; " +
        "`$env:CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1'; `$env:ANTHROPIC_API_KEY = 'sk-ant-api03-nyang-exp12-not-a-real-key'; " +
        "`$env:ANTHROPIC_BASE_URL = 'http://127.0.0.1:$mockPort'; " +
        "claude --permission-mode default --settings '$R\settings.json'; exit 0"
    # [이유] wt는 명령줄의 ';'를 하위 명령 구분자로 읽으므로 EncodedCommand로 넘긴다(실험 03·08과 같음).
    $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
    & wt -w $Window nt -d $work --title "exp12-$Name" powershell -NoProfile -EncodedCommand $enc

    $driveArgs = @("$here\drive.mjs", '--config', "$R\config", '--mark', "http://127.0.0.1:$recPort/mark", '--backend', 'console', '--keys', $keys, '--console-pid', $pidFile)
    if ($Only) { $driveArgs += @('--only', $Only) }
    & node @driveArgs
    Start-Sleep -Seconds 1
    Stop-Process -Id $rec.Id -ErrorAction SilentlyContinue
    if (Test-Path $log) { Copy-Item $log (Join-Path $out "$Name.jsonl") -Force }
}

try {
    for ($i = 1; $i -le $Hooked; $i++) { Invoke-Round "hooked-$i" $recPort }
    for ($i = 1; $i -le $Control; $i++) { Invoke-Round "control-$i" 'none' }
} finally {
    Stop-Process -Id $mock.Id -ErrorAction SilentlyContinue
}

$text = & node "$here\analyze.mjs" $out
$text | Out-File -Encoding utf8 (Join-Path $out 'analysis.txt')
$text
