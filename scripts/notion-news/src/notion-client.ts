import { Client } from "@notionhq/client";
import type { DailyNewsItem, HighlightItem, NewsItem } from "./types.js";

let notion: Client;

export function initClient(apiKey: string): void {
  notion = new Client({ auth: apiKey });
}

/** カテゴリの表示順序 */
const CATEGORY_ORDER = [
  "JS",
  "TS",
  "React",
  "Next.js",
  "Svelte",
  "CSS",
  "WebStd",
  "Build",
  "Test",
  "Perf",
  "AI",
  "Security",
];

type NotionBlock = Parameters<
  typeof notion.blocks.children.append
>[0]["children"][number];

/**
 * Frontend News ページ内に週ページを作成し、カテゴリ別の記事一覧を追加
 * @returns 作成されたページの ID
 */
export async function createWeeklyPage(
  parentPageId: string,
  weekLabel: string,
  items: NewsItem[],
  highlights: HighlightItem[],
): Promise<string> {
  // 1. 子ページ作成
  const page = await notion.pages.create({
    parent: { type: "page_id", page_id: parentPageId },
    properties: {
      title: [{ type: "text", text: { content: weekLabel } }],
    },
  });

  console.log(`ページ作成完了: ${weekLabel} (${page.id})`);

  // 2. ブロック組み立て
  const blocks: NotionBlock[] = [];

  // 週間ハイライト
  if (highlights.length > 0) {
    blocks.push(heading2("週間ハイライト"));
    for (const hl of highlights) {
      blocks.push(numberedListItem(hl.title, hl.description));
    }
    blocks.push(divider());
  }

  // カテゴリ別にグループ化
  const grouped = groupByCategory(items);
  const sortedCategories = sortCategories(Object.keys(grouped));

  for (const category of sortedCategories) {
    const categoryItems = grouped[category];
    blocks.push(heading2(category));

    for (const item of categoryItems) {
      blocks.push(bulletedListItemWithSummary(item));
    }

    blocks.push(divider());
  }

  // 3. バッチでブロック追加（100件制限対応）
  await appendBlocksInBatches(page.id, blocks);

  console.log(`ブロック追加完了: ${blocks.length} 件`);
  return page.id;
}

/**
 * Frontend News ページ内にデイリーページを作成し、カテゴリ別の記事一覧を追加
 * サマリーは行ごとに個別の paragraph ブロックとして追加（可読性向上）
 * @returns 作成されたページの ID
 */
export async function createDailyPage(
  parentPageId: string,
  dateLabel: string,
  items: DailyNewsItem[],
): Promise<string> {
  // 1. 子ページ作成
  const page = await notion.pages.create({
    parent: { type: "page_id", page_id: parentPageId },
    properties: {
      title: [{ type: "text", text: { content: dateLabel } }],
    },
  });

  console.log(`ページ作成完了: ${dateLabel} (${page.id})`);

  // 2. ブロック組み立て
  const blocks: NotionBlock[] = [];

  // カテゴリ別にグループ化
  const grouped = groupByDailyCategory(items);
  const sortedCategories = sortCategories(Object.keys(grouped));

  for (const category of sortedCategories) {
    const categoryItems = grouped[category];
    blocks.push(heading2(category));

    for (const item of categoryItems) {
      blocks.push(bulletedListItemWithDailySummary(item));
    }

    blocks.push(divider());
  }

  // 3. バッチでブロック追加（100件制限対応）
  await appendBlocksInBatches(page.id, blocks);

  console.log(`ブロック追加完了: ${blocks.length} 件`);
  return page.id;
}

/**
 * エラー発生時に「収集失敗」ページを作成
 * @returns 作成されたページの ID
 */
export async function createErrorPage(
  parentPageId: string,
  dateLabel: string,
  errorMessage: string,
): Promise<string> {
  const page = await notion.pages.create({
    parent: { type: "page_id", page_id: parentPageId },
    properties: {
      title: [
        {
          type: "text",
          text: { content: `${dateLabel} - 収集失敗` },
        },
      ],
    },
  });

  const blocks: NotionBlock[] = [
    heading2("エラー情報"),
    {
      type: "paragraph",
      paragraph: {
        rich_text: [
          {
            type: "text",
            text: { content: errorMessage.slice(0, 2000) },
          },
        ],
      },
    },
  ];

  await appendBlocksInBatches(page.id, blocks);

  console.log(`エラーページ作成完了: ${dateLabel} (${page.id})`);
  return page.id;
}

/** bulleted_list_item（タイトル + ソースリンク）+ 子ブロックにサマリーを行ごとに分割 */
function bulletedListItemWithDailySummary(item: DailyNewsItem): NotionBlock {
  const richText: Array<{
    type: "text";
    text: { content: string; link?: { url: string } };
  }> = [{ type: "text", text: { content: item.title } }];

  if (item.source) {
    richText.push({
      type: "text",
      text: { content: " - " },
    });
    richText.push({
      type: "text",
      text: { content: "🔗Source", link: { url: item.source } },
    });
  }

  // サマリーを行ごとに個別の paragraph ブロックとして追加
  const summaryLines = item.summary
    ? item.summary.split("\n").filter((line) => line.trim())
    : [];

  const children = summaryLines.map((line) => ({
    type: "paragraph" as const,
    paragraph: {
      rich_text: [
        {
          type: "text" as const,
          text: { content: line.slice(0, 2000) },
        },
      ],
    },
  }));

  const block: NotionBlock = {
    type: "bulleted_list_item",
    bulleted_list_item: {
      rich_text: richText,
      children: children.length > 0 ? children : undefined,
    },
  };

  return block;
}

/** DailyNewsItem をカテゴリ（最初のタグ）でグループ化 */
function groupByDailyCategory(
  items: DailyNewsItem[],
): Record<string, DailyNewsItem[]> {
  const grouped: Record<string, DailyNewsItem[]> = {};

  for (const item of items) {
    const category = item.tags[0] || "Other";
    if (!grouped[category]) {
      grouped[category] = [];
    }
    grouped[category].push(item);
  }

  return grouped;
}

/** heading_2 ブロック */
function heading2(text: string): NotionBlock {
  return {
    type: "heading_2",
    heading_2: {
      rich_text: [{ type: "text", text: { content: text } }],
    },
  };
}

/** numbered_list_item ブロック（太字タイトル + 要約） */
function numberedListItem(title: string, description: string): NotionBlock {
  return {
    type: "numbered_list_item",
    numbered_list_item: {
      rich_text: [
        {
          type: "text",
          text: { content: title },
          annotations: { bold: true },
        },
        {
          type: "text",
          text: { content: ` - ${description}` },
        },
      ],
    },
  };
}

/** bulleted_list_item（タイトル + ソースリンク）+ 子ブロックに要約 */
function bulletedListItemWithSummary(item: NewsItem): NotionBlock {
  const richText: Array<{
    type: "text";
    text: { content: string; link?: { url: string } };
  }> = [{ type: "text", text: { content: item.title } }];

  if (item.source) {
    richText.push({
      type: "text",
      text: { content: " - " },
    });
    richText.push({
      type: "text",
      text: { content: "🔗Source", link: { url: item.source } },
    });
  }

  const block: NotionBlock = {
    type: "bulleted_list_item",
    bulleted_list_item: {
      rich_text: richText,
      children: item.summary
        ? [
            {
              type: "paragraph" as const,
              paragraph: {
                rich_text: [
                  {
                    type: "text" as const,
                    text: { content: item.summary.slice(0, 2000) },
                  },
                ],
              },
            },
          ]
        : undefined,
    },
  };

  return block;
}

/** divider ブロック */
function divider(): NotionBlock {
  return {
    type: "divider",
    divider: {},
  };
}

/** NewsItem をカテゴリ（最初のタグ）でグループ化 */
function groupByCategory(items: NewsItem[]): Record<string, NewsItem[]> {
  const grouped: Record<string, NewsItem[]> = {};

  for (const item of items) {
    const category = item.tags[0] || "Other";
    if (!grouped[category]) {
      grouped[category] = [];
    }
    grouped[category].push(item);
  }

  return grouped;
}

/** カテゴリを定義済み順序でソート（未定義は末尾） */
function sortCategories(categories: string[]): string[] {
  return categories.sort((a, b) => {
    const indexA = CATEGORY_ORDER.indexOf(a);
    const indexB = CATEGORY_ORDER.indexOf(b);
    const orderA = indexA === -1 ? CATEGORY_ORDER.length : indexA;
    const orderB = indexB === -1 ? CATEGORY_ORDER.length : indexB;
    return orderA - orderB;
  });
}

/** 100件ずつバッチでブロックを追加 */
async function appendBlocksInBatches(
  pageId: string,
  blocks: NotionBlock[],
): Promise<void> {
  const BATCH_SIZE = 100;

  for (let i = 0; i < blocks.length; i += BATCH_SIZE) {
    const batch = blocks.slice(i, i + BATCH_SIZE);
    await notion.blocks.children.append({
      block_id: pageId,
      children: batch,
    });

    // Rate limit 対策（最後のバッチ以外）
    if (i + BATCH_SIZE < blocks.length) {
      console.log(
        `  バッチ ${Math.floor(i / BATCH_SIZE) + 1} 完了 (${i + batch.length}/${blocks.length})`,
      );
      await new Promise((r) => setTimeout(r, 400));
    }
  }
}
