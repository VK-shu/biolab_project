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
};

// 選單上的順序，也是「依序全部進行」的順序
export const ORDER = ['hold', 'relax', 'focus', 'rhythm'];

// 節拍延遲校正
export const LATENCY = {
  backdrop: null,
  beats: 12,
  intervalS: 0.75,
  minMatched: 6,           // 至少要對到幾拍才採用結果
};
