# 1단계 추가 확인: Tauri(WebView2) 투명 창이 검게 나오는지 화면 픽셀로 잰다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 [-Positions "4300,300;600,400"] [-Cases blur,nrb] [-KillGpu 6] [-Fault] [-Json results.json] [-PngDir shots]
# 위치(물리 좌표)마다 경우를 하나씩 띄운다. 자홍색 배경 창을 깔고 그 위에 시험 창을 놓은 뒤, 화면을 캡처해 세 띠(투명·불투명·반투명)의 색을 잰다.
# 경우 이름: blur = tao 기본 경로(DwmEnableBlurBehindWindow), nrb = noRedirectionBitmap 경로. 뒤에 -nogpu(--disable-gpu), -plain(클릭 투과·NOACTIVATE·TOOLWINDOW 없음)을 붙인다.
# -KillGpu N: WebView2 GPU 프로세스를 N번 죽이고 매번 다시 잰다. -Fault: DwmEnableBlurBehindWindow(FALSE)를 넣어 검게 만든 뒤 복구 절차(tauri#16341)를 시험한다.
param(
    [string]$Exe = (Join-Path $PSScriptRoot 'app\target\debug\nyang-transparent-test.exe'),
    [string]$Positions = '4300,300;600,400',
    [string[]]$Cases = @('blur', 'nrb', 'blur-nogpu', 'nrb-nogpu', 'blur-plain', 'nrb-plain'),
    [int]$KillGpu = 0, [switch]$Fault, [string]$Json, [string]$PngDir)

[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices; using System.Text; using System.Windows.Forms;
namespace NyangT {
  public static class W {
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int idx);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] public static extern bool RedrawWindow(IntPtr h, IntPtr rc, IntPtr rgn, uint flags);
    [DllImport("gdi32.dll")] public static extern IntPtr CreateRectRgn(int l, int t, int r, int b);
    [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr o);
    [DllImport("dwmapi.dll")] public static extern int DwmEnableBlurBehindWindow(IntPtr h, ref BB bb);
    [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr h);
    [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr h, IntPtr dc);
    [DllImport("gdi32.dll")] public static extern bool BitBlt(IntPtr dst, int x, int y, int w, int h, IntPtr src, int sx, int sy, uint rop);
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] public struct BB { public uint dwFlags; public bool fEnable; public IntPtr hRgnBlur; public bool fTransitionOnMaximized; }

    // 프로세스의 보이는 최상위 창 중 제목이 같은 것
    public static IntPtr FindWindow(uint pid, string title) {
      IntPtr found = IntPtr.Zero;
      EnumWindows(delegate(IntPtr h, IntPtr l) {
        uint p; GetWindowThreadProcessId(h, out p);
        if (p != pid || !IsWindowVisible(h)) return true;
        StringBuilder s = new StringBuilder(256); GetWindowText(h, s, 256);
        if (s.ToString() != title) return true;
        found = h; return false;
      }, IntPtr.Zero);
      return found;
    }
  }

  // 시험 창 뒤에 까는 단색 창. 포커스를 가져가지 않고 작업 표시줄에도 나오지 않는다
  public class Backdrop : Form {
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams {
      get { CreateParams p = base.CreateParams; p.ExStyle |= 0x08000000 | 0x80 | 0x8; return p; }  // NOACTIVATE | TOOLWINDOW | TOPMOST
    }
  }

  public class Stats {
    public bool Control;       // 배경 창 바깥 테두리 10px가 모두 배경색인가(캡처가 유효한가)
    public int OutsideOff;     // 시험 창 클라이언트 영역 밖에서 배경색이 아닌 픽셀 수(테두리·그림자)
    public double Left, Mid, Right;  // 각 띠 안쪽에서 기대 색과 맞는 픽셀 비율
    public double LeftBlack;   // 왼쪽(투명) 띠 안쪽에서 검정 계열(최대 채널 40 이하) 픽셀 비율
    public int LeftOff;        // 왼쪽 띠 전체(가장자리 포함)에서 배경색이 아닌 픽셀 수
    public int MarkerX;        // 가운데 띠 위쪽의 흰 사각형 위치(없으면 -1)
    public string LeftRgb, MidRgb, RightRgb;  // 각 띠 안쪽의 평균색
  }

  public static class Px {
    const int Tol = 3;
    static bool Near(byte[] px, int i, int r, int g, int b) {
      return Math.Abs(px[i + 2] - r) <= Tol && Math.Abs(px[i + 1] - g) <= Tol && Math.Abs(px[i] - b) <= Tol;
    }
    // 화면의 한 영역을 계층 창까지 포함해 캡처한다(SRCCOPY | CAPTUREBLT). Graphics.CopyFromScreen은 두 값의 조합을 받지 않는다
    public static Bitmap Grab(int x, int y, int w, int h) {
      Bitmap bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
      using (Graphics g = Graphics.FromImage(bmp)) {
        IntPtr dst = g.GetHdc(), src = W.GetDC(IntPtr.Zero);
        W.BitBlt(dst, 0, 0, w, h, src, x, y, 0x40CC0020);
        W.ReleaseDC(IntPtr.Zero, src); g.ReleaseHdc(dst);
      }
      return bmp;
    }
    // bmp: 배경 창 전체를 캡처한 것. (wx, wy, ww, wh): 그 안에서 시험 창 클라이언트 영역
    public static Stats Analyze(Bitmap bmp, int wx, int wy, int ww, int wh) {
      BitmapData d = bmp.LockBits(new Rectangle(0, 0, bmp.Width, bmp.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      byte[] px = new byte[d.Stride * bmp.Height]; Marshal.Copy(d.Scan0, px, 0, px.Length); bmp.UnlockBits(d);
      int W = bmp.Width, H = bmp.Height, st = d.Stride;
      Stats s = new Stats(); s.Control = true; s.MarkerX = -1;
      for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
        if (x >= wx && x < wx + ww && y >= wy && y < wy + wh) continue;
        if (Near(px, y * st + x * 4, 255, 0, 255)) continue;
        s.OutsideOff++;
        if (x < 10 || y < 10 || x >= W - 10 || y >= H - 10) s.Control = false;
      }
      int a = (int)Math.Round(ww / 3.0), b = (int)Math.Round(2 * ww / 3.0);
      int y0 = wy + (int)(wh * 0.3), y1 = wy + (int)(wh * 0.9), inset = (int)(ww * 0.04);
      s.Left = Band(px, st, wx + inset, wx + a - inset, y0, y1, 255, 0, 255, out s.LeftRgb, out s.LeftBlack);
      double dummy;
      s.Mid = Band(px, st, wx + a + inset, wx + b - inset, y0, y1, 0, 200, 83, out s.MidRgb, out dummy);
      s.Right = Band(px, st, wx + b + inset, wx + ww - inset, y0, y1, 128, 0, 255, out s.RightRgb, out dummy);
      for (int y = wy; y < wy + wh; y++) for (int x = wx; x < wx + a - 2; x++)
        if (!Near(px, y * st + x * 4, 255, 0, 255)) s.LeftOff++;
      int my = wy + (int)(wh * 0.1);
      for (int x = wx + a; x < wx + b; x++) {
        int i = my * st + x * 4;
        if (px[i] > 240 && px[i + 1] > 240 && px[i + 2] > 240) { s.MarkerX = x - wx - a; break; }
      }
      return s;
    }
    static double Band(byte[] px, int st, int x0, int x1, int y0, int y1, int r, int g, int b, out string rgb, out double black) {
      long n = 0, hit = 0, blk = 0, sr = 0, sg = 0, sb = 0;
      for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) {
        int i = y * st + x * 4; n++;
        if (Near(px, i, r, g, b)) hit++;
        if (px[i] <= 40 && px[i + 1] <= 40 && px[i + 2] <= 40) blk++;
        sr += px[i + 2]; sg += px[i + 1]; sb += px[i];
      }
      rgb = (sr / n) + "," + (sg / n) + "," + (sb / n);
      black = (double)blk / n;
      return (double)hit / n;
    }
  }
}
'@
[void][NyangT.W]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

if (-not (Test-Path $Exe)) { throw "시험 앱이 없음: $Exe (app 폴더에서 cargo build)" }
$Cases = @($Cases -split ',')   # powershell -File로 실행하면 "blur,nrb"가 문자열 하나로 들어온다
if ($PngDir) { [void](New-Item -ItemType Directory -Force $PngDir) }
$BdW = 600; $BdH = 460; $Margin = 40   # 배경 창 크기와, 그 안에서 시험 창을 놓는 여백(물리 픽셀)

# 배경 창이 계속 그려지도록 기다리는 동안 메시지를 처리한다
function Wait-Ms([int]$Ms) {
    $t = [Diagnostics.Stopwatch]::StartNew()
    while ($t.ElapsedMilliseconds -lt $Ms) { [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 }
}

function Get-ClientRect([IntPtr]$Hwnd) {
    $c = New-Object NyangT.W+RECT; $p = New-Object NyangT.W+POINT
    [void][NyangT.W]::GetClientRect($Hwnd, [ref]$c); [void][NyangT.W]::ClientToScreen($Hwnd, [ref]$p)
    [pscustomobject]@{ X = $p.X; Y = $p.Y; W = $c.R; H = $c.B }
}

# 앱 프로세스 아래의 WebView2 프로세스들(브라우저 → GPU·렌더러)
function Get-WebViewProcs([int]$AppPid) {
    $all = @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'")
    $ids = @($AppPid); $out = @()
    do {
        $next = @($all | Where-Object { $ids -contains $_.ParentProcessId -and $out.ProcessId -notcontains $_.ProcessId })
        $out += $next; $ids = @($next.ProcessId)
    } while ($next.Count)
    $out
}
# GPU 프로세스의 렌더링 관련 인자와, 렌더러가 소프트웨어 합성(--disable-gpu-compositing)으로 떴는지
function Get-GpuInfo([int]$AppPid) {
    $procs = @(Get-WebViewProcs $AppPid)
    $gpu = @($procs | Where-Object { $_.CommandLine -match '--type=gpu-process' })
    $flags = if ($gpu.Count) { ([regex]::Matches($gpu[0].CommandLine, '--(use-angle|use-gl|disable-gpu[\w-]*)(=\S+)?') | ForEach-Object Value) -join ' ' } else { '' }
    [pscustomobject]@{
        pid = if ($gpu.Count) { $gpu[0].ProcessId } else { $null }
        flags = $flags
        softwareCompositing = [bool]@($procs | Where-Object { $_.CommandLine -match '--type=renderer' -and $_.CommandLine -match '--disable-gpu-compositing' }).Count
    }
}

$records = New-Object System.Collections.Generic.List[object]
foreach ($pos in $Positions -split ';') {
    $bx, $by = $pos -split ',' | ForEach-Object { [int]$_ }
    $bd = New-Object NyangT.Backdrop
    $bd.FormBorderStyle = 'None'; $bd.StartPosition = 'Manual'; $bd.AutoScaleMode = 'None'
    $bd.BackColor = [Drawing.Color]::FromArgb(255, 0, 255); $bd.ShowInTaskbar = $false
    $bd.Show()
    [void][NyangT.W]::SetWindowPos($bd.Handle, [IntPtr]::new(-1), $bx, $by, $BdW, $BdH, 0x10)  # HWND_TOPMOST, SWP_NOACTIVATE
    Wait-Ms 300
    try {
        foreach ($case in $Cases) {
            $dataDir = Join-Path $env:TEMP "nyang-tt-$PID-$($records.Count)"
            $psi = New-Object Diagnostics.ProcessStartInfo $Exe
            $psi.UseShellExecute = $false
            $psi.EnvironmentVariables['WEBVIEW2_USER_DATA_FOLDER'] = $dataDir
            if ($case -match 'nrb') { $psi.EnvironmentVariables['NYANG_NRB'] = '1' }
            if ($case -match 'plain') { $psi.EnvironmentVariables['NYANG_PLAIN'] = '1' }
            if ($case -match 'nogpu') { $psi.EnvironmentVariables['WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'] = '--disable-gpu' }
            $app = [Diagnostics.Process]::Start($psi)
            $rec = [ordered]@{ case = $case; pos = $pos; captures = @() }
            try {
                $hwnd = [IntPtr]::Zero; $t = [Diagnostics.Stopwatch]::StartNew()
                while ($hwnd -eq [IntPtr]::Zero -and $t.ElapsedMilliseconds -lt 30000 -and -not $app.HasExited) {
                    Wait-Ms 100; $hwnd = [NyangT.W]::FindWindow([uint32]$app.Id, 'nyang-transparent-test')
                }
                if ($hwnd -eq [IntPtr]::Zero) { throw "창을 찾지 못함 (종료됨=$($app.HasExited))" }
                $rec.windowMs = $t.ElapsedMilliseconds
                # 배경 창 위로 옮기고(HWND_TOPMOST, SWP_NOSIZE|SWP_NOACTIVATE) DPI 전환이 끝나 크기가 멈출 때까지 기다린다
                [void][NyangT.W]::SetWindowPos($hwnd, [IntPtr]::new(-1), $bx + $Margin, $by + $Margin, 0, 0, 0x11)
                $prev = ''; $same = 0
                while ($same -lt 5) { Wait-Ms 100; $c = Get-ClientRect $hwnd; $now = "$($c.X),$($c.Y),$($c.W),$($c.H)"; if ($now -eq $prev) { $same++ } else { $same = 0; $prev = $now } }
                $rec.dpi = [NyangT.W]::GetDpiForWindow($hwnd)
                $rec.client = $prev
                $wr = New-Object NyangT.W+RECT; [void][NyangT.W]::GetWindowRect($hwnd, [ref]$wr)
                $rec.window = "$($wr.L),$($wr.T),$($wr.R - $wr.L),$($wr.B - $wr.T)"
                $rec.exStyle = '0x{0:X8}' -f ([NyangT.W]::GetWindowLongPtr($hwnd, -20).ToInt64() -band 0xFFFFFFFF)  # GWL_EXSTYLE
                $g0 = Get-GpuInfo $app.Id
                $rec.gpuFlags = $g0.flags; $rec.softwareCompositing = $g0.softwareCompositing

                $capture = {
                    param([string]$Label)
                    $c = Get-ClientRect $hwnd
                    $bmp = [NyangT.Px]::Grab($bx, $by, $BdW, $BdH)
                    $s = [NyangT.Px]::Analyze($bmp, $c.X - $bx, $c.Y - $by, $c.W, $c.H)
                    if ($PngDir) { $bmp.Save((Join-Path $PngDir "$case-$($rec.dpi)dpi-$Label.png"), [Drawing.Imaging.ImageFormat]::Png) }
                    $bmp.Dispose()
                    $verdict = if (-not $s.Control) { 'invalid' } elseif ($s.LeftBlack -gt 0.5) { 'BLACK' } elseif ($s.Left -ge 0.99 -and $s.Mid -ge 0.99 -and $s.Right -ge 0.99) { 'ok' } else { 'off' }
                    $o = [ordered]@{ label = $Label; verdict = $verdict; foreground = ([NyangT.W]::GetForegroundWindow() -eq $hwnd)
                        left = [math]::Round($s.Left, 4); mid = [math]::Round($s.Mid, 4); right = [math]::Round($s.Right, 4); leftBlack = [math]::Round($s.LeftBlack, 4)
                        leftOff = $s.LeftOff; outsideOff = $s.OutsideOff; markerX = $s.MarkerX; leftRgb = $s.LeftRgb; midRgb = $s.MidRgb; rightRgb = $s.RightRgb }
                    "{0,-12} {1,3}dpi {2,-10} {3,-7} left={4} mid={5} right={6} leftOff={7} outsideOff={8} marker={9} rgb=[{10}|{11}|{12}]" -f `
                        $case, $rec.dpi, $Label, $verdict, $o.left, $o.mid, $o.right, $o.leftOff, $o.outsideOff, $o.markerX, $o.leftRgb, $o.midRgb, $o.rightRgb | Write-Host
                    $rec.captures += [pscustomobject]$o
                }
                Wait-Ms 1500; & $capture 't1'
                Wait-Ms 2000; & $capture 't2'

                if ($KillGpu -gt 0) {
                    $rec.gpuKills = @()
                    for ($i = 1; $i -le $KillGpu; $i++) {
                        $before = Get-GpuInfo $app.Id
                        if (-not $before.pid) { $rec.gpuKills += [pscustomobject]@{ n = $i; killed = $null; note = 'GPU 프로세스 없음' }; break }
                        Stop-Process -Id $before.pid -Force
                        Wait-Ms 2500
                        $after = Get-GpuInfo $app.Id
                        $rec.gpuKills += [pscustomobject]@{ n = $i; killed = $before.pid; newPid = $after.pid; flags = $after.flags; softwareCompositing = $after.softwareCompositing }
                        & $capture "gpukill$i"
                    }
                }
                if ($Fault) {
                    $bb = New-Object NyangT.W+BB; $bb.dwFlags = 1; $bb.fEnable = $false   # DWM_BB_ENABLE
                    $hr1 = [NyangT.W]::DwmEnableBlurBehindWindow($hwnd, [ref]$bb)
                    Wait-Ms 800; & $capture 'fault'
                    # 복구: 창을 만들 때와 같은 빈 영역 blur-behind를 다시 걸고 프레임을 다시 계산시킨 뒤 다시 그린다
                    $rgn = [NyangT.W]::CreateRectRgn(0, 0, -1, -1)
                    $bb.dwFlags = 3; $bb.fEnable = $true; $bb.hRgnBlur = $rgn                  # DWM_BB_ENABLE | DWM_BB_BLURREGION
                    $hr2 = [NyangT.W]::DwmEnableBlurBehindWindow($hwnd, [ref]$bb)
                    [void][NyangT.W]::DeleteObject($rgn)
                    [void][NyangT.W]::SetWindowPos($hwnd, [IntPtr]::Zero, 0, 0, 0, 0, 0x37)    # NOSIZE|NOMOVE|NOZORDER|NOACTIVATE|FRAMECHANGED
                    [void][NyangT.W]::RedrawWindow($hwnd, [IntPtr]::Zero, [IntPtr]::Zero, 0x485) # INVALIDATE|ERASE|ALLCHILDREN|FRAME
                    Wait-Ms 800; & $capture 'recovered'
                    $rec.fault = [pscustomobject]@{ disableHr = ('0x{0:X8}' -f $hr1); restoreHr = ('0x{0:X8}' -f $hr2) }
                }
            }
            catch { $rec.error = "$_"; Write-Host "$case $pos 오류: $_" }
            finally {
                $kids = @(Get-WebViewProcs $app.Id)
                if (-not $app.HasExited) { $app.Kill(); [void]$app.WaitForExit(5000) }
                Wait-Ms 1500
                foreach ($k in $kids) { Stop-Process -Id $k.ProcessId -Force -ErrorAction SilentlyContinue }
                Wait-Ms 300
                Remove-Item -Recurse -Force $dataDir -ErrorAction SilentlyContinue
            }
            $records.Add([pscustomobject]$rec)
        }
    }
    finally { $bd.Close(); $bd.Dispose() }
}
if ($Json) { ConvertTo-Json -InputObject $records.ToArray() -Depth 5 | Set-Content -Path $Json -Encoding UTF8; "saved $Json" }
