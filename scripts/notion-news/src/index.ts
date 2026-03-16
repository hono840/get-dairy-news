import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { unlinkSync } from "node:fs";
import { parseWeeklyMarkdown } from "./parse-markdown.js";
import { parseDailyMarkdown } from "./parse-daily-markdown.js";
import {
  createWeeklyPage,
  createDailyPage,
  createErrorPage,
  initClient,
} from "./notion-client.js";

// .env を読み込み（scripts/notion-news/.env）
const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

const command = process.argv[2];

async function main(): Promise<void> {
  const apiKey = process.env.NOTION_API_KEY;
  if (!apiKey) {
    console.error("NOTION_API_KEY が .env に設定されていません");
    process.exit(1);
  }

  initClient(apiKey);

  switch (command) {
    case "push":
      await runPush();
      break;
    case "push-daily":
      await runPushDaily();
      break;
    default:
      console.log("使い方:");
      console.log(
        "  pnpm run push -- <file>           # weekly md を Notion ページに投入",
      );
      console.log(
        "  pnpm run push-daily -- <file>     # daily md を Notion ページに投入",
      );
      console.log(
        "    --delete-after                    # 投入成功後にファイルを削除",
      );
      process.exit(1);
  }
}

async function runPush(): Promise<void> {
  const pageId = process.env.NOTION_PAGE_ID;
  if (!pageId) {
    console.error("NOTION_PAGE_ID が .env に設定されていません");
    process.exit(1);
  }

  // pnpm run push -- file.md → argv: [node, index.ts, push, --, file.md]
  const args = process.argv.slice(3).filter((a) => a !== "--");
  const filePath = args[0];
  if (!filePath) {
    console.error("ファイルパスを指定してください");
    console.error(
      "例: pnpm run push -- ../../docs/resources/weekly/2026-02-w3.md",
    );
    process.exit(1);
  }

  const resolvedPath = resolve(filePath);
  console.log(`パース中: ${resolvedPath}`);

  const { items, highlights, weekLabel } = parseWeeklyMarkdown(resolvedPath);
  console.log(`${items.length} 件のニュースをパースしました`);

  if (highlights.length > 0) {
    console.log(`  ハイライト: ${highlights.length} 件`);
    for (const hl of highlights) {
      console.log(`    - ${hl.title}`);
    }
  }

  console.log("");
  console.log(`Notion ページ「${weekLabel}」を作成中...`);
  const newPageId = await createWeeklyPage(pageId, weekLabel, items, highlights);
  console.log(`完了! ページ ID: ${newPageId}`);
}

async function runPushDaily(): Promise<void> {
  const pageId = process.env.NOTION_PAGE_ID;
  if (!pageId) {
    console.error("NOTION_PAGE_ID が .env に設定されていません");
    process.exit(1);
  }

  const args = process.argv.slice(3).filter((a) => a !== "--");
  const deleteAfter = args.includes("--delete-after");
  const filePath = args.find((a) => !a.startsWith("--"));

  if (!filePath) {
    console.error("ファイルパスを指定してください");
    console.error(
      "例: pnpm run push-daily -- /tmp/daily-news-2026-03-14.md",
    );
    process.exit(1);
  }

  const resolvedPath = resolve(filePath);
  console.log(`パース中: ${resolvedPath}`);

  try {
    const { items, dateLabel } = parseDailyMarkdown(resolvedPath);
    console.log(`${items.length} 件のニュースをパースしました`);

    console.log("");
    console.log(`Notion ページ「${dateLabel}」を作成中...`);
    const newPageId = await createDailyPage(pageId, dateLabel, items);
    console.log(`完了! ページ ID: ${newPageId}`);

    if (deleteAfter) {
      unlinkSync(resolvedPath);
      console.log(`ファイル削除: ${resolvedPath}`);
    }
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : String(err);
    console.error("エラー:", errorMessage);

    // Notion にエラーページを作成（可能な場合）
    try {
      const today = new Date().toISOString().split("T")[0];
      await createErrorPage(pageId, today, errorMessage);
      console.log("Notion にエラーページを作成しました");
    } catch (notionErr) {
      console.error(
        "Notion エラーページの作成にも失敗:",
        notionErr,
      );
    }

    process.exit(1);
  }
}

main().catch((err) => {
  console.error("エラー:", err);
  process.exit(1);
});
