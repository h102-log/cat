# 1단계 실험 항목 1 보조: 키보드 포커스가 바뀔 때마다 포커스 요소를 출력한다. 분할 창을 클릭하며 확인한다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File watch-focus.ps1 [-Seconds 30]
param([int]$Seconds = 30)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$last = $null
$end = (Get-Date).AddSeconds($Seconds)
"watching focus for $Seconds s"
while ((Get-Date) -lt $end) {
    try {
        $e = $AE::FocusedElement
        $c = $e.Current
        $key = "$($c.ClassName)|$($e.GetRuntimeId() -join '.')"
        if ($key -ne $last) {
            '{0:HH:mm:ss.fff} cls={1} name=''{2}'' rid={3}' -f (Get-Date), $c.ClassName, $c.Name, ($e.GetRuntimeId() -join '.')
            $last = $key
        }
    } catch { }  # 포커스 요소가 읽는 사이 사라지면 다음 주기에 다시 읽는다
    Start-Sleep -Milliseconds 200
}
