export type ItemCategory =
  | 'research'
  | 'python-repo'
  | 'video'
  | 'blog'
  | 'newsletter'
  | 'benchmark'
  | 'event';

export type ImageKey = 'hero' | 'research' | 'python' | 'broadcast';

export interface HeuristicCheck {
  verifiedSplit: 'yes' | 'partial' | 'no' | 'na';
  releasedTraces: 'yes' | 'partial' | 'no' | 'na';
  costPerTask: string;
  note?: string;
}

export interface DispatchItem {
  id: string;
  title: string;
  category: ItemCategory;
  sourceName: string;
  sourceUrl: string;
  publishedDate: string;
  readTime: string;
  summary: string;
  whyItMatters: string;
  /** Only Python repositories carry repo metadata */
  pythonRepo?: {
    fullName: string;
    stars?: number;
    language: 'Python';
    packageName?: string;
    installCmd?: string;
    releaseTag?: string;
    archived?: boolean;
  };
  arxivId?: string;
  venue?: string;
  authors?: string;
  duration?: string;
  heuristic?: HeuristicCheck;
  keyTakeaways?: string[];
  featured?: boolean;
  imageKey?: ImageKey;
  tags: string[];
}

export interface Edition {
  id: string;
  issueNumber: number;
  title: string;
  subtitle: string;
  publishedDate: string;
  dateRange: string;
  editorNote: string;
  readTimeTotal: string;
  isLiveGenerated?: boolean;
  updatedAt: string;
  leadItemId: string;
  items: DispatchItem[];
  sourceCoverageCount: number;
  weekKey?: string;
  releaseType?: 'weekly' | 'preview';
}

export interface PythonRepoStatus {
  fullName: string;
  name: string;
  description: string;
  url: string;
  stars: number;
  forks: number;
  openIssues: number;
  language: 'Python';
  pushedAt: string;
  archived: boolean;
  topics: string[];
  license: string;
  latestRelease?: string;
  watched: boolean;
  category: 'Core Watchlist' | 'Weekly Trending' | 'Benchmark Suite';
  notes: string;
}

export interface LivePaperItem {
  id: string;
  title: string;
  summary: string;
  authors: string;
  published: string;
  url: string;
  source: 'arXiv' | 'HF Daily Papers';
  category: string;
  upvotes?: number;
  arxivId?: string;
}

export interface SourceEntry {
  id: string;
  name: string;
  group:
    | 'papers'
    | 'conferences-research'
    | 'benchmarks'
    | 'newsletters'
    | 'blogs'
    | 'podcasts-video'
    | 'conferences-practitioner'
    | 'code'
    | 'communities'
    | 'learning';
  cadence: string;
  description: string;
  url: string;
  slideOrigin: 1 | 2 | 3;
  focusTag: string;
  isPythonSpecific?: boolean;
  repoHandle?: string;
}

export interface HeuristicAuditResult {
  claimSummary: string;
  verifiedSplit: { status: 'pass' | 'warn' | 'missing'; explanation: string };
  releasedTraces: { status: 'pass' | 'warn' | 'missing'; explanation: string };
  costPerTask: { status: 'pass' | 'warn' | 'missing'; explanation: string };
  verdict: string;
  questionsToAsk: string[];
}

export interface LabReviewResult {
  summary: string;
  strengths: string[];
  issues: string[];
  suggestedFix: string;
  costAndTraceAdvice: string;
}

export interface NewspaperItem {
  id: string;
  outlet: 'Financial Times' | 'Wall Street Journal' | 'The Economist' | 'New York Times' | 'The Guardian' | 'BBC News';
  title: string;
  summary: string;
  url: string;
  published: string;
  aiScore: number;
}

export interface PerspectiveItem {
  id: string;
  institution: 'Harvard' | 'Wharton' | 'MIT' | 'Berkeley';
  sourceLabel: string;
  title: string;
  summary: string;
  authors?: string;
  url: string;
  published: string;
  aiScore: number;
}

export type InnovationTrack =
  | 'eco-friendly'
  | 'bonsai-lowbit'
  | 'rl-lowcost'
  | 'system-models';

export interface InnovationPaperItem {
  id: string;
  title: string;
  summary: string;
  authors: string;
  published: string;
  url: string;
  arxivId?: string;
  category: string;
  track: InnovationTrack;
  ecoPriority: boolean;
  ecoScore: number;
  relevanceScore: number;
  matchedSignals: string[];
  rationale: string;
}

export type ApplicationLens = 'deployment' | 'pnl' | 'hr';

export interface ApplicationItem {
  id: string;
  sourceLabel: string;
  title: string;
  summary: string;
  url: string;
  published: string;
  lens: ApplicationLens;
  secondaryLenses: ApplicationLens[];
  sector: string;
  matchedSignals: string[];
  pnlImpact?: string;
  hrImpact?: string;
  relevanceScore: number;
}

export interface WeeklyScheduleMeta {
  cadence: 'weekly-monday';
  releaseLabel: string;
  currentWeekKey: string;
  nextReleaseAt: string;
  currentWeekStored: boolean;
  activeWeeklyLimit: number;
  totalEditionsCount: number;
  archivedEditionsCount: number;
}

export interface SyncMeta {
  lastSyncedAt: string | null;
  sourcesStatus: Record<string, boolean>;
  engine: 'DuckDB';
  mode: 'source-verbatim';
  schedule?: WeeklyScheduleMeta;
}

export interface WorkspaceSnapshot {
  editions: Edition[];
  readIds: string[];
  bookmarkIds: string[];
  checkedSourceIds: string[];
  sources: Array<SourceEntry & { checked: boolean }>;
  repos: PythonRepoStatus[];
  papers: LivePaperItem[];
  dailyNews: NewspaperItem[];
  perspectives: PerspectiveItem[];
  innovationPapers: InnovationPaperItem[];
  applications: ApplicationItem[];
  syncMeta: SyncMeta;
}

export type RoundupGranularity = 'yearly' | 'quarterly';

export interface RoundupPeriodMeta {
  key: string;
  granularity: RoundupGranularity;
  year: number;
  quarter?: 1 | 2 | 3 | 4;
  label: string;
  dateRange: string;
  cachedCount: number;
  totalMatches: number;
  fetchedAt: string | null;
}

export interface RoundupPaperItem {
  id: string;
  periodKey: string;
  title: string;
  summary: string;
  authors: string;
  published: string;
  url: string;
  arxivId?: string;
  category: string;
}

export interface ArchiveRoundup {
  period: RoundupPeriodMeta;
  papers: RoundupPaperItem[];
  source: 'live+duckdb' | 'duckdb';
}

export interface ConsolidatedStackItem {
  title: string;
  sourceName: string;
  sourceUrl: string;
  category: ItemCategory;
  publishedDate: string;
  issueNumber: number;
}

export interface ConsolidatedStack {
  periodKey: string;
  granularity: RoundupGranularity;
  year: number;
  quarter?: 1 | 2 | 3 | 4;
  label: string;
  status: 'consolidated' | 'accumulating';
  editionCount: number;
  itemCount: number;
  leadHeadline: string;
  editionIds: string[];
  topItems: ConsolidatedStackItem[];
  consolidatedAt: string | null;
}

export type AnalyticsEventType =
  | 'session_start'
  | 'page_view'
  | 'article_read'
  | 'article_save'
  | 'outbound_click'
  | 'lab_review'
  | 'heuristic_audit'
  | 'archive_query'
  | 'sync_trigger'
  | 'search';

export interface FunnelStep {
  key: string;
  label: string;
  description: string;
  visitors: number;
  conversionFromTop: number;
  conversionFromPrev: number;
}

export interface AnalyticsDailyPoint {
  date: string;
  visitors: number;
  sessions: number;
  pageViews: number;
}

export interface AnalyticsBreakdownItem {
  name: string;
  count: number;
  visitors: number;
}

export interface AnalyticsSummary {
  days: number;
  generatedAt: string;
  totals: {
    uniqueVisitors: number;
    returningVisitors: number;
    activeToday: number;
    sessions: number;
    pageViews: number;
    totalEvents: number;
    reads: number;
    saves: number;
    outboundClicks: number;
  };
  funnel: FunnelStep[];
  daily: AnalyticsDailyPoint[];
  topViews: AnalyticsBreakdownItem[];
  topEvents: AnalyticsBreakdownItem[];
  topReferrers: AnalyticsBreakdownItem[];
  adminProtected: boolean;
}



