// EMG 串流：Arduino UNO 讀 A0，用 HC-05 藍牙把原始 ADC 數值送到電腦。
// 封包格式與 lab2 完全相同，電腦端由 src/signals/emg_serial.py 解析：
//     0xAA, ADC 高位元組, ADC 低位元組        （250 Hz，每筆 3 位元組）
// 9600 baud 每秒最多約 960 位元組，250 Hz x 3 = 750 位元組，用掉約 78%；
// 取樣率不要再往上調。如果實測掉包嚴重（monitor 的「丟=」一直增加），把 BT_BAUD 改成 38400，
// 並用 AT 指令把 HC-05 也設成 38400（步驟見 docs/notes/硬體測試清單1118.md），電腦端加 --emg-baud 38400。
//
// 接線（同 lab2）：HC-05 TXD -> D2，HC-05 RXD -> D3（經分壓），EMG 電路輸出 -> A0。
// 把 USE_USB 改成 1，可以改走 USB 線輸出（藍牙有問題時用來除錯，電腦端程式不用改）。

#include <SoftwareSerial.h>

#define USE_USB 0
#define BT_BAUD 9600      // 要和 HC-05 的設定、電腦端的 --emg-baud 一致

SoftwareSerial BTSerial(2, 3);   // RX, TX

const int ADC_PIN = A0;
const unsigned long SAMPLE_INTERVAL_US = 4000;   // 250 Hz

unsigned long nextSampleTime = 0;

void setup() {
#if USE_USB
  Serial.begin(9600);
#else
  BTSerial.begin(BT_BAUD);
#endif
  nextSampleTime = micros();
}

void loop() {
  if ((long)(micros() - nextSampleTime) >= 0) {
    nextSampleTime += SAMPLE_INTERVAL_US;
    int adcValue = analogRead(ADC_PIN);
#if USE_USB
    Serial.write((uint8_t)0xAA);
    Serial.write((uint8_t)(adcValue >> 8));
    Serial.write((uint8_t)(adcValue & 0xFF));
#else
    BTSerial.write((uint8_t)0xAA);
    BTSerial.write((uint8_t)(adcValue >> 8));
    BTSerial.write((uint8_t)(adcValue & 0xFF));
#endif
  }
}
