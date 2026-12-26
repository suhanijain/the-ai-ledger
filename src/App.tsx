import { Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApplicationItem,
  Edition,
  InnovationPaperItem,
  ItemCategory,
  LivePaperItem,
  NewspaperItem,
  PerspectiveItem,
  PythonRepoStatus,
  SourceEntry,
  WeeklyScheduleMeta,
  WorkspaceSnapshot,
} from '../shared/types';
import { AnalyticsView } from './components/AnalyticsView';
import { ApplicationsView } from './components/ApplicationsView';
import { ArchiveView } from './components/ArchiveView';
import { getVisitorId, trackEvent, trackSessionStartOnce } from './lib/analytics';
import { DailyNewsView } from './components/DailyNewsView';
import { Header } from './components/Header';
import { HelpModal, type ReadingScale } from './components/HelpModal';
import { InnovationView } from './components/InnovationView';
import { MiniLabView } from './components/MiniLabView';
import { NewsletterView } from './components/NewsletterView';
import { OverviewView } from './components/OverviewView';
import { PerspectivesView } from './components/PerspectivesView';
import { PythonRadarView } from './components/PythonRadarView';
import { ResearchDeskView } from './components/ResearchDeskView';
import { Sidebar, type AppView } from './components/Sidebar';
import { SourcesDirectoryView } from './components/SourcesDirectoryView';

const STORAGE_THEME = 'agentic_ai_theme_v1';
const STORAGE_SCALE = 'agentic_ai_reading_scale_v1';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [radarInitialTab, setRadarInitialTab] = useState<'repos' | 'papers'>('repos');
  const [newsletterFilter, setNewsletterFilter] = useState<
    'all' | 'unread' | 'saved' | ItemCategory
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Single synchronized DuckDB snapshot state across every view
  const [editions, setEditions] = useState<Edition[]>([]);
  const [activeEditionId, setActiveEditionId] = useState<string>('');
  const [repos, setRepos] = useState<PythonRepoStatus[]>([]);
  const [papers, setPapers] = useState<LivePaperItem[]>([]);
  const [dailyNews, setDailyNews] = useState<NewspaperItem[]>([]);
  const [perspectives, setPerspectives] = useState<PerspectiveItem[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [innovationPapers, setInnovationPapers] = useState<InnovationPaperItem[]>([]);
  const [sources, setSources] = useState<Array<SourceEntry & { checked: boolean }>>([]);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [checkedSourceIds, setCheckedSourceIds] = useState<string[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<WeeklyScheduleMeta | undefined>(undefined);
  const [previewEdition, setPreviewEdition] = useState<Edition | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME) === 'dark';
    } catch {
      return false;
    }
  });
  const [readingScale, setReadingScale] = useState<ReadingScale>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SCALE);
      if (saved === 'compact' || saved === 'standard' || saved === 'comfortable') return saved;
    } catch {
      // Optional
    }
    return 'standard';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_THEME, isDark ? 'dark' : 'light');
    } catch {
      // Optional
    }
  }, [isDark]);

  useEffect(() => {
    document.documentElement.setAttribute('data-reading-scale', readingScale);
    try {
      localStorage.setItem(STORAGE_SCALE, readingScale);
    } catch {
      // Optional
    }
  }, [readingScale]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        setHelpOpen(false);
        setMobileSidebarOpen(false);
        return;
      }

      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === '/') {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (event.key === '?') {
        event.preventDefault();
        setHelpOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const applySnapshot = (snapshot: WorkspaceSnapshot, selectNewestEdition = false) => {
    const nextEditions = snapshot.editions ?? [];
    setEditions(nextEditions);
    if (nextEditions.length > 0) {
      setActiveEditionId((prev) => {
        if (selectNewestEdition) return nextEditions[0].id;
        return nextEditions.some((e) => e.id === prev) ? prev : nextEditions[0].id;
      });
    }
    setReadIds(snapshot.readIds ?? []);
    setBookmarks(snapshot.bookmarkIds ?? []);
    setCheckedSourceIds(snapshot.checkedSourceIds ?? []);
    setSources(snapshot.sources ?? []);
    setRepos(snapshot.repos ?? []);
    setPapers(snapshot.papers ?? []);
    setDailyNews(snapshot.dailyNews ?? []);
    setPerspectives(snapshot.perspectives ?? []);
    setApplications(snapshot.applications ?? []);
    setInnovationPapers(snapshot.innovationPapers ?? []);
    setLastSyncedAt(snapshot.syncMeta?.lastSyncedAt ?? null);
    setSchedule(snapshot.syncMeta?.schedule);
  };

  const loadSnapshot = async () => {
    setLoadingInitial(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/snapshot', {
        headers: { 'x-visitor-id': getVisitorId() },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load synchronized snapshot from DuckDB.');
      }
      applySnapshot(data as WorkspaceSnapshot);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to connect to the DuckDB backend.'
      );
    } finally {
      setLoadingInitial(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    trackSessionStartOnce('overview');
  }, []);

  // Track section navigation for funnel visibility
  useEffect(() => {
    trackEvent('page_view', { viewName: activeView });
  }, [activeView]);

  // Delegated outbound click tracking for external source links
  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href') ?? '';
      if (!href.startsWith('http://') && !href.startsWith('https://')) return;
      try {
        const parsed = new URL(href);
        if (parsed.origin === window.location.origin) return;
        trackEvent('outbound_click', {
          viewName: activeView,
          targetId: parsed.hostname,
        });
      } catch {
        // Ignore malformed URLs
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [activeView]);

  const handleSync = async () => {
    setIsSyncing(true);
    setSyncError(null);
    trackEvent('sync_trigger', { viewName: activeView });
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-visitor-id': getVisitorId(),
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not synchronize upstream feeds right now.');
      }
      applySnapshot(data as WorkspaceSnapshot);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to reach upstream feeds for syncing.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePreviewLive = async () => {
    setIsLoadingPreview(true);
    setSyncError(null);
    try {
      const res = await fetch('/api/editions/preview?refresh=true');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not build live preview.');
      }
      setPreviewEdition(data.edition as Edition);
      setNewsletterFilter('all');
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to build on-demand preview.'
      );
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const activeEdition = useMemo(
    () => editions.find((e) => e.id === activeEditionId) ?? editions[0] ?? null,
    [editions, activeEditionId]
  );

  // Unique deduplicated research count for left-pane indicator
  const researchCount = useMemo(() => {
    const keys = new Set<string>();
    const addKey = (arxivId?: string, url?: string) => {
      const k = arxivId
        ? arxivId.replace(/^arXiv:|v\d+$/gi, '').trim().toLowerCase()
        : (url ?? '').trim().toLowerCase();
      if (k) keys.add(k);
    };
    papers.forEach((p) => addKey(p.arxivId, p.url));
    innovationPapers.forEach((p) => addKey(p.arxivId, p.url));
    return keys.size;
  }, [papers, innovationPapers]);

  const toggleBookmark = async (id: string) => {
    const nextSaved = !bookmarks.includes(id);
    if (nextSaved) {
      trackEvent('article_save', { viewName: activeView, targetId: id });
    }
    setBookmarks((prev) => (nextSaved ? [...prev, id] : prev.filter((item) => item !== id)));
    try {
      const res = await fetch('/api/state/item', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-visitor-id': getVisitorId(),
        },
        body: JSON.stringify({ itemId: id, isSaved: nextSaved }),
      });
      if (res.ok) {
        const data = await res.json();
        setBookmarks(data.bookmarkIds ?? []);
        setReadIds(data.readIds ?? []);
      }
    } catch {
      // Optimistic state kept
    }
  };

  const markRead = async (id: string) => {
    if (readIds.includes(id)) return;
    trackEvent('article_read', { viewName: activeView, targetId: id });
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    try {
      const res = await fetch('/api/state/item', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-visitor-id': getVisitorId(),
        },
        body: JSON.stringify({ itemId: id, isRead: true }),
      });
      if (res.ok) {
        const data = await res.json();
        setReadIds(data.readIds ?? []);
      }
    } catch {
      // Optimistic state kept
    }
  };

  const toggleRead = async (id: string) => {
    const nextRead = !readIds.includes(id);
    setReadIds((prev) => (nextRead ? [...prev, id] : prev.filter((item) => item !== id)));
    try {
      const res = await fetch('/api/state/item', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-visitor-id': getVisitorId(),
        },
        body: JSON.stringify({ itemId: id, isRead: nextRead }),
      });
      if (res.ok) {
        const data = await res.json();
        setReadIds(data.readIds ?? []);
      }
    } catch {
      // Optimistic state kept
    }
  };

  const markEditionRead = async (itemIds: string[]) => {
    if (itemIds.length === 0) return;
    setReadIds((prev) => Array.from(new Set([...prev, ...itemIds])));
    try {
      const res = await fetch('/api/state/batch-read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-visitor-id': getVisitorId(),
        },
        body: JSON.stringify({ itemIds }),
      });
      if (res.ok) {
        const data = await res.json();
        setReadIds(data.readIds ?? []);
      }
    } catch {
      // Optimistic state kept
    }
  };

  const toggleCheckedSource = async (id: string) => {
    setCheckedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    try {
      const res = await fetch(`/api/sources/${encodeURIComponent(id)}/toggle`, {
        method: 'POST',
        headers: { 'x-visitor-id': getVisitorId() },
      });
      if (res.ok) {
        const data = await res.json();
        setCheckedSourceIds(data.checkedSourceIds ?? []);
      }
    } catch {
      // Optimistic state kept
    }
  };

  const navigate = (view: AppView) => {
    setActiveView(view);
    setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openNewsletter = (filter: 'all' | 'unread' | 'saved' | ItemCategory = 'all') => {
    setNewsletterFilter(filter);
    navigate('newsletter');
  };

  const openRadar = (tab: 'repos' | 'papers' = 'repos') => {
    if (tab === 'papers') {
      navigate('research');
      return;
    }
    setRadarInitialTab('repos');
    navigate('radar');
  };

  const sourceCheckedCount = checkedSourceIds.filter((id) =>
    sources.some((s) => s.id === id)
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] dark:bg-[#111216] text-[#18181B] dark:text-[#F4F4F5] transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] rounded-sm bg-[#B91C1C] px-3 py-2 text-xs font-medium text-white"
      >
        Skip to content
      </a>

      <Header
        activeView={activeView}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchInputRef={searchInputRef}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenMobileMenu={() => setMobileSidebarOpen(true)}
        onGoHome={() => navigate('overview')}
        onRefresh={() => handleSync()}
        isRefreshing={isSyncing}
      />

      <div className="flex flex-1 min-w-0">
        <Sidebar
          activeView={activeView}
          onNavigate={navigate}
          editions={editions}
          activeEdition={activeEdition}
          onSelectEdition={setActiveEditionId}
          activeNewsletterFilter={newsletterFilter}
          onSelectNewsletterFilter={setNewsletterFilter}
          readIds={readIds}
          bookmarksCount={bookmarks.length}
          researchCount={researchCount}
          innovationCount={innovationPapers.length}
          perspectivesCount={perspectives.length}
          applicationsCount={applications.length}
          dailyNewsCount={dailyNews.length}
          repoCount={repos.length}
          sourceTotal={sources.length}
          sourceCheckedCount={sourceCheckedCount}
          lastSyncedAt={lastSyncedAt}
          schedule={schedule}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main id="main-content" className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1">
            {loadingInitial ? (
              <div className="mx-auto max-w-4xl px-4 py-24 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="h-5 w-5 animate-spin text-[#B91C1C] dark:text-[#F87171]" />
                <p className="font-display text-lg text-[#18181B] dark:text-[#F4F4F5]">
                  Loading synchronized headlines from DuckDB
                </p>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] max-w-md">
                  Original source titles and abstracts from arXiv, Hugging Face, GitHub Python repositories, universities, and daily newspapers.
                </p>
              </div>
            ) : loadError || !activeEdition ? (
              <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
                <p className="font-display text-xl text-[#18181B] dark:text-[#F4F4F5]">
                  Could not load DuckDB snapshot
                </p>
                <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                  {loadError ?? 'No editions are stored in DuckDB yet.'}
                </p>
                <button
                  type="button"
                  onClick={loadSnapshot}
                  className="inline-flex items-center gap-2 rounded-sm bg-[#B91C1C] px-4 py-2 text-xs font-medium text-white hover:bg-[#991B1B] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sync Live Snapshot
                </button>
              </div>
            ) : (
              <>
                {syncError && activeView !== 'newsletter' && (
                  <div className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-10 pt-4">
                    <p className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] px-3.5 py-2 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                      Sync note: {syncError}
                    </p>
                  </div>
                )}

                {activeView === 'overview' && (
                  <OverviewView
                    edition={activeEdition}
                    editionsCount={editions.length}
                    repos={repos}
                    papers={papers}
                    innovationPapers={innovationPapers}
                    perspectives={perspectives}
                    applications={applications}
                    dailyNews={dailyNews}
                    lastSyncedAt={lastSyncedAt}
                    sources={sources}
                    readIds={readIds}
                    checkedSourceIds={checkedSourceIds}
                    searchQuery={searchQuery}
                    onToggleRead={toggleRead}
                    onMarkRead={markRead}
                    onOpenResearch={() => navigate('research')}
                    onOpenNewsletter={openNewsletter}
                    onOpenInnovation={() => navigate('innovation')}
                    onOpenPerspectives={() => navigate('perspectives')}
                    onOpenApplications={() => navigate('applications')}
                    onOpenNews={() => navigate('news')}
                    onOpenRadar={openRadar}
                    onOpenLab={() => navigate('lab')}
                    onOpenSources={() => navigate('sources')}
                  />
                )}

                {activeView === 'research' && (
                  <ResearchDeskView
                    papers={papers}
                    innovationPapers={innovationPapers}
                    lastSyncedAt={lastSyncedAt}
                    isSyncing={isSyncing}
                    onSync={() => handleSync()}
                    searchQuery={searchQuery}
                    readIds={readIds}
                    onToggleRead={toggleRead}
                    onMarkRead={markRead}
                    onOpenInnovation={() => navigate('innovation')}
                  />
                )}

                {activeView === 'newsletter' && (
                  <NewsletterView
                    editions={editions}
                    activeEdition={previewEdition ?? activeEdition}
                    onSelectEdition={(id) => {
                      setPreviewEdition(null);
                      setActiveEditionId(id);
                    }}
                    filter={newsletterFilter}
                    onChangeFilter={setNewsletterFilter}
                    searchQuery={searchQuery}
                    onRefresh={() => handleSync()}
                    isRefreshing={isSyncing}
                    refreshError={syncError}
                    bookmarks={bookmarks}
                    onToggleBookmark={toggleBookmark}
                    readIds={readIds}
                    onMarkRead={markRead}
                    onToggleRead={toggleRead}
                    onMarkEditionRead={markEditionRead}
                    onOpenArchive={() => navigate('archive')}
                    schedule={schedule}
                    isPreview={Boolean(previewEdition)}
                    onPreviewLive={handlePreviewLive}
                    onExitPreview={() => setPreviewEdition(null)}
                    isLoadingPreview={isLoadingPreview}
                  />
                )}

                {activeView === 'archive' && (
                  <ArchiveView
                    editions={editions}
                    activeEditionId={activeEdition.id}
                    onOpenEdition={(id) => {
                      setPreviewEdition(null);
                      setActiveEditionId(id);
                      setNewsletterFilter('all');
                      navigate('newsletter');
                    }}
                    readIds={readIds}
                    onToggleRead={toggleRead}
                    onMarkRead={markRead}
                    searchQuery={searchQuery}
                    schedule={schedule}
                  />
                )}

                {activeView === 'innovation' && (
                  <InnovationView
                    papers={innovationPapers}
                    lastSyncedAt={lastSyncedAt}
                    isSyncing={isSyncing}
                    onSync={() => handleSync()}
                    searchQuery={searchQuery}
                    readIds={readIds}
                    onToggleRead={toggleRead}
                    onMarkRead={markRead}
                  />
                )}

                {activeView === 'perspectives' && (
                  <PerspectivesView
                    items={perspectives}
                    lastSyncedAt={lastSyncedAt}
                    isSyncing={isSyncing}
                    onSync={() => handleSync()}
                    searchQuery={searchQuery}
                    readIds={readIds}
                    onToggleRead={toggleRead}
                    onMarkRead={markRead}
                  />
                )}

                {activeView === 'applications' && (
                  <ApplicationsView
                    items={applications}
                    lastSyncedAt={lastSyncedAt}
                    isSyncing={isSyncing}
                    onSync={() => handleSync()}
                    searchQuery={searchQuery}
                    readIds={readIds}
                    onToggleRead={toggleRead}
                    onMarkRead={markRead}
                  />
                )}

                {activeView === 'news' && (
                  <DailyNewsView
                    items={dailyNews}
                    lastSyncedAt={lastSyncedAt}
                    isSyncing={isSyncing}
                    onSync={() => handleSync()}
                    searchQuery={searchQuery}
                    readIds={readIds}
                    onToggleRead={toggleRead}
                    onMarkRead={markRead}
                  />
                )}

                {activeView === 'radar' && (
                  <PythonRadarView
                    initialTab={radarInitialTab}
                    searchQuery={searchQuery}
                    reposData={repos}
                    papersData={papers}
                    onDataUpdated={(nextRepos, nextPapers) => {
                      if (nextRepos.length > 0) setRepos(nextRepos);
                      if (nextPapers.length > 0) setPapers(nextPapers);
                    }}
                    readIds={readIds}
                    onMarkRead={markRead}
                  />
                )}

                {activeView === 'lab' && <MiniLabView />}

                {activeView === 'sources' && (
                  <SourcesDirectoryView
                    sources={sources}
                    checkedSourceIds={checkedSourceIds}
                    globalSearch={searchQuery}
                    onToggleChecked={toggleCheckedSource}
                    onOpenLab={() => navigate('lab')}
                  />
                )}

                {activeView === 'analytics' && <AnalyticsView />}
              </>
            )}
          </div>

          <footer className="mt-10 border-t border-[#DEDAD0] dark:border-[#2A2D36] bg-[#F2EFE9]/60 dark:bg-[#14161B]">
            <div className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#52525B] dark:text-[#A1A1AA]">
              <span>
                <strong className="font-display font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  The Agentic Ledger
                </strong>{' '}
                · DuckDB · Verbatim source sync · {editions.length}{' '}
                {editions.length === 1 ? 'edition' : 'editions'} · {sources.length} sources
              </span>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  className="hover:text-[#B91C1C] dark:hover:text-[#F87171] underline underline-offset-4 cursor-pointer"
                >
                  Quick help
                </button>
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
                >
                  Back to top ↑
                </button>
              </div>
            </div>
          </footer>
        </main>
      </div>

      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        readingScale={readingScale}
        onChangeReadingScale={setReadingScale}
        activeEdition={activeEdition}
      />
    </div>
  );
}
