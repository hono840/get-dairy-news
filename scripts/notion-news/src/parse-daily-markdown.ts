import { readFileSync } from "node:fs";
import type { DailyNewsItem } from "./types.js";

interface DailyParseResult {
  items: DailyNewsItem[];
  dateLabel: string; // "2026-03-14 (金)"
}

/**
 * デイリーニュース markdown ファイルをパースして DailyNewsItem 配列を返す
 */
export function parseDailyMarkdown(filePath: string): DailyParseResult {
  const content = readFileSync(filePath, "utf-8");
  const lines = content.split("\n");

  const dateLabel = parseDailyHeader(lines);
  const items = parseDailyEntries(lines, dateLabel);

  return { items, dateLabel };
}

/**
 * ヘッダーから日付ラベルを取得
 * 例: # 2026年3月14日 (金) フロントエンドニュース
 */
function parseDailyHeader(lines: string[]): string {
  const headerRegex =
    /^# (\d{4})年(\d{1,2})月(\d{1,2})日\s*\((.+?)\)/;

  for (const line of lines) {
    const match = line.match(headerRegex);
    if (match) {
      const year = match[1];
      const month = match[2].padStart(2, "0");
      const day = match[3].padStart(2, "0");
      const dayOfWeek = match[4];
      return `${year}-${month}-${day} (${dayOfWeek})`;
    }
  }

  throw new Error("Daily markdown header not found");
}

/**
 * エントリをパースして DailyNewsItem 配列を返す
 */
function parseDailyEntries(
  lines: string[],
  dateLabel: string,
): DailyNewsItem[] {
  const items: DailyNewsItem[] = [];
  // dateLabel: "2026-03-14 (金)" → date: "2026-03-14"
  const date = dateLabel.split(" ")[0];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // エントリ行: - **[Tag]** タイトル - [ソース名](URL)
    const entryMatch = line.match(/^- \*\*\[([^\]]+)\]\*\*\s+(.+)$/);
    if (!entryMatch) continue;

    const tag = entryMatch[1];
    let titlePart = entryMatch[2];

    // URL を抽出（最初の [Source](URL) パターン）
    let source = "";
    const urlMatch = titlePart.match(
      /^(.+?)\s+-\s+\[([^\]]*)\]\(([^)]+)\)/,
    );
    if (urlMatch) {
      titlePart = urlMatch[1];
      source = urlMatch[3];
    }

    // 説明行を収集（2スペース以上のインデント + ハイフン）
    const descLines: string[] = [];
    while (i + 1 < lines.length && /^\s{2,}-\s/.test(lines[i + 1])) {
      i++;
      descLines.push(lines[i].replace(/^\s{2,}-\s+/, ""));
    }

    items.push({
      title: titlePart.trim(),
      date,
      tags: [tag],
      source,
      summary: descLines.join("\n"),
    });
  }

  return items;
}
