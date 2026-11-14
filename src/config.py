"""專案共用設定：取樣率、預設路徑。不放任何與故事有關的東西。"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# --- EMG（自製電路 -> Arduino UNO -> HC-05 -> 電腦）---
EMG_FS = 250.0          # Hz，與 lab2 韌體相同（每 4000 us 取樣一次）
EMG_BAUD = 9600         # HC-05 預設鮑率
EMG_ADC_MAX = 1023      # UNO 10-bit ADC

# --- EEG（BrainLink，單通道 Fp1）---
EEG_FS = 512.0          # Hz，BrainLink 原始腦波取樣率
EEG_BAUD = 57600        # ThinkGear 模組鮑率

# --- 路徑 ---
DATA_DIR = ROOT / "data"
MODEL_DIR = ROOT / "models"
PROFILE_DIR = ROOT / "data" / "profiles"          # 個人校正檔（不進版控）
DEFAULT_EEG_MODEL = MODEL_DIR / "eeg_lda.json"
COURSE_DATASET = ROOT / "bci_dataset_115-1_anon" / "bci_dataset_115-1_anon"
