# 냥터미널 포터블 ZIP을 만든다(specs/2026-12-06-portable-zip-autostart.md D1·D4).
#   powershell -NoProfile -ExecutionPolicy Bypass -File overlay\package\package.ps1 [-SkipBuild]
# 엔진 웹뷰 페이지와 GNU 툴체인 release 빌드를 만든 뒤 overlay\target\package\nyang-terminal-<버전>-windows-x64.zip을 쓰고 그 경로를 출력한다.
# ZIP 안에는 폴더 nyang-terminal 하나에 nyang-overlay.exe, WebView2Loader.dll, README.txt가 있다.
# -SkipBuild는 이미 빌드한 target\release를 그대로 묶는다.
param([switch]$SkipBuild)

$overlay = Split-Path -Parent $PSScriptRoot
$root = Split-Path -Parent $overlay
$version = (Select-String -Path (Join-Path $overlay 'Cargo.toml') -Pattern '^version\s*=\s*"([^"]+)"' | Select-Object -First 1).Matches[0].Groups[1].Value

# 빌드 도구는 진행 상황을 표준 오류로 쓰므로, 빌드가 끝날 때까지는 종료 코드로만 실패를 본다.
if (-not $SkipBuild) {
    Push-Location (Join-Path $root 'engine')
    try {
        npm install --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw "npm install이 실패했습니다($LASTEXITCODE)" }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "엔진 빌드가 실패했습니다($LASTEXITCODE)" }
    } finally { Pop-Location }
    Push-Location $overlay
    try {
        cargo +stable-x86_64-pc-windows-gnu build --release
        if ($LASTEXITCODE -ne 0) { throw "오버레이 빌드가 실패했습니다($LASTEXITCODE)" }
    } finally { Pop-Location }
}

$ErrorActionPreference = 'Stop'
$release = Join-Path $overlay 'target\release'
$out = Join-Path $overlay 'target\package'
$zip = Join-Path $out "nyang-terminal-$version-windows-x64.zip"
$files = (Join-Path $release 'nyang-overlay.exe'), (Join-Path $release 'WebView2Loader.dll'), (Join-Path $PSScriptRoot 'README.txt')

New-Item -ItemType Directory -Force $out | Out-Null
if (Test-Path $zip) { Remove-Item -Force $zip }
# PowerShell 5.1의 Compress-Archive와 ZipFile.CreateFromDirectory는 항목 경로에 역슬래시를 쓴다(2026-12-06 확인).
# ZIP 표준대로 슬래시를 쓰도록 항목 이름을 직접 정해 넣는다.
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::Open($zip, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $files) {
        $name = 'nyang-terminal/' + (Split-Path -Leaf $file)
        [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file, $name, [System.IO.Compression.CompressionLevel]::Optimal)
    }
} finally { $archive.Dispose() }
Write-Output $zip
