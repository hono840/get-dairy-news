# デイリーニュース自動収集システム

毎朝自動でフロントエンド関連ニュースを収集し、Notion に投入する仕組みの全体ドキュメントです。

## 全体フロー

```
┌─────────────────┐
│  macOS launchd   │  毎朝 7:00 or Mac 起動時
│  (plist 設定)    │
└───────┬─────────┘
        │ 起動
        ▼
┌─────────────────┐
│  cron スクリプト  │  scripts/daily-news-cron.sh
│  - 重複実行防止   │  （ロックファイル + 完了マーカー）
│  - ログ出力      │
└───────┬─────────┘
        │ claude -p で非対話実行
        ▼
┌─────────────────┐
│  Claude Code     │  /daily スキル（skills/daily/SKILL.md）
│  - 9カテゴリ並列  │  情報源: docs/information-sources.md
│  - WebFetch で   │
│    元記事を深掘り │
└───────┬─────────┘
        │ /tmp/daily-news-YYYY-MM-DD.md を出力
        ▼
┌─────────────────┐
│  Notion 投入     │  scripts/notion-news/
│  - markdown →    │  pnpm run push-daily
│    Notion API    │
│  - 投入後に      │
│    一時ファイル削除│
└───────┬─────────┘
        ▼
┌─────────────────┐
│  Notion ページ   │  Frontend News > 2026-03-16 (月)
│  カテゴリ別に整理 │  各記事10行以上のサマリー付き
└─────────────────┘
```

## ファイル構成と各ファイルの役割

```
daily-news-docs/
├── README.md                              ← このファイル（全体ガイド）
├── docs/
│   ├── daily-news-setup.md                ← セットアップ手順・トラブルシューティング
│   └── information-sources.md             ← ニュース収集対象の情報源リスト
├── skills/
│   └── daily/
│       └── SKILL.md                       ← Claude Code のスキル定義（収集ルール）
└── scripts/
    ├── daily-news-cron.sh                 ← launchd から呼ばれる自動実行スクリプト
    └── notion-news/
        ├── package.json                   ← Node.js プロジェクト定義
        ├── tsconfig.json                  ← TypeScript 設定
        └── src/
            ├── index.ts                   ← CLI エントリポイント（push / push-daily）
            ├── notion-client.ts           ← Notion API クライアント（ページ・ブロック作成）
            ├── parse-daily-markdown.ts    ← デイリー markdown パーサー
            ├── parse-markdown.ts          ← ウィークリー markdown パーサー
            └── types.ts                   ← 型定義（NewsItem, DailyNewsItem 等）
```

### 各ファイルの詳細

| ファイル | 役割 |
|----------|------|
| `docs/daily-news-setup.md` | launchd の plist 設定、Notion API の準備、トラブルシューティングなど、環境構築の全手順 |
| `docs/information-sources.md` | Claude が検索する情報源（公式サイト、ブログ、SNS、GitHub）の一覧。9カテゴリ分 |
| `skills/daily/SKILL.md` | Claude Code の `/daily` スキル定義。並列リサーチの手順、記事の深掘りルール、出力フォーマットを規定 |
| `scripts/daily-news-cron.sh` | launchd から呼ばれるシェルスクリプト。重複実行防止（ロック + 完了マーカー）付き |
| `scripts/notion-news/src/index.ts` | CLI のメイン。`push-daily` コマンドで markdown → Notion 投入を実行 |
| `scripts/notion-news/src/notion-client.ts` | Notion API の操作（ページ作成、ブロック追加、バッチ処理、エラーページ作成） |
| `scripts/notion-news/src/parse-daily-markdown.ts` | デイリー形式の markdown をパースして構造化データに変換 |
| `scripts/notion-news/src/parse-markdown.ts` | ウィークリー形式の markdown をパース（週間ハイライト対応） |
| `scripts/notion-news/src/types.ts` | `NewsItem`, `DailyNewsItem`, `HighlightItem` の型定義 |

## 読む順番（推奨）

1. **この README.md** — 全体像を把握
2. **docs/daily-news-setup.md** — セットアップ手順の全体を理解
3. **skills/daily/SKILL.md** — Claude がどんなルールでニュースを収集するか
4. **docs/information-sources.md** — どんな情報源から収集しているか
5. **scripts/daily-news-cron.sh** — 自動実行の仕組み
6. **scripts/notion-news/src/** — Notion 投入のコード（types.ts → parse-daily-markdown.ts → notion-client.ts → index.ts の順）

## セットアップの前提条件

- **macOS**（launchd を使用）
- **[Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code)** がインストール済み
- **Node.js + pnpm** がインストール済み
- **Notion API キー**と投入先ページ ID を取得済み

## 自分の環境で再現する手順

1. このフォルダ一式を任意の場所に配置
2. **`.env` ファイルを自分で作成する**（機密情報のためこのフォルダには含まれていません）:
   ```bash
   # scripts/notion-news/.env を作成
   cat <<'EOF' > scripts/notion-news/.env
   NOTION_API_KEY=ntn_xxxxxxxxxxxxxxxxxxxxx
   NOTION_PAGE_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   EOF
   ```
3. 依存パッケージをインストール:
   ```bash
   cd scripts/notion-news
   pnpm install
   ```
4. cron スクリプトに実行権限を付与:
   ```bash
   chmod +x scripts/daily-news-cron.sh
   ```
5. `docs/daily-news-setup.md` の「5. launchd の設定」に従って plist を配置・読み込み
6. スクリプト内のパス（`$HOME/dev/learning-hub/`）を自分の環境に合わせて変更

詳細な手順は `docs/daily-news-setup.md` を参照してください。

## 含まれていないもの

| 対象 | 理由 |
|------|------|
| `.env`（API キー） | 機密情報のため。上記の手順で自分で作成 |
| `node_modules/` | `pnpm install` で再現可能 |
| `logs/` | 実行時に自動生成される |
| `plist` ファイル本体 | 絶対パスが環境依存。`daily-news-setup.md` にテンプレートあり |
