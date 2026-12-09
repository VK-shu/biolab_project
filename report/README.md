# 期末書面報告

- `115_1_g5_final_report/`：報告的 LaTeX 原始檔（英文），從課程模板複製後改寫。`115_1_g5_final_report.pdf` 是目前編好的版本，紅字 `\todo{}` 是還要補的地方。
- `figures/`：遊戲截圖（模擬模式擷取）與圖 26–28 的原始輸出。
- `scripts/`：畫圖 26–28 的程式，在專案根目錄執行，例如 `python report/scripts/make_data_flow_figure.py`（需要 matplotlib）。輸出在 `figures/`，再複製 PDF 到 `115_1_g5_final_report/figures/`。
- `報告構思.md`：章節規劃、每個數字的出處、待補事項。
- `draft_zh/`：較早的中文初稿原始檔（只是備份）。

## 編譯

1. 從課程模板 `115_1_BME_Final_Report_Template/fonts/` 把整個 `fonts/` 資料夾複製到 `115_1_g5_final_report/fonts/`（字型不進版控）。
2. 用 XeLaTeX 編譯（MiKTeX 或 TeX Live 都可以），在 `115_1_g5_final_report/` 裡：

```
xelatex -jobname=115_1_g5_final_report main.tex
bibtex 115_1_g5_final_report
xelatex -jobname=115_1_g5_final_report main.tex
xelatex -jobname=115_1_g5_final_report main.tex
```
