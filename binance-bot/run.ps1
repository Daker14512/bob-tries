# Chạy bot Binance trong cửa sổ này. ĐÓNG CỬA SỔ = DỪNG BOT.
# Cách mở: nhấp đúp chay-bot.bat   (hoặc trong PowerShell: powershell -ExecutionPolicy Bypass -File .\run.ps1)
# Đổi API key: chạy với -DoiKey   (hoặc xóa file api-keys.xml)
param([switch]$DoiKey)

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

# lỗi bất ngờ: hiện thông báo và giữ cửa sổ mở để đọc được
trap {
    Write-Host ""
    Write-Host "LỖI: $_" -ForegroundColor Red
    Write-Host ""
    Read-Host "Nhấn Enter để đóng cửa sổ" | Out-Null
    exit 1
}
try { $Host.UI.RawUI.WindowTitle = "BINANCE BOT - dong cua so nay de dung bot" } catch {}
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8"

function Thoat([int]$code) {
    Write-Host ""
    Read-Host "Nhấn Enter để đóng cửa sổ" | Out-Null
    exit $code
}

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
    Write-Host "Chưa có Python 3.10 trở lên." -ForegroundColor Red
    Write-Host "Tải tại https://www.python.org/downloads/ , khi cài nhớ tích 'Add python.exe to PATH', rồi mở lại."
    Thoat 1
}
$PyExe = $PyCmd[0]
$PyArgs = @($PyCmd | Select-Object -Skip 1)
function Py { & $PyExe @PyArgs @args }

$ErrorActionPreference = "Continue"
Py -c "import pandas, numpy, requests" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Đang cài thư viện (chỉ lần đầu)..." -ForegroundColor Yellow
    Py -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { Write-Host "Cài thư viện thất bại." -ForegroundColor Red; Thoat 1 }
}
$ErrorActionPreference = "Stop"

# ---- 2. Config ----
if (-not (Test-Path "config.json")) {
    Copy-Item "config.futures.example.json" "config.json"
    Write-Host "Đã tạo config.json từ mẫu Futures (đang để testnet = true)." -ForegroundColor Yellow
    Write-Host "Sửa config.json (symbol, testnet, risk...) trong Notepad, lưu lại rồi chạy lại bot."
    Start-Process notepad.exe "config.json"
    Thoat 0
}
$cfg = Get-Content "config.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$that = ($cfg.testnet -eq $false)

# ---- 3. API key (lưu mã hóa bằng Windows DPAPI: chỉ tài khoản Windows này trên máy này đọc được) ----
$keyFile = Join-Path $PSScriptRoot "api-keys.xml"
if ($DoiKey -and (Test-Path $keyFile)) { Remove-Item $keyFile }
if (-not (Test-Path $keyFile)) {
    Write-Host ("Nhập API key " + $(if ($that) { "TÀI KHOẢN THẬT" } else { "TESTNET" }) + " (chỉ hỏi lần đầu, lưu mã hóa trên máy này):") -ForegroundColor Cyan
    $k = (Read-Host "API Key").Trim()
    $s = Read-Host "API Secret" -AsSecureString
    if (-not $k -or $s.Length -eq 0) { Write-Host "Key trống." -ForegroundColor Red; Thoat 1 }
    New-Object System.Management.Automation.PSCredential($k, $s) | Export-Clixml -Path $keyFile
}
$cred = Import-Clixml -Path $keyFile
$env:BINANCE_API_KEY = $cred.UserName
$env:BINANCE_API_SECRET = $cred.GetNetworkCredential().Password

# ---- 4. Xác nhận tiền thật (chỉ hỏi lần đầu) ----
if ($that) {
    $mark = Join-Path $PSScriptRoot ".da-xac-nhan-tien-that"
    if (-not (Test-Path $mark)) {
        Write-Host ""
        Write-Host "config.json đang để testnet = false: bot sẽ GIAO DỊCH BẰNG TIỀN THẬT." -ForegroundColor Red
        if ((Read-Host "Gõ YES để đồng ý") -ne "YES") { Write-Host "Đã hủy."; Thoat 1 }
        New-Item -ItemType File -Path $mark | Out-Null
    }
    $env:I_UNDERSTAND_REAL_MONEY = "yes"
}

# ---- 5. Kiểm tra (không đặt lệnh thật) ----
Write-Host ""
Write-Host "== Kiểm tra tài khoản ==" -ForegroundColor Cyan
Py main.py check -c config.json
if ($LASTEXITCODE -ne 0) {
    Write-Host "Kiểm tra chưa đạt - xem các dòng FAIL ở trên. Bot KHÔNG chạy." -ForegroundColor Red
    Write-Host "Sai key? Chạy lại với -DoiKey hoặc xóa file api-keys.xml."
    Thoat 1
}

# ---- 6. Chạy bot ----
Write-Host ""
Write-Host ("== BOT ĐANG CHẠY (" + $(if ($that) { "TIỀN THẬT" } else { "TESTNET" }) + ") - đóng cửa sổ này để dừng ==") -ForegroundColor Green
Write-Host "Lưu ý: dừng bot KHÔNG đóng vị thế đang mở. Mở lại bot thì bot tiếp tục quản lý lệnh đó." -ForegroundColor Yellow
Write-Host ""
Py main.py live -c config.json
Write-Host "Bot đã dừng (mã $LASTEXITCODE)." -ForegroundColor Red
Thoat $LASTEXITCODE
