import { readFileSync } from "node:fs";
import type { HighlightItem, NewsItem } from "./types.js";

interface WeekMeta {
  year: number;
  month: number;
  weekNumber: number;
  week: string; // "2026-02-w3"
  startDate: string; // "2026-02-10"
}

interface ParseResult {
  items: NewsItem[];
  highlights: HighlightItem[];
  weekLabel: string; // "2026-02-w3週"
}

/**
 * 既存の weekly markdown ファイルをパースして NewsItem 配列とハイライト情報を返す
 */
export function parseWeeklyMarkdown(filePath: string): ParseResult {
  const content = readFileSync(filePath, "utf-8");
  const lines = content.split("\n");

  const meta = parseHeader(lines);
  const highlights = parseHighlightsWithDescription(lines);
  const highlightTitles = highlights.map((h) => h.title);
  const items = parseEntries(lines, meta);

  markHighlights(items, highlightTitles);

  return {
    items,
    highlights,
    weekLabel: `${meta.week}週`,
  };
}

/**
 * ヘッダーから年・月・週番号・日付範囲を取得
 * 例: # 2026年2月 Week 3 (2/10 - 2/14)
 */
function parseHeader(lines: string[]): WeekMeta {
  const headerRegex =
    /^# (\d{4})年(\d{1,2})月\s*Week\s*(\d+)\s*\((\d{1,2})\/(\d{1,2})\s*-\s*(\d{1,2})\/(\d{1,2})\)/;

  for (const line of lines) {
    const match = line.match(headerRegex);
    if (match) {
      const year = parseInt(match[1]);
      const month = parseInt(match[2]);
      const weekNumber = parseInt(match[3]);
      const startMonth = parseInt(match[4]);
      const startDay = parseInt(match[5]);

      return {
        year,
        month,
        weekNumber,
        week: `${year}-${String(month).padStart(2, "0")}-w${weekNumber}`,
        startDate: `${year}-${String(startMonth).padStart(2, "0")}-${String(startDay).padStart(2, "0")}`,
      };
    }
  }

  throw new Error("Weekly markdown header not found");
}

/**
 * 週間まとめセクションからハイライトのタイトルと説明文を取得
 * 例: 1. **TypeScript 6.0 Beta リリース** - description
 */
function parseHighlightsWithDescription(lines: string[]): HighlightItem[] {
  const highlights: HighlightItem[] = [];
  let inSummary = false;

  for (const line of lines) {
    if (line.startsWith("## 週間まとめ")) {
      inSummary = true;
      continue;
    }
    if (inSummary && line.startsWith("---")) {
      break;
    }
    if (inSummary) {
      const match = line.match(/^\d+\.\s+\*\*(.+?)\*\*\s*-\s*(.+)/);
      if (match) {
        highlights.push({ title: match[1], description: match[2].trim() });
      }
    }
  }

  return highlights;
}

/**
 * 各日のエントリをパースして NewsItem 配列を返す
 */
function parseEntries(lines: string[], meta: WeekMeta): NewsItem[] {
  const items: NewsItem[] = [];
  let currentDate = meta.startDate;

  // 週間まとめセクションをスキップするフラグ
  let inSummary = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 週間まとめセクションの開始・終了
    if (line.startsWith("## 週間まとめ")) {
      inSummary = true;
      continue;
    }
    if (inSummary && line.startsWith("---")) {
      inSummary = false;
      continue;
    }
    if (inSummary) continue;

    // 日付ヘッダー: ### 2/14 (金)
    const dayMatch = line.match(/^###\s+(\d{1,2})\/(\d{1,2})\s*\(/);
    if (dayMatch) {
      const month = parseInt(dayMatch[1]);
      const day = parseInt(dayMatch[2]);
      currentDate = `${meta.year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      continue;
    }

    // 日付以外の ### ヘッダー → 週の開始日にリセット
    if (line.match(/^###\s+/) && !line.match(/^###\s+\d/)) {
      currentDate = meta.startDate;
      continue;
    }

    // エントリ行: - **[Tag]** Title - [Source](URL)
    const entryMatch = line.match(/^- \*\*\[([^\]]+)\]\*\*\s+(.+)$/);
    if (entryMatch) {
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
        date: currentDate,
        tags: [tag],
        source,
        summary: descLines.join("\n"),
        isHighlight: false,
        week: meta.week,
      });
    }
  }

  return items;
}

/**
 * 特殊文字を除去して正規化
 */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[「」""''（）()[\]【】\*]/g, "")
    .trim();
}

/**
 * ハイライトタイトルに一致するエントリに isHighlight をセット
 * 2段階マッチング: 部分文字列 → キーワードオーバーラップ
 */
function markHighlights(items: NewsItem[], highlightTitles: string[]): void {
  for (const hlTitle of highlightTitles) {
    const normalizedHl = normalize(hlTitle);

    // 1. 部分文字列マッチ
    let matched = false;
    for (const item of items) {
      const normalizedTitle = normalize(item.title);
      if (
        normalizedTitle.includes(normalizedHl) ||
        normalizedHl.includes(normalizedTitle)
      ) {
        item.isHighlight = true;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // 2. キーワードオーバーラップ（2文字以上のキーワード）
    const keywords = normalizedHl
      .split(/[\s・,、:：]+/)
      .filter((w) => w.length >= 2);

    let bestMatch: NewsItem | null = null;
    let bestScore = 0;

    for (const item of items) {
      const itemTitle = normalize(item.title);
      let score = 0;
      for (const kw of keywords) {
        if (itemTitle.includes(kw)) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        bestMatch = item;
      }
    }

    // キーワードの40%以上（最低1つ）がマッチすればハイライト
    const threshold = Math.max(1, Math.ceil(keywords.length * 0.4));
    if (bestMatch && bestScore >= threshold) {
      bestMatch.isHighlight = true;
    }
  }
}
