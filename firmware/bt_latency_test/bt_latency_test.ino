// 藍牙延遲測試：從 HC-05 收到一個位元組，就原樣送回去。
// 搭配電腦端 python -m src.tools.latency_test --port COMx 使用。
// 測完記得把 Arduino 燒回 firmware/emg_stream。
// 接線同 emg_stream：HC-05 TXD -> D2，HC-05 RXD -> D3（經分壓）。

#include <SoftwareSerial.h>

SoftwareSerial BTSerial(2, 3);   // RX, TX

void setup() {
  BTSerial.begin(9600);
}

void loop() {
  while (BTSerial.available() > 0) {
    BTSerial.write((uint8_t)BTSerial.read());
  }
}
