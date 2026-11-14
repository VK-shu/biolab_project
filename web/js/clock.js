// 時間相關的小工具。遊戲裡所有時間都用「秒」，時鐘是瀏覽器的 performance.now()。

export const nowS = () => performance.now() / 1000;

/**
 * 把電腦端（Python）的時間換算成瀏覽器的時間。
 *
 * 每收到一則訊息，計算（瀏覽器收到的時間 - 電腦端送出的時間），取最近幾秒內的最小值當作兩個時鐘的差。
 * 最小值對應傳得最快的那一則，最接近真正的時鐘差；這和 Python 端 SampleClock 的做法相同。
 * 有了這個差，事件時間就不受傳輸快慢影響，節拍判定才會準。
 */
export class ClockSync {
  constructor(windowS = 5) {
    this.windowS = windowS;
    this.samples = [];          // [收到時間, 時鐘差]
    this.offset = null;
  }

  push(serverNow, localNow) {
    this.samples.push([localNow, localNow - serverNow]);
    while (this.samples.length && localNow - this.samples[0][0] > this.windowS) this.samples.shift();
    this.offset = Math.min(...this.samples.map((s) => s[1]));
    return this.offset;
  }

  toLocal(serverT) {
    if (this.offset === null) throw new Error('還沒有收到任何訊息，無法對時');
    return serverT + this.offset;
  }

  reset() {
    this.samples = [];
    this.offset = null;
  }
}
