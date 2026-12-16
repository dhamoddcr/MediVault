import { useState, useEffect } from 'react';
import api, { getApiErrorMessage } from '../../services/api';
import { toast } from 'react-toastify';
import {
  FaGlobe,
  FaBullhorn,
  FaSearch,
  FaBookmark,
  FaRegBookmark,
  FaExternalLinkAlt,
  FaRobot,
  FaSyncAlt,
  FaLanguage,
  FaShieldAlt,
  FaTrash,
} from 'react-icons/fa';

const CATEGORIES = [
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

const LANGUAGES = [
  'English',
  'Kannada',
  'Hindi',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Marathi',
  'Bengali',
  'Gujarati',
  'Spanish',
  'French',
];

function HealthNewsPage() {
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'bookmarks'
  const [articles, setArticles] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [officialOnly, setOfficialOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  // Gemini AI summary & translation state per article URL
  const [targetLanguage, setTargetLanguage] = useState('English');
  const [summarizingUrl, setSummarizingUrl] = useState(null);
  const [aiSummaries, setAiSummaries] = useState({});

  const fetchAlerts = async (refresh = false) => {
    try {
      const res = await api.get(`/news/alerts${refresh ? '?refresh=true' : ''}`);
      setAlerts(res.data?.data || []);
    } catch {
      // ignore non-fatal alert load failure
    }
  };

  const fetchBookmarks = async () => {
    try {
      const res = await api.get('/news/bookmarks');
      setBookmarks(res.data?.data || []);
    } catch {
      // ignore
    }
  };

  const fetchNews = async (targetPage = page, refresh = false) => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: '9',
        officialOnly: String(officialOnly),
        refresh: String(refresh),
      });
      if (category) params.append('category', category);
      if (searchQuery.trim()) params.append('q', searchQuery.trim());

      const res = await api.get(`/news?${params.toString()}`);
      setArticles(res.data?.data?.articles || []);
      setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load health news feeds.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
    fetchBookmarks();
  }, []);

  useEffect(() => {
    fetchNews(page);
  }, [category, officialOnly, page]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchNews(1);
  };

  const handleRefresh = () => {
    fetchAlerts(true);
    fetchNews(1, true);
    toast.info('Refreshing live official health feeds...');
  };

  const findBookmarkByUrl = (url) => bookmarks.find((b) => b.articleUrl === url);

  const handleToggleBookmark = async (article) => {
    const existing = findBookmarkByUrl(article.url);
    try {
      if (existing) {
        await api.delete(`/news/bookmarks/${existing.id}`);
        toast.info('Removed from bookmarks.');
      } else {
        await api.post('/news/bookmarks', {
          url: article.url,
          title: article.title,
          summary: article.summary || '',
          category: article.category || 'World Health News',
          sourceName: article.sourceName,
          imageUrl: article.imageUrl || null,
          publishedAt: article.publishedAt || null,
          isOfficial: Boolean(article.isOfficial),
        });
        toast.success('Article saved to bookmarks!');
      }
      fetchBookmarks();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update bookmark.'));
    }
  };

  const handleRemoveBookmarkId = async (id) => {
    try {
      await api.delete(`/news/bookmarks/${id}`);
      toast.info('Bookmark removed.');
      fetchBookmarks();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove bookmark.'));
    }
  };

  const handleAiSummarize = async (article) => {
    try {
      setSummarizingUrl(article.url);
      const res = await api.post('/news/ai-summary', {
        title: article.title,
        summary: article.summary || '',
        sourceName: article.sourceName,
        publishedAt: article.publishedAt || '',
        url: article.url,
        targetLanguage,
      });
      setAiSummaries((prev) => ({
        ...prev,
        [article.url]: res.data?.data,
      }));
      toast.success(`AI summary generated in ${targetLanguage}!`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to summarize news article.'));
    } finally {
      setSummarizingUrl(null);
    }
  };

  return (
    <div className="dashboard">
      <div className="container">
        {/* Module Header */}
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FaGlobe style={{ color: 'var(--primary)' }} /> MediVault – Global Health News & Updates
            </h1>
            <p>
              Verified WHO announcements, outbreak alerts, clinical research, medicine safety updates, and Indian health news.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'feed' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('feed')}
            >
              <FaGlobe /> Live News Feed
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'bookmarks' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('bookmarks')}
            >
              <FaBookmark /> Bookmarks ({bookmarks.length})
            </button>
            <button type="button" className="btn btn-sm btn-outline" onClick={handleRefresh}>
              <FaSyncAlt /> Refresh
            </button>
          </div>
        </div>

        {/* Educational Non-Medical-Advice Notice */}
        <div
          style={{
            padding: '10px 14px',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.84rem',
            color: '#1e3a8a',
            marginBottom: '20px',
            display: 'flex',
            gap: '8px',
            alignItems: 'center',
          }}
        >
          <FaShieldAlt />
          <span>
            News items are retrieved directly from verified public health feeds with original source links. AI summaries and translations are for general awareness only and are <strong>not personal medical advice</strong>.
          </span>
        </div>

        {/* Official Health Alerts Banner */}
        {alerts.length > 0 && (
          <div className="card" style={{ marginBottom: '22px', borderLeft: '4px solid #dc2626', background: '#fef2f2' }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#991b1b', marginBottom: '10px' }}>
              <FaBullhorn /> Official Public Health & Medicine Safety Alerts
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
              {alerts.slice(0, 4).map((alert) => (
                <div key={alert.url} style={{ background: '#fff', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid #fecaca' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', marginBottom: '4px' }}>
                    <span className="badge badge-danger" style={{ fontSize: '0.7rem' }}>OFFICIAL ALERT</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {alert.publishedAt ? new Date(alert.publishedAt).toLocaleDateString() : 'Recent'}
                    </span>
                  </div>
                  <a
                    href={alert.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontWeight: '600', fontSize: '0.86rem', color: '#111827', display: 'block', marginBottom: '4px' }}
                  >
                    {alert.title} <FaExternalLinkAlt size={10} />
                  </a>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{alert.sourceName}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'feed' ? (
          <>
            {/* Search, Language & Filter Controls */}
            <div className="card" style={{ marginBottom: '20px' }}>
              <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '14px' }}>
                <div style={{ flex: 2, minWidth: '220px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FaSearch style={{ color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Search global health headlines, outbreaks, vaccines, ICMR, WHO..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-sm btn-primary">
                  Search
                </button>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={officialOnly}
                    onChange={(e) => {
                      setOfficialOnly(e.target.checked);
                      setPage(1);
                    }}
                  />
                  Official Announcements Only
                </label>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: 'auto' }}>
                  <FaLanguage title="AI Summary Language" />
                  <select
                    className="form-control"
                    style={{ width: 'auto', fontSize: '0.85rem' }}
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        AI Summary: {lang}
                      </option>
                    ))}
                  </select>
                </div>
              </form>

              {/* Category Chips */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${category === '' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => {
                    setCategory('');
                    setPage(1);
                  }}
                >
                  All Categories
                </button>
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`btn btn-sm ${category === cat ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => {
                      setCategory(cat);
                      setPage(1);
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Articles Grid */}
            {loading ? (
              <div className="card" style={{ textAlign: 'center', padding: '40px' }}>
                Loading verified global health feeds...
              </div>
            ) : articles.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
                No matching articles found in the current feeds. Try clearing filters or clicking Refresh.
              </div>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px' }}>
                  {articles.map((article) => {
                    const isSaved = Boolean(findBookmarkByUrl(article.url));
                    const aiSummary = aiSummaries[article.url];

                    return (
                      <div key={article.url} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                        <div>
                          {article.imageUrl && (
                            <img
                              src={article.imageUrl}
                              alt={article.title}
                              style={{ width: '100%', height: '160px', objectFit: 'cover', borderRadius: 'var(--radius-sm)', marginBottom: '10px' }}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          )}

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                            <span className={`badge ${article.isOfficial ? 'badge-danger' : 'badge-info'}`} style={{ fontSize: '0.72rem' }}>
                              {article.isOfficial ? 'Official Health Announcement' : 'General Health Reporting'}
                            </span>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {article.publishedAt ? new Date(article.publishedAt).toLocaleDateString() : 'Date N/A'}
                            </span>
                          </div>

                          <div style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--primary)', marginBottom: '4px' }}>
                            {article.category} • {article.sourceName}
                          </div>

                          <h4 style={{ fontSize: '1rem', lineHeight: '1.35', marginBottom: '8px' }}>
                            {article.title}
                          </h4>

                          {article.summary && (
                            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
                              {article.summary}
                            </p>
                          )}

                          {aiSummary && (
                            <div
                              style={{
                                marginTop: '10px',
                                padding: '10px',
                                borderRadius: 'var(--radius-sm)',
                                background: '#f0fdf4',
                                border: '1px solid #bbf7d0',
                                fontSize: '0.82rem',
                              }}
                            >
                              <strong style={{ color: '#166534', display: 'block', marginBottom: '4px' }}>
                                <FaRobot /> {aiSummary.aiLabel} ({aiSummary.provider})
                              </strong>
                              <div style={{ whiteSpace: 'pre-wrap', color: '#14532d' }}>{aiSummary.content}</div>
                              <div style={{ marginTop: '6px', fontSize: '0.73rem', color: '#475569' }}>
                                {aiSummary.disclaimer}
                              </div>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
                          <a
                            href={article.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-sm btn-outline"
                          >
                            Read Source <FaExternalLinkAlt size={10} />
                          </a>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => handleAiSummarize(article)}
                            disabled={summarizingUrl === article.url}
                          >
                            <FaRobot />{' '}
                            {summarizingUrl === article.url
                              ? 'Summarizing...'
                              : `AI Summary (${targetLanguage})`}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => handleToggleBookmark(article)}
                            title={isSaved ? 'Remove Bookmark' : 'Bookmark Article'}
                          >
                            {isSaved ? <FaBookmark color="#2563eb" /> : <FaRegBookmark />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination */}
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '24px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                    Page {pagination.page} of {pagination.totalPages} ({pagination.total} articles)
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </>
            )}
          </>
        ) : (
          /* Saved Bookmarks Tab */
          <div className="card">
            <h3 style={{ marginBottom: '14px' }}>Saved Health News Bookmarks ({bookmarks.length})</h3>
            {bookmarks.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>
                No bookmarked articles yet. Click the bookmark icon on any health update to save it here.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    style={{
                      padding: '12px',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <span className={`badge ${bm.isOfficial ? 'badge-danger' : 'badge-info'}`} style={{ fontSize: '0.7rem', marginRight: '8px' }}>
                        {bm.isOfficial ? 'Official Announcement' : 'General Reporting'}
                      </span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {bm.category} • {bm.sourceName} •{' '}
                        {bm.publishedAt ? new Date(bm.publishedAt).toLocaleDateString() : 'Saved'}
                      </span>
                      <h4 style={{ marginTop: '4px', fontSize: '0.98rem' }}>{bm.title}</h4>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <a
                        href={bm.articleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm btn-outline"
                      >
                        Open <FaExternalLinkAlt size={10} />
                      </a>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => handleRemoveBookmarkId(bm.id)}
                      >
                        <FaTrash />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default HealthNewsPage;
