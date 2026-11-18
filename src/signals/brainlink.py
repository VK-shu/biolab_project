"""從藍牙序列埠讀 BrainLink 腦波。

優先使用官方 Macrotellect 的 BrainLinkParser SDK 解析 ThinkGear 封包
（原始碼放在 reference/BrainLinkParser-Python，實際載入的二進位檔 vendor 進
src/signals/vendor/：Windows 用 BrainLinkParser.pyd，macOS 用 BrainLinkParser.so）。

官方 SDK 介面（見 reference/BrainLinkParser-Python/README.md）：
    BrainLinkParser(eeg_callback, eeg_extend_callback, gyro_callback, rr_callback, raw_callback)
    parser.parse(bytes)
    raw_callback(raw: int)      原始腦波，每個取樣點呼叫一次（512 Hz）
    eeg_callback(data)          每秒一次：data.signal（訊號品質，0 最好）、
                                 .attention、.meditation、
                                 .delta/.theta/.lowAlpha/.highAlpha/.lowBeta/.highBeta/.lowGamma/.highGamma

這支檔案把官方 SDK 包成跟原來自己寫的 ThinkGearParser 一樣的介面
（feed(bytes) -> (raw 腦波列表, meta 字典列表)），上層（hub.py、monitor.py）完全不用改。

如果官方 SDK 載入不了（例如 .pyd 的 Python ABI 跟目前跑的 Python 版本不合——
官方 README 寫的是 Python 3.11），會自動退回原來自己寫的 ThinkGearParser，
並把失敗原因記在 BrainLinkSource.import_error，方便用 monitor 時看為什麼退回。

藍牙鮑率提醒：原來假設 ThinkGear 模組鮑率是 57600（見 config.EEG_BAUD）；
官方 sample code 接 BrainLink 用的是 115200。兩者哪個對你們的實機正確要實測才知道——
如果接上官方 SDK 之後完全沒有資料進來，第一件事先試試把 EEG_BAUD 改成 115200。
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

from ..config import EEG_BAUD, EEG_FS
from .base import Source
from .clock import SampleClock, now

# 把 vendor 進來的官方 SDK 二進位檔所在的資料夾加進 sys.path，這樣才能
# `from BrainLinkParser import BrainLinkParser`（它不是一般的 pip 套件，
# 是編譯好的 .pyd / .so，直接放在資料夾裡、用路徑找到就能 import）。
_VENDOR_DIR = Path(__file__).resolve().parent / "vendor"
if str(_VENDOR_DIR) not in sys.path:
    sys.path.insert(0, str(_VENDOR_DIR))

try:
    from BrainLinkParser import BrainLinkParser as _OfficialParser
except Exception as _exc:          # DLL/ABI 不合、檔案不存在等都算，不讓程式直接掛掉
    _OfficialParser = None
    _IMPORT_ERROR = _exc
else:
    _IMPORT_ERROR = None

SYNC = 0xAA
EXCODE = 0x55
CODE_POOR_SIGNAL = 0x02
CODE_ATTENTION = 0x04
CODE_MEDITATION = 0x05
CODE_RAW = 0x80
CODE_EEG_POWER = 0x83
BAND_NAMES = ["delta", "theta", "low_alpha", "high_alpha", "low_beta", "high_beta", "low_gamma", "mid_gamma"]


class ThinkGearParser:
    """備用：自己寫的 ThinkGear 封包解析。官方 SDK 用不了時，BrainLinkSource 會自動退回這個。

        0xAA 0xAA [長度] [內容 ...] [檢查碼]
        檢查碼 = 內容所有位元組相加後取反的低 8 位元
    內容由一筆一筆的資料列組成：
        0x02 訊號品質（0 最好，200 代表沒戴好）
        0x04 專注度 attention（0-100，模組內建演算法，每秒一次）
        0x05 放鬆度 meditation（0-100，每秒一次）
        0x80 原始腦波（2 位元組，有號 16-bit，512 Hz）
        0x83 八個頻帶的能量（24 位元組，每秒一次）
    代碼 >= 0x80 的資料列後面會先跟一個長度位元組；看不懂的代碼直接跳過。
    """

    def __init__(self):
        self._buf = bytearray()
        self.dropped_bytes = 0
        self.bad_checksums = 0

    def feed(self, data: bytes) -> tuple[list[int], list[dict]]:
        """回傳 (原始腦波數值列表, 其他資訊列表)。"""
        self._buf.extend(data)
        buf = self._buf
        raw: list[int] = []
        meta: list[dict] = []
        i = 0
        n = len(buf)
        while True:
            # 找兩個連續的 0xAA
            while i + 1 < n and not (buf[i] == SYNC and buf[i + 1] == SYNC):
                i += 1
                self.dropped_bytes += 1
            if i + 3 > n:
                break
            length = buf[i + 2]
            if length == SYNC:          # 三個 0xAA：往後挪一格再對
                i += 1
                self.dropped_bytes += 1
                continue
            if length > 169:            # 規格上限，超過代表對錯位置
                i += 2
                self.dropped_bytes += 2
                continue
            end = i + 3 + length + 1    # 含檢查碼
            if end > n:
                break                   # 資料還沒收完
            payload = buf[i + 3:i + 3 + length]
            checksum = buf[i + 3 + length]
            if ((~sum(payload)) & 0xFF) != checksum:
                self.bad_checksums += 1
                i += 2
                self.dropped_bytes += 2
                continue
            self._parse_payload(payload, raw, meta)
            i = end
        del buf[:i]
        return raw, meta

    @staticmethod
    def _parse_payload(payload: bytes, raw: list[int], meta: list[dict]) -> None:
        j = 0
        n = len(payload)
        while j < n:
            while j < n and payload[j] == EXCODE:
                j += 1
            if j >= n:
                break
            code = payload[j]
            j += 1
            if code >= 0x80:
                if j >= n:
                    break
                vlen = payload[j]
                j += 1
            else:
                vlen = 1
            value = payload[j:j + vlen]
            j += vlen
            if len(value) < vlen:
                break
            if code == CODE_RAW and vlen == 2:
                v = (value[0] << 8) | value[1]
                raw.append(v - 65536 if v >= 32768 else v)
            elif code == CODE_POOR_SIGNAL:
                meta.append({"poor_signal": value[0]})
            elif code == CODE_ATTENTION:
                meta.append({"attention": value[0]})
            elif code == CODE_MEDITATION:
                meta.append({"meditation": value[0]})
            elif code == CODE_EEG_POWER and vlen == 24:
                powers = [(value[k] << 16) | (value[k + 1] << 8) | value[k + 2] for k in range(0, 24, 3)]
                meta.append({"bands": dict(zip(BAND_NAMES, powers))})


class _OfficialParserAdapter:
    """把官方 SDK 的 callback 介面包成跟 ThinkGearParser 一樣的 feed(bytes) -> (raw, meta)。"""

    def __init__(self):
        self._raw: list[int] = []
        self._meta: list[dict] = []
        self._parser = _OfficialParser(self._on_eeg, None, None, None, self._on_raw)
        # 官方 SDK 沒有回報丟掉的位元組數/壞檢查碼，固定給 0，monitor.py 顯示時不會出錯。
        self.dropped_bytes = 0
        self.bad_checksums = 0

    def _on_raw(self, raw: int) -> None:
        self._raw.append(raw)

    def _on_eeg(self, data) -> None:
        self._meta.append({
            "poor_signal": data.signal,
            "attention": data.attention,
            "meditation": data.meditation,
            "bands": {
                "delta": data.delta,
                "theta": data.theta,
                "low_alpha": data.lowAlpha,
                "high_alpha": data.highAlpha,
                "low_beta": data.lowBeta,
                "high_beta": data.highBeta,
                "low_gamma": data.lowGamma,
                "mid_gamma": data.highGamma,
            },
        })

    def feed(self, data: bytes) -> tuple[list[int], list[dict]]:
        self._raw = []
        self._meta = []
        self._parser.parse(bytes(data))
        return self._raw, self._meta


class BrainLinkSource(Source):
    name = "eeg"
    fs = EEG_FS

    def __init__(self, port: str, baud: int = EEG_BAUD, use_official: bool = True):
        super().__init__()
        self.port = port
        self.baud = baud
        self.bad_checksums = 0
        self.using_official = use_official and _OfficialParser is not None
        self.import_error = None if self.using_official else (str(_IMPORT_ERROR) if use_official else None)

    def _make_parser(self):
        return _OfficialParserAdapter() if self.using_official else ThinkGearParser()

    def _run(self) -> None:
        import serial

        parser = self._make_parser()
        clock = SampleClock(self.fs)
        with serial.Serial(self.port, self.baud, timeout=0.05) as ser:
            ser.reset_input_buffer()
            while not self._stop.is_set():
                data = ser.read(ser.in_waiting or 1)
                if not data:
                    continue
                t_now = now()
                raw, meta = parser.feed(data)
                self.dropped_bytes = parser.dropped_bytes
                self.bad_checksums = parser.bad_checksums
                if raw:
                    t_first = clock.push(len(raw), t_now)
                    self._emit_samples(t_first, np.asarray(raw, dtype=float))
                for m in meta:
                    self._emit_meta(t_now, m)
