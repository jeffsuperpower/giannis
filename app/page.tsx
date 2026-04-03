'use client';

import { useEffect, useState } from 'react';

type Quote = {
  id: number;
  quote: string;
  source: string;
  source_url: string | null;
  published_date: string | null;
  scraped_at: string;
  context: string | null;
  topic_tags: string | null;
};

type Topic = { tag: string; count: number };

export default function Home() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [scraping, setScraping] = useState(false);
  const [scrapeResult, setScrapeResult] = useState<string | null>(null);

  async function fetchQuotes(topic?: string) {
    setLoading(true);
    const url = topic ? `/api/quotes?topic=${encodeURIComponent(topic)}` : '/api/quotes';
    const res = await fetch(url);
    const data = await res.json();
    setQuotes(data.quotes || []);
    setTopics(data.topics || []);
    setLoading(false);
  }

  useEffect(() => { fetchQuotes(); }, []);

  async function handleScrape() {
    setScraping(true);
    setScrapeResult(null);
    const res = await fetch('/api/scrape', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      setScrapeResult(`Found ${data.found} quotes across ${data.sources} sources. Added ${data.added} new quotes.`);
      fetchQuotes(activeTopic || undefined);
    } else {
      setScrapeResult(`Error: ${data.error}`);
    }
    setScraping(false);
  }

  function handleTopic(tag: string) {
    const next = activeTopic === tag ? null : tag;
    setActiveTopic(next);
    fetchQuotes(next || undefined);
  }

  function formatDate(d: string | null) {
    if (!d) return 'Unknown date';
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {/* Header */}
      <div className="border-b border-white/10 bg-[#111]">
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="text-3xl">🦌</span>
                <h1 className="text-2xl font-bold tracking-tight">Giannis Watch</h1>
              </div>
              <p className="text-white/50 text-sm">
                What Giannis Antetokounmpo is saying — scraped from press conferences, interviews, and media over the past 90 days.
              </p>
            </div>
            <button
              onClick={handleScrape}
              disabled={scraping}
              className="shrink-0 px-4 py-2 bg-green-600 hover:bg-green-500 disabled:opacity-50 disabled:cursor-wait rounded-lg text-sm font-medium transition-colors"
            >
              {scraping ? 'Scraping...' : 'Run Scraper'}
            </button>
          </div>
          {scrapeResult && (
            <div className="mt-3 px-4 py-2 bg-white/5 rounded-lg text-sm text-white/70">
              {scrapeResult}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Topics */}
        {topics.length > 0 && (
          <div className="mb-8">
            <p className="text-xs uppercase tracking-widest text-white/30 mb-3">Filter by theme</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => { setActiveTopic(null); fetchQuotes(); }}
                className={`px-3 py-1 rounded-full text-sm border transition-colors ${
                  !activeTopic ? 'bg-white text-black border-white' : 'border-white/20 text-white/60 hover:border-white/40'
                }`}
              >
                All
              </button>
              {topics.map(({ tag, count }) => (
                <button
                  key={tag}
                  onClick={() => handleTopic(tag)}
                  className={`px-3 py-1 rounded-full text-sm border transition-colors ${
                    activeTopic === tag ? 'bg-white text-black border-white' : 'border-white/20 text-white/60 hover:border-white/40'
                  }`}
                >
                  {tag} ({count})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quotes */}
        {loading ? (
          <div className="text-center text-white/30 py-20">Loading quotes...</div>
        ) : quotes.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-white/30 mb-4">No quotes yet.</p>
            <p className="text-white/20 text-sm">Click &quot;Run Scraper&quot; to pull recent Giannis quotes from sports media.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {quotes.map((q) => (
              <div key={q.id} className="group bg-white/[0.03] border border-white/[0.08] rounded-xl p-6 hover:bg-white/[0.05] hover:border-white/[0.15] transition-all">
                <blockquote className="text-lg font-medium leading-relaxed mb-4 text-white/90">
                  &ldquo;{q.quote}&rdquo;
                </blockquote>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 text-sm text-white/40">
                    {q.source_url ? (
                      <a href={q.source_url} target="_blank" rel="noopener noreferrer" className="hover:text-white/70 underline underline-offset-2 transition-colors">
                        {q.source}
                      </a>
                    ) : (
                      <span>{q.source}</span>
                    )}
                    <span>·</span>
                    <span>{formatDate(q.published_date)}</span>
                    {q.context && (
                      <>
                        <span>·</span>
                        <span className="truncate max-w-[200px]">{q.context}</span>
                      </>
                    )}
                  </div>
                  {q.topic_tags && (
                    <div className="flex gap-1.5 shrink-0">
                      {q.topic_tags.split(',').map(t => t.trim()).filter(Boolean).map(tag => (
                        <span key={tag} className="px-2 py-0.5 bg-white/5 rounded text-xs text-white/40">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
