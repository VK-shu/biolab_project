"""列出電腦上的序列埠，找 HC-05 與 BrainLink 的 COM 編號。

    python -m src.tools.list_ports

藍牙裝置配對後，Windows 通常會產生兩個 COM 埠（傳入 / 傳出），要用「傳出」的那個。
可以在「設定 > 藍牙與裝置 > 更多藍牙設定 > COM 連接埠」確認。
"""
from serial.tools import list_ports


def main() -> None:
    ports = list(list_ports.comports())
    if not ports:
        print("找不到任何序列埠")
    for p in ports:
        print(f"{p.device:10s} {p.description}  [{p.hwid}]")


if __name__ == "__main__":
    main()
