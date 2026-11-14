"""用虛擬序列埠測試「真的從序列埠讀資料」的那段程式。

只在 Linux / macOS 跑（Windows 沒有 pty，會自動略過）；Windows 上請直接用實體裝置測。
"""
import os
import threading
import time

import numpy as np
import pytest

pty = pytest.importorskip("pty")
pytest.importorskip("serial")

from src.signals.brainlink import BrainLinkSource          # noqa: E402
from src.signals.emg_serial import EmgSerialSource         # noqa: E402
from src.tests.test_parsers import emg_bytes, raw_row, tg_packet   # noqa: E402


def feed(master_fd, make_chunk, fs, seconds, stop):
    t0 = time.monotonic()
    sent = 0
    while not stop.is_set() and time.monotonic() - t0 < seconds:
        due = int((time.monotonic() - t0) * fs)
        if due > sent:
            os.write(master_fd, make_chunk(sent, due))
            sent = due
        time.sleep(0.01)


def collect(src, seconds):
    src.start()
    time.sleep(seconds)
    items = src.read()
    src.stop()
    samples = [(t, x) for kind, t, x in items if kind == "samples"]
    meta = [x for kind, _, x in items if kind == "meta"]
    return samples, meta


def test_emg_serial_source_reads_stream():
    master, slave = pty.openpty()
    stop = threading.Event()
    th = threading.Thread(target=feed, args=(master, lambda a, b: emg_bytes([i % 1024 for i in range(a, b)]),
                                             250.0, 3.0, stop), daemon=True)
    th.start()
    samples, _ = collect(EmgSerialSource(os.ttyname(slave)), 2.0)
    stop.set()
    th.join()
    values = np.concatenate([x for _, x in samples])
    assert 350 < len(values) < 520                          # 約 2 秒 x 250 Hz
    assert np.all(np.diff(values) % 1024 == 1)              # 沒有掉點、沒有對錯位置
    t_first = samples[0][0]
    t_last = samples[-1][0] + (len(samples[-1][1]) - 1) / 250.0
    assert abs((t_last - t_first) - (len(values) - 1) / 250.0) < 0.05


def test_brainlink_source_reads_stream():
    master, slave = pty.openpty()
    stop = threading.Event()

    def chunk(a, b):
        out = b"".join(tg_packet(raw_row((i % 4000) - 2000)) for i in range(a, b))
        if a // 512 != b // 512:                            # 每秒附一包訊號品質 / 專注 / 放鬆
            out += tg_packet(bytes([0x02, 0, 0x04, 60, 0x05, 40]))
        return out

    th = threading.Thread(target=feed, args=(master, chunk, 512.0, 3.0, stop), daemon=True)
    th.start()
    src = BrainLinkSource(os.ttyname(slave))
    samples, meta = collect(src, 2.2)
    stop.set()
    th.join()
    values = np.concatenate([x for _, x in samples])
    assert 800 < len(values) < 1200
    assert np.all(np.diff(values) % 4000 == 1)
    assert {"attention": 60} in meta and {"poor_signal": 0} in meta
    assert src.bad_checksums == 0
