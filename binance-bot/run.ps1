# Chạy bot Binance trong cửa sổ này. ĐÓNG CỬA SỔ = DỪNG BOT.
# Cách mở: nhấp đúp chay-bot.bat   (hoặc trong PowerShell: powershell -ExecutionPolicy Bypass -File .\run.ps1)
# Đổi API key: chạy với -DoiKey   (hoặc xóa file api-keys.xml)
# Tiến trình được ghi vào launcher.log (không bao giờ ghi key).
param([switch]$DoiKey)

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot
$LogFile = Join-Path $PSScriptRoot "launcher.log"

function Write-Log([string]$msg) {
    Add-Content -Path $LogFile -Value ((Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "  " + $msg) -Encoding UTF8
}

function Show-Msg([string]$text, [string]$kind = "Information", [string]$buttons = "OK") {
    Add-Type -AssemblyName System.Windows.Forms
    return [System.Windows.Forms.MessageBox]::Show($text, "Binance Bot", $buttons, $kind)
}

function Test-ApiKeys([string]$k, [string]$s) {
    # Binance API key / secret: 64 letters+digits each (allow 32-128 to be safe)
    if (-not $k) { return "Ô API Key đang trống." }
    if (-not $s) { return "Ô API Secret đang trống." }
    if ($k -notmatch '^[A-Za-z0-9]{32,128}$') { return "API Key không đúng định dạng (phải là chuỗi chữ và số, không có khoảng trắng). Bạn đang nhập $($k.Length) ký tự." }
    if ($s -notmatch '^[A-Za-z0-9]{32,128}$') { return "API Secret không đúng định dạng (phải là chuỗi chữ và số, không có khoảng trắng). Bạn đang nhập $($s.Length) ký tự." }
    if ($k -eq $s) { return "API Key và API Secret giống nhau - có thể bạn dán 2 lần cùng một chuỗi." }
    return $null
}

function Read-ApiKeys([string]$cheDo) {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $f = New-Object System.Windows.Forms.Form
    $f.Text = "Binance Bot - nhập API key ($cheDo)"
    $f.ClientSize = New-Object System.Drawing.Size(600, 230)
    $f.StartPosition = "CenterScreen"
    $f.FormBorderStyle = "FixedDialog"
    $f.MaximizeBox = $false
    $f.MinimizeBox = $false
    $f.TopMost = $true
    $f.Font = New-Object System.Drawing.Font("Segoe UI", 10)

    $l1 = New-Object System.Windows.Forms.Label
    $l1.Text = "API Key:"; $l1.Location = New-Object System.Drawing.Point(15, 22); $l1.AutoSize = $true
    $t1 = New-Object System.Windows.Forms.TextBox
    $t1.Location = New-Object System.Drawing.Point(120, 18); $t1.Width = 460

    $l2 = New-Object System.Windows.Forms.Label
    $l2.Text = "API Secret:"; $l2.Location = New-Object System.Drawing.Point(15, 62); $l2.AutoSize = $true
    $t2 = New-Object System.Windows.Forms.TextBox
    $t2.Location = New-Object System.Drawing.Point(120, 58); $t2.Width = 460; $t2.UseSystemPasswordChar = $true

    $cb = New-Object System.Windows.Forms.CheckBox
    $cb.Text = "Hiện secret"; $cb.Location = New-Object System.Drawing.Point(120, 92); $cb.AutoSize = $true
    $cb.Add_CheckedChanged({ $t2.UseSystemPasswordChar = -not $cb.Checked })

    $info = New-Object System.Windows.Forms.Label
    $info.Text = "Dán bằng Ctrl+V hoặc chuột phải > Paste. Key được lưu mã hóa, chỉ tài khoản Windows này đọc được."
    $info.Location = New-Object System.Drawing.Point(15, 128); $info.Size = New-Object System.Drawing.Size(570, 40)

    $ok = New-Object System.Windows.Forms.Button
    $ok.Text = "OK"; $ok.Location = New-Object System.Drawing.Point(380, 180); $ok.Width = 95
    $ok.DialogResult = [System.Windows.Forms.DialogResult]::OK
    $cancel = New-Object System.Windows.Forms.Button
    $cancel.Text = "Hủy"; $cancel.Location = New-Object System.Drawing.Point(485, 180); $cancel.Width = 95
    $cancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel

    $f.Controls.AddRange(@($l1, $t1, $l2, $t2, $cb, $info, $ok, $cancel))
    $f.AcceptButton = $ok
    $f.CancelButton = $cancel
    $f.Add_Shown({ $f.Activate(); $t1.Focus() })
    $res = $f.ShowDialog()
    $k = ($t1.Text -replace '\s', '')
    $s = ($t2.Text -replace '\s', '')
    $f.Dispose()
    if ($res -ne [System.Windows.Forms.DialogResult]::OK) { return $null }
    return @($k, $s)
}

function Exit-Launcher([int]$code) {
    Write-Log "exit $code"
    Write-Host ""
    Read-Host "Nhấn Enter để đóng cửa sổ" | Out-Null
    exit $code
}

# lỗi bất ngờ: hiện thông báo và giữ cửa sổ mở để đọc được
trap {
    Write-Log "ERROR: $_"
    Write-Host ""
    Write-Host "LỖI: $_" -ForegroundColor Red
    Exit-Launcher 1
}

try { $Host.UI.RawUI.WindowTitle = "BINANCE BOT - dong cua so nay de dung bot" } catch {}
$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8"
Write-Log "launcher start"
Write-Host "Binance Bot - đang khởi động..." -ForegroundColor Cyan

# ---- 1. Python ----
$PyCmd = $null
foreach ($cand in @(@("py", "-3"), @("python"), @("python3"))) {
    if (Get-Command $cand[0] -ErrorAction SilentlyContinue) {
        $extra = @($cand | Select-Object -Skip 1)
        try { $v = & $cand[0] @extra --version 2>&1 } catch { continue }
        if ($LASTEXITCODE -eq 0 -and "$v" -match "Python 3\.(\d+)" -and [int]$Matches[1] -ge 10) { $PyCmd = $cand; break }
    }
}
if (-not $PyCmd) {
    Write-Log "python not found"
    Write-Host "Chưa có Python 3.10 trở lên." -ForegroundColor Red
    Write-Host "Tải tại https://www.python.org/downloads/ , khi cài nhớ tích 'Add python.exe to PATH', rồi mở lại."
    Exit-Launcher 1
}
$PyExe = $PyCmd[0]
$PyArgs = @($PyCmd | Select-Object -Skip 1)
function Invoke-Py { & $PyExe @PyArgs @args }
Write-Log "python: $($PyCmd -join ' ')"

$ErrorActionPreference = "Continue"
Invoke-Py -c "import pandas, numpy, requests" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Log "installing requirements"
    Write-Host "Đang cài thư viện (chỉ lần đầu)..." -ForegroundColor Yellow
    Invoke-Py -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { Write-Host "Cài thư viện thất bại." -ForegroundColor Red; Exit-Launcher 1 }
}
$ErrorActionPreference = "Stop"

# ---- 2. Config ----
if (-not (Test-Path "config.json")) {
    Copy-Item "config.futures.example.json" "config.json"
    Write-Log "created config.json"
    Write-Host "Đã tạo config.json từ mẫu Futures (đang để testnet = true)." -ForegroundColor Yellow
    Write-Host "Sửa config.json (symbol, testnet, risk...) trong Notepad, lưu lại rồi chạy lại bot."
    Start-Process notepad.exe "config.json"
    Exit-Launcher 0
}
$cfg = Get-Content "config.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$that = ($cfg.testnet -eq $false)
$cheDo = "TESTNET"
if ($that) { $cheDo = "TÀI KHOẢN THẬT" }
Write-Log "config: $($cfg.symbol) $($cfg.interval) $($cfg.market) testnet=$($cfg.testnet)"

# ---- 3. API key: hộp thoại Windows, lưu mã hóa bằng DPAPI (chỉ tài khoản Windows này trên máy này đọc được) ----
$keyFile = Join-Path $PSScriptRoot "api-keys.xml"
if ($DoiKey -and (Test-Path $keyFile)) { Remove-Item $keyFile }
if (-not (Test-Path $keyFile)) {
    Write-Log "asking for API key (form)"
    Write-Host "Một cửa sổ 'nhập API key' sẽ hiện ra (có thể nằm sau các cửa sổ khác - xem thanh taskbar)." -ForegroundColor Cyan
    $keys = $null
    for ($try = 1; $try -le 3 -and -not $keys; $try++) {
        $r = Read-ApiKeys $cheDo
        if ($null -eq $r) { break }   # Cancel / đóng form
        $err = Test-ApiKeys $r[0] $r[1]
        if ($err) {
            Write-Log "key format rejected: $err"
            Show-Msg "$err`n`nHãy nhập lại." "Warning" | Out-Null
        } else { $keys = $r }
    }
    if (-not $keys) {
        Write-Log "key entry cancelled or invalid"
        Write-Host "Chưa nhập key hợp lệ (hoặc bấm Hủy). Bot không chạy." -ForegroundColor Red
        Exit-Launcher 1
    }
    Write-Log "key length $($keys[0].Length), secret length $($keys[1].Length) (Binance keys are 64)"
    $sec = ConvertTo-SecureString $keys[1] -AsPlainText -Force
    New-Object System.Management.Automation.PSCredential($keys[0], $sec) | Export-Clixml -Path $keyFile
    $keys = $null
    Write-Log "API key saved (encrypted)"
}
$cred = Import-Clixml -Path $keyFile
$env:BINANCE_API_KEY = $cred.UserName
$env:BINANCE_API_SECRET = $cred.GetNetworkCredential().Password

# ---- 4. Xác nhận tiền thật (chỉ hỏi lần đầu) ----
if ($that) {
    $mark = Join-Path $PSScriptRoot ".da-xac-nhan-tien-that"
    if (-not (Test-Path $mark)) {
        Write-Log "asking real-money confirmation (dialog)"
        $ans = Show-Msg "config.json đang để testnet = false.`n`nBot sẽ GIAO DỊCH BẰNG TIỀN THẬT trên $($cfg.symbol) ($($cfg.market), đòn bẩy $($cfg.leverage)).`n`nĐồng ý?" "Warning" "YesNo"
        if ("$ans" -ne "Yes") { Write-Log "real money declined"; Write-Host "Đã hủy."; Exit-Launcher 1 }
        New-Item -ItemType File -Path $mark | Out-Null
        Write-Log "real money confirmed"
    }
    $env:I_UNDERSTAND_REAL_MONEY = "yes"
}

# ---- 5. Kiểm tra (không đặt lệnh thật) ----
Write-Host ""
Write-Host "== Kiểm tra tài khoản ==" -ForegroundColor Cyan
Write-Log "running check"
Invoke-Py main.py check -c config.json | ForEach-Object { Write-Host $_; Write-Log "check| $_" }
$rc = $LASTEXITCODE
Write-Log "check exit $rc"
if ($rc -ne 0) {
    Write-Host "Kiểm tra chưa đạt - xem các dòng FAIL ở trên. Bot KHÔNG chạy." -ForegroundColor Red
    Write-Host "Sai key? Chạy lại với -DoiKey hoặc xóa file api-keys.xml."
    Exit-Launcher 1
}

# ---- 6. Chạy bot ----
Write-Host ""
Write-Host "== BOT ĐANG CHẠY ($cheDo) - đóng cửa sổ này để dừng ==" -ForegroundColor Green
Write-Host "Lưu ý: dừng bot KHÔNG đóng vị thế đang mở. Mở lại bot thì bot tiếp tục quản lý lệnh đó." -ForegroundColor Yellow
Write-Host ""
Write-Log "bot live start"
Invoke-Py main.py live -c config.json
$rc = $LASTEXITCODE
Write-Host "Bot đã dừng (mã $rc)." -ForegroundColor Red
Exit-Launcher $rc
