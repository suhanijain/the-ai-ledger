import { DuckDBInstance, type DuckDBConnection } from '@duckdb/node-api';
import fs from 'fs';
import path from 'path';
import { SOURCES_CATALOG } from '../shared/sourcesCatalog';
import type {
  AnalyticsBreakdownItem,
  AnalyticsDailyPoint,
  AnalyticsEventType,
  AnalyticsSummary,
  ApplicationItem,
  ApplicationLens,
  ConsolidatedStack,
  ConsolidatedStackItem,
  DispatchItem,
  Edition,
  FunnelStep,
  HeuristicCheck,
  ImageKey,
  InnovationPaperItem,
  InnovationTrack,
  ItemCategory,
  LivePaperItem,
  NewspaperItem,
  PerspectiveItem,
  PythonRepoStatus,
  RoundupGranularity,
  RoundupPaperItem,
  SourceEntry,
  SyncMeta,
  WorkspaceSnapshot,
} from '../shared/types';
import {
  ACTIVE_WEEKLY_WINDOW,
  getCurrentMondaySlot,
  getEditionYearQuarter,
  isQuarterClosed,
  isYearClosed,
} from './schedule';

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.resolve(DATA_DIR, 'agentic_ai.duckdb');

let dbPromise: Promise<{ instance: DuckDBInstance; conn: DuckDBConnection }> | null = null;

function assertConfinedPath(targetPath: string): void {
  const resolved = path.resolve(targetPath);
  const baseDir = path.dirname(DB_FILE);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== DB_FILE) {
    throw new Error('Invalid database path.');
  }
}

async function getDb(): Promise<DuckDBConnection> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const dbDir = path.dirname(DB_FILE);
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
      }
      assertConfinedPath(DB_FILE);
      const instance = await DuckDBInstance.create(DB_FILE);
      const conn = await instance.connect();
      await initSchema(conn);
      return { instance, conn };
    })();
  }
  const { conn } = await dbPromise;
  return conn;
}

export async function closeDatabase(): Promise<void> {
  if (!dbPromise) return;
  try {
    const { conn, instance } = await dbPromise;
    await conn.run('CHECKPOINT;');
    conn.closeSync?.();
    instance.closeSync?.();
  } catch (err) {
    console.error('Error checkpointing/closing DuckDB:', err);
  } finally {
    dbPromise = null;
  }
}

export function getDatabaseFilePath(): string {
  return DB_FILE;
}

async function initSchema(conn: DuckDBConnection): Promise<void> {
  await conn.run(`
    CREATE TABLE IF NOT EXISTS editions (
      id VARCHAR PRIMARY KEY,
      issue_number INTEGER NOT NULL,
      title VARCHAR NOT NULL,
      subtitle VARCHAR NOT NULL,
      published_date VARCHAR NOT NULL,
      date_range VARCHAR NOT NULL,
      editor_note VARCHAR NOT NULL,
      read_time_total VARCHAR NOT NULL,
      is_live_generated BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at VARCHAR NOT NULL,
      lead_item_id VARCHAR NOT NULL,
      source_coverage_count INTEGER NOT NULL DEFAULT 0,
      week_key VARCHAR
    );
  `);
  await conn.run(`ALTER TABLE editions ADD COLUMN IF NOT EXISTS week_key VARCHAR;`);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS dispatch_items (
      id VARCHAR PRIMARY KEY,
      edition_id VARCHAR NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      title VARCHAR NOT NULL,
      category VARCHAR NOT NULL,
      source_name VARCHAR NOT NULL,
      source_url VARCHAR NOT NULL,
      published_date VARCHAR NOT NULL,
      read_time VARCHAR NOT NULL,
      summary VARCHAR NOT NULL,
      why_it_matters VARCHAR NOT NULL,
      arxiv_id VARCHAR,
      venue VARCHAR,
      authors VARCHAR,
      duration VARCHAR,
      python_repo_json VARCHAR,
      heuristic_json VARCHAR,
      key_takeaways_json VARCHAR,
      tags_json VARCHAR NOT NULL DEFAULT '[]',
      featured BOOLEAN NOT NULL DEFAULT FALSE,
      image_key VARCHAR
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS user_state (
      item_id VARCHAR PRIMARY KEY,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      is_saved BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS visitor_item_state (
      visitor_id VARCHAR NOT NULL,
      item_id VARCHAR NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      is_saved BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at VARCHAR NOT NULL,
      PRIMARY KEY (visitor_id, item_id)
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS visitor_source_state (
      visitor_id VARCHAR NOT NULL,
      source_id VARCHAR NOT NULL,
      checked BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at VARCHAR NOT NULL,
      PRIMARY KEY (visitor_id, source_id)
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS sources (
      id VARCHAR PRIMARY KEY,
      name VARCHAR NOT NULL,
      group_key VARCHAR NOT NULL,
      cadence VARCHAR NOT NULL,
      description VARCHAR NOT NULL,
      url VARCHAR NOT NULL,
      slide_origin INTEGER NOT NULL,
      focus_tag VARCHAR NOT NULL,
      is_python_specific BOOLEAN NOT NULL DEFAULT FALSE,
      repo_handle VARCHAR,
      checked BOOLEAN NOT NULL DEFAULT FALSE
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS python_repos_cache (
      full_name VARCHAR PRIMARY KEY,
      name VARCHAR NOT NULL,
      description VARCHAR NOT NULL,
      url VARCHAR NOT NULL,
      stars INTEGER NOT NULL DEFAULT 0,
      forks INTEGER NOT NULL DEFAULT 0,
      open_issues INTEGER NOT NULL DEFAULT 0,
      pushed_at VARCHAR NOT NULL,
      archived BOOLEAN NOT NULL DEFAULT FALSE,
      topics_json VARCHAR NOT NULL DEFAULT '[]',
      license VARCHAR NOT NULL,
      latest_release VARCHAR,
      watched BOOLEAN NOT NULL DEFAULT FALSE,
      category VARCHAR NOT NULL,
      notes VARCHAR NOT NULL,
      fetched_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS live_papers_cache (
      id VARCHAR PRIMARY KEY,
      title VARCHAR NOT NULL,
      summary VARCHAR NOT NULL,
      authors VARCHAR NOT NULL,
      published VARCHAR NOT NULL,
      url VARCHAR NOT NULL,
      source VARCHAR NOT NULL,
      category VARCHAR NOT NULL,
      upvotes INTEGER,
      arxiv_id VARCHAR,
      fetched_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS daily_news_cache (
      id VARCHAR PRIMARY KEY,
      outlet VARCHAR NOT NULL,
      title VARCHAR NOT NULL,
      summary VARCHAR NOT NULL,
      url VARCHAR NOT NULL,
      published VARCHAR NOT NULL,
      ai_score INTEGER NOT NULL DEFAULT 0,
      fetched_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS perspectives_cache (
      id VARCHAR PRIMARY KEY,
      institution VARCHAR NOT NULL,
      source_label VARCHAR NOT NULL,
      title VARCHAR NOT NULL,
      summary VARCHAR NOT NULL,
      authors VARCHAR,
      url VARCHAR NOT NULL,
      published VARCHAR NOT NULL,
      ai_score INTEGER NOT NULL DEFAULT 0,
      fetched_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS innovation_papers_cache (
      id VARCHAR PRIMARY KEY,
      title VARCHAR NOT NULL,
      summary VARCHAR NOT NULL,
      authors VARCHAR NOT NULL,
      published VARCHAR NOT NULL,
      url VARCHAR NOT NULL,
      arxiv_id VARCHAR,
      category VARCHAR NOT NULL,
      track VARCHAR NOT NULL,
      eco_priority BOOLEAN NOT NULL DEFAULT FALSE,
      eco_score INTEGER NOT NULL DEFAULT 0,
      relevance_score INTEGER NOT NULL DEFAULT 0,
      matched_signals_json VARCHAR NOT NULL DEFAULT '[]',
      rationale VARCHAR NOT NULL,
      fetched_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS applications_cache (
      id VARCHAR PRIMARY KEY,
      source_label VARCHAR NOT NULL,
      title VARCHAR NOT NULL,
      summary VARCHAR NOT NULL,
      url VARCHAR NOT NULL,
      published VARCHAR NOT NULL,
      lens VARCHAR NOT NULL,
      secondary_lenses_json VARCHAR NOT NULL DEFAULT '[]',
      sector VARCHAR NOT NULL,
      matched_signals_json VARCHAR NOT NULL DEFAULT '[]',
      pnl_impact VARCHAR,
      hr_impact VARCHAR,
      relevance_score INTEGER NOT NULL DEFAULT 0,
      fetched_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS archive_roundups (
      id VARCHAR PRIMARY KEY,
      period_key VARCHAR NOT NULL,
      granularity VARCHAR NOT NULL,
      year INTEGER NOT NULL,
      quarter INTEGER,
      title VARCHAR NOT NULL,
      summary VARCHAR NOT NULL,
      authors VARCHAR NOT NULL,
      published VARCHAR NOT NULL,
      url VARCHAR NOT NULL,
      arxiv_id VARCHAR,
      category VARCHAR NOT NULL,
      total_matches INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      fetched_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS sync_meta (
      key VARCHAR PRIMARY KEY,
      value VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS consolidated_stacks (
      period_key VARCHAR PRIMARY KEY,
      granularity VARCHAR NOT NULL,
      year INTEGER NOT NULL,
      quarter INTEGER,
      label VARCHAR NOT NULL,
      edition_count INTEGER NOT NULL DEFAULT 0,
      item_count INTEGER NOT NULL DEFAULT 0,
      lead_headline VARCHAR NOT NULL,
      edition_ids_json VARCHAR NOT NULL DEFAULT '[]',
      top_items_json VARCHAR NOT NULL DEFAULT '[]',
      consolidated_at VARCHAR NOT NULL
    );
  `);

  await conn.run(`
    CREATE TABLE IF NOT EXISTS analytics_events (
      id VARCHAR PRIMARY KEY,
      visitor_id VARCHAR NOT NULL,
      session_id VARCHAR NOT NULL,
      event_type VARCHAR NOT NULL,
      view_name VARCHAR,
      target_id VARCHAR,
      referrer VARCHAR,
      created_at VARCHAR NOT NULL
    );
  `);

  // Seed source registry (URLs & names from user's 3 reference slides) once if empty
  const srcCountRes = await conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM sources');
  const srcCount = Number(srcCountRes.getRowObjects()[0]?.cnt ?? 0);
  if (srcCount === 0) {
    for (const s of SOURCES_CATALOG) {
      await conn.run(
        `INSERT OR IGNORE INTO sources
         (id, name, group_key, cadence, description, url, slide_origin, focus_tag, is_python_specific, repo_handle, checked)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE)`,
        [
          s.id,
          s.name,
          s.group,
          s.cadence,
          s.description,
          s.url,
          s.slideOrigin,
          s.focusTag,
          Boolean(s.isPythonSpecific),
          s.repoHandle ?? null,
        ]
      );
    }
  }
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function getEditionCount(): Promise<number> {
  const conn = await getDb();
  const res = await conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM editions');
  return Number(res.getRowObjects()[0]?.cnt ?? 0);
}

export async function getNextIssueNumber(): Promise<number> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT COALESCE(MAX(issue_number), 0) AS max_issue FROM editions'
  );
  return Number(res.getRowObjects()[0]?.max_issue ?? 0) + 1;
}

export async function hasEditionForMondaySlot(
  weekKey: string,
  slotReleaseAtIso: string
): Promise<boolean> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    `SELECT id FROM editions WHERE week_key = ? OR updated_at >= ? LIMIT 1`,
    [weekKey, slotReleaseAtIso]
  );
  return res.getRowObjects().length > 0;
}

export async function saveEditionToDb(edition: Edition): Promise<boolean> {
  // On-demand previews are never persisted in DuckDB.
  if (edition.releaseType === 'preview') {
    return false;
  }

  const conn = await getDb();
  const existing = await conn.runAndReadAll(
    edition.weekKey
      ? 'SELECT id FROM editions WHERE id = ? OR week_key = ? LIMIT 1'
      : 'SELECT id FROM editions WHERE id = ? LIMIT 1',
    edition.weekKey ? [edition.id, edition.weekKey] : [edition.id]
  );
  if (existing.getRowObjects().length > 0) {
    // Released weekly editions are immutable and strictly one-per-Monday-slot.
    return false;
  }

  await conn.run(
    `INSERT INTO editions
     (id, issue_number, title, subtitle, published_date, date_range, editor_note, read_time_total, is_live_generated, updated_at, lead_item_id, source_coverage_count, week_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      edition.id,
      edition.issueNumber,
      edition.title,
      edition.subtitle,
      edition.publishedDate,
      edition.dateRange,
      edition.editorNote,
      edition.readTimeTotal,
      Boolean(edition.isLiveGenerated),
      edition.updatedAt,
      edition.leadItemId,
      edition.sourceCoverageCount,
      edition.weekKey ?? null,
    ]
  );

  for (let i = 0; i < edition.items.length; i++) {
    const item = edition.items[i];
    await conn.run(
      `INSERT OR REPLACE INTO dispatch_items
       (id, edition_id, sort_order, title, category, source_name, source_url, published_date, read_time, summary, why_it_matters, arxiv_id, venue, authors, duration, python_repo_json, heuristic_json, key_takeaways_json, tags_json, featured, image_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        edition.id,
        i,
        item.title,
        item.category,
        item.sourceName,
        item.sourceUrl,
        item.publishedDate,
        item.readTime,
        item.summary,
        item.whyItMatters,
        item.arxivId ?? null,
        item.venue ?? null,
        item.authors ?? null,
        item.duration ?? null,
        item.pythonRepo ? JSON.stringify(item.pythonRepo) : null,
        item.heuristic ? JSON.stringify(item.heuristic) : null,
        item.keyTakeaways ? JSON.stringify(item.keyTakeaways) : null,
        JSON.stringify(item.tags ?? []),
        Boolean(item.featured),
        item.imageKey ?? null,
      ]
    );
  }
  return true;
}

export async function getAllEditionsFromDb(): Promise<Edition[]> {
  const conn = await getDb();
  const edRes = await conn.runAndReadAll(
    'SELECT * FROM editions ORDER BY issue_number DESC'
  );
  const edRows = edRes.getRowObjects();
  if (edRows.length === 0) return [];

  const itemsRes = await conn.runAndReadAll(
    'SELECT * FROM dispatch_items ORDER BY edition_id, sort_order ASC'
  );
  const itemRows = itemsRes.getRowObjects();

  const itemsByEdition = new Map<string, DispatchItem[]>();
  for (const r of itemRows) {
    const edId = String(r.edition_id);
    const list = itemsByEdition.get(edId) ?? [];
    list.push({
      id: String(r.id),
      title: String(r.title),
      category: String(r.category) as ItemCategory,
      sourceName: String(r.source_name),
      sourceUrl: String(r.source_url),
      publishedDate: String(r.published_date),
      readTime: String(r.read_time),
      summary: String(r.summary),
      whyItMatters: String(r.why_it_matters),
      arxivId: r.arxiv_id ? String(r.arxiv_id) : undefined,
      venue: r.venue ? String(r.venue) : undefined,
      authors: r.authors ? String(r.authors) : undefined,
      duration: r.duration ? String(r.duration) : undefined,
      pythonRepo: safeParseJson<DispatchItem['pythonRepo'] | undefined>(
        r.python_repo_json,
        undefined
      ),
      heuristic: safeParseJson<HeuristicCheck | undefined>(r.heuristic_json, undefined),
      keyTakeaways: safeParseJson<string[] | undefined>(r.key_takeaways_json, undefined),
      tags: safeParseJson<string[]>(r.tags_json, []),
      featured: Boolean(r.featured),
      imageKey: r.image_key ? (String(r.image_key) as ImageKey) : undefined,
    });
    itemsByEdition.set(edId, list);
  }

  return edRows.map((e) => ({
    id: String(e.id),
    issueNumber: Number(e.issue_number),
    title: String(e.title),
    subtitle: String(e.subtitle),
    publishedDate: String(e.published_date),
    dateRange: String(e.date_range),
    editorNote: String(e.editor_note),
    readTimeTotal: String(e.read_time_total),
    isLiveGenerated: Boolean(e.is_live_generated),
    updatedAt: String(e.updated_at),
    leadItemId: String(e.lead_item_id),
    sourceCoverageCount: Number(e.source_coverage_count ?? 0),
    weekKey: e.week_key ? String(e.week_key) : undefined,
    releaseType: 'weekly',
    items: itemsByEdition.get(String(e.id)) ?? [],
  }));
}

export async function getEditionByIdFromDb(id: string): Promise<Edition | null> {
  const all = await getAllEditionsFromDb();
  return all.find((e) => e.id === id) ?? null;
}

export async function getUserStateFromDb(visitorId = 'default'): Promise<{
  readIds: string[];
  bookmarkIds: string[];
  checkedSourceIds: string[];
}> {
  const conn = await getDb();
  const stateRes = await conn.runAndReadAll(
    'SELECT item_id, is_read, is_saved FROM visitor_item_state WHERE visitor_id = ?',
    [visitorId]
  );
  const readIds: string[] = [];
  const bookmarkIds: string[] = [];
  for (const row of stateRes.getRowObjects()) {
    const itemId = String(row.item_id);
    if (Boolean(row.is_read)) readIds.push(itemId);
    if (Boolean(row.is_saved)) bookmarkIds.push(itemId);
  }

  const srcRes = await conn.runAndReadAll(
    'SELECT source_id FROM visitor_source_state WHERE visitor_id = ? AND checked = TRUE',
    [visitorId]
  );
  const checkedSourceIds = srcRes.getRowObjects().map((r) => String(r.source_id));

  return { readIds, bookmarkIds, checkedSourceIds };
}

export async function upsertItemState(
  itemId: string,
  updates: { isRead?: boolean; isSaved?: boolean },
  visitorId = 'default'
): Promise<{ readIds: string[]; bookmarkIds: string[]; checkedSourceIds: string[] }> {
  const conn = await getDb();
  const existingRes = await conn.runAndReadAll(
    'SELECT is_read, is_saved FROM visitor_item_state WHERE visitor_id = ? AND item_id = ?',
    [visitorId, itemId]
  );
  const prev = existingRes.getRowObjects()[0];
  const isRead = updates.isRead !== undefined ? updates.isRead : Boolean(prev?.is_read);
  const isSaved = updates.isSaved !== undefined ? updates.isSaved : Boolean(prev?.is_saved);

  await conn.run(
    `INSERT OR REPLACE INTO visitor_item_state (visitor_id, item_id, is_read, is_saved, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [visitorId, itemId, isRead, isSaved, new Date().toISOString()]
  );
  return getUserStateFromDb(visitorId);
}

export async function markManyItemsRead(
  itemIds: string[],
  visitorId = 'default'
): Promise<{ readIds: string[]; bookmarkIds: string[]; checkedSourceIds: string[] }> {
  const conn = await getDb();
  const now = new Date().toISOString();
  for (const id of itemIds) {
    const existingRes = await conn.runAndReadAll(
      'SELECT is_saved FROM visitor_item_state WHERE visitor_id = ? AND item_id = ?',
      [visitorId, id]
    );
    const isSaved = Boolean(existingRes.getRowObjects()[0]?.is_saved);
    await conn.run(
      `INSERT OR REPLACE INTO visitor_item_state (visitor_id, item_id, is_read, is_saved, updated_at)
       VALUES (?, ?, TRUE, ?, ?)`,
      [visitorId, id, isSaved, now]
    );
  }
  return getUserStateFromDb(visitorId);
}

export async function getSourcesFromDb(
  visitorId = 'default'
): Promise<Array<SourceEntry & { checked: boolean }>> {
  const conn = await getDb();
  const [res, checkedRes] = await Promise.all([
    conn.runAndReadAll('SELECT * FROM sources ORDER BY slide_origin, group_key, name'),
    conn.runAndReadAll(
      'SELECT source_id FROM visitor_source_state WHERE visitor_id = ? AND checked = TRUE',
      [visitorId]
    ),
  ]);
  const checkedSet = new Set(checkedRes.getRowObjects().map((r) => String(r.source_id)));
  return res.getRowObjects().map((r) => ({
    id: String(r.id),
    name: String(r.name),
    group: String(r.group_key) as SourceEntry['group'],
    cadence: String(r.cadence),
    description: String(r.description),
    url: String(r.url),
    slideOrigin: Number(r.slide_origin) as 1 | 2 | 3,
    focusTag: String(r.focus_tag),
    isPythonSpecific: Boolean(r.is_python_specific),
    repoHandle: r.repo_handle ? String(r.repo_handle) : undefined,
    checked: checkedSet.has(String(r.id)),
  }));
}

export async function toggleSourceChecked(id: string, visitorId = 'default'): Promise<string[]> {
  const conn = await getDb();
  const existingRes = await conn.runAndReadAll(
    'SELECT checked FROM visitor_source_state WHERE visitor_id = ? AND source_id = ?',
    [visitorId, id]
  );
  const nextChecked = !Boolean(existingRes.getRowObjects()[0]?.checked);
  await conn.run(
    `INSERT OR REPLACE INTO visitor_source_state (visitor_id, source_id, checked, updated_at)
     VALUES (?, ?, ?, ?)`,
    [visitorId, id, nextChecked, new Date().toISOString()]
  );
  const res = await conn.runAndReadAll(
    'SELECT source_id FROM visitor_source_state WHERE visitor_id = ? AND checked = TRUE',
    [visitorId]
  );
  return res.getRowObjects().map((r) => String(r.source_id));
}

export async function savePythonReposCache(repos: PythonRepoStatus[]): Promise<void> {
  if (repos.length === 0) return;
  const conn = await getDb();
  const now = new Date().toISOString();
  for (const r of repos) {
    await conn.run(
      `INSERT OR REPLACE INTO python_repos_cache
       (full_name, name, description, url, stars, forks, open_issues, pushed_at, archived, topics_json, license, latest_release, watched, category, notes, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.fullName,
        r.name,
        r.description,
        r.url,
        r.stars,
        r.forks,
        r.openIssues,
        r.pushedAt,
        Boolean(r.archived),
        JSON.stringify(r.topics ?? []),
        r.license,
        r.latestRelease ?? null,
        Boolean(r.watched),
        r.category,
        r.notes,
        now,
      ]
    );
  }
}

export async function getPythonReposCache(): Promise<{
  repos: PythonRepoStatus[];
  fetchedAt: string | null;
}> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT * FROM python_repos_cache ORDER BY watched DESC, stars DESC'
  );
  const rows = res.getRowObjects();
  const repos: PythonRepoStatus[] = rows.map((r) => ({
    fullName: String(r.full_name),
    name: String(r.name),
    description: String(r.description),
    url: String(r.url),
    stars: Number(r.stars),
    forks: Number(r.forks),
    openIssues: Number(r.open_issues),
    language: 'Python',
    pushedAt: String(r.pushed_at),
    archived: Boolean(r.archived),
    topics: safeParseJson<string[]>(r.topics_json, []),
    license: String(r.license),
    latestRelease: r.latest_release ? String(r.latest_release) : undefined,
    watched: Boolean(r.watched),
    category: String(r.category) as PythonRepoStatus['category'],
    notes: String(r.notes),
  }));
  const fetchedAt = rows[0]?.fetched_at ? String(rows[0].fetched_at) : null;
  return { repos, fetchedAt };
}

export async function saveLivePapersCache(papers: LivePaperItem[]): Promise<void> {
  if (papers.length === 0) return;
  const conn = await getDb();
  const now = new Date().toISOString();
  for (const p of papers) {
    await conn.run(
      `INSERT OR REPLACE INTO live_papers_cache
       (id, title, summary, authors, published, url, source, category, upvotes, arxiv_id, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        p.title,
        p.summary,
        p.authors,
        p.published,
        p.url,
        p.source,
        p.category,
        p.upvotes ?? null,
        p.arxivId ?? null,
        now,
      ]
    );
  }
}

export async function getLivePapersCache(): Promise<{
  papers: LivePaperItem[];
  fetchedAt: string | null;
}> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT * FROM live_papers_cache ORDER BY published DESC, source ASC LIMIT 24'
  );
  const rows = res.getRowObjects();
  const papers: LivePaperItem[] = rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    summary: String(r.summary),
    authors: String(r.authors),
    published: String(r.published),
    url: String(r.url),
    source: String(r.source) as LivePaperItem['source'],
    category: String(r.category),
    upvotes: r.upvotes !== null && r.upvotes !== undefined ? Number(r.upvotes) : undefined,
    arxivId: r.arxiv_id ? String(r.arxiv_id) : undefined,
  }));
  const fetchedAt = rows[0]?.fetched_at ? String(rows[0].fetched_at) : null;
  return { papers, fetchedAt };
}

export async function saveDailyNewsCache(items: NewspaperItem[]): Promise<void> {
  if (items.length === 0) return;
  const conn = await getDb();
  const now = new Date().toISOString();
  await conn.run('DELETE FROM daily_news_cache');
  for (const item of items) {
    await conn.run(
      `INSERT OR REPLACE INTO daily_news_cache
       (id, outlet, title, summary, url, published, ai_score, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.outlet,
        item.title,
        item.summary,
        item.url,
        item.published,
        item.aiScore,
        now,
      ]
    );
  }
}

export async function getDailyNewsCache(): Promise<{
  items: NewspaperItem[];
  fetchedAt: string | null;
}> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT * FROM daily_news_cache ORDER BY ai_score DESC, published DESC LIMIT 40'
  );
  const rows = res.getRowObjects();
  const items: NewspaperItem[] = rows.map((r) => ({
    id: String(r.id),
    outlet: String(r.outlet) as NewspaperItem['outlet'],
    title: String(r.title),
    summary: String(r.summary),
    url: String(r.url),
    published: String(r.published),
    aiScore: Number(r.ai_score ?? 0),
  }));
  const fetchedAt = rows[0]?.fetched_at ? String(rows[0].fetched_at) : null;
  return { items, fetchedAt };
}

export async function savePerspectivesCache(items: PerspectiveItem[]): Promise<void> {
  if (items.length === 0) return;
  const conn = await getDb();
  const now = new Date().toISOString();
  await conn.run('DELETE FROM perspectives_cache');
  for (const item of items) {
    await conn.run(
      `INSERT OR REPLACE INTO perspectives_cache
       (id, institution, source_label, title, summary, authors, url, published, ai_score, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.institution,
        item.sourceLabel,
        item.title,
        item.summary,
        item.authors ?? null,
        item.url,
        item.published,
        item.aiScore,
        now,
      ]
    );
  }
}

export async function getPerspectivesCache(): Promise<{
  items: PerspectiveItem[];
  fetchedAt: string | null;
}> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT * FROM perspectives_cache ORDER BY ai_score DESC, published DESC LIMIT 40'
  );
  const rows = res.getRowObjects();
  const items: PerspectiveItem[] = rows.map((r) => ({
    id: String(r.id),
    institution: String(r.institution) as PerspectiveItem['institution'],
    sourceLabel: String(r.source_label),
    title: String(r.title),
    summary: String(r.summary),
    authors: r.authors ? String(r.authors) : undefined,
    url: String(r.url),
    published: String(r.published),
    aiScore: Number(r.ai_score ?? 0),
  }));
  const fetchedAt = rows[0]?.fetched_at ? String(rows[0].fetched_at) : null;
  return { items, fetchedAt };
}

export async function saveInnovationPapersCache(papers: InnovationPaperItem[]): Promise<void> {
  if (papers.length === 0) return;
  const conn = await getDb();
  const now = new Date().toISOString();
  await conn.run('DELETE FROM innovation_papers_cache');
  for (const p of papers) {
    await conn.run(
      `INSERT OR REPLACE INTO innovation_papers_cache
       (id, title, summary, authors, published, url, arxiv_id, category, track, eco_priority, eco_score, relevance_score, matched_signals_json, rationale, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.id,
        p.title,
        p.summary,
        p.authors,
        p.published,
        p.url,
        p.arxivId ?? null,
        p.category,
        p.track,
        Boolean(p.ecoPriority),
        p.ecoScore,
        p.relevanceScore,
        JSON.stringify(p.matchedSignals ?? []),
        p.rationale,
        now,
      ]
    );
  }
}

export async function getInnovationPapersCache(): Promise<{
  papers: InnovationPaperItem[];
  fetchedAt: string | null;
}> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT * FROM innovation_papers_cache ORDER BY eco_priority DESC, eco_score DESC, relevance_score DESC, published DESC LIMIT 40'
  );
  const rows = res.getRowObjects();
  const papers: InnovationPaperItem[] = rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    summary: String(r.summary),
    authors: String(r.authors),
    published: String(r.published),
    url: String(r.url),
    arxivId: r.arxiv_id ? String(r.arxiv_id) : undefined,
    category: String(r.category),
    track: String(r.track) as InnovationTrack,
    ecoPriority: Boolean(r.eco_priority),
    ecoScore: Number(r.eco_score ?? 0),
    relevanceScore: Number(r.relevance_score ?? 0),
    matchedSignals: safeParseJson<string[]>(r.matched_signals_json, []),
    rationale: String(r.rationale),
  }));
  const fetchedAt = rows[0]?.fetched_at ? String(rows[0].fetched_at) : null;
  return { papers, fetchedAt };
}

export async function saveSyncMeta(meta: {
  lastSyncedAt: string;
  sourcesStatus: Record<string, boolean>;
}): Promise<void> {
  const conn = await getDb();
  await conn.run(
    `INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)`,
    ['last_synced_at', meta.lastSyncedAt]
  );
  await conn.run(
    `INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)`,
    ['sources_status', JSON.stringify(meta.sourcesStatus)]
  );
}

export async function getSyncMeta(): Promise<SyncMeta> {
  const conn = await getDb();
  const res = await conn.runAndReadAll('SELECT key, value FROM sync_meta');
  const map = new Map<string, string>();
  for (const row of res.getRowObjects()) {
    map.set(String(row.key), String(row.value));
  }
  return {
    lastSyncedAt: map.get('last_synced_at') ?? null,
    sourcesStatus: safeParseJson<Record<string, boolean>>(map.get('sources_status'), {}),
    engine: 'DuckDB',
    mode: 'source-verbatim',
  };
}

export async function saveApplicationsCache(items: ApplicationItem[]): Promise<void> {
  if (items.length === 0) return;
  const conn = await getDb();
  const now = new Date().toISOString();
  await conn.run('DELETE FROM applications_cache');
  for (const item of items) {
    await conn.run(
      `INSERT OR REPLACE INTO applications_cache
       (id, source_label, title, summary, url, published, lens, secondary_lenses_json, sector, matched_signals_json, pnl_impact, hr_impact, relevance_score, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.sourceLabel,
        item.title,
        item.summary,
        item.url,
        item.published,
        item.lens,
        JSON.stringify(item.secondaryLenses ?? []),
        item.sector,
        JSON.stringify(item.matchedSignals ?? []),
        item.pnlImpact ?? null,
        item.hrImpact ?? null,
        item.relevanceScore,
        now,
      ]
    );
  }
}

export async function getApplicationsCache(): Promise<{
  items: ApplicationItem[];
  fetchedAt: string | null;
}> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT * FROM applications_cache ORDER BY relevance_score DESC, published DESC LIMIT 50'
  );
  const rows = res.getRowObjects();
  const items: ApplicationItem[] = rows.map((r) => ({
    id: String(r.id),
    sourceLabel: String(r.source_label),
    title: String(r.title),
    summary: String(r.summary),
    url: String(r.url),
    published: String(r.published),
    lens: String(r.lens) as ApplicationLens,
    secondaryLenses: safeParseJson<ApplicationLens[]>(r.secondary_lenses_json, []),
    sector: String(r.sector),
    matchedSignals: safeParseJson<string[]>(r.matched_signals_json, []),
    pnlImpact: r.pnl_impact ? String(r.pnl_impact) : undefined,
    hrImpact: r.hr_impact ? String(r.hr_impact) : undefined,
    relevanceScore: Number(r.relevance_score ?? 0),
  }));
  const fetchedAt = rows[0]?.fetched_at ? String(rows[0].fetched_at) : null;
  return { items, fetchedAt };
}

export async function getWorkspaceSnapshotFromDb(
  visitorId = 'default'
): Promise<WorkspaceSnapshot> {
  const [
    editions,
    userState,
    sources,
    reposCache,
    papersCache,
    newsCache,
    perspectivesCache,
    innovationCache,
    applicationsCache,
    syncMeta,
  ] = await Promise.all([
    getAllEditionsFromDb(),
    getUserStateFromDb(visitorId),
    getSourcesFromDb(visitorId),
    getPythonReposCache(),
    getLivePapersCache(),
    getDailyNewsCache(),
    getPerspectivesCache(),
    getInnovationPapersCache(),
    getApplicationsCache(),
    getSyncMeta(),
  ]);

  const slot = getCurrentMondaySlot();
  const currentWeekStored = editions.some(
    (e) =>
      e.weekKey === slot.weekKey ||
      (!Number.isNaN(Date.parse(e.updatedAt)) &&
        Date.parse(e.updatedAt) >= slot.releaseAt.getTime())
  );

  // Active browsing window surfaces the latest 12 weekly editions;
  // older editions remain permanently preserved in DuckDB archives.
  const activeEditions = editions.slice(0, ACTIVE_WEEKLY_WINDOW);
  const archivedEditionsCount = Math.max(0, editions.length - activeEditions.length);

  return {
    editions: activeEditions,
    readIds: userState.readIds,
    bookmarkIds: userState.bookmarkIds,
    checkedSourceIds: userState.checkedSourceIds,
    sources,
    repos: reposCache.repos,
    papers: papersCache.papers,
    dailyNews: newsCache.items,
    perspectives: perspectivesCache.items,
    innovationPapers: innovationCache.papers,
    applications: applicationsCache.items,
    syncMeta: {
      ...syncMeta,
      lastSyncedAt:
        syncMeta.lastSyncedAt ??
        editions[0]?.updatedAt ??
        papersCache.fetchedAt ??
        newsCache.fetchedAt ??
        null,
      schedule: {
        cadence: 'weekly-monday',
        releaseLabel: slot.label,
        currentWeekKey: slot.weekKey,
        nextReleaseAt: slot.nextReleaseAt.toISOString(),
        currentWeekStored,
        activeWeeklyLimit: ACTIVE_WEEKLY_WINDOW,
        totalEditionsCount: editions.length,
        archivedEditionsCount,
      },
    },
  };
}

export async function saveArchiveRoundup(
  periodKey: string,
  granularity: RoundupGranularity,
  year: number,
  quarter: 1 | 2 | 3 | 4 | undefined,
  papers: RoundupPaperItem[],
  totalMatches: number
): Promise<void> {
  const conn = await getDb();
  const now = new Date().toISOString();
  await conn.run('DELETE FROM archive_roundups WHERE period_key = ?', [periodKey]);
  for (let i = 0; i < papers.length; i++) {
    const p = papers[i];
    await conn.run(
      `INSERT OR REPLACE INTO archive_roundups
       (id, period_key, granularity, year, quarter, title, summary, authors, published, url, arxiv_id, category, total_matches, sort_order, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `${periodKey}::${p.id}`,
        periodKey,
        granularity,
        year,
        quarter ?? null,
        p.title,
        p.summary,
        p.authors,
        p.published,
        p.url,
        p.arxivId ?? null,
        p.category,
        totalMatches,
        i,
        now,
      ]
    );
  }
}

export async function getArchiveRoundupFromDb(periodKey: string): Promise<{
  papers: RoundupPaperItem[];
  totalMatches: number;
  fetchedAt: string | null;
}> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT * FROM archive_roundups WHERE period_key = ? ORDER BY sort_order ASC',
    [periodKey]
  );
  const rows = res.getRowObjects();
  const papers: RoundupPaperItem[] = rows.map((r) => ({
    id: String(r.id).replace(`${periodKey}::`, ''),
    periodKey: String(r.period_key),
    title: String(r.title),
    summary: String(r.summary),
    authors: String(r.authors),
    published: String(r.published),
    url: String(r.url),
    arxivId: r.arxiv_id ? String(r.arxiv_id) : undefined,
    category: String(r.category),
  }));
  return {
    papers,
    totalMatches: Number(rows[0]?.total_matches ?? papers.length),
    fetchedAt: rows[0]?.fetched_at ? String(rows[0].fetched_at) : null,
  };
}

export async function getArchivePeriodSummaryMap(): Promise<
  Map<string, { cachedCount: number; totalMatches: number; fetchedAt: string | null }>
> {
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    `SELECT period_key, COUNT(*) AS cnt, MAX(total_matches) AS total_matches, MAX(fetched_at) AS fetched_at
     FROM archive_roundups
     GROUP BY period_key`
  );
  const map = new Map<
    string,
    { cachedCount: number; totalMatches: number; fetchedAt: string | null }
  >();
  for (const r of res.getRowObjects()) {
    map.set(String(r.period_key), {
      cachedCount: Number(r.cnt ?? 0),
      totalMatches: Number(r.total_matches ?? 0),
      fetchedAt: r.fetched_at ? String(r.fetched_at) : null,
    });
  }
  return map;
}

function buildStackFromEditions(
  periodKey: string,
  granularity: RoundupGranularity,
  year: number,
  quarter: 1 | 2 | 3 | 4 | undefined,
  group: Edition[],
  status: 'consolidated' | 'accumulating',
  consolidatedAt: string | null
): ConsolidatedStack {
  const seenUrls = new Set<string>();
  const topItems: ConsolidatedStackItem[] = [];
  let totalItems = 0;

  // Editions are already ordered newest-first (issue_number DESC)
  for (const ed of group) {
    totalItems += ed.items.length;
    for (const item of ed.items) {
      const key = item.sourceUrl.trim().toLowerCase();
      if (!key || seenUrls.has(key)) continue;
      seenUrls.add(key);
      if (topItems.length < 24) {
        topItems.push({
          title: item.title,
          sourceName: item.sourceName,
          sourceUrl: item.sourceUrl,
          category: item.category,
          publishedDate: item.publishedDate,
          issueNumber: ed.issueNumber,
        });
      }
    }
  }

  const label =
    granularity === 'quarterly' && quarter
      ? `Q${quarter} ${year} Edition Stack`
      : `${year} Annual Edition Stack`;

  return {
    periodKey,
    granularity,
    year,
    quarter,
    label,
    status,
    editionCount: group.length,
    itemCount: totalItems,
    leadHeadline: group[0]?.title ?? label,
    editionIds: group.map((e) => e.id),
    topItems,
    consolidatedAt,
  };
}

/**
 * Automatically consolidates closed quarters and closed years into DuckDB's
 * consolidated_stacks table. Zero AI — pure verbatim edition roll-up.
 */
export async function consolidateClosedPeriods(now: Date = new Date()): Promise<number> {
  const conn = await getDb();
  const allEditions = await getAllEditionsFromDb();
  if (allEditions.length === 0) return 0;

  const byQuarter = new Map<string, { year: number; quarter: 1 | 2 | 3 | 4; editions: Edition[] }>();
  const byYear = new Map<string, { year: number; editions: Edition[] }>();

  for (const ed of allEditions) {
    const p = getEditionYearQuarter(ed.weekKey ?? ed.updatedAt ?? ed.publishedDate);
    const qEntry = byQuarter.get(p.quarterKey) ?? { year: p.year, quarter: p.quarter, editions: [] };
    qEntry.editions.push(ed);
    byQuarter.set(p.quarterKey, qEntry);

    const yEntry = byYear.get(p.yearKey) ?? { year: p.year, editions: [] };
    yEntry.editions.push(ed);
    byYear.set(p.yearKey, yEntry);
  }

  const existingRes = await conn.runAndReadAll(
    'SELECT period_key, edition_count FROM consolidated_stacks'
  );
  const existingCounts = new Map<string, number>();
  for (const r of existingRes.getRowObjects()) {
    existingCounts.set(String(r.period_key), Number(r.edition_count ?? 0));
  }

  let written = 0;
  const stamp = now.toISOString();

  for (const [key, entry] of byQuarter.entries()) {
    if (!isQuarterClosed(entry.year, entry.quarter, now)) continue;
    if (existingCounts.get(key) === entry.editions.length) continue;
    const stack = buildStackFromEditions(
      key,
      'quarterly',
      entry.year,
      entry.quarter,
      entry.editions,
      'consolidated',
      stamp
    );
    await conn.run(
      `INSERT OR REPLACE INTO consolidated_stacks
       (period_key, granularity, year, quarter, label, edition_count, item_count, lead_headline, edition_ids_json, top_items_json, consolidated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        stack.periodKey,
        stack.granularity,
        stack.year,
        stack.quarter ?? null,
        stack.label,
        stack.editionCount,
        stack.itemCount,
        stack.leadHeadline,
        JSON.stringify(stack.editionIds),
        JSON.stringify(stack.topItems),
        stamp,
      ]
    );
    written += 1;
  }

  for (const [key, entry] of byYear.entries()) {
    if (!isYearClosed(entry.year, now)) continue;
    if (existingCounts.get(key) === entry.editions.length) continue;
    const stack = buildStackFromEditions(
      key,
      'yearly',
      entry.year,
      undefined,
      entry.editions,
      'consolidated',
      stamp
    );
    await conn.run(
      `INSERT OR REPLACE INTO consolidated_stacks
       (period_key, granularity, year, quarter, label, edition_count, item_count, lead_headline, edition_ids_json, top_items_json, consolidated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        stack.periodKey,
        stack.granularity,
        stack.year,
        null,
        stack.label,
        stack.editionCount,
        stack.itemCount,
        stack.leadHeadline,
        JSON.stringify(stack.editionIds),
        JSON.stringify(stack.topItems),
        stamp,
      ]
    );
    written += 1;
  }

  return written;
}

/**
 * Returns all sealed quarterly/yearly stacks persisted in DuckDB plus live
 * accumulating stacks for the currently open quarter and year.
 */
export async function getConsolidatedStacksOverview(): Promise<ConsolidatedStack[]> {
  await consolidateClosedPeriods();
  const conn = await getDb();
  const res = await conn.runAndReadAll(
    'SELECT * FROM consolidated_stacks ORDER BY year DESC, COALESCE(quarter, 99) DESC'
  );
  const sealed: ConsolidatedStack[] = res.getRowObjects().map((r) => ({
    periodKey: String(r.period_key),
    granularity: String(r.granularity) as RoundupGranularity,
    year: Number(r.year),
    quarter: r.quarter != null ? (Number(r.quarter) as 1 | 2 | 3 | 4) : undefined,
    label: String(r.label),
    status: 'consolidated',
    editionCount: Number(r.edition_count ?? 0),
    itemCount: Number(r.item_count ?? 0),
    leadHeadline: String(r.lead_headline),
    editionIds: safeParseJson<string[]>(r.edition_ids_json, []),
    topItems: safeParseJson<ConsolidatedStackItem[]>(r.top_items_json, []),
    consolidatedAt: r.consolidated_at ? String(r.consolidated_at) : null,
  }));

  const sealedKeys = new Set(sealed.map((s) => s.periodKey));
  const allEditions = await getAllEditionsFromDb();
  const openQuarters = new Map<string, { year: number; quarter: 1 | 2 | 3 | 4; editions: Edition[] }>();
  const openYears = new Map<string, { year: number; editions: Edition[] }>();

  for (const ed of allEditions) {
    const p = getEditionYearQuarter(ed.weekKey ?? ed.updatedAt ?? ed.publishedDate);
    if (!sealedKeys.has(p.quarterKey)) {
      const qEntry = openQuarters.get(p.quarterKey) ?? { year: p.year, quarter: p.quarter, editions: [] };
      qEntry.editions.push(ed);
      openQuarters.set(p.quarterKey, qEntry);
    }
    if (!sealedKeys.has(p.yearKey)) {
      const yEntry = openYears.get(p.yearKey) ?? { year: p.year, editions: [] };
      yEntry.editions.push(ed);
      openYears.set(p.yearKey, yEntry);
    }
  }

  const accumulating: ConsolidatedStack[] = [];
  for (const [key, entry] of openYears.entries()) {
    accumulating.push(
      buildStackFromEditions(key, 'yearly', entry.year, undefined, entry.editions, 'accumulating', null)
    );
  }
  for (const [key, entry] of openQuarters.entries()) {
    accumulating.push(
      buildStackFromEditions(key, 'quarterly', entry.year, entry.quarter, entry.editions, 'accumulating', null)
    );
  }

  return [...accumulating, ...sealed].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    if (a.granularity !== b.granularity) return a.granularity === 'yearly' ? -1 : 1;
    return (b.quarter ?? 0) - (a.quarter ?? 0);
  });
}

export async function getDatabaseStats(): Promise<{
  engine: string;
  editions: number;
  activeWeeklyLimit: number;
  items: number;
  sources: number;
  pythonRepos: number;
  livePapers: number;
  dailyNews: number;
  perspectives: number;
  innovationPapers: number;
  applications: number;
  archiveRoundupPapers: number;
  consolidatedStacks: number;
  lastSyncedAt: string | null;
}> {
  const conn = await getDb();
  const [ed, it, src, repo, pap, news, persp, innov, apps, arch, stacks, syncMeta] = await Promise.all([
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM editions'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM dispatch_items'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM sources'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM python_repos_cache'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM live_papers_cache'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM daily_news_cache'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM perspectives_cache'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM innovation_papers_cache'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM applications_cache'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM archive_roundups'),
    conn.runAndReadAll('SELECT COUNT(*) AS cnt FROM consolidated_stacks'),
    getSyncMeta(),
  ]);
  return {
    engine: 'DuckDB',
    editions: Number(ed.getRowObjects()[0]?.cnt ?? 0),
    activeWeeklyLimit: ACTIVE_WEEKLY_WINDOW,
    items: Number(it.getRowObjects()[0]?.cnt ?? 0),
    sources: Number(src.getRowObjects()[0]?.cnt ?? 0),
    pythonRepos: Number(repo.getRowObjects()[0]?.cnt ?? 0),
    livePapers: Number(pap.getRowObjects()[0]?.cnt ?? 0),
    dailyNews: Number(news.getRowObjects()[0]?.cnt ?? 0),
    perspectives: Number(persp.getRowObjects()[0]?.cnt ?? 0),
    innovationPapers: Number(innov.getRowObjects()[0]?.cnt ?? 0),
    applications: Number(apps.getRowObjects()[0]?.cnt ?? 0),
    archiveRoundupPapers: Number(arch.getRowObjects()[0]?.cnt ?? 0),
    consolidatedStacks: Number(stacks.getRowObjects()[0]?.cnt ?? 0),
    lastSyncedAt: syncMeta.lastSyncedAt,
  };
}

export async function recordAnalyticsEvent(input: {
  id: string;
  visitorId: string;
  sessionId: string;
  eventType: AnalyticsEventType;
  viewName?: string | null;
  targetId?: string | null;
  referrer?: string | null;
}): Promise<void> {
  const conn = await getDb();
  const createdAt = new Date().toISOString();
  await conn.run(
    `INSERT OR IGNORE INTO analytics_events
     (id, visitor_id, session_id, event_type, view_name, target_id, referrer, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.visitorId,
      input.sessionId,
      input.eventType,
      input.viewName ?? null,
      input.targetId ?? null,
      input.referrer ?? 'direct',
      createdAt,
    ]
  );
}

export async function getAnalyticsSummary(daysInput = 30): Promise<AnalyticsSummary> {
  const days = Math.min(Math.max(Math.round(daysInput) || 30, 1), 365);
  const conn = await getDb();
  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const todayPrefix = new Date().toISOString().slice(0, 10);

  const [
    totalsRes,
    returningRes,
    todayRes,
    funnelRes,
    dailyRes,
    viewsRes,
    eventsRes,
    refsRes,
  ] = await Promise.all([
    conn.runAndReadAll(
      `SELECT
         COUNT(DISTINCT visitor_id) AS unique_visitors,
         COUNT(DISTINCT session_id) AS sessions,
         COUNT(*) AS total_events,
         SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS page_views,
         SUM(CASE WHEN event_type = 'article_read' THEN 1 ELSE 0 END) AS reads,
         SUM(CASE WHEN event_type = 'article_save' THEN 1 ELSE 0 END) AS saves,
         SUM(CASE WHEN event_type = 'outbound_click' THEN 1 ELSE 0 END) AS outbound_clicks
       FROM analytics_events
       WHERE created_at >= ?`,
      [sinceIso]
    ),
    conn.runAndReadAll(
      `SELECT COUNT(*) AS returning_visitors FROM (
         SELECT visitor_id
         FROM analytics_events
         WHERE created_at >= ?
         GROUP BY visitor_id
         HAVING COUNT(DISTINCT session_id) >= 2
       ) t`,
      [sinceIso]
    ),
    conn.runAndReadAll(
      `SELECT COUNT(DISTINCT visitor_id) AS active_today
       FROM analytics_events
       WHERE substr(created_at, 1, 10) = ?`,
      [todayPrefix]
    ),
    conn.runAndReadAll(
      `SELECT
         COUNT(DISTINCT visitor_id) AS visited,
         COUNT(DISTINCT CASE WHEN event_type = 'page_view' AND view_name IS NOT NULL AND view_name <> 'overview' THEN visitor_id END) AS explored_section,
         COUNT(DISTINCT CASE WHEN event_type IN ('article_read', 'article_save', 'archive_query', 'search') THEN visitor_id END) AS engaged,
         COUNT(DISTINCT CASE WHEN event_type IN ('lab_review', 'heuristic_audit') THEN visitor_id END) AS used_tool,
         COUNT(DISTINCT CASE WHEN event_type = 'outbound_click' THEN visitor_id END) AS outbound
       FROM analytics_events
       WHERE created_at >= ?`,
      [sinceIso]
    ),
    conn.runAndReadAll(
      `SELECT
         substr(created_at, 1, 10) AS day,
         COUNT(DISTINCT visitor_id) AS visitors,
         COUNT(DISTINCT session_id) AS sessions,
         SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS page_views
       FROM analytics_events
       WHERE created_at >= ?
       GROUP BY day
       ORDER BY day ASC`,
      [sinceIso]
    ),
    conn.runAndReadAll(
      `SELECT
         COALESCE(view_name, 'unknown') AS name,
         COUNT(*) AS cnt,
         COUNT(DISTINCT visitor_id) AS visitors
       FROM analytics_events
       WHERE created_at >= ? AND event_type = 'page_view'
       GROUP BY name
       ORDER BY cnt DESC
       LIMIT 12`,
      [sinceIso]
    ),
    conn.runAndReadAll(
      `SELECT
         event_type AS name,
         COUNT(*) AS cnt,
         COUNT(DISTINCT visitor_id) AS visitors
       FROM analytics_events
       WHERE created_at >= ?
       GROUP BY name
       ORDER BY cnt DESC
       LIMIT 12`,
      [sinceIso]
    ),
    conn.runAndReadAll(
      `SELECT
         COALESCE(NULLIF(referrer, ''), 'direct') AS name,
         COUNT(DISTINCT session_id) AS cnt,
         COUNT(DISTINCT visitor_id) AS visitors
       FROM analytics_events
       WHERE created_at >= ? AND event_type = 'session_start'
       GROUP BY name
       ORDER BY cnt DESC
       LIMIT 10`,
      [sinceIso]
    ),
  ]);

  const tRow = totalsRes.getRowObjects()[0] ?? {};
  const fRow = funnelRes.getRowObjects()[0] ?? {};

  const visited = Number(fRow.visited ?? 0);
  const explored = Number(fRow.explored_section ?? 0);
  const engaged = Number(fRow.engaged ?? 0);
  const usedTool = Number(fRow.used_tool ?? 0);
  const outbound = Number(fRow.outbound ?? 0);

  const pct = (num: number, den: number) =>
    den > 0 ? Math.round((num / den) * 1000) / 10 : 0;

  const funnel: FunnelStep[] = [
    {
      key: 'visited',
      label: '1. Landed',
      description: 'Unique visitors starting a session',
      visitors: visited,
      conversionFromTop: visited > 0 ? 100 : 0,
      conversionFromPrev: visited > 0 ? 100 : 0,
    },
    {
      key: 'explored',
      label: '2. Explored Sections',
      description: 'Navigated beyond Front Page into Research, Editions, News, or Archive',
      visitors: explored,
      conversionFromTop: pct(explored, visited),
      conversionFromPrev: pct(explored, visited),
    },
    {
      key: 'engaged',
      label: '3. Read / Engaged',
      description: 'Marked items read, saved bookmarks, searched, or queried archives',
      visitors: engaged,
      conversionFromTop: pct(engaged, visited),
      conversionFromPrev: pct(engaged, explored),
    },
    {
      key: 'outbound',
      label: '4. Source Click-Through',
      description: 'Opened an original paper, repo, or news link',
      visitors: outbound,
      conversionFromTop: pct(outbound, visited),
      conversionFromPrev: pct(outbound, engaged),
    },
    {
      key: 'tool',
      label: '5. AI Tool / Lab Used',
      description: 'Ran a Mini-Lab code review or Benchmark Claim Audit',
      visitors: usedTool,
      conversionFromTop: pct(usedTool, visited),
      conversionFromPrev: pct(usedTool, outbound || engaged),
    },
  ];

  const daily: AnalyticsDailyPoint[] = dailyRes.getRowObjects().map((r) => ({
    date: String(r.day),
    visitors: Number(r.visitors ?? 0),
    sessions: Number(r.sessions ?? 0),
    pageViews: Number(r.page_views ?? 0),
  }));

  const mapBreakdown = (rows: Record<string, unknown>[]): AnalyticsBreakdownItem[] =>
    rows.map((r) => ({
      name: String(r.name),
      count: Number(r.cnt ?? 0),
      visitors: Number(r.visitors ?? 0),
    }));

  return {
    days,
    generatedAt: new Date().toISOString(),
    totals: {
      uniqueVisitors: Number(tRow.unique_visitors ?? 0),
      returningVisitors: Number(returningRes.getRowObjects()[0]?.returning_visitors ?? 0),
      activeToday: Number(todayRes.getRowObjects()[0]?.active_today ?? 0),
      sessions: Number(tRow.sessions ?? 0),
      pageViews: Number(tRow.page_views ?? 0),
      totalEvents: Number(tRow.total_events ?? 0),
      reads: Number(tRow.reads ?? 0),
      saves: Number(tRow.saves ?? 0),
      outboundClicks: Number(tRow.outbound_clicks ?? 0),
    },
    funnel,
    daily,
    topViews: mapBreakdown(viewsRes.getRowObjects()),
    topEvents: mapBreakdown(eventsRes.getRowObjects()),
    topReferrers: mapBreakdown(refsRes.getRowObjects()),
    adminProtected: Boolean(process.env.ADMIN_TOKEN),
  };
}

