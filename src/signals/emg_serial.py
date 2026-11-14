"""從藍牙序列埠讀 EMG。

封包格式沿用 lab2 的 Arduino 程式（reference/ECG_EMG_Monitor_lab2/arduino）：
    0xAA, ADC 高位元組, ADC 低位元組        （10-bit ADC，數值 0-1023，250 Hz）
HC-05 與電腦配對後，Windows 會多出一個「傳出」COM 埠，用 pyserial 開它即可，
不需要寫 app。
"""
from __future__ import annotations


import numpy as np

from ..config import EMG_BAUD, EMG_FS
from .base import Source
from .clock import SampleClock, now

HEADER = 0xAA


class EmgPacketParser:
    """把位元組流解析成 ADC 數值。

    低位元組也可能剛好是 0xAA，所以只看標頭會對錯位置。
    10-bit ADC 的高位元組一定是 0-3，利用這點檢查並重新對齊。
    """

    def __init__(self):
        self._buf = bytearray()
        self.dropped_bytes = 0

    def feed(self, data: bytes) -> list[int]:
        self._buf.extend(data)
        buf = self._buf
        out: list[int] = []
        i = 0
        n = len(buf)
        while i + 3 <= n:
            if buf[i] == HEADER and buf[i + 1] <= 3:
                # 再多看下一包的標頭，確認真的對齊（資料夠長時才檢查）
                if i + 3 < n and buf[i + 3] != HEADER:
                    i += 1
                    self.dropped_bytes += 1
                    continue
                out.append((buf[i + 1] << 8) | buf[i + 2])
                i += 3
            else:
                i += 1
                self.dropped_bytes += 1
        del buf[:i]
        return out


class EmgSerialSource(Source):
    name = "emg"
    fs = EMG_FS

    def __init__(self, port: str, baud: int = EMG_BAUD):
        super().__init__()
        self.port = port
        self.baud = baud

    def _run(self) -> None:
        import serial   # pyserial；放在這裡，沒裝的人仍可用模擬來源

        parser = EmgPacketParser()
        clock = SampleClock(self.fs)
        with serial.Serial(self.port, self.baud, timeout=0.05) as ser:
            ser.reset_input_buffer()
            while not self._stop.is_set():
                data = ser.read(ser.in_waiting or 1)
                if not data:
                    continue
                t_now = now()
                values = parser.feed(data)
                self.dropped_bytes = parser.dropped_bytes
                if values:
                    t_first = clock.push(len(values), t_now)
                    self._emit_samples(t_first, np.asarray(values, dtype=float))
