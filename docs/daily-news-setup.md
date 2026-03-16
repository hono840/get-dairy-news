# デイリーニュース自動収集 セットアップガイド

毎朝自動でフロントエンド関連ニュースを収集し、Notion に投入する仕組みの設定方法。

## 概要

```
Mac 起動 or 毎朝 7:00
  → launchd が cron スクリプトを起動
    → Claude Code が非対話モードで起動
      → /daily スキルに従って並列リサーチ（9カテゴリ）
        → /tmp/ に一時 markdown を作成
          → Notion API でページ作成
            → 一時ファイル自動削除
```

朝 Mac を開いたら、Notion にその日のフロントエンドニュースが入っている状態になります。

## 前提条件

- macOS（launchd を使用）
- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) がインストール済み
- Node.js + pnpm がインストール済み
- Notion API キーと投入先ページ ID を取得済み

## ファイル構成

```
learning-hub/
├── .claude/skills/daily/SKILL.md          # Claude Code 用スキル定義
├── scripts/
│   ├── daily-news-cron.sh                 # 自動実行スクリプト
│   └── notion-news/
│       ├── .env                           # API キー（git 管理外）
│       ├── package.json
│       └── src/
│           ├── index.ts                   # CLI エントリポイント
│           ├── parse-daily-markdown.ts    # デイリー markdown パーサー
│           ├── parse-markdown.ts          # ウィークリー markdown パーサー
│           ├── notion-client.ts           # Notion API クライアント
│           └── types.ts                   # 型定義
├── logs/                                  # 実行ログ（git 管理外）
└── ~/Library/LaunchAgents/
    └── com.learninghub.daily-news.plist   # launchd 設定
```

## セットアップ手順

### 1. Notion API の準備

1. [Notion Integrations](https://www.notion.so/my-integrations) でインテグレーションを作成
2. 投入先の Notion ページでインテグレーションを接続（ページ右上 `...` → `接続` → 作成したインテグレーションを選択）
3. ページ ID を取得（ページ URL の末尾 32文字）

### 2. 環境変数の設定

```bash
# scripts/notion-news/.env を作成
cat <<'EOF' > scripts/notion-news/.env
NOTION_API_KEY=ntn_xxxxxxxxxxxxxxxxxxxxx
NOTION_PAGE_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
EOF
```

### 3. 依存パッケージのインストール

```bash
cd scripts/notion-news
pnpm install
```

### 4. cron スクリプトの実行権限付与

```bash
chmod +x scripts/daily-news-cron.sh
```

### 5. launchd の設定

以下の内容で `~/Library/LaunchAgents/com.learninghub.daily-news.plist` を作成する:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.learninghub.daily-news</string>

    <key>ProgramArguments</key>
    <array>
        <string>/bin/bash</string>
        <string>$HOME/dev/learning-hub/scripts/daily-news-cron.sh</string>
    </array>

    <key>StartCalendarInterval</key>
    <dict>
        <key>Hour</key>
        <integer>7</integer>
        <key>Minute</key>
        <integer>0</integer>
    </dict>

    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.local/bin:/opt/homebrew/bin</string>
        <key>HOME</key>
        <string>$HOME</string>
    </dict>

    <key>StandardOutPath</key>
    <string>$HOME/dev/learning-hub/logs/launchd-daily-news.stdout.log</string>

    <key>StandardErrorPath</key>
    <string>$HOME/dev/learning-hub/logs/launchd-daily-news.stderr.log</string>

    <key>RunAtLoad</key>
    <true/>
</dict>
</plist>
```

> **注意**: plist 内の `$HOME` は実際には展開されません。すべて絶対パス（例: `/Users/yourname/...`）に置き換えてください。また、`which claude` で得られるパスが `PATH` に含まれている必要があります。

plist を配置したら読み込む:

```bash
launchctl load ~/Library/LaunchAgents/com.learninghub.daily-news.plist
```

これで設定完了です。

## 実行タイミング

| トリガー | 条件 |
|----------|------|
| Mac 起動（ログイン）時 | `RunAtLoad: true` により自動実行 |
| 毎朝 7:00 | `StartCalendarInterval` により実行（Mac が起動中の場合） |

### 重複実行の防止

- **同日の再実行防止**: 完了マーカーファイル (`/tmp/daily-news-done-YYYY-MM-DD`) で管理。同じ日に2回以上実行されない
- **同時実行防止**: ロックファイル (`/tmp/daily-news.lock`) で管理。前回のプロセスが実行中なら新しい実行をスキップ
- マーカーファイルは `/tmp/` に置かれるため、Mac の再起動でクリアされる

## Notion の出力形式

親ページの下に日ごとの子ページが作成される:

```
Frontend News（親ページ）
├── 2026-03-14 (金)
├── 2026-03-15 (土)
└── ...
```

各ページ内はカテゴリ別に整理される:

```
React
  • タイトル - 🔗Source
      背景: ...
      課題: ...
      解決: ...
      💡 ...
      📊 ...
      🔗 ...
───
AI
  • タイトル - 🔗Source
      ...
```

各記事のサマリーは最低10行以上で、以下の構造:

- **背景**: ニュースの文脈・エコシステムでの位置づけ（2-3行）
- **課題**: どんな問題があったか（2-3行）
- **解決**: 技術的アプローチとトレードオフ（2-3行）
- **💡**: ユーザーへの影響・必要なアクション（1-2行）
- **📊**: 数値データ（1行）
- **🔗**: 関連ニュースとのつながり（1行）

## 手動実行

### スキルを直接実行

Claude Code で `/daily` と入力すると手動でニュース収集を実行できる。

### Notion 投入だけ実行

```bash
cd scripts/notion-news

# Notion に投入（ファイルは残す）
pnpm run push-daily -- /tmp/daily-news-2026-03-14.md

# Notion に投入後、ファイルを削除
pnpm run push-daily -- /tmp/daily-news-2026-03-14.md --delete-after
```

### launchd の手動トリガー

```bash
launchctl start com.learninghub.daily-news
```

## ログの確認

```bash
# 実行ログ
cat logs/daily-news-$(date +%Y-%m-%d).log

# launchd の stdout/stderr
cat logs/launchd-daily-news.stdout.log
cat logs/launchd-daily-news.stderr.log
```

## トラブルシューティング

### launchd が動かない

```bash
# 状態確認
launchctl list | grep daily-news

# 再読み込み
launchctl unload ~/Library/LaunchAgents/com.learninghub.daily-news.plist
launchctl load ~/Library/LaunchAgents/com.learninghub.daily-news.plist
```

### claude コマンドが見つからない

plist の `PATH` に claude CLI のパスが含まれているか確認:

```bash
which claude
# → そのパスが plist の PATH に含まれている必要がある
```

### 同日に再実行したい

完了マーカーを削除してから再実行:

```bash
rm /tmp/daily-news-done-$(date +%Y-%m-%d)
launchctl start com.learninghub.daily-news
```

### Notion への投入が失敗した

- Notion に「収集失敗」ページが作成される（Notion にも繋がらない場合はログのみ）
- `.env` の `NOTION_API_KEY` と `NOTION_PAGE_ID` を確認
- 投入先ページにインテグレーションが接続されているか確認

## launchd の無効化

```bash
launchctl unload ~/Library/LaunchAgents/com.learninghub.daily-news.plist
```
