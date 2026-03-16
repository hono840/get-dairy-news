#!/bin/bash
set -euo pipefail

LOG_DIR="$HOME/dev/learning-hub/logs"
mkdir -p "$LOG_DIR"
LOG_FILE="$LOG_DIR/daily-news-$(date +%Y-%m-%d).log"
LOCK_FILE="/tmp/daily-news.lock"

# 今日すでに実行済みならスキップ（RunAtLoad で Mac 起動時に毎回走るため）
DONE_FILE="/tmp/daily-news-done-$(date +%Y-%m-%d)"
if [ -f "$DONE_FILE" ]; then
  exit 0
fi

# 重複防止
if [ -f "$LOCK_FILE" ]; then
  echo "$(date): ロックファイルが存在します。別のプロセスが実行中の可能性があります。" >> "$LOG_FILE"
  exit 0
fi
trap "rm -f $LOCK_FILE" EXIT
touch "$LOCK_FILE"

cd "$HOME/dev/learning-hub"

echo "$(date): デイリーニュース収集を開始します" >> "$LOG_FILE"

# Claude Code で daily スキルを非対話実行
claude -p "今日のデイリーニュースを収集してください。/daily スキルに従って実行してください。まず docs/resources/information-sources.md を読み込み、情報源リストを把握してからリサーチを開始してください。" \
  >> "$LOG_FILE" 2>&1

echo "$(date): デイリーニュース収集が完了しました" >> "$LOG_FILE"

# 完了マーカーを作成（今日の再実行を防止）
touch "$DONE_FILE"
