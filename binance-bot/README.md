# Bot trade Binance theo phương pháp bot Forex

Bot Python chạy trên Binance **Spot** hoặc **Futures USDⓈ-M**, dùng đúng những kỹ thuật mà các EA/bot forex (MT4/MT5) hay dùng:

| Nhóm | Có trong bot |
|---|---|
| **Chiến lược** | `ema_cross` (EMA 9/21 cắt nhau + lọc EMA200 + ADX), `rsi_bollinger` (mean reversion: giá ra ngoài Bollinger + RSI quá mua/bán), `donchian` (Turtle breakout 20/10), `macd_trend` (MACD cắt signal theo xu hướng EMA200), `regime` (ADX cao → đánh theo trend, ADX thấp → đánh hồi về trung bình) |
| **Bộ lọc** | Đa khung thời gian (vd. vào lệnh 1h nhưng chỉ theo xu hướng EMA50 của khung 4h), lọc phiên giao dịch theo giờ UTC (kiểu chỉ đánh phiên London/New York) |
| **Quản lý vốn** | Rủi ro cố định % tài khoản mỗi lệnh, Stop-loss theo ATR, Take-profit theo tỉ lệ R:R, dời SL về hòa vốn (break-even), trailing stop theo ATR, giới hạn lỗ tối đa trong ngày |
| **Vận hành** | Backtest có phí + trượt giá, so sánh mọi chiến lược, chế độ paper (giá thật, lệnh giả), chế độ live (mặc định **testnet**), lưu trạng thái để khởi động lại không mất lệnh, stop đặt sẵn trên sàn (Futures), báo Telegram |

> ⚠️ **Cảnh báo**: Không có chiến lược nào đảm bảo lời. Crypto biến động mạnh hơn forex nhiều. Hãy backtest → chạy paper → chạy testnet nhiều tuần trước khi dùng tiền thật, và chỉ dùng số tiền bạn chấp nhận mất.

## Cài đặt

```bash
cd binance-bot
pip install -r requirements.txt
cp config.example.json config.json
```

## 1. Backtest

```bash
python main.py download -c config.json --days 365     # tải nến lịch sử (không cần API key)
python main.py backtest -c config.json
python main.py compare  -c config.json                 # so sánh 5 chiến lược trên cùng dữ liệu
python main.py backtest -c config.json --trades-out trades.csv
```

Không có mạng? Dùng `--synthetic` để chạy thử với giá giả lập.

Kết quả gồm: số lệnh, tỉ lệ thắng, profit factor, R trung bình, % lợi nhuận, drawdown lớn nhất, Sharpe.
Lệnh được khớp ở giá **mở cửa nến kế tiếp** sau tín hiệu; nếu một nến chạm cả SL và TP thì tính là dính SL (giả định thận trọng).

## 1b. Tối ưu tham số (walk-forward)

```bash
python main.py optimize -c config.json --strategy ema_cross                 # 1 chiến lược
python main.py optimize -c config.json --strategy all                       # cả 4 chiến lược
python main.py optimize -c config.json --strategy ema_cross --train-days 365 --test-days 90 --min-trades 20 \
       --save config.optimized.json                                         # lưu tham số mới nhất
```

Cách làm giống các bộ test EA forex (walk-forward analysis):

1. Cắt lịch sử thành nhiều đoạn. Mỗi đoạn có **train** (vd. 2 năm) và **test** (6 tháng ngay sau đó).
2. Thử mọi tổ hợp tham số trên đoạn train (vài trăm bộ: chu kỳ chỉ báo, SL theo ATR, TP theo R, trailing, bộ lọc khung ngày…), chọn bộ có `lợi nhuận / drawdown` cao nhất (và đủ số lệnh tối thiểu).
3. Chạy **đúng bộ đó** trên đoạn test mà bộ tối ưu chưa thấy. Lặp lại, trượt cửa sổ về phía trước.
4. Nối các đoạn test lại → đó là kết quả **out-of-sample**, gần với khi chạy thật nhất.

Bảng kết quả cho thấy từng đoạn, so sánh với tham số mặc định và với mua-giữ (buy & hold), cùng dòng `most chosen values`: giá trị nào được chọn lặp lại nhiều lần thì đáng tin hơn. Nếu kết quả train đẹp mà test xấu, nghĩa là chiến lược đang bị **overfit** (khớp quá mức với dữ liệu cũ).

Lưới tham số nằm trong `bot/optimize.py` (`GRIDS`) và có thể sửa.

## 1c. Futures (Long + Short)

```bash
cp config.futures.example.json config.json      # market=futures, leverage 3, ISOLATED, phí 0.05%
python main.py download -c config.json --days 1460
python main.py compare  -c config.json
```

- `download` với Futures tải thêm **lịch sử funding** (`data/<SYMBOL>_funding.csv`). Backtest trừ/cộng funding mỗi lần chốt (thường 8h/lần): funding dương thì Long trả, Short nhận.
- Nếu API Binance bị chặn theo khu vực (lỗi 451), bot tự chuyển sang kho dữ liệu chính thức `data.binance.vision` (hoặc dùng `--source archive`).
- **Đòn bẩy không làm tăng rủi ro mỗi lệnh**: khối lượng vẫn tính theo `risk_per_trade`. Đòn bẩy chỉ giảm ký quỹ. Nhưng đòn bẩy cao kéo giá thanh lý lại gần: bot **từ chối vào lệnh** nếu stop-loss nằm sau giá thanh lý (ước tính theo ISOLATED + `maintenance_margin`). Backtest cũng mô phỏng thanh lý khi giá nhảy gap qua cả stop.
- Kết quả backtest có thêm: số lệnh Long/Short, lời/lỗ riêng từng chiều, tổng funding đã trả.

Khi chạy live Futures, bot:
- yêu cầu tài khoản ở **One-way Mode** (không phải Hedge Mode), đặt margin type (`margin_type`, mặc định ISOLATED) và đòn bẩy;
- đặt **stop trên sàn** qua Algo Order API (`POST /fapi/v1/algoOrder`, loại `STOP_MARKET`, `closePosition`), dời stop khi trailing/break-even;
- mỗi vòng kiểm tra vị thế thật trên sàn: nếu sàn đã đóng lệnh (stop chạy, bị thanh lý, bạn tự đóng) thì bot cập nhật trạng thái; nếu thấy vị thế không phải do bot mở thì bot dừng vào lệnh mới cho đến khi vị thế đó được đóng;
- chế độ `paper` với Futures có tính funding theo tỉ lệ thật của sàn.

## 1d. Kiểm tra trên nhiều coin

```bash
python main.py multi -c config.json --symbols BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT,XRPUSDT,DOGEUSDT \
       --strategy ema_cross,macd_trend --train-days 730 --test-days 180
```

Tự tải dữ liệu còn thiếu, chạy walk-forward cho từng coin, rồi tổng hợp: số coin có lời, lợi nhuận trung vị, coin tệ nhất, drawdown trung vị. Một lợi thế chỉ có trên 1–2 coin thường là may mắn.

### Kết quả tham khảo (Futures 4h, 12 coin, Long + Short, funding, phí 0.05%)

Walk-forward: tối ưu trên 2 năm, kiểm tra trên 6 tháng kế tiếp, giai đoạn kiểm tra 02/2025 – 12/2026:

| Chiến lược | Coin có lời | Lợi nhuận trung vị | Coin tệ nhất | Drawdown trung vị |
|---|---|---|---|---|
| ema_cross | 9/12 | +8.0% | −5.3% | −10.2% |
| macd_trend | 8/12 | +3.7% | −14.4% | −13.5% |
| rsi_bollinger | 5/12 | −5.9% | −14.5% | −9.4% |
| donchian | 2/12 | −6.7% | −32.4% | −18.2% |

`config.futures.example.json` dùng bộ tham số `ema_cross` hay được chọn nhất (EMA 9/34, ADX > 20, SL 1.5 ATR, không TP cố định, trailing 3 ATR). Với bộ cố định này trên 4 năm, số coin có lời theo từng năm là 6/12 (2023), 8/12 (2024), 8/12 (2025), 7/12 (2026). Nghĩa là chiến lược có lời cả khi thị trường tăng, không chỉ nhờ Short. Nhưng lợi thế **nhỏ** (vài % mỗi năm với rủi ro 1%/lệnh) và không đều giữa các coin. Đây là kết quả quá khứ, không đảm bảo tương lai.

## 2. Paper trading (giá thật, không đặt lệnh)

```bash
python main.py paper -c config.json
```

## 3. Live

Tạo API key: Spot testnet tại https://testnet.binance.vision, Futures testnet tại https://testnet.binancefuture.com (hoặc mục Demo Trading trên Binance). Key thật: **chỉ bật quyền Trade, tắt Withdraw, giới hạn IP.**

```bash
export BINANCE_API_KEY=...
export BINANCE_API_SECRET=...
python main.py live -c config.json
```

Xem mục **4. Chạy tài khoản thật** bên dưới. Để chạy tiền thật phải đặt `"testnet": false` **và** biến môi trường `I_UNDERSTAND_REAL_MONEY=yes`.
Nếu Binance đổi URL testnet, ghi đè bằng `"base_url"` trong config.

Bot nên chạy trên VPS 24/7 (vd. dùng `tmux`, `systemd` hoặc `pm2`).

## 3b. Windows: nhấp đúp để chạy, đóng cửa sổ để dừng

1. Cài **Python 3.10+** từ https://www.python.org/downloads/ (khi cài, tích **Add python.exe to PATH**).
2. Giải nén thư mục `binance-bot`, **nhấp đúp `chay-bot.bat`**.
   - Lần đầu: script tạo `config.json` và mở Notepad. Sửa `symbol`, `testnet` (`false` = tiền thật), `risk_per_trade`, `leverage`, lưu lại rồi nhấp đúp `chay-bot.bat` lần nữa.
   - Script tự cài thư viện, hỏi **API Key / API Secret** (chỉ lần đầu). Key được lưu trong `api-keys.xml`, **mã hóa bằng Windows**: chỉ tài khoản Windows của bạn trên máy này đọc được. Nếu ai đó copy file này sang máy khác thì cũng không đọc được.
   - Với tiền thật: lần đầu phải gõ `YES` để xác nhận.
3. Mỗi lần mở, bot chạy `check` trước (không đặt lệnh). Nếu có dòng `FAIL` thì bot không chạy.
4. **Đóng cửa sổ = dừng bot.** Vị thế đang mở **không** bị đóng: stop trên sàn (Futures) vẫn bảo vệ. Mở lại thì bot tiếp tục quản lý lệnh đó.
5. Đổi key: chạy `chay-bot.bat -DoiKey`, hoặc xóa `api-keys.xml`.

Máy tắt, ngủ (sleep) hoặc mất mạng thì bot cũng dừng. Nên tắt chế độ Sleep trong Windows khi chạy bot.

Muốn chạy từ PowerShell đang mở sẵn: `cd` vào thư mục rồi gõ `powershell -ExecutionPolicy Bypass -File .\run.ps1`.

## 4. Chạy tài khoản thật — từng bước

> Chỉ dùng số tiền bạn chấp nhận mất hết. Phần đặt lệnh thật đã được test với sàn giả lập, nhưng **lần đầu chạy với Binance thật hãy dùng vốn nhỏ và theo dõi sát**.

**Bước 1 — Máy chạy bot.** Bot cần chạy liên tục: dùng VPS Linux (hoặc máy tính luôn bật). Nếu Binance trả lỗi `451 ... restricted location`, khu vực của máy đó bị Binance chặn: chọn VPS ở khu vực khác.

```bash
git clone <repo> && cd bob-tries/binance-bot
pip install -r requirements.txt
cp config.futures.example.json config.json     # hoặc config.example.json cho Spot
```

**Bước 2 — Tạo API key** (Binance → Account → API Management):
- Bật: *Enable Reading*, *Enable Futures* (Futures) hoặc *Enable Spot & Margin Trading* (Spot).
- **Tắt** *Enable Withdrawals*.
- **Restrict access to trusted IPs only**: nhập IP của VPS.
- Futures: chuyển sang **One-way Mode** (Futures → ⚙ Preferences → Position Mode).
- Không gửi key cho ai, không dán vào chat, không commit lên git.

**Bước 3 — Sửa `config.json`:** `"testnet": false`, chọn `symbol`, giữ `risk_per_trade` nhỏ (0.005–0.01), `leverage` thấp (2–3).

**Bước 4 — Kiểm tra trước khi chạy** (không đặt lệnh thật nào):

```bash
export BINANCE_API_KEY=...        # gõ trên VPS, không lưu vào file trong repo
export BINANCE_API_SECRET=...
python main.py check -c config.json
```

`check` kiểm tra: đồng hồ, quyền của key (không được rút tiền, có giới hạn IP), One-way Mode, số dư, chưa có vị thế mở, khối lượng lệnh mẫu so với mức tối thiểu của sàn, rồi gửi **lệnh thử** qua `order/test` (Binance kiểm tra nhưng không khớp). Phải thấy `ALL CHECKS PASSED`.

**Bước 5 — Chạy thử vài ngày với paper** (giá thật, lệnh giả) để xem log tín hiệu:

```bash
python main.py paper -c config.json
```

**Bước 6 — Chạy thật:**

```bash
export I_UNDERSTAND_REAL_MONEY=yes
python main.py live -c config.json
```

Để chạy 24/7 và tự khởi động lại, dùng `deploy/binance-bot.service` (systemd, có hướng dẫn trong file).

**Sau lệnh đầu tiên**, mở Binance kiểm tra: vị thế đúng chiều và khối lượng, và (Futures) có lệnh **Stop Market** trong mục lệnh điều kiện/TP-SL. Nếu không thấy stop, xem `bot.log`: bot vẫn tự theo dõi stop, nhưng sẽ không được bảo vệ khi bot tắt.

**Dừng bot:** Ctrl+C (hoặc `systemctl stop`). Vị thế đang mở **không tự đóng**: stop trên sàn (Futures) vẫn bảo vệ, khi chạy lại bot tiếp tục quản lý lệnh từ file `state_live_<SYMBOL>.json`. Muốn thoát hẳn thì đóng vị thế trên Binance rồi mới tắt bot.

## Cấu hình (`config.json`)

| Khóa | Ý nghĩa |
|---|---|
| `symbol`, `interval` | Cặp và khung nến, vd. `BTCUSDT`, `15m`, `1h`, `4h` |
| `market` | `spot` (chỉ mua/Long) hoặc `futures` (Long + Short) |
| `margin_type` | Futures: `ISOLATED` (khuyên dùng) hoặc `CROSSED` |
| `risk.maintenance_margin` | Tỉ lệ ký quỹ duy trì dùng để ước tính giá thanh lý (BTC/ETH vị thế nhỏ ≈ 0.4–0.5%) |
| `leverage` | Đòn bẩy Futures. Đòn bẩy **không** làm tăng rủi ro mỗi lệnh (đã tính bằng `risk_per_trade`), chỉ giảm ký quỹ |
| `strategy.name` | `ema_cross`, `rsi_bollinger`, `donchian`, `macd_trend`, `regime` |
| `strategy.params` | Tham số của chiến lược (chiến lược nào bỏ qua tham số không dùng) |
| `filters.htf` | Khung lớn để lọc xu hướng, vd. `"4h"`; `null` để tắt |
| `filters.hours_utc` | `[7, 20]` = chỉ mở lệnh 07:00–20:00 UTC; `null` để tắt |
| `risk.risk_per_trade` | `0.01` = mất tối đa 1% vốn nếu dính SL |
| `risk.sl_atr` | SL = 1.5 × ATR |
| `risk.tp_rr` | TP = 2R; `0` để không đặt TP (để trailing/tín hiệu đóng lệnh) |
| `risk.breakeven_at_r` | Lời +1R thì dời SL về giá vào |
| `risk.trailing_atr` | Trailing stop cách giá 2.5 × ATR; `null` để tắt |
| `risk.max_daily_loss` | Lỗ 3% trong ngày thì ngưng mở lệnh đến 00:00 UTC |
| `exchange_stop` | Futures: đặt thêm lệnh STOP_MARKET trên sàn để vẫn được bảo vệ nếu bot tắt |
| `telegram` | `token` + `chat_id` (hoặc biến `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`) để nhận thông báo |

## Cách bot hoạt động khi live

1. Mỗi `poll_seconds` giây: lấy giá, đóng lệnh nếu chạm SL/TP, kiểm tra giới hạn lỗ ngày.
2. Khi có **nến mới đóng**: tính lại chỉ báo chỉ trên nến đã đóng → đóng lệnh nếu có tín hiệu thoát → dời break-even/trailing → mở lệnh mới nếu có tín hiệu.
3. Trạng thái lưu ở `state_<mode>_<symbol>.json`.

Lưu ý với Spot: SL/TP do bot tự theo dõi, nên nếu bot tắt thì lệnh không được bảo vệ. Futures có thêm stop trên sàn.

## Cấu trúc

```
bot/indicators.py   EMA, SMA, RSI, ATR, ADX, Bollinger, Donchian, MACD
bot/strategies.py   5 chiến lược + bộ lọc đa khung / phiên
bot/risk.py         khối lượng lệnh, SL/TP, break-even, trailing, giới hạn lỗ ngày
bot/backtest.py     backtest + thống kê
bot/optimize.py     tối ưu walk-forward (chạy song song nhiều nhân CPU)
bot/exchange.py     client REST Binance (ký HMAC), làm tròn theo LOT_SIZE / MIN_NOTIONAL
bot/trader.py       vòng lặp paper / live
main.py             dòng lệnh
chay-bot.bat        Windows: nhấp đúp để chạy (gọi run.ps1)
run.ps1             Windows: kiểm tra Python, cài thư viện, lưu key mã hóa, check, chạy live
tests/              test (python -m unittest discover tests)
```
