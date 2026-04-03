#!/usr/bin/env tsx
// Run locally: npx tsx scripts/scrape.ts
import { runScraper } from '../lib/scraper';

async function main() {
  console.log('Starting Giannis quote scraper...\n');
  const { added, found, sources } = await runScraper();
  console.log(`\nDone.`);
  console.log(`  Sources checked: ${sources}`);
  console.log(`  Quotes found:    ${found}`);
  console.log(`  Quotes added:    ${added}`);
}

main().catch(console.error);
