export interface NewsItem {
  title: string;
  date: string; // "2026-02-12"
  tags: string[]; // ["TS", "Build"]
  source: string; // URL (empty string if none)
  summary: string;
  isHighlight: boolean;
  week: string; // "2026-02-w3"
}

export interface HighlightItem {
  title: string;
  description: string;
}

export interface DailyNewsItem {
  title: string;
  date: string; // "2026-03-14"
  tags: string[]; // ["React", "Next.js"]
  source: string; // URL (empty string if none)
  summary: string; // 10行以上の詳細サマリー
}
