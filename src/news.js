/**
 * Market news – fetch from RSS feeds (no API key).
 * Parses RSS XML to get title, link, pubDate.
 */

const MARKET_NEWS_RSS_URLS = [
  { url: 'https://finance.yahoo.com/news/rssindex', source: 'Yahoo Finance' },
  { url: 'https://economictimes.indiatimes.com/rssfeedstopstories.cms', source: 'ET' },
  { url: 'https://www.moneycontrol.com/rss/latestnews.xml', source: 'MoneyControl' },
];

function stripHtml(html) {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseRssItems(xmlText) {
  const items = [];
  const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRegex.exec(xmlText)) !== null) {
    const block = m[1];
    const titleMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const pubDateMatch = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);
    const descMatch = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const title = titleMatch ? stripHtml(titleMatch[1]) : '';
    const link = linkMatch ? linkMatch[1].trim() : '';
    const pubDate = pubDateMatch ? pubDateMatch[1].trim() : '';
    const description = descMatch ? stripHtml(descMatch[1]).slice(0, 120) : '';
    if (title) items.push({ title, link, pubDate, description });
  }
  return items;
}

function parseDate(pubDate) {
  if (!pubDate) return null;
  try {
    const d = new Date(pubDate);
    return isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/**
 * Fetch market news from configured RSS feeds.
 * Returns array of { title, link, pubDate, source, date } sorted by date (newest first).
 */
export async function fetchMarketNews() {
  const all = [];
  for (const { url, source } of MARKET_NEWS_RSS_URLS) {
    try {
      const res = await fetch(url, {
        headers: { 'Accept': 'application/rss+xml, application/xml, text/xml' },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) continue;
      const text = await res.text();
      const items = parseRssItems(text);
      for (const item of items) {
        all.push({
          title: item.title,
          link: item.link,
          pubDate: item.pubDate,
          description: item.description,
          source,
          date: parseDate(item.pubDate),
        });
      }
    } catch (_) {
      // skip failed feed
    }
  }
  all.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
  return all.slice(0, 50);
}
