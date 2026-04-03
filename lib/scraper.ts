import * as cheerio from 'cheerio';
import { insertQuote, logScrapeRun } from './db';

const NINETY_DAYS_AGO = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

// Topics to tag quotes with (keyword → tag)
const TOPIC_KEYWORDS: Record<string, string> = {
  championship: 'championship',
  title: 'championship',
  'nba finals': 'championship',
  playoff: 'playoffs',
  winning: 'winning',
  team: 'team',
  trade: 'trade',
  contract: 'contract',
  health: 'health',
  injury: 'injury',
  knee: 'injury',
  greece: 'family/origins',
  family: 'family/origins',
  brother: 'family/origins',
  legacy: 'legacy',
  motivation: 'motivation',
  hunger: 'motivation',
  compete: 'competition',
  improvement: 'improvement',
  work: 'work ethic',
  hard: 'work ethic',
  coaches: 'coaching',
  'doc rivers': 'coaching',
  milwaukee: 'bucks',
  bucks: 'bucks',
};

function tagQuote(text: string): string {
  const lower = text.toLowerCase();
  const tags = new Set<string>();
  for (const [keyword, tag] of Object.entries(TOPIC_KEYWORDS)) {
    if (lower.includes(keyword)) tags.add(tag);
  }
  return [...tags].join(', ');
}

function isRecent(dateStr: string | null): boolean {
  if (!dateStr) return true; // include if unknown
  const d = new Date(dateStr);
  return !isNaN(d.getTime()) && d >= NINETY_DAYS_AGO;
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    return res.text();
  } catch {
    return null;
  }
}

// --- Source scrapers ---

async function scrapeESPN(): Promise<ScrapedQuote[]> {
  const results: ScrapedQuote[] = [];
  const searchUrl = 'https://www.espn.com/search/_/q/giannis+antetokounmpo';
  const html = await fetchHtml(searchUrl);
  if (!html) return results;

  const $ = cheerio.load(html);
  const articleLinks: string[] = [];
  $('a[href*="/story/"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && !articleLinks.includes(href)) articleLinks.push(href);
  });

  for (const link of articleLinks.slice(0, 5)) {
    const url = link.startsWith('http') ? link : `https://www.espn.com${link}`;
    const articleHtml = await fetchHtml(url);
    if (!articleHtml) continue;
    const $a = cheerio.load(articleHtml);
    const dateStr = $a('time').first().attr('datetime') || null;
    if (!isRecent(dateStr)) continue;

    $a('blockquote, .inline-quote, [class*="quote"]').each((_, el) => {
      const text = $a(el).text().trim();
      if (text.length > 30 && text.toLowerCase().includes('giannis') === false) {
        // Only include if in context of Giannis article
        results.push({ quote: text, source: 'ESPN', source_url: url, published_date: dateStr, context: null });
      }
    });

    // Also pull direct speech patterns from paragraphs
    $a('p').each((_, el) => {
      const text = $a(el).text().trim();
      if (text.startsWith('"') && text.includes('"') && text.length > 40 && text.length < 800) {
        results.push({ quote: text.replace(/^"|"$/g, '').trim(), source: 'ESPN', source_url: url, published_date: dateStr, context: null });
      }
    });
  }
  return results;
}

async function scrapeNBADotCom(): Promise<ScrapedQuote[]> {
  const results: ScrapedQuote[] = [];
  const urls = [
    'https://www.nba.com/player/203507/giannis-antetokounmpo/news',
    'https://www.nba.com/bucks/news',
  ];

  for (const url of urls) {
    const html = await fetchHtml(url);
    if (!html) continue;
    const $ = cheerio.load(html);
    const articleLinks: string[] = [];
    $('a[href*="/news/"]').each((_, el) => {
      const href = $(el).attr('href');
      if (href && !articleLinks.includes(href)) articleLinks.push(href);
    });

    for (const link of articleLinks.slice(0, 5)) {
      const articleUrl = link.startsWith('http') ? link : `https://www.nba.com${link}`;
      const articleHtml = await fetchHtml(articleUrl);
      if (!articleHtml) continue;
      const $a = cheerio.load(articleHtml);
      const dateStr = $a('time').first().attr('datetime') || null;
      if (!isRecent(dateStr)) continue;

      $a('p').each((_, el) => {
        const text = $a(el).text().trim();
        if (text.startsWith('"') && text.length > 40 && text.length < 800) {
          results.push({ quote: text.replace(/^"|"$/g, '').trim(), source: 'NBA.com', source_url: articleUrl, published_date: dateStr, context: null });
        }
      });
    }
  }
  return results;
}

async function scrapeTheAthletic(): Promise<ScrapedQuote[]> {
  const results: ScrapedQuote[] = [];
  const url = 'https://theathletic.com/nba/milwaukee-bucks/';
  const html = await fetchHtml(url);
  if (!html) return results;
  const $ = cheerio.load(html);
  const articleLinks: string[] = [];
  $('a[href*="/article/"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && !articleLinks.includes(href)) articleLinks.push(href);
  });

  for (const link of articleLinks.slice(0, 5)) {
    const articleUrl = link.startsWith('http') ? link : `https://theathletic.com${link}`;
    const articleHtml = await fetchHtml(articleUrl);
    if (!articleHtml) continue;
    const $a = cheerio.load(articleHtml);
    const dateStr = $a('time').first().attr('datetime') || null;
    if (!isRecent(dateStr)) continue;

    $a('p').each((_, el) => {
      const text = $a(el).text().trim();
      if (text.startsWith('"') && text.includes('"') && text.length > 40 && text.length < 800) {
        results.push({ quote: text.replace(/^"|"$/g, '').trim(), source: 'The Athletic', source_url: articleUrl, published_date: dateStr, context: null });
      }
    });
  }
  return results;
}

async function scrapeYahooSports(): Promise<ScrapedQuote[]> {
  const results: ScrapedQuote[] = [];
  const url = 'https://sports.yahoo.com/nba/players/giannis-antetokounmpo/news/';
  const html = await fetchHtml(url);
  if (!html) return results;
  const $ = cheerio.load(html);
  const articleLinks: string[] = [];
  $('a[href*="sports.yahoo.com"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && href.includes('/news/') && !articleLinks.includes(href)) articleLinks.push(href);
  });

  for (const link of articleLinks.slice(0, 6)) {
    const articleHtml = await fetchHtml(link);
    if (!articleHtml) continue;
    const $a = cheerio.load(articleHtml);
    const dateStr = $a('time').first().attr('datetime') || $a('[data-timestamp]').first().attr('data-timestamp') || null;
    if (!isRecent(dateStr)) continue;

    $a('p').each((_, el) => {
      const text = $a(el).text().trim();
      if (text.startsWith('"') && text.includes('"') && text.length > 40 && text.length < 800) {
        results.push({ quote: text.replace(/^"|"$/g, '').trim(), source: 'Yahoo Sports', source_url: link, published_date: dateStr, context: null });
      }
    });
  }
  return results;
}

async function scrapeSIAndBleacherReport(): Promise<ScrapedQuote[]> {
  const results: ScrapedQuote[] = [];
  const sources = [
    { name: 'Sports Illustrated', url: 'https://www.si.com/nba/bucks' },
    { name: 'Bleacher Report', url: 'https://bleacherreport.com/milwaukee-bucks' },
  ];

  for (const { name, url } of sources) {
    const html = await fetchHtml(url);
    if (!html) continue;
    const $ = cheerio.load(html);
    const articleLinks: string[] = [];
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href') || '';
      if ((href.includes('/nba/') || href.includes('/milwaukee') || href.includes('/giannis')) && !articleLinks.includes(href)) {
        articleLinks.push(href);
      }
    });

    for (const link of articleLinks.slice(0, 5)) {
      const articleUrl = link.startsWith('http') ? link : `${new URL(url).origin}${link}`;
      const articleHtml = await fetchHtml(articleUrl);
      if (!articleHtml) continue;
      const $a = cheerio.load(articleHtml);
      const dateStr = $a('time').first().attr('datetime') || null;
      if (!isRecent(dateStr)) continue;

      $a('p').each((_, el) => {
        const text = $a(el).text().trim();
        if (text.startsWith('"') && text.includes('"') && text.length > 40 && text.length < 800) {
          results.push({ quote: text.replace(/^"|"$/g, '').trim(), source: name, source_url: articleUrl, published_date: dateStr, context: null });
        }
      });
    }
  }
  return results;
}

// DataforSEO SERP scraper — searches Google for recent Giannis quotes
async function scrapeViaDataForSEO(): Promise<ScrapedQuote[]> {
  const results: ScrapedQuote[] = [];

  const DATAFORSEO_LOGIN = process.env.DATAFORSEO_LOGIN;
  const DATAFORSEO_PASSWORD = process.env.DATAFORSEO_PASSWORD;
  if (!DATAFORSEO_LOGIN || !DATAFORSEO_PASSWORD) return results;

  const queries = [
    'Giannis Antetokounmpo quotes 2026',
    'Giannis press conference statement January February March 2026',
    '"Giannis" said interview 2026',
  ];

  const auth = Buffer.from(`${DATAFORSEO_LOGIN}:${DATAFORSEO_PASSWORD}`).toString('base64');

  for (const keyword of queries) {
    try {
      const res = await fetch('https://api.dataforseo.com/v3/serp/google/organic/live/advanced', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
        body: JSON.stringify([{ keyword, location_code: 2840, language_code: 'en', depth: 10 }]),
      });
      const data = await res.json();
      const items = data?.tasks?.[0]?.result?.[0]?.items || [];
      for (const item of items) {
        if (item.type === 'organic' && item.url) {
          const html = await fetchHtml(item.url);
          if (!html) continue;
          const $ = cheerio.load(html);
          const dateStr = $('time').first().attr('datetime') || null;
          if (!isRecent(dateStr)) continue;
          $('p').each((_, el) => {
            const text = $(el).text().trim();
            if (text.startsWith('"') && text.includes('"') && text.length > 40 && text.length < 800) {
              results.push({ quote: text.replace(/^"|"$/g, '').trim(), source: item.domain || 'Web', source_url: item.url, published_date: dateStr, context: item.title });
            }
          });
        }
      }
    } catch {
      // continue on error
    }
  }
  return results;
}

export type ScrapedQuote = {
  quote: string;
  source: string;
  source_url: string | null;
  published_date: string | null;
  context: string | null;
};

export async function runScraper(): Promise<{ added: number; found: number; sources: number }> {
  const allResults: ScrapedQuote[] = [];

  const scrapers = [
    scrapeESPN,
    scrapeNBADotCom,
    scrapeTheAthletic,
    scrapeYahooSports,
    scrapeSIAndBleacherReport,
    scrapeViaDataForSEO,
  ];

  let sources = 0;
  for (const scraper of scrapers) {
    try {
      const results = await scraper();
      allResults.push(...results);
      sources++;
    } catch {
      // continue
    }
  }

  let added = 0;
  for (const q of allResults) {
    if (q.quote.length < 20) continue;
    const tags = tagQuote(q.quote);
    const inserted = insertQuote({ ...q, topic_tags: tags || null });
    if (inserted) added++;
  }

  logScrapeRun({ sources_checked: sources, quotes_found: allResults.length, quotes_added: added, status: 'ok', error: null });

  return { added, found: allResults.length, sources };
}
