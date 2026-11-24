// 各關線索清單、錄音／圖片媒體元件，以及三種結局文案（依 docs/關卡設計.txt 統整）。
// 之後只要把圖檔放到 assets/clues/、錄音放到 assets/audio/ 就會自動載入。

export const CLUES = [
  {
    id: "peephole_p1",
    level: "第一關 · 臥室",
    title: "貓眼異象（劇情 p1）",
    summary: "門外拖行而過的類人形黑影與指甲刮擦聲。",
    text: "貓眼裡那道類人形的黑影拖行而過後，門外傳來一聲沉悶的撞擊聲，緊接著是令牙酸的指甲刮擦門板聲，一路向走廊深處遠去。\n\n「……剛才過去的那是什麼？爸媽的腳步聲根本不是那樣！門上貼著寫有『才』字的符紙，門鎖被死死卡住。爸媽把窗戶全用黑布封死，連我平時學的 Python 語法都莫名其妙寫在照片背面……他們到底在隱瞞什麼？我必須離開這裡！」",
    image: "/assets/clues/l1_peephole.png",
    audio: "/assets/audio/l1_peephole.mp3",
  },
  {
    id: "family_photo",
    level: "第一關 · 臥室",
    title: "全家福照片",
    summary: "黑布夾層中的舊照；背面寫著 20260605 與 pyth。",
    text: "原本應該掛在客廳的全家福。爸媽的臉被塗掉，沙發上坐著五歲左右的自己，旁邊還有一個不認識的小孩，一手指著我，另一手比著「二」朝照片右邊指過去。\n\n照片背面寫著小小的數字「20260605」，旁邊很潦草地寫著「pyth」。",
    image: "/assets/clues/l1_photo.png",
    audio: "/assets/audio/l1_photo.mp3",
  },
  {
    id: "python_manual",
    level: "第一關 · 臥室",
    title: "Python 手冊",
    summary: "書桌上的舊手冊，折角處寫著 password[3:6]。",
    text: "爸媽逼我讀的 Python 入門手冊。內頁折了一角，有人用紅筆在切片那一頁寫了批註。",
  },
  {
    id: "pencil",
    level: "第一關 · 臥室",
    title: "HB 鉛筆",
    summary: "書桌筆筒裡的一支鉛筆。",
    text: "一支普通的 HB 鉛筆，高中準備考試時用剩的，筆尖還算尖。",
  },
  {
    id: "green_charm",
    level: "第一關 · 臥室",
    title: "綠色符紙（开）",
    summary: "床頭櫃密碼 260 抽屜裡的綠符，與房門「才」字符紙形狀相同。",
    text: "形狀與房門上黃符相同的綠色符紙，上面寫著「开」。貼到門上與「才」字對上後，才能推開房門。",
    image: "/assets/clues/l1_charm.png",
    audio: "/assets/audio/l1_charm.mp3",
  },
  {
    id: "corridor_note",
    level: "第二關 · 走廊",
    title: "走廊規則紙條",
    summary: "走廊牆上的警語與節奏提示（劇本錄音／圖片待補）。",
    text: "「若聽見規律的敲擊與念誦聲，必須跟著節奏敲打回應，以示虔誠。」\n\n（此處預留第二關日記／紙條圖片與錄音，之後放入對應檔案即可直接顯示與播放。）",
    image: "/assets/clues/l2_note.png",
    audio: "/assets/audio/l2_note.mp3",
  },
  {
    id: "photo_shard_1",
    level: "第三關 · 客廳",
    title: "全家福碎片（一）",
    summary: "客廳祭壇旁發現的半張照片碎片，寫著父母生辰。",
    text: "從客廳祭壇周邊找到的全家福碎片（一），背面隱約寫著父母的生辰與未寫完的字跡。集齊兩片碎片，才能在玄關打破儀式、救下父母。",
    image: "/assets/clues/l3_shard1.png",
    audio: "/assets/audio/l3_shard1.mp3",
  },
  {
    id: "photo_shard_2",
    level: "第三關 · 客廳",
    title: "全家福碎片（二）",
    summary: "客廳暗處找到的另一半照片碎片，揭露父母的苦心。",
    text: "另一半全家福碎片（二），背面的字跡拼湊出父母設下家規的真正用意。帶走兩片碎片後推開玄關大門，就能迎來好結局。",
    image: "/assets/clues/l3_shard2.png",
    audio: "/assets/audio/l3_shard2.mp3",
  },
  {
    id: "altar_record",
    level: "第四關 · 玄關",
    title: "父母留下的錄音",
    summary: "玄關留下的最後一段錄音（劇本錄音／圖片待補）。",
    text: "玄關桌邊留下的錄音裝置。之後放入正式錄音檔後，點開即可直接播放父母留下的真相。",
    image: "/assets/clues/l4_record.png",
    audio: "/assets/audio/l4_record.mp3",
  },
];

// 書桌上的 Python 手冊內容：教幾條基本語法，最後一條是密碼切片的提示。
// code：要顯示的程式碼；out：執行結果；note：說明；hint：紅筆批註（提示）。
export const PYTHON_MANUAL = [
  { title: "1. 印出文字", code: 'print("hi")', out: "hi", note: "print() 會把括號裡的東西顯示出來。" },
  { title: "2. 變數", code: "a = 5\na + 2", out: "7", note: "用 = 把值存進名字裡，之後可以拿來算。" },
  { title: "3. 長度", code: 'len("pyth")', out: "4", note: "len() 回傳有幾個字。" },
  { title: "4. 索引（從 0 數起）", code: 's = "ABCDEF"\ns[0]\ns[2]', out: '"A"\n"C"', note: "第一個字是第 0 位，不是第 1 位。" },
  { title: "5. 切片 s[a:b]", code: 's = "ABCDEF"\ns[1:3]', out: '"BC"', note: "從第 a 位取到第 b−1 位，「不含」第 b 位。取出 b − a 個字。" },
  {
    title: "6. 折角那頁",
    code: 'password = "12345678"\npassword[3:6]',
    out: '"456"',
    note: "從第 3 位開始，到第 5 位為止，共 3 個字。切片就是從一長串裡剪下一小段。",
    hint: "（紅筆）密碼也是從一長串數字裡「切」出來的？冒號兩邊的數字要從哪來——鬧鐘上也有一個冒號。",
  },
];

export function clueOf(id) {
  return CLUES.find((c) => c.id === id) || null;
}

export function hasGoodEndingClues(clueIds = []) {
  return clueIds.includes("photo_shard_1") && clueIds.includes("photo_shard_2");
}

/** 渲染單筆線索的圖片與錄音播放器；若檔案尚未放入 assets/，會顯示清楚的預留提示。 */
export function renderClueMedia(clue) {
  const wrap = document.createElement("div");
  wrap.className = "clue-media";
  let audioEl = null;

  if (clue.image) {
    const frame = document.createElement("div");
    frame.className = "clue-image-box";
    const img = document.createElement("img");
    img.src = clue.image;
    img.alt = clue.title;
    img.addEventListener("error", () => {
      frame.classList.add("missing");
      frame.innerHTML = `<span>圖片預留位</span><small>${clue.image.replace(/^\//, "")}</small>`;
    });
    frame.append(img);
    wrap.append(frame);
  }

  if (clue.audio) {
    const bar = document.createElement("div");
    bar.className = "clue-audio";
    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "btn";
    playBtn.textContent = "▶ 播放錄音";
    const status = document.createElement("span");
    status.className = "clue-audio-status";
    status.textContent = "點按播放線索錄音";

    audioEl = new Audio(clue.audio);
    audioEl.preload = "none";
    audioEl.addEventListener("ended", () => {
      playBtn.textContent = "▶ 重播錄音";
      status.textContent = "播放完畢";
    });
    audioEl.addEventListener("error", () => {
      playBtn.disabled = true;
      playBtn.textContent = "尚無錄音檔";
      status.textContent = `待放入：${clue.audio.replace(/^\//, "")}`;
    });
    playBtn.addEventListener("click", () => {
      if (audioEl.paused) {
        status.textContent = "播放中…";
        playBtn.textContent = "⏸ 暫停";
        audioEl.play().catch(() => {
          playBtn.disabled = true;
          playBtn.textContent = "尚無錄音檔";
          status.textContent = `待放入：${clue.audio.replace(/^\//, "")}`;
        });
      } else {
        audioEl.pause();
        playBtn.textContent = "▶ 繼續播放";
        status.textContent = "已暫停";
      }
    });
    bar.append(playBtn, status);
    wrap.append(bar);
  }

  return {
    el: wrap,
    stop() {
      if (audioEl) {
        audioEl.pause();
        audioEl.currentTime = 0;
      }
    },
  };
}

export const ENDINGS = {
  bad: {
    eyebrow: (loops) => `${loops}:02:05`,
    title: "壞結局 · 時間的夾縫",
    body: (loops) => [
      "你再也無法忍受這棟屋子裡令人窒息的壓迫感，用盡全身力氣猛地拉開玄關大門，頭也不回地向外衝去——",
      "沒有預想中的冷風，也沒有小鎮的街道。門外是一片刺眼卻沒有溫度的慘白，耳邊所有的線香氣味與低語聲在瞬間被抽離。",
      "你猛地喘了一口氣，在陣陣寒意中驚醒。",
      `四周漆黑一片，窗簾緊閉，連一絲路燈的光都透不進來。你僵硬地轉過頭，看見床頭櫃上的電子鬧鐘在微弱的暗光中亮著詭異的紅字——「${loops}:02:05」，底下依然亮著半殘的英文字母 ON，時間完全靜止。`,
    ],
    system: "你似乎觸犯了某種禁忌，被困在了時間的夾縫裡。",
    canContinue: true,
  },
  normal: {
    eyebrow: () => "06:02",
    title: "普通好結局 · 獨自逃離",
    body: () => [
      "你屏住呼吸，將最後一道門鎖輕輕轉開。這一次，你沒有製造出任何多餘的聲響，順著門縫側身滑出了玄關大門，並反手將門輕輕帶上。",
      "夜風微涼，小鎮熟悉的柏油路與路燈終於出現在眼前。你沿著街道一路狂奔，直到再也看不見那棟透著暗紅燭光的房子，才扶著路邊的電線桿劇烈喘息。口袋裡的手機震動了一下，消失已久的訊號格一格格恢復，螢幕上顯示的時間是正常跳動的 06:02。",
      "你活下來了。你顫抖著回頭望向那棟隱沒在晨霧中的家——大門緊閉，窗戶依然被黑布死死封住，沒有人追出來。你永遠不會知道這半年來父母究竟遭遇了什麼、昨晚門外徘徊的又是什麼東西，你只知道，那個家已經永遠回不去了。",
      "這樣真的好嗎？父母怎麼辦……",
    ],
    system: "你遵守了規則，成功逃離了《異變之家》。（提示：客廳還有兩片全家福碎片尚未集齊）",
    canContinue: false,
  },
  good: {
    eyebrow: () => "黎明",
    title: "好結局 · 打破束縛",
    body: () => [
      "你深吸一口氣，握緊拳頭，用盡全力將玄關大門猛地向外推開！刺眼卻溫暖的清晨陽光瞬間傾瀉而入，劃破了客廳裡濃稠得化不開的暗紅燭光。",
      "就在大門敞開的這一秒，你剛才拿走的全家福碎片——那張寫著父母生辰的碎片——在陽光照射下無火自燃，瞬間化作一縷青煙消散。客廳窗戶上的黑布也隨之脫落。",
      "整棟客廳依然空蕩蕩的，但原本壓在空氣中的那股死寂與壓迫感已經徹底消失。你握緊手機，看見螢幕上的訊號格重新恢復滿格，幾秒後，手機突然震動了一下——螢幕上跳出了母親發來的未讀訊息與一通未接來電，顯示他們昨晚就已經在鎮上的親戚家裡，完全不明白你為什麼一個人在家。",
      "你站在門口，回頭看了一眼沐浴在晨光中、恢復正常的客廳，依然說不清昨晚那道黑影究竟是什麼，但你知道這場噩夢已經結束了。你轉身大步跨出玄關大門，朝著小鎮亮起燈火的街道跑去。",
    ],
    system: "你打破了束縛，迎來了《異變之家》的黎明。",
    canContinue: false,
  },
};
