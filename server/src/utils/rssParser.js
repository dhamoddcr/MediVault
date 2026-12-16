/**
 * Lightweight RSS 2.0 / Atom XML Parser Utility
 * Extracts verified feed items without external XML dependencies.
 */

export function decodeHtmlEntities(text = '') {
  return String(text)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .trim();
}

export function stripHtml(html = '') {
  return decodeHtmlEntities(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const escaped = tagName.replace(':', '\\:');
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = block.match(regex);
  return match ? decodeHtmlEntities(match[1]) : '';
}

function extractAttr(block, tagName, attrName) {
  const escaped = tagName.replace(':', '\\:');
  const regex = new RegExp(`<${escaped}[^>]*\\b${attrName}=["']([^"']+)["'][^>]*>`, 'i');
  const match = block.match(regex);
  return match ? decodeHtmlEntities(match[1]) : '';
}

function extractImageUrl(itemBlock, rawDescription) {
  const mediaUrl =
    extractAttr(itemBlock, 'media:content', 'url') ||
    extractAttr(itemBlock, 'media:thumbnail', 'url') ||
    extractAttr(itemBlock, 'enclosure', 'url');
  if (mediaUrl && /^https?:\/\//i.test(mediaUrl)) {
    return mediaUrl;
  }
  const imgMatch = String(rawDescription || '').match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch && /^https?:\/\//i.test(imgMatch[1])) {
    return imgMatch[1];
  }
  return null;
}

export function parseRssFeed(xmlText, defaultSource = 'Official Health Feed') {
  if (!xmlText || typeof xmlText !== 'string') return [];

  const isAtom = /<feed[\s>]/i.test(xmlText) && !/<rss[\s>]/i.test(xmlText);
  const itemPattern = isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi;
  const blocks = xmlText.match(itemPattern) || [];

  return blocks
    .map((block) => {
      const title = stripHtml(extractTag(block, 'title'));
      let link = isAtom
        ? extractAttr(block, 'link', 'href') || extractTag(block, 'link')
        : extractTag(block, 'link') || extractTag(block, 'guid');
      link = stripHtml(link);

      const rawDesc =
        extractTag(block, 'description') ||
        extractTag(block, 'summary') ||
        extractTag(block, 'content:encoded') ||
        extractTag(block, 'content');
      const summary = stripHtml(rawDesc).slice(0, 500);

      const pubRaw =
        extractTag(block, 'pubDate') ||
        extractTag(block, 'published') ||
        extractTag(block, 'updated') ||
        extractTag(block, 'dc:date');
      const parsedDate = pubRaw ? new Date(pubRaw) : null;
      const publishedAt =
        parsedDate && !isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;

      const sourceTag = stripHtml(extractTag(block, 'source'));
      const sourceName = sourceTag || defaultSource;
      const imageUrl = extractImageUrl(block, rawDesc);

      return {
        title,
        url: link,
        summary,
        sourceName,
        publishedAt,
        imageUrl,
      };
    })
    .filter((item) => item.title && item.url && /^https?:\/\//i.test(item.url));
}
