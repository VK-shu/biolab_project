// 各關線索清單、錄音／圖片媒體元件，以及三種結局文案（依 docs/關卡設計.txt 統整）。
// 之後只要把圖檔放到 assets/clues/、錄音放到 assets/audio/ 就會自動載入。

// 劇情 p1：凝視貓眼之後。黑影拖過門外，接著是極輕的孩童聲音，最後是主角的兩段獨白。
// 開場的背景故事：按「開始遊戲」之後、醒在臥室之前。一頁一頁點著看，家規三條單獨一頁。
// 文字照 docs/關卡設計.txt 的〈背景故事〉。
export const PROLOGUE = [
  {
    lines: [
      "返鄉的長途客運在暮色中停靠在熟悉的小鎮路口。你提著行李推開家門，迎接你的卻不是記憶中飯菜的香氣，而是一股濃烈到令人作嘔的線香、陳舊紙錢，以及某種難以言喻的、類似久未通風的潮濕氣味。",
      "你瞬間愣在玄關。",
    ],
  },
  {
    lines: [
      "離家上大學讀電機不過半年，這個家卻變得徹底陌生。從小到大，你爸媽都是最鐵齒、最討厭燒香拜拜的人，甚至連過年過節都會嫌香灰弄髒地板、嫌傳統習俗是「無稽之談」，聽到我道聽塗說的迷信都會跟我說好好學程式，以後會用上，尤其是python。不知道為什麼他們執著這一個語言，一直搞不懂。",
      "可現在，原本掛著全家福的客廳牆面被清空了，取而代之的是一張寫滿扭曲字跡、完全看不出意義的黃紙；櫃子上擺滿了燃燒到一半的白色蠟燭，香爐裡插著三炷歪斜的長香，正冒著筆直得不自然的白煙。",
    ],
  },
  {
    lines: [
      "父母的態度更是詭異。他們臉上掛著過分僵硬的微笑，對你的歸來沒有半分驚喜，舉手投足間透著一種生疏的模仿感。你試探性地問起家裡的擺設，母親只是微笑著把一碗冷掉的素菜推到你面前，輕描淡寫地說：「人總是要信點什麼，心才會安。」",
      "你越看越覺得不對勁，他們口中的「信仰」沒有神像、沒有經書，甚至連拜的是誰都說不出口。晚餐結束前，一向最痛恨繁文縟節的父親，更用毫無起伏、甚至帶著奇怪斷句的語調，向你交代了幾條莫名其妙的「新家規」：",
    ],
  },
  {
    title: "新家規",
    rules: [
      "半夜無論聽見門外有任何動靜，絕不可出聲回應，也絕不可開門。",
      "若聽見規律的敲擊與念誦聲，必須跟著節奏敲打回應，以示虔誠。",
      "當屋內光線驟變、耳邊出現雜音時，立刻雙手合十、緊閉雙眼默念，千萬不能睜眼看四周。",
    ],
  },
  {
    lines: [
      "你只當是兩老不知道在哪被神棍洗腦、誤信了什麼走火入魔的偏門邪教，心裡既無奈又覺得荒唐。加上搭了大半天的車早已精疲力竭，你懶得在今晚跟他們爭辯，敷衍地應了幾聲，草草洗漱後回到自己的房間，倒頭就睡。",
    ],
    end: "不知過了多久，你在陣陣寒意中驚醒……",
  },
];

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
    // 不是寫在日記上的字：主角翻到這裡時心裡的話，畫面上放在日記頁外面
    thought: "日記到此戛然而止，後面的頁面全部空白……",
  },
];

// 劇情 p2：走廊中控螢幕裡 20260605 資料夾中唯一的一篇電子日記（爸爸寫的）
export const EDIARY = {
  file: "日記.txt",
  date: "6/5 深夜",
  lines: [
    "原本以為今天會是這些年來最高興的一天。",
    "可今晚，我又聽見了那個聲音。",
    "「爸爸……爸爸……」",
    "聲音從門外傳來，一遍又一遍。我差點忍不住開門，但她卻死死拉住我的手，要我別出聲。",
    "奇怪，明明是我一直想聽見的聲音，現在卻讓我渾身發冷。",
    "這幾天總覺得心裡不踏實，有些事，似乎由不得我不信了。",
    "我是不是該把這顆心收好，藏進最深的角落裡，築起心牆？",
    "從前那個凡事講求證據、自信滿滿的我，怎麼會變成如今這副模樣……大概是真的老了吧，想把丟失的心找回來竟這麼難。",
    "算了，還是喝點酒吧。或許過三巡就可以找到，或許醉了就能暫時忘掉這些煩惱。",
    "可她總勸我少喝點，說備一壺涼茶就夠了。我向來不愛喝涼的，她卻總會細心地幫我把涼茶端去加熱——那點微燙的暖意，總能讓我整個人從裡到外都踏實下來。",
    "……我愛妳。",
  ],
};

// 神明桌抽屜裡，爸爸後來留下的便條（關卡設計：解釋正常全家福為什麼被分成三片）
export const FATHER_NOTE = [
  "那張照片已經開始改變我們的家。",
  "我試過將它丟掉，但隔天，它又出現在原本的地方。",
  "幸好，當年還多洗了一張。",
  "她說要把原來的照片分開藏好，免得連最後一張也變了。",
  "如果有一天，我們連自己的家都認不出來了……",
  "至少還能記得原本的模樣。",
];
// 便條最後一句底下，另外用紅筆寫的字
export const FATHER_NOTE_RED = "燒吧！燒吧！";
// 客廳小茶几底下的媽媽日記
export const MOTHER_DIARY = [
  "2026 年 6 月 15 日",
  "原來，這麼多年來，他始終沒有放下那件事。",
  "有時候看著宇安，我也會想，如果當年一切順利，現在家裡是不是會更熱鬧一些。",
  "只是沒想到，他竟然瞞著我做了這些事。",
  "前幾天晚上，我在客廳聽見他叫我的名字。我應了一聲，才想起他明明還在浴室洗澡。",
  "我沒有回頭。",
  "最近，他總是不停地向我道歉，說這一切都是他的錯。",
  "我又怎麼會不明白他的心情呢？畢竟，那也是我的孩子啊。",
  "只是，人總得繼續過日子。",
  "宇安還在等著我們。他什麼都不知道，也不應該因為我們的遺憾而受到傷害。",
  "等這一切結束，我們再一起去接他回家吧。",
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

// 開局就在背包裡的那張家規（開場第四頁的三條）
export const HOUSE_RULES = PROLOGUE.find((page) => page.rules).rules;

export const CLUES = [
  {
    id: "house_rules",
    level: "開場 · 回家那晚",
    title: "新家規",
    summary: "被爸媽硬塞進書包的家規。",
    text: HOUSE_RULES.map((r, i) => `${i + 1}. ${r}`).join("\n\n"),
  },
  {
    id: "peephole_p1",
    level: "第一關 · 臥室",
    title: "貓眼異象（劇情 p1）",
    summary: "門外拖行而過的黑影、刮擦聲，還有小孩喊爸爸的聲音。",
    text: [P1_STORY.narration, P1_STORY.voices.map((v) => `「${v}」`).join(" "), ...P1_STORY.thoughts.map((t) => `「${t}」`)].join("\n\n"),
    image: "/assets/clues/l1_peephole.png",
    audio: "/assets/audio/l1_peephole.mp3?v=2",
    auto: "door",
    carry: false,
  },
  {
    id: "family_photo",
    level: "第一關 · 臥室",
    title: "全家福照片",
    summary: "黑布夾層中的舊照；背面寫著 20260605 與 pyth。",
    text: "原本應該掛在客廳的全家福。爸媽的臉被塗掉，沙發上坐著五歲左右的自己，旁邊還有一個不認識的小孩，一手指著我，另一手比著「二」朝照片右邊指過去。\n\n照片背面寫著小小的數字「20260605」，旁邊很潦草地寫著「pyth」。",
    image: "/assets/clues/l1_photo.png",
  },
  {
    id: "python_manual",
    level: "第一關 · 臥室",
    title: "Python 手冊",
    summary: "書桌上的舊手冊，折角處寫著 password[3:6]。",
    text: "爸媽逼我讀的 Python 入門手冊。內頁折了一角，折在講切片的那一頁。",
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
    text: [b.look, ...(b.lines || []), b.underline, b.scribble && `（紅筆）${b.scribble}`, ...(b.entries || []).map(([d, t]) => `${d}\n${t}`), b.thought && `「${b.thought}」`].filter(Boolean).join("\n\n"),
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
    image: "/assets/clues/l1_paper_kai.png",
    portrait: true,
  },
  {
    id: "father_ediary",
    level: "第二關 · 走廊",
    title: "爸爸的電子日記（劇情 p2）",
    summary: "中控螢幕 20260605 資料夾裡唯一的一篇，6/5 深夜。",
    text: [EDIARY.date, ...EDIARY.lines].join("\n\n"),
    carry: false,
  },
  {
    id: "photo_shard_1",
    level: "第二關 · 走廊",
    title: "全家福碎片（一）· 爸爸和我",
    summary: "螢幕下方牆縫裡摸到的碎片：爸爸和五歲的我，臉沒有被塗掉。",
    text: "從走廊牆上的裂縫裡摸出來的一角照片，邊緣是撕開的。\n\n照片裡爸爸抱著五歲左右的我，兩個人都在笑，爸爸的臉沒有被塗掉。跟黑布底下那張全家福明明是同一個場景，這一角卻正常得讓人鬆了一口氣。",
    image: "/assets/clues/l2_shard_dad.png",
  },
  {
    id: "coins",
    level: "第二關 · 走廊",
    title: "兩枚十元硬幣",
    summary: "螢幕下方牆縫裡摸到的，不知道誰掉在裡面。",
    text: "兩枚有點舊的十元硬幣，摸起來冰冰的。不知道誰掉進牆縫裡。",
  },
  {
    id: "incense",
    level: "第三關 · 客廳",
    title: "一炷香",
    summary: "神明桌香筒裡抽出來的一炷香，還沒點。",
    text: "從神明桌的香筒裡抽出來的一炷長香，香腳是紅色的，還沒點過。聞起來跟整間客廳的味道一樣。",
  },
  {
    id: "photo_shard_2",
    level: "第三關 · 客廳",
    title: "全家福碎片（二）· 空著的右側",
    summary: "壓在小茶几那壺冷茶底下的碎片：沙發右側空蕩蕩的，沒有小孩。",
    text: "壓在冷茶壺底下的一角照片，被茶水浸得有點皺。拍到的是沙發的右半邊——空蕩蕩的，什麼都沒有。\n\n異常的那張全家福裡，那個不認識的小孩就坐在這個位置。",
    image: "/assets/clues/l3_shard2.png",
  },
  {
    id: "photo_shard_3",
    level: "第三關 · 客廳",
    title: "全家福碎片（三）· 媽媽",
    summary: "香爐灰裡找到的碎片：媽媽，臉沒有被塗掉。",
    text: "閉眼祈禱躲過黑影之後，才在香爐的灰裡找到的碎片。上面是媽媽，臉好好的，還在笑。\n\n背面是空白的，什麼字都沒有。",
    image: "/assets/clues/l3_shard3.png",
  },
  {
    id: "photo_whole",
    level: "第三關 · 客廳",
    title: "拼好的正常全家福",
    summary: "三片碎片拼起來、在香爐上烤過的全家福。背面好像浮出了什麼。",
    text: "三片碎片拼起來，就是原本掛在客廳牆上的那張全家福：爸爸、媽媽、五歲的我，沙發右側空著，沒有第四個人。\n\n在香爐上烤過之後，背面好像浮出了什麼。",
    image: "/assets/clues/l3_photo_whole.png",
    back: ["如果有反轉", "母字現"],   // 翻到背面才看得到的兩行淡褐色的字
  },
  {
    id: "father_note",
    level: "第三關 · 客廳",
    title: "爸爸的便條",
    summary: "神明桌抽屜裡摺起來的便條，說明全家福為什麼被分成三片。",
    text: [...FATHER_NOTE, `（紅筆）${FATHER_NOTE_RED}`].join("\n\n"),
  },
  {
    id: "mother_diary",
    level: "第三關 · 客廳",
    title: "媽媽的日記（2026 年 6 月 15 日）",
    summary: "掉在小茶几底下的日記本，翻開的那一頁。",
    text: MOTHER_DIARY.join("\n\n"),
  },
  {
    id: "foyer_painting",
    level: "第四關 · 玄關",
    title: "〈年在一起〉",
    summary: "玄關西牆的畫，只有幾道橫線和豎線。說明牌只寫了標題，底下掛著一個空相框。",
    text: "畫面上只有幾道橫線和豎線，一樣粗，排得整整齊齊，看不出畫的是什麼。\n\n畫框下方的說明牌上只寫了標題：年在一起。\n\n再下面掛著一個空的相框，裡面沒有照片，只有印在襯紙上的三個字：全家福。",
    svg: PAINTING_SVG,
    carry: false,
  },
];

// 書桌上的 Python 手冊內容：教幾條基本語法，最後一條是密碼切片的提示。
// code：要顯示的程式碼；out：執行結果；note：說明。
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
  },
];

/** 會放進背包的線索（貓眼看到的景象、螢幕裡的日記、牆上的畫不算）。 */
export const BAG_CLUES = CLUES.filter((c) => c.carry !== false);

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
    if (clue.portrait) frame.classList.add("portrait-shot");
    img.addEventListener("error", () => {
      frame.classList.add("missing");
      frame.innerHTML = `<span>圖片預留位</span><small>${clue.image.replace(/^\//, "")}</small>`;
    });
    frame.append(img);
    wrap.append(frame);
  }

  if (clue.audio && clue.auto !== "door") {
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

// 壞結局的開頭依觸發方式不同（存檔的 endingCause），後面「在床上驚醒、鬧鐘停在 1:02:05」共用。
// door：玄關強行開門（沒有指定時用這個）；rhythm：走廊節奏失敗三次；folder：走廊螢幕同一個錯的資料夾點了三次；
// parlor：客廳跪墊前被黑影抓到三次。
const BAD_OPENINGS = {
  door: [
    "你再也無法忍受這棟屋子裡令人窒息的壓迫感，用盡全身力氣猛地拉開玄關大門，頭也不回地向外衝去——",
    "沒有預想中的冷風，也沒有小鎮的街道。門外是一片刺眼卻沒有溫度的慘白，耳邊所有的線香氣味與低語聲在瞬間被抽離。",
  ],
  rhythm: [
    "螢幕爆出刺耳的雜訊，像無數指甲同時刮過玻璃。你摀住耳朵，頭頂那盞燈在同一瞬間熄滅。",
    "黑暗裡，敲擊聲還在繼續，一下比一下近，最後就貼在你的耳邊。你想跟上那個節奏，手卻怎麼也握不緊。",
  ],
  folder: [
    "螢幕「啪」地裂成一片蛛網，畫面整個黑了下去。走廊深處的黑暗裡，那個類人形的黑影正朝你急速逼近。",
    "你連後退一步的力氣都沒有，在極度的恐懼中昏了過去……",
  ],
  parlor: [
    "你又一次沒忍住，眨了眼。神明桌上方的黑影在那一瞬間貼到你面前，冰冷得像一整面潮濕的牆，濃烈的線香味灌進你的喉嚨。",
    "你想叫，卻發不出任何聲音。燭光一根接一根熄滅，眼前只剩下一片沒有盡頭的黑。",
  ],
};

export const ENDINGS = {
  bad: {
    eyebrow: (loops) => `${loops}:02:05`,
    title: "壞結局 · 時間的夾縫",
    body: (loops, cause) => [
      ...(BAD_OPENINGS[cause] || BAD_OPENINGS.door),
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
