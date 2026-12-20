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
    Write-Log "asking for API key (dialog)"
    Write-Host "Một hộp thoại Windows sẽ hiện ra: ô 'User name' = API Key, ô 'Password' = API Secret." -ForegroundColor Cyan
    $cred = $null
    try {
        $cred = Get-Credential -UserName "API_KEY" -Message "Binance $cheDo`n`nUser name: dán API KEY (xóa chữ API_KEY)`nPassword: dán API SECRET`n`nKey được lưu mã hóa trên máy này."
    } catch { $cred = $null }
    if (-not $cred -or -not $cred.UserName -or $cred.UserName.Trim() -eq "API_KEY" -or $cred.Password.Length -eq 0) {
        Write-Log "key entry cancelled or empty"
        Write-Host "Chưa nhập key (hoặc bấm Cancel). Bot không chạy." -ForegroundColor Red
        Exit-Launcher 1
    }
    $cred = New-Object System.Management.Automation.PSCredential($cred.UserName.Trim(), $cred.Password)
    $cred | Export-Clixml -Path $keyFile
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
Invoke-Py main.py check -c config.json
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
