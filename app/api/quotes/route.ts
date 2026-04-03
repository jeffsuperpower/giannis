import { NextResponse } from 'next/server';
import { getAllQuotes, getQuotesByTopic, getTopics } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const topic = searchParams.get('topic');

  const quotes = topic ? getQuotesByTopic(topic) : getAllQuotes();
  const topics = getTopics();

  return NextResponse.json({ quotes, topics, count: quotes.length });
}
