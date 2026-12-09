# 素材來源與授權紀錄

每放進一個素材就加一行。AI 生成的素材也要記：用哪個工具、哪一天、提示詞是什麼，期末報告要用到。

| 檔名 | 來源（網址或 AI 工具與版本） | 日期 | 授權或使用條款 | 提示詞 / 備註 |
|---|---|---|---|---|
| images/rhythm_bg.png | 組員提供（來源待補） | 2026-12-02 | 待補 | 走廊節奏遊戲的背景：音樂盒裡的木偶，下方留黑放節奏條 |
| images/jumpscare.png | 從 images/rhythm_bg.png 裁出木偶的頭，頭頂與四周淡成黑色（Python Pillow） | 2026-12-09 | 同 rhythm_bg.png | 走廊螢幕點錯資料夾時撲上來的鬼臉，跟節奏遊戲的木偶同一張臉 |
| clues/l1_peephole.png | 組內提供，原檔 assets/source/clues/l1_peephole.png.png | 2026-12-02 | 供本遊戲使用 | 貓眼看出去的畫面（更新版） |
| clues/l2_shard_dad.png | 組內提供，原檔 assets/source/clues/03_fragment_father_and_yuan.png（未修改） | 2026-12-02 | 供本遊戲使用 | 第二關走廊破洞摸到的全家福碎片：爸爸和五歲的我，臉沒有被塗掉 |
| clues/l1_photo.png | 組內提供，原檔 assets/source/clues/02_abnormal_family.png（未修改） | 2026-12-02 | 供本遊戲使用 | 黑布後的全家福，父母臉被塗黑 |
| clues/l1_paper_cai.png | 組內提供，原檔 assets/source/clues/陰森黃紙才字符-1.png；縮成寬 480 後使用 | 2026-12-02 | 供本遊戲使用 | 房門上的黃符，字為「才」 |
| clues/l1_paper_kai.png | 組內提供，原檔 assets/source/clues/深綠开字古咒符-2.png；縮成寬 480 後使用 | 2026-12-02 | 供本遊戲使用 | 抽屜裡的綠符，字為「开」 |
| audio/l1_bgm.mp3 | 使用者提供，原檔 assets/source/audio/Darkest Child - Mysterious & Creepy Music (Kevin MacLeod) - thecreepylullaby.mp3 | 2026-12-02 | 曲名 Darkest Child，Kevin MacLeod（incompetech.com），常見授權為 CC BY 4.0 | 第一關臥室循環背景音樂 |
| audio/l2_bgm.mp3 | 使用者提供，原檔 assets/source/audio/Hell Echo｜地獄回聲般的恐怖音效｜免費無版權音樂音效 ｜Nocopyright Sound - 彬彬無聊做的音樂音效.mp3 | 2026-12-02 | 檔名標為免費無版權（Nocopyright Sound） | 第二關走廊循環背景音樂；節拍遊戲進行時暫停 |
| audio/l3_bgm.mp3 | 使用者提供，原檔 assets/source/audio/第三關.mp3 | 2026-12-09 | 組內提供，供本遊戲使用 | 第三關客廳循環背景音樂 |
| audio/l3_monster.mp3 | 使用者提供，原檔 assets/source/audio/尖叫音效 恐怖音效 綠屏素材 恐怖素材 萬聖節素材 女鬼｜77音效.mp3 | 2026-12-09 | 組內提供，供本遊戲使用 | 第三關跪下後黑影浮現時播放；祈禱擊退或被抓到後切回 l3_bgm |
| audio/l4_bgm.mp3 | 使用者提供，原檔 assets/source/audio/第四關.mp3 | 2026-12-09 | 組內提供，供本遊戲使用 | 第四關玄關循環背景音樂 |
| audio/l1_peephole.mp3 | Windows 內建語音 Microsoft Hanhan Desktop（zh-TW），音高提高、音量壓低；拖行、悶響、刮門用 Python（numpy / scipy）合成後以 ffmpeg 8 轉成 mp3 | 2026-12-02 | 本機產生，供本遊戲使用 | 台詞：「爸爸」「爸爸，你在哪裡」。對應貓眼劇情：黑影拖過、撞擊、指甲刮門，再接極輕的孩童聲 |
| images/ultrasound_twins.png | 組員提供（來源待補） | 2026-12-02 | 待補 | 走廊鏡子彩蛋：泛黃的雙胞胎超音波照片 |
| clues/l3_shard2.png | 組內提供，原檔 assets/source/clues/04_fragment_empty_sofa.png | 2026-12-02 | 供本遊戲使用 | 客廳茶壺底下的全家福碎片（二）：沙發右側空著 |
| clues/l3_shard3.png | 組內提供，原檔 assets/source/clues/05_fragment_mother.png | 2026-12-02 | 供本遊戲使用 | 客廳香爐灰裡的全家福碎片（三）：媽媽 |
| clues/l3_photo_whole.png | 組內提供，原檔 assets/source/clues/07_reassembled_family.png | 2026-12-02 | 供本遊戲使用 | 三片碎片拼好、在香爐上烤過的正常全家福 |
| images/ending_burning_photo.png | 組內提供，原檔 assets/source/clues/06_ending_smile.png | 2026-12-06 | 供本遊戲使用 | 好結局：臉被塗掉的異常全家福在陽光下燒起來 |
| textures/*.jpg（terrazzo、plaster_cream、paint_teal、wood_dark、wood_red、iron_red、ceiling、leather、floral） | 以 Python（numpy + Pillow）程式產生的可拼接材質，沒有使用任何外部圖片 | 2026-12-08 | 本專案自製，供本遊戲使用 | 古早家場景材質：磨石子地板、灰泥牆、綠漆護牆、木紋、紅漆神明桌、生鏽紅鐵門、天花板水漬、皮沙發、花布窗簾 |
| videos/1.mp4、2.mp4、3.mp4 | AI 影片生成（工具與版本待補） | 2026-12-09 | 依該工具條款（待補） | 開場影片三段（各約 10 秒，第一人稱）：冬日傍晚回到被黑布封窗的家／燭光客廳與背對的爸媽剪影／深夜從床上看房門、門縫紅光被黑影擋過。提示詞見專案的 opening_video_prompts_v4.md；第三段用遊戲臥室截圖當參考圖 |
| videos/opentv.mp4 | AI 影片生成（工具與版本待補） | 2026-12-09 | 依該工具條款（待補） | 客廳第一次開電視播的畫面（約 5.5 秒）：雪花 → 從電視看出去的空客廳、黑影閃過沙發前 → CRT 斷電；用遊戲客廳截圖當參考圖 |
