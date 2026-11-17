// 題目的參數與背景。調整難度或換背景圖，改這個檔案就好，不用動其他程式。
//
// 背景：把圖片或影片放到專案的 assets/images/，然後在 backdrop 填網址，例如
//   backdrop: '/assets/images/bedroom.jpg'     （影片用 .mp4 或 .webm，會靜音循環播放）
// 留 null 就用預設的暗色背景。

export const MENU_BACKDROP = null;

export const CHALLENGES = {
  hold: {
    title: '握拳維持',
    needs: 'emg',
    summary: '握緊拳頭，維持兩秒',
    backdrop: null,
    needS: 2,              // 要連續握幾秒
    timeoutS: 20,          // 超過幾秒算未通過
  },
  relax: {
    title: '放鬆累積',
    needs: 'eeg',
    summary: '閉眼放鬆，累積五秒',
    backdrop: null,
    target: 'relax',
    needS: 5,              // 要累積幾秒
    threshold: 0.6,        // 放鬆：p_focus 低於 1 - 0.6 才算；專注：高於 0.6 才算
    decay: 0.5,            // 不在狀態時，每秒倒退幾秒的進度
    timeoutS: 60,
  },
  focus: {
    title: '專注累積',
    needs: 'eeg',
    summary: '專注，直到看清數字',
    backdrop: null,
    target: 'focus',
    needS: 5,
    threshold: 0.6,
    decay: 0.5,
    timeoutS: 60,
  },
  rhythm: {
    title: '節拍',
    needs: 'emg',
    summary: '跟著鼓聲握拳八下',
    backdrop: null,
    beats: 8,              // 幾拍
    intervalS: 1.0,        // 每拍間隔
    windowS: 0.15,         // 容許誤差（正負）
    goodS: 0.06,           // 誤差在這以內顯示「良」，其餘顯示「可」
    passAccuracy: 0.8,     // 命中率多少算通過
    travelS: 2.0,          // 音符從右邊走到判定圈要幾秒
  },
  password: {
    title: '密碼輸入',
    needs: 'emg',          // 一定要有肌電（握拳確認）；沒有腦波時只能用自動輪播
    seal: '密',
    summary: '眨眼移動，握拳確認',
    backdrop: null,
    length: 4,             // 幾位數
    code: null,            // 固定密碼（字串）；null：用專注題看清楚的數字，沒玩過專注題就隨機並直接顯示
    input: 'blink',        // 一開始的輸入方式：'blink' 眨一下移一格、'double' 連眨兩下移一格、'cycle' 自動輪播
                           // 題目中按 M 可以切換。要用哪一種，等 python -m src.tools.blink_study 的結果再決定
    cycleS: 1.2,           // 自動輪播時每個選項停幾秒
    guardS: 0.25,          // 握拳前這麼短時間內的眨眼不算；輪播時以握拳前這一刻的選項為準
    lockS: 0.6,            // 確認後鎖定游標幾秒（期間的眨眼不算、輪播暫停）
    settleS: 0.35,         // 握拳後等多久才結算（等可能晚到的眨眼事件）
    timeoutS: 180,
  },
};

// 依開局校正估計的 EEG 準確度放寬放鬆題與專注題（校正檔沒有準確度時不調整）。
// 課程資料集 21 人裡約 1/7 的人低於 0.60，不放寬的話這些人會卡很久。
// needScale：要累積的秒數乘上多少；decayScale：不在狀態時倒退的速度乘上多少。取第一個 acc < below 的規則。
export const EEG_ADAPT = [
  { below: 0.65, needScale: 0.6, decayScale: 0.4, label: '放寬很多' },
  { below: 0.75, needScale: 0.8, decayScale: 0.7, label: '稍微放寬' },
];

// 選單上的順序，也是「依序全部進行」的順序
export const ORDER = ['hold', 'relax', 'focus', 'rhythm', 'password'];

// 節拍延遲校正
export const LATENCY = {
  backdrop: null,
  beats: 12,
  intervalS: 0.75,
  minMatched: 6,           // 至少要對到幾拍才採用結果
};
