// 各關線索清單、錄音／圖片媒體元件，以及三種結局文案（依 docs/關卡設計.txt 統整）。
// 之後只要把圖檔放到 assets/clues/、錄音放到 assets/audio/ 就會自動載入。

// 劇情 p1：凝視貓眼之後。黑影拖過門外，接著是極輕的孩童聲音，最後是主角的兩段獨白。
export const P1_STORY = {
  narration: "貓眼裡那道類人形的黑影拖行而過後，門外傳來一聲沉悶的撞擊聲，緊接著是令牙酸的指甲刮擦門板聲，一路向走廊深處遠去。",
  voices: ["爸爸……", "爸爸……你在哪裡……"],
  thoughts: [
    "小孩子的聲音？這個時間，家裡怎麼會有小孩？",
    "……剛才過去的那是什麼？爸媽的腳步聲根本不是那樣！門上貼著寫有『才』字的符紙，門鎖被死死卡住。爸媽把窗戶全用黑布封死，連我平時學的 Python 語法都莫名其妙寫在照片背面……他們到底在幹嘛？我必須離開這裡！",
  ],
};

// 書桌上主角小學時寫的家庭介紹作業（日期也是走廊蓋子密碼的另一個提示，畫面上要寫得顯眼）
export const HOMEWORK = {
  title: "我們這一家",
  date: "2015.03.12",
  rows: [
    ["爸爸：林志明", "爸爸很聰明，什麼事情都喜歡問為什麼。他常常說，不懂的事情就要自己找答案，不可以隨便相信別人。"],
    ["媽媽：陳雅惠", "媽媽很溫柔，會煮很多好吃的東西。爸爸心情不好的時候，媽媽都會陪著他。"],
    ["我：林宇安", "我喜歡玩電腦，也喜歡跟爸爸一起研究奇怪的東西。長大以後，我想當一個跟爸爸一樣聰明的人。"],
  ],
  ending: "我最喜歡我們一家三口了！",
};

// 書櫃上常被翻動的三本書。underline 是爸爸用紅筆畫底線的句子，scribble 是旁邊潦草的字。
export const BOOKS = [
  {
    id: "book_revival",
    title: "亡靈復甦之書",
    look: "封面泛黃、書脊嚴重磨損，其中一頁被反覆翻閱過。",
    lines: [
      "若思念之人從未在人世留下容貌，便以血親之相為引，借其形貌，補其未竟之歲月。",
      "然所見之形，未必為所念之人。",
    ],
    underline: "幽冥之物善借生者之念，取其所望之形。",
    scribble: "那張照片……真的變了。",
  },
  {
    id: "book_taboo",
    title: "民間禁忌與異象紀錄",
    look: "收錄各地民間怪談與禁忌的書，其中一頁記著一種異常的黑影。",
    lines: [
      "有人夜行遇異影，每合眼再睜，異影便近數尺。",
      "越是惶恐，越能感其存在。",
      "昔有一老者遇之，閉目垂手，息其雜念，待心緒平復，異影遂無聲而去。",
    ],
  },
  {
    id: "father_diary",
    title: "父親的日記",
    look: "深褐色封面的私人日記。前面都是些平凡的生活瑣事，直到半年前，內容開始變得難以理解。",
    entries: [
      ["2026 年 6 月 1 日", "孩子離家後，屋子突然安靜了許多。\n今天整理客廳時，又翻出了幾張以前的照片。看了很久，不知不覺就到了晚上。\n都過了這麼多年，有些事情還是放不下。"],
      ["2026 年 6 月 2 日", "偶然讀到一本有意思的書。裡面記載的東西，換作以前的我，大概只會嗤之以鼻。\n可萬一是真的呢？\n試一次，應該也無妨吧。"],
      ["2026 年 6 月 3 日", "照著書裡的方法試了一次，似乎沒有什麼變化。\n倒是整晚睡得很不安穩，醒來後渾身不適，總覺得房間裡還有什麼東西。\n大概是自己想太多了。"],
      ["2026 年 6 月 4 日", "她問我最近到底在忙些什麼。\n我沒有告訴她。畢竟連我自己都不知道，這麼做究竟有沒有意義。\n再試最後一次吧。"],
      ["2026 年 6 月 5 日", "竟然是真的。\n我反覆確認了好幾次，絕對沒有看錯。\n原來，真的可以……\n已經很久沒有這麼高興了。"],
    ],
    end: "日記到此戛然而止，後面的頁面全部空白。",
  },
];

// 玄關南牆那張畫〈年在一起〉。七段顯示器的 5225121 緊貼著排，
// 相鄰數字的筆畫併成同一條線（上排 2|5 之間、下排 5|2 與 1|2 之間各併一處），
// 所以看起來只剩一堆橫豎線。標題「年在一起」＝「黏在一起」的諧音，就是解法提示。
export const PAINTING_SVG = `<svg viewBox="0 0 416 112" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <g stroke="#2b2118" stroke-width="7" stroke-linecap="round" fill="none">
    <path d="M12 12H236M292 12H348M12 56H236M292 56H348M12 100H236M292 100H348"/>
    <path d="M12 12V56M124 12V56M180 12V56M292 12V56M348 12V56M404 12V56"/>
    <path d="M68 56V100M124 56V100M236 56V100M292 56V100M404 56V100"/>
  </g>
</svg>`;

export const CLUES = [
  {
    id: "peephole_p1",
    level: "第一關 · 臥室",
    title: "貓眼異象（劇情 p1）",
    summary: "門外拖行而過的黑影、刮擦聲，還有小孩喊爸爸的聲音。",
    text: [P1_STORY.narration, P1_STORY.voices.map((v) => `「${v}」`).join(" "), ...P1_STORY.thoughts.map((t) => `「${t}」`)].join("\n\n"),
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
    id: "homework",
    level: "第一關 · 臥室",
    title: "家庭作業「我們這一家」",
    summary: "小學寫的家庭介紹，日期 2015.03.12，畫著一家三口。",
    text: [`${HOMEWORK.title}（${HOMEWORK.date}）`, ...HOMEWORK.rows.map(([who, say]) => `${who}\n${say}`), HOMEWORK.ending].join("\n\n"),
  },
  ...BOOKS.map((b) => ({
    id: b.id,
    level: "第一關 · 臥室",
    title: b.id === "father_diary" ? b.title : `《${b.title}》`,
    summary: {
      book_revival: "被反覆翻閱的一頁，最後一句有爸爸的紅筆底線。",
      book_taboo: "一種閉眼再睜就會靠近的黑影，以及躲過它的方法。",
      father_diary: "2026 年 6 月 1 日到 6 月 5 日，之後全是空白。",
    }[b.id],
    text: [b.look, ...(b.lines || []), b.underline, b.scribble && `（紅筆）${b.scribble}`, ...(b.entries || []).map(([d, t]) => `${d}\n${t}`), b.end].filter(Boolean).join("\n\n"),
  })),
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
    id: "foyer_painting",
    level: "第四關 · 玄關",
    title: "〈年在一起〉",
    summary: "玄關西牆的畫，只有幾道橫線和豎線。說明牌只寫了標題，底下掛著一個空相框。",
    text: "畫面上只有幾道橫線和豎線，一樣粗，排得整整齊齊，看不出畫的是什麼。\n\n畫框下方的說明牌上只寫了標題：年在一起。\n\n再下面掛著一個空的相框，裡面沒有照片，只有印在襯紙上的三個字：全家福。",
    svg: PAINTING_SVG,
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
    level: "第二關 · 走廊",
    title: "全家福碎片（一）· 爸爸與我",
    summary: "牆洞裡摸到的碎片：爸爸和五歲的我，臉都沒有被塗掉。",
    text: "從走廊牆上那個破洞裡摸出來的碎片。上面是爸爸和五歲左右的我，兩個人的臉都好好的，沒有被塗掉。\n\n背面是空白的，什麼字都沒有。",
    image: "/assets/clues/l2_shard1.png",
    audio: "/assets/audio/l2_shard1.mp3",
  },
  {
    id: "photo_shard_2",
    level: "第三關 · 客廳",
    title: "全家福碎片（二）· 空著的右側",
    summary: "冷茶壺裡撈出來的碎片：沙發右側空蕩蕩的，沒有小孩。",
    text: "從小茶几上那壺冷茶裡撈出來的碎片。拍到的是沙發的右半邊——空蕩蕩的，什麼都沒有。\n\n異常的那張全家福裡，那個不認識的小孩就坐在這個位置。",
    image: "/assets/clues/l3_shard2.png",
    audio: "/assets/audio/l3_shard2.mp3",
  },
  {
    id: "photo_shard_3",
    level: "第三關 · 客廳",
    title: "全家福碎片（三）· 媽媽",
    summary: "香爐灰裡找到的碎片：媽媽，臉也沒有被塗掉。",
    text: "閉眼祈禱躲過黑影之後，才在香爐的灰裡找到的碎片。上面是媽媽，臉也好好的。\n\n背面是空白的，什麼字都沒有。",
    image: "/assets/clues/l3_shard3.png",
    audio: "/assets/audio/l3_shard3.mp3",
  },
  {
    id: "photo_whole",
    level: "第三關 · 客廳",
    title: "拼好的正常全家福",
    summary: "三片碎片拼起來、在香爐上烤過之後，背面浮出來的字。",
    text: "三片碎片拼起來，就是原本掛在客廳牆上的那張全家福：爸爸、媽媽、五歲的我，沙發右側空著，沒有第四個人。\n\n在香爐上烤過之後，背面浮出兩行淡褐色的字：\n\n「如果有反轉」\n「母字現」",
    image: "/assets/clues/l3_photo_whole.png",
    audio: "/assets/audio/l3_photo_whole.mp3",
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

// 三片全家福碎片。好結局的條件已經改成「在玄關輸入密碼 B」，
// 這個函式只用來判斷碎片有沒有收齊（提示文字、客廳的「拿去烤」會用到）。
export const SHARD_IDS = ["photo_shard_1", "photo_shard_2", "photo_shard_3"];

export function hasAllShards(clueIds = []) {
  return SHARD_IDS.every((id) => clueIds.includes(id));
}

/** 渲染單筆線索的圖片與錄音播放器；若檔案尚未放入 assets/，會顯示清楚的預留提示。 */
export function renderClueMedia(clue) {
  const wrap = document.createElement("div");
  wrap.className = "clue-media";
  let audioEl = null;

  // 直接用程式畫的線索（玄關那張畫）：沒有圖檔，SVG 就是內容
  if (clue.svg) {
    const frame = document.createElement("div");
    frame.className = "clue-image-box clue-svg";
    frame.innerHTML = clue.svg;
    wrap.append(frame);
  }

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
      "你咬緊牙關，用盡全力把那扇貼滿符紙的大門推開。門板發出一聲沉悶的呻吟，一張張符紙應聲撕裂、飄落，你沒有回頭，側身擠出門縫就往外衝。",
      "夜風微涼，小鎮熟悉的柏油路與路燈終於出現在眼前。你沿著街道一路狂奔，直到再也看不見那棟透著暗紅燭光的房子，才扶著路邊的電線桿劇烈喘息。口袋裡的手機震動了一下，消失已久的訊號格一格格恢復，螢幕上顯示的時間是正常跳動的 06:02。",
      "你活下來了。你顫抖著回頭望向那棟隱沒在晨霧中的家——大門緊閉，窗戶依然被黑布死死封住，沒有人追出來。你永遠不會知道這半年來父母究竟遭遇了什麼、昨晚門外徘徊的又是什麼東西，你只知道，那個家已經永遠回不去了。",
      "這樣真的好嗎？父母怎麼辦……",
    ],
    system: "你遵守了規則，成功逃離了《異變之家》。（提示：走廊與客廳一共藏著三片全家福碎片，拼起來烤過之後會有別的開門方式）",
    canContinue: false,
  },
  good: {
    eyebrow: () => "黎明",
    title: "好結局 · 打破束縛",
    body: () => [
      "你深吸一口氣，握緊拳頭，用盡全力將玄關大門猛地向外推開！刺眼卻溫暖的清晨陽光瞬間傾瀉而入，劃破了客廳裡濃稠得化不開的暗紅燭光。",
      "就在大門敞開的這一秒，那張臉被塗掉的異常全家福在陽光下自燃化作青煙，而你拼好的「正常全家福」則完好無損地留在手中。客廳窗戶上的黑布也隨之脫落。",
      "整棟客廳依然空蕩蕩的，但原本壓在空氣中的那股死寂與壓迫感已經徹底消失。你握緊手機，看見螢幕上的訊號格重新恢復滿格，幾秒後，手機突然震動了一下——螢幕上跳出了母親發來的未讀訊息與一通未接來電，顯示他們昨晚就已經在鎮上的親戚家裡，完全不明白你為什麼一個人在家。",
      "你站在門口，回頭看了一眼沐浴在晨光中、恢復正常的客廳，依然說不清昨晚那道黑影究竟是什麼，但你知道這場噩夢已經結束了。你轉身大步跨出玄關大門，朝著小鎮亮起燈火的街道跑去。",
    ],
    system: "你打破了束縛，迎來了《異變之家》的黎明。",
    canContinue: false,
  },
};
