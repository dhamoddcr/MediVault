/**
 * MediVault – Global Health News & Updates Service
 * Aggregates verified news and official public health alerts from WHO, FDA, NIH/Google News RSS feeds
 * with in-memory TTL caching, category filtering, search, pagination, PostgreSQL bookmarks, and Gemini AI summarization/translation.
 * NEVER invents or fabricates news articles.
 */
import prisma from '../../config/database.js';
import geminiService from '../../services/gemini.service.js';
import { parseRssFeed, stripHtml } from '../../utils/rssParser.js';

export const NEWS_CATEGORIES = [
  'World Health News',
  'WHO Official Announcements',
  'Disease Outbreak Alerts',
  'Medical Research and Discoveries',
  'Medicine Safety Updates',
  'Vaccination News',
  'Healthcare Technology and AI',
  'Indian Health News',
  'Public Health Guidelines',
];

const OFFICIAL_HOST_REGEX = /\b(who\.int|cdc\.gov|nih\.gov|fda\.gov|icmr\.gov\.in|mohfw\.gov\.in|pib\.gov\.in|ecdc\.europa\.eu)\b/i;

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const feedCache = new Map();

const CATEGORY_FEED_CONFIG = {
  'WHO Official Announcements': [
    {
      type: 'RSS',
      url: 'https://www.who.int/rss-feeds/news-english.xml',
      sourceName: 'World Health Organization (WHO)',
      isOfficial: true,
      isAlert: true,
    },
  ],
  'Disease Outbreak Alerts': [
    {
      type: 'WHO_DON_JSON',
      url: 'https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=15',
      sourceName: 'WHO Disease Outbreak News',
      isOfficial: true,
      isAlert: true,
    },
  ],
  'Medicine Safety Updates': [
    {
      type: 'RSS',
      url: 'https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/medwatch/rss.xml',
      sourceName: 'U.S. FDA MedWatch Safety Alerts',
      isOfficial: true,
      isAlert: true,
    },
    {
      type: 'RSS',
      url: 'https://news.google.com/rss/search?q=CDSCO+OR+FDA+medicine+safety+recall+warning&hl=en-IN&gl=IN&ceid=IN:en',
      sourceName: 'Google News (Medicine Safety)',
      isOfficial: false,
      isAlert: false,
    },
  ],
  'World Health News': [
    {
      type: 'RSS',
      url: 'https://www.who.int/rss-feeds/news-english.xml',
      sourceName: 'World Health Organization (WHO)',
      isOfficial: true,
      isAlert: false,
    },
    {
      type: 'RSS',
      url: 'https://news.google.com/rss/search?q=global+public+health+WHO&hl=en-US&gl=US&ceid=US:en',
      sourceName: 'Google News (Global Health)',
      isOfficial: false,
      isAlert: false,
    },
  ],
  'Medical Research and Discoveries': [
    {
      type: 'RSS',
      url: 'https://news.google.com/rss/search?q=medical+research+clinical+trial+breakthrough+Lancet+OR+NEJM+OR+Nature&hl=en-US&gl=US&ceid=US:en',
      sourceName: 'Google News (Medical Research)',
      isOfficial: false,
      isAlert: false,
    },
  ],
  'Vaccination News': [
    {
      type: 'RSS',
      url: 'https://news.google.com/rss/search?q=vaccination+immunization+WHO+OR+ICMR+vaccine&hl=en-IN&gl=IN&ceid=IN:en',
      sourceName: 'Google News (Vaccination)',
      isOfficial: false,
      isAlert: false,
    },
  ],
  'Healthcare Technology and AI': [
    {
      type: 'RSS',
      url: 'https://news.google.com/rss/search?q=healthcare+AI+medical+technology+digital+health&hl=en-US&gl=US&ceid=US:en',
      sourceName: 'Google News (HealthTech & AI)',
      isOfficial: false,
      isAlert: false,
    },
  ],
  'Indian Health News': [
    {
      type: 'RSS',
      url: 'https://news.google.com/rss/search?q=Ministry+of+Health+India+OR+ICMR+OR+ABDM+health&hl=en-IN&gl=IN&ceid=IN:en',
      sourceName: 'Google News (India Health)',
      isOfficial: false,
      isAlert: false,
    },
  ],
  'Public Health Guidelines': [
    {
      type: 'RSS',
      url: 'https://news.google.com/rss/search?q=WHO+OR+CDC+OR+ICMR+public+health+guidelines&hl=en-IN&gl=IN&ceid=IN:en',
      sourceName: 'Google News (Public Health Guidelines)',
      isOfficial: false,
      isAlert: false,
    },
  ],
};

async function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MediVault-HealthNews/1.0 (+https://medivault.local)',
        Accept: 'application/json, application/xml, text/xml, application/rss+xml',
      },
    });
    if (!res.ok) {
      throw new Error(`Feed HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSourceFeed(sourceCfg, category) {
  const raw = await fetchWithTimeout(sourceCfg.url);

  if (sourceCfg.type === 'WHO_DON_JSON') {
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed?.value) ? parsed.value : [];
    return items
      .filter((item) => item?.Title && item?.UrlName)
      .map((item) => ({
        id: item.Id || item.UrlName,
        title: stripHtml(item.Title),
        summary: stripHtml(item.Overview || item.Summary || ''),
        url: `https://www.who.int/emergencies/disease-outbreak-news/item/${item.UrlName}`,
        sourceName: sourceCfg.sourceName,
        publishedAt: item.PublicationDate ? new Date(item.PublicationDate).toISOString() : null,
        imageUrl: null,
        category,
        isOfficial: true,
        isAlert: true,
      }));
  }

  const parsedItems = parseRssFeed(raw, sourceCfg.sourceName);
  return parsedItems.slice(0, 15).map((item) => {
    const hostIsOfficial = OFFICIAL_HOST_REGEX.test(item.url);
    return {
      id: item.url,
      title: item.title,
      summary: item.summary,
      url: item.url,
      sourceName: item.sourceName,
      publishedAt: item.publishedAt,
      imageUrl: item.imageUrl,
      category,
      isOfficial: sourceCfg.isOfficial || hostIsOfficial,
      isAlert: Boolean(sourceCfg.isAlert),
    };
  });
}

class NewsService {
  async fetchCategoryArticles(category, forceRefresh = false) {
    const now = Date.now();
    const cached = feedCache.get(category);
    if (!forceRefresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
      return { articles: cached.articles, fromCache: true, cachedAt: new Date(cached.fetchedAt).toISOString() };
    }

    const sources = CATEGORY_FEED_CONFIG[category] || [];
    const results = await Promise.allSettled(sources.map((src) => fetchSourceFeed(src, category)));

    const merged = [];
    const seenUrls = new Set();
    for (const res of results) {
      if (res.status === 'fulfilled') {
        for (const article of res.value) {
          if (!seenUrls.has(article.url)) {
            seenUrls.add(article.url);
            merged.push(article);
          }
        }
      }
    }

    merged.sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));

    // Only cache non-empty verified responses so transient network glitches recover cleanly
    if (merged.length > 0) {
      feedCache.set(category, { articles: merged, fetchedAt: now });
    }

    return {
      articles: merged,
      fromCache: false,
      cachedAt: new Date(now).toISOString(),
    };
  }

  async getNews({
    category = '',
    q = '',
    officialOnly = false,
    page = 1,
    limit = 12,
    refresh = false,
  }) {
    const targetCategories =
      category && NEWS_CATEGORIES.includes(category) ? [category] : NEWS_CATEGORIES;

    const categoryResults = await Promise.all(
      targetCategories.map((cat) => this.fetchCategoryArticles(cat, refresh))
    );

    const seenUrls = new Set();
    let allArticles = [];
    let anyFromCache = false;

    for (const res of categoryResults) {
      if (res.fromCache) anyFromCache = true;
      for (const article of res.articles) {
        if (!seenUrls.has(article.url)) {
          seenUrls.add(article.url);
          allArticles.push(article);
        }
      }
    }

    if (officialOnly) {
      allArticles = allArticles.filter((a) => a.isOfficial);
    }

    if (q && q.trim()) {
      const term = q.trim().toLowerCase();
      allArticles = allArticles.filter(
        (a) =>
          a.title.toLowerCase().includes(term) ||
          a.summary?.toLowerCase().includes(term) ||
          a.sourceName.toLowerCase().includes(term)
      );
    }

    allArticles.sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));

    const total = allArticles.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * limit;
    const paginated = allArticles.slice(start, start + limit);

    return {
      articles: paginated,
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
      meta: {
        fromCache: anyFromCache,
        categoriesAvailable: NEWS_CATEGORIES,
        disclaimer:
          'Articles are retrieved directly from verified public health feeds and news sources. AI summaries are educational only.',
      },
    };
  }

  async getOfficialAlerts(refresh = false) {
    const [outbreaks, whoNews, medWatch] = await Promise.all([
      this.fetchCategoryArticles('Disease Outbreak Alerts', refresh),
      this.fetchCategoryArticles('WHO Official Announcements', refresh),
      this.fetchCategoryArticles('Medicine Safety Updates', refresh),
    ]);

    const combined = [...outbreaks.articles, ...whoNews.articles, ...medWatch.articles]
      .filter((a) => a.isOfficial)
      .sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));

    const seen = new Set();
    const uniqueAlerts = [];
    for (const item of combined) {
      if (!seen.has(item.url)) {
        seen.add(item.url);
        uniqueAlerts.push(item);
      }
      if (uniqueAlerts.length >= 8) break;
    }
    return uniqueAlerts;
  }

  async getBookmarks(userId) {
    return prisma.newsBookmark.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addBookmark(userId, article) {
    return prisma.newsBookmark.upsert({
      where: {
        userId_articleUrl: {
          userId,
          articleUrl: article.url,
        },
      },
      update: {
        title: article.title,
        summary: article.summary || null,
        category: article.category,
        sourceName: article.sourceName,
        imageUrl: article.imageUrl || null,
        publishedAt: article.publishedAt ? new Date(article.publishedAt) : null,
        isOfficial: Boolean(article.isOfficial),
      },
      create: {
        userId,
        articleUrl: article.url,
        title: article.title,
        summary: article.summary || null,
        category: article.category,
        sourceName: article.sourceName,
        imageUrl: article.imageUrl || null,
        publishedAt: article.publishedAt ? new Date(article.publishedAt) : null,
        isOfficial: Boolean(article.isOfficial),
      },
    });
  }

  async removeBookmark(userId, bookmarkId) {
    await prisma.newsBookmark.deleteMany({
      where: { id: bookmarkId, userId },
    });
    return { id: bookmarkId };
  }

  async summarizeArticle(payload) {
    return geminiService.summarizeHealthNews(payload);
  }
}

export default new NewsService();
