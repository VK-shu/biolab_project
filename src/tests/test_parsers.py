import numpy as np

from src.signals.brainlink import ThinkGearParser
from src.signals.clock import SampleClock
from src.signals.emg_serial import EmgPacketParser


def emg_bytes(values):
    out = bytearray()
    for v in values:
        out += bytes([0xAA, v >> 8, v & 0xFF])
    return bytes(out)


def test_emg_parser_basic_and_split_feeds():
    values = [0, 1, 511, 512, 1023, 170, 682]          # 170 = 0x00AA、682 = 0x02AA：低位元組剛好是標頭
    data = emg_bytes(values)
    p = EmgPacketParser()
    got = []
    for i in range(0, len(data), 2):                    # 故意切成不整齊的小塊
        got += p.feed(data[i:i + 2])
    got += p.feed(emg_bytes([5]))                       # 再來一包，讓最後一筆可以確認對齊
    assert got[:len(values)] == values


def test_emg_parser_resync_after_garbage():
    values = list(range(300, 340))
    data = b"\x13\x37\xaa" + emg_bytes(values)          # 開頭有垃圾，其中還有一個假的標頭
    p = EmgPacketParser()
    got = p.feed(data) + p.feed(emg_bytes([1]))
    assert got[-len(values) - 1:-1] == values or got[:len(values)] == values
    assert p.dropped_bytes >= 3


def tg_packet(rows: bytes) -> bytes:
    return bytes([0xAA, 0xAA, len(rows)]) + rows + bytes([(~sum(rows)) & 0xFF])


def raw_row(v: int) -> bytes:
    v &= 0xFFFF
    return bytes([0x80, 0x02, v >> 8, v & 0xFF])


def test_thinkgear_raw_and_meta():
    stream = b""
    values = [0, 1, -1, 2047, -2048, 170, -21846]
    for v in values:
        stream += tg_packet(raw_row(v))
    bands = bytes(range(24))
    stream += tg_packet(bytes([0x02, 26, 0x83, 24]) + bands + bytes([0x04, 55, 0x05, 66]))
    p = ThinkGearParser()
    raw, meta = [], []
    for i in range(0, len(stream), 5):
        r, m = p.feed(stream[i:i + 5])
        raw += r
        meta += m
    assert raw == values
    assert {"poor_signal": 26} in meta and {"attention": 55} in meta and {"meditation": 66} in meta
    assert any("bands" in m and m["bands"]["delta"] == (0 << 16 | 1 << 8 | 2) for m in meta)
    assert p.bad_checksums == 0


def test_thinkgear_bad_checksum_and_unknown_code():
    good = tg_packet(raw_row(123))
    bad = bytearray(tg_packet(raw_row(999)))
    bad[-1] ^= 0xFF
    unknown = tg_packet(bytes([0x90, 0x03, 1, 2, 3]) + raw_row(7))    # 看不懂的代碼要跳過，後面的資料仍要讀到
    p = ThinkGearParser()
    raw, _ = p.feed(b"\x00\xaa" + good + bytes(bad) + unknown + good)
    assert raw == [123, 7, 123]
    assert p.bad_checksums == 1


def test_sample_clock_removes_jitter():
    fs = 250.0
    clock = SampleClock(fs)
    rng = np.random.default_rng(0)
    true_t0 = 100.0
    idx = 0
    errs = []
    while idx < 2500:
        n = int(rng.integers(3, 20))
        arrival = true_t0 + (idx + n - 1) / fs + 0.020 + rng.uniform(0, 0.040)   # 固定 20 ms + 0-40 ms 抖動
        t_first = clock.push(n, arrival)
        errs.append(t_first - (true_t0 + idx / fs))
        idx += n
    errs = np.array(errs[20:])
    assert errs.std() < 0.004                 # 抖動從 ±20 ms 降到幾毫秒
    assert 0.018 < errs.mean() < 0.030        # 剩下的是固定延遲，可由校正扣掉


def test_serial_dump_recognizes_formats():
    from src.tools.serial_dump import describe

    tg = b"".join(tg_packet(raw_row(v)) for v in range(-20, 20))
    text = describe(tg)
    assert "AA AA（ThinkGear 封包開頭）出現 40 次" in text and "04×40" in text
    assert "lab2 EMG" in describe(emg_bytes(list(range(500, 540))))
    assert "鮑率可能不對" in describe(bytes(range(1, 100)))
    assert describe(b"") == "共 0 位元組"
