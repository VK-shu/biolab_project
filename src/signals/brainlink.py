"""從藍牙序列埠讀 BrainLink 腦波。

BrainLink 用的是 NeuroSky ThinkGear 封包格式：
    0xAA 0xAA [長度] [內容 ...] [檢查碼]
    檢查碼 = 內容所有位元組相加後取反的低 8 位元
內容由一筆一筆的資料列組成：
    0x02 訊號品質（0 最好，200 代表沒戴好）
    0x04 專注度 attention（0-100，模組內建演算法，每秒一次）
    0x05 放鬆度 meditation（0-100，每秒一次）
    0x80 原始腦波（2 位元組，有號 16-bit，512 Hz）
    0x83 八個頻帶的能量（24 位元組，每秒一次）
代碼 >= 0x80 的資料列後面會先跟一個長度位元組；看不懂的代碼直接跳過。

注意：這份解析器是依公開的 ThinkGear 規格寫的，還沒有用實際的 BrainLink 頭環驗證。
"""
from __future__ import annotations


import numpy as np

from ..config import EEG_BAUD, EEG_FS
from .base import Source
from .clock import SampleClock, now

SYNC = 0xAA
EXCODE = 0x55
CODE_POOR_SIGNAL = 0x02
CODE_ATTENTION = 0x04
CODE_MEDITATION = 0x05
CODE_RAW = 0x80
CODE_EEG_POWER = 0x83
BAND_NAMES = ["delta", "theta", "low_alpha", "high_alpha", "low_beta", "high_beta", "low_gamma", "mid_gamma"]


class ThinkGearParser:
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


class BrainLinkSource(Source):
    name = "eeg"
    fs = EEG_FS

    def __init__(self, port: str, baud: int = EEG_BAUD):
        super().__init__()
        self.port = port
        self.baud = baud
        self.bad_checksums = 0

    def _run(self) -> None:
        import serial

        parser = ThinkGearParser()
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
