# 生醫工程實驗期末專題：異變之家

以 EEG（BrainLink）與 EMG（自製電路）控制的單人密室逃脫遊戲。
遊戲畫面是網頁（在電腦的瀏覽器裡玩），所有訊號都回到電腦用 Python 處理。
目前進度與待辦見 `docs/今日進度報告1114.md`。

## 資料流

```
EMG 電路 -> Arduino UNO -> HC-05 藍牙 ─┐
                                        ├─> 電腦（Python）：src/signals（讀取、時間戳）
BrainLink 頭環 ─────────── 藍牙 ───────┘        -> src/processing（握拳、眨眼、放鬆 / 專注）
                                                 -> src/hub（事件與狀態）
                                                 -> src/hub/web.py（送給瀏覽器）
                                                 -> 瀏覽器：web/（遊戲畫面、題目判定、音效）
```

## 安裝

需要 Python 3.10 以上。用 uv：

```
uv sync
uv run python -m pytest          # 跑測試
```

不用 uv 的話：`pip install numpy scipy scikit-learn pyserial pytest`。
以下指令都在專案根目錄執行（用 uv 時前面加 `uv run`）。網頁版不需要另外安裝任何東西。

## 開始玩網頁版

```
python -m src.hub.web --sim                                   # 沒有硬體：用鍵盤模擬
python -m src.hub.web --emg COM5 --eeg COM6 --profile 名字    # 實機（先跑過校正）
```

瀏覽器會自動打開 `http://127.0.0.1:8765/`。結束時在終端機按 Ctrl+C。

模擬時的按鍵：空白鍵＝握拳（按住），F＝專注，R＝放鬆，B＝眨眼，Esc＝回選單。
網址後面加 `?auto` 會自己作答（用來看流程）；加 `?local` 則完全不經過 Python，只在瀏覽器裡模擬。

換背景：把圖片或影片放進 `assets/images/`，在 `web/js/config.js` 對應題目的 `backdrop` 填 `'/assets/images/檔名.jpg'`，
重新整理網頁就會看到。題目的秒數、門檻、節拍數也都在這個檔案裡。

## 常用指令

| 目的 | 指令 |
|---|---|
| 網頁版遊戲（模擬訊號） | `python -m src.hub.web --sim` |
| 網頁版遊戲（實機） | `python -m src.hub.web --emg COM5 --eeg COM6 --profile 名字` |
| 沒有硬體，在終端機看整條流程 | `python -m src.tools.monitor --sim` |
| 找 COM 埠 | `python -m src.tools.list_ports` |
| 看 EMG 即時訊號 | `python -m src.tools.monitor --emg COM5` |
| 看 EMG + EEG | `python -m src.tools.monitor --emg COM5 --eeg COM6 --profile 名字` |
| 開局校正（存成個人校正檔） | `python -m src.calibration.run --name 名字 --emg COM5 --eeg COM6` |
| 三種題目的文字版原型 | `python -m src.game.prototype --sim` |
| 錄一段原始訊號 | `python -m src.tools.record_raw --emg COM5 --seconds 30 --tag rest` |
| 蒐集 EEG 訓練資料 | `python -m src.tools.record_eeg --eeg COM6 --subject p01` |
| 重新訓練 EEG 模型 | `python -m src.tools.train_eeg --extra data/raw/eeg` |
| 量藍牙延遲（Arduino 先燒 bt_latency_test） | `python -m src.tools.latency_test --port COM5` |
| 把結果用 UDP 送給其他遊戲引擎（目前用不到） | `python -m src.hub.server --emg COM5 --eeg COM6 --profile 名字` |
| 網頁版判定邏輯的測試（需要 Node.js，可不跑） | `node --test web/tests/mechanics.test.mjs` |

每支 Python 程式都可以加 `-h` 看說明。

## 在網頁裡使用訊號

```js
import { connect } from './signal.js';
import { nowS } from './clock.js';

const source = await connect();
source.on('emg_on', (ev) => { /* 握拳開始；ev.t 是事件發生的時間（秒），和 nowS() 同一個時鐘 */ });
source.on('eeg_state', (ev) => { /* ev.data.p_focus：0 放鬆、1 專注，每 0.5 秒一次 */ });
source.state.emg_level;      // 目前的握力比例
source.state.emg_hold_s;     // 這次握拳已經握了幾秒
source.state.p_focus;        // 最新的放鬆 / 專注值
```

事件種類見 `src/hub/events.py`，判定邏輯（累積進度、握拳維持、節拍）在 `web/js/mechanics.js`，
每一種題目的完整寫法在 `web/js/challenges/`。新題目照 `hold.js` 的樣子寫一個檔，再到 `main.js` 與 `config.js` 登記。

## 資料夾

| 路徑 | 用途 |
|---|---|
| web/ | 網頁版遊戲：`index.html`、`css/`、`js/`（`challenges/` 是各種題目）、`tests/` |
| assets/ | 美術、音效、字型。網頁用 `/assets/...` 讀取；來源與授權記在 `assets/LICENSES.md` |
| src/signals | 讀取 EMG 與 BrainLink、時間戳、模擬訊號來源 |
| src/processing | EMG 包絡線與握拳、眨眼偵測、EEG 特徵與狀態估計 |
| src/hub | 事件格式、SignalHub、給瀏覽器的伺服器（`web.py`）、UDP 伺服器（`server.py`） |
| src/calibration | 校正的計算、個人校正檔、文字版校正流程 |
| src/game | Python 版的題目判定與文字版原型（遊戲本體在 `web/`，這裡留著在終端機測訊號用） |
| src/tools | 監看、錄音、訓練、延遲量測等工具 |
| src/tests | 測試 |
| firmware/emg_stream | Arduino：EMG 串流（封包格式同 lab2） |
| firmware/bt_latency_test | Arduino：藍牙延遲測試（回音） |
| hardware/ | 電路圖、照片、零件清單 |
| models/ | EEG 模型（eeg_lda.json）與評估報告 |
| data/ | raw：原始資料；processed：特徵快取；profiles：個人校正檔（都不進版控） |
| experiments/ | 四項實驗的流程、紀錄、結果 |
| docs/ | 提案、進度報告、期末報告、筆記、設計決定 |
| story/ | 故事與題目設計（`story.md`） |
| reference/ | 實驗二、三的程式（唯讀參考） |
| bci_dataset_115-1_anon/ | 課程提供的 EEG 資料集（21 位受試者） |
