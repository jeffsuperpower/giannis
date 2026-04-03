import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_PATH = path.join(process.cwd(), 'data', 'giannis.db');

function getDb() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote TEXT NOT NULL,
      source TEXT NOT NULL,
      source_url TEXT,
      published_date TEXT,
      scraped_at TEXT NOT NULL DEFAULT (datetime('now')),
      context TEXT,
      topic_tags TEXT,
      UNIQUE(quote, source)
    );

    CREATE TABLE IF NOT EXISTS scrape_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ran_at TEXT NOT NULL DEFAULT (datetime('now')),
      sources_checked INTEGER DEFAULT 0,
      quotes_found INTEGER DEFAULT 0,
      quotes_added INTEGER DEFAULT 0,
      status TEXT DEFAULT 'ok',
      error TEXT
    );
  `);

  return db;
}

export type Quote = {
  id: number;
  quote: string;
  source: string;
  source_url: string | null;
  published_date: string | null;
  scraped_at: string;
  context: string | null;
  topic_tags: string | null;
};

export type ScrapeRun = {
  id: number;
  ran_at: string;
  sources_checked: number;
  quotes_found: number;
  quotes_added: number;
  status: string;
  error: string | null;
};

export function getAllQuotes(): Quote[] {
  const db = getDb();
  return db.prepare(`SELECT * FROM quotes ORDER BY published_date DESC, scraped_at DESC`).all() as Quote[];
}

export function getQuotesByTopic(tag: string): Quote[] {
  const db = getDb();
  return db.prepare(`SELECT * FROM quotes WHERE topic_tags LIKE ? ORDER BY published_date DESC`).all(`%${tag}%`) as Quote[];
}

export function insertQuote(q: Omit<Quote, 'id' | 'scraped_at'>): boolean {
  const db = getDb();
  try {
    db.prepare(`
      INSERT OR IGNORE INTO quotes (quote, source, source_url, published_date, context, topic_tags)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(q.quote, q.source, q.source_url, q.published_date, q.context, q.topic_tags);
    return true;
  } catch {
    return false;
  }
}

export function logScrapeRun(run: Omit<ScrapeRun, 'id' | 'ran_at'>): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO scrape_runs (sources_checked, quotes_found, quotes_added, status, error)
    VALUES (?, ?, ?, ?, ?)
  `).run(run.sources_checked, run.quotes_found, run.quotes_added, run.status, run.error);
}

export function getRecentRuns(): ScrapeRun[] {
  const db = getDb();
  return db.prepare(`SELECT * FROM scrape_runs ORDER BY ran_at DESC LIMIT 20`).all() as ScrapeRun[];
}

export function getTopics(): { tag: string; count: number }[] {
  const db = getDb();
  const quotes = db.prepare(`SELECT topic_tags FROM quotes WHERE topic_tags IS NOT NULL`).all() as { topic_tags: string }[];
  const counts: Record<string, number> = {};
  for (const { topic_tags } of quotes) {
    for (const tag of topic_tags.split(',').map(t => t.trim()).filter(Boolean)) {
      counts[tag] = (counts[tag] || 0) + 1;
    }
  }
  return Object.entries(counts)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}
