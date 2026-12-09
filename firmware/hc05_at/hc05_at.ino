// HC-05 AT 指令轉接：只有在要改 HC-05 鮑率時才用（例如 9600 掉包太嚴重，要改成 38400）。
// 步驟（詳見 docs/notes/硬體測試清單1118.md 的「鮑率備案」）：
//   1. 拔掉 HC-05 的電源，按住它上面的小按鈕（或把 EN / KEY 腳接到 3.3V）再接上電源，
//      LED 變成「慢閃，約 2 秒一次」就是進入 AT 模式。AT 模式的鮑率固定是 38400。
//   2. 燒這支程式，打開 Arduino IDE 的序列埠監控視窗：鮑率 9600、行尾選「NL 與 CR」。
//   3. 輸入 AT，回 OK 就代表通了。輸入 AT+UART=38400,0,0 改鮑率，AT+UART? 確認。
//   4. 重新上電（不要按按鈕）回到一般模式，把 emg_stream 的 BT_BAUD 改成 38400 再燒回去，
//      電腦端加 --emg-baud 38400。
// 接線同 emg_stream：HC-05 TXD -> D2，HC-05 RXD -> D3（經分壓）。

#include <SoftwareSerial.h>

SoftwareSerial BTSerial(2, 3);   // RX, TX

void setup() {
  Serial.begin(9600);
  BTSerial.begin(38400);         // HC-05 AT 模式固定 38400
  Serial.println("HC-05 AT 轉接：輸入 AT 測試");
}

void loop() {
  if (BTSerial.available()) Serial.write(BTSerial.read());
  if (Serial.available()) BTSerial.write(Serial.read());
}
