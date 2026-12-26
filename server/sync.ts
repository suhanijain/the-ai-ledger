import type { Edition, WorkspaceSnapshot } from '../shared/types';
import {
  getEditionCount,
  getInnovationPapersCache,
  getLivePapersCache,
  getNextIssueNumber,
  getPerspectivesCache,
  getPythonReposCache,
  getWorkspaceSnapshotFromDb,
  hasEditionForMondaySlot,
  saveApplicationsCache,
  saveDailyNewsCache,
  saveEditionToDb,
  saveInnovationPapersCache,
  saveLivePapersCache,
  savePerspectivesCache,
  savePythonReposCache,
  saveSyncMeta,
} from './db';
import {
  fetchApplicationsLive,
  fetchDailyNewspapersLive,
  fetchInnovationPapersLive,
  fetchPerspectivesLive,
} from './editorialFeeds';
import {
  buildVerbatimEdition,
  fetchArxivPapers,
  fetchHfDailyPapers,
  fetchPythonReposLive,
  fetchSimonWillisonPosts,
} from './liveSources';
import { getCurrentMondaySlot } from './schedule';

let activeSyncPromise: Promise<WorkspaceSnapshot> | null = null;

/**
 * Single synchronous ingestion pipeline:
 * 1. Fetches all original upstream sources in parallel (zero AI rewriting).
 * 2. Updates live feed cache tables in DuckDB atomically.
 * 3. Only stacks a new immutable Edition in DuckDB when released for the Monday
 *    08:00 UTC weekly slot (or on an empty database). On-demand refreshes NEVER
 *    persist extra editions into DuckDB.
 */
export async function runFullSync(options: {
  releaseWeeklyIfDue?: boolean;
  visitorId?: string;
} = {}): Promise<WorkspaceSnapshot> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    try {
      const [
        arxivRes,
        hfRes,
        reposRes,
        simonRes,
        newsRes,
        perspRes,
        innovRes,
        appsRes,
      ] = await Promise.allSettled([
        fetchArxivPapers(),
        fetchHfDailyPapers(),
        fetchPythonReposLive(),
        fetchSimonWillisonPosts(),
        fetchDailyNewspapersLive(),
        fetchPerspectivesLive(),
        fetchInnovationPapersLive(),
        fetchApplicationsLive(),
      ]);

      const arxivPapers = arxivRes.status === 'fulfilled' ? arxivRes.value : [];
      const hfPapers = hfRes.status === 'fulfilled' ? hfRes.value : [];
      const pythonRepos = reposRes.status === 'fulfilled' ? reposRes.value : [];
      const simonPosts = simonRes.status === 'fulfilled' ? simonRes.value : [];
      const dailyNews = newsRes.status === 'fulfilled' ? newsRes.value : [];
      const perspectives = perspRes.status === 'fulfilled' ? perspRes.value : [];
      const innovationPapers = innovRes.status === 'fulfilled' ? innovRes.value : [];
      const applications = appsRes.status === 'fulfilled' ? appsRes.value : [];

      const livePapers = [...arxivPapers, ...hfPapers];

      await Promise.all([
        livePapers.length > 0 ? saveLivePapersCache(livePapers) : Promise.resolve(),
        pythonRepos.length > 0 ? savePythonReposCache(pythonRepos) : Promise.resolve(),
        dailyNews.length > 0 ? saveDailyNewsCache(dailyNews) : Promise.resolve(),
        perspectives.length > 0 ? savePerspectivesCache(perspectives) : Promise.resolve(),
        innovationPapers.length > 0 ? saveInnovationPapersCache(innovationPapers) : Promise.resolve(),
        applications.length > 0 ? saveApplicationsCache(applications) : Promise.resolve(),
      ]);

      const existingEditions = await getEditionCount();
      if (options.releaseWeeklyIfDue || existingEditions === 0) {
        const slot = getCurrentMondaySlot();
        const alreadyReleased =
          existingEditions > 0 &&
          (await hasEditionForMondaySlot(slot.weekKey, slot.releaseAt.toISOString()));

        if (!alreadyReleased) {
          const nextNum = await getNextIssueNumber();
          const built = buildVerbatimEdition(nextNum, {
            arxivPapers,
            hfPapers,
            innovationPapers,
            pythonRepos,
            simonPosts,
            perspectives,
          });
          const weeklyEdition: Edition = {
            ...built,
            weekKey: slot.weekKey,
            releaseType: 'weekly',
            editorNote: `Weekly Monday edition (${slot.weekKey}). Verbatim headlines stacked immutably in DuckDB from upstream sources; on-demand refreshes are not archived.`,
          };
          await saveEditionToDb(weeklyEdition);
        }
      }

      const syncedAt = new Date().toISOString();
      await saveSyncMeta({
        lastSyncedAt: syncedAt,
        sourcesStatus: {
          arxiv: arxivPapers.length > 0,
          huggingface: hfPapers.length > 0,
          githubPython: pythonRepos.length > 0,
          simonWillison: simonPosts.length > 0,
          dailyNews: dailyNews.length > 0,
          perspectives: perspectives.length > 0,
          innovation: innovationPapers.length > 0,
          applications: applications.length > 0,
        },
      });

      return await getWorkspaceSnapshotFromDb(options.visitorId);
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

/**
 * Checks if the current Monday 08:00 UTC weekly edition is due and not yet stacked.
 * Safe to invoke on startup and on a periodic hourly timer.
 */
export async function releaseWeeklyEditionIfDue(): Promise<boolean> {
  const slot = getCurrentMondaySlot();
  const alreadyReleased = await hasEditionForMondaySlot(
    slot.weekKey,
    slot.releaseAt.toISOString()
  );
  if (alreadyReleased) {
    return false;
  }
  await runFullSync({ releaseWeeklyIfDue: true });
  return true;
}

/**
 * Builds an on-demand live preview edition directly from fresh/cached feeds.
 * Strictly transient — NEVER written to DuckDB.
 */
export async function buildOnDemandPreviewEdition(
  refreshFeeds = false
): Promise<Edition> {
  if (refreshFeeds) {
    await runFullSync({ releaseWeeklyIfDue: false });
  }

  const [papersCache, innovationCache, reposCache, perspectivesCache, nextNum, simonPosts] =
    await Promise.all([
      getLivePapersCache(),
      getInnovationPapersCache(),
      getPythonReposCache(),
      getPerspectivesCache(),
      getNextIssueNumber(),
      fetchSimonWillisonPosts().catch(() => []),
    ]);

  const arxivPapers = papersCache.papers.filter((p) => p.source === 'arXiv');
  const hfPapers = papersCache.papers.filter((p) => p.source === 'HF Daily Papers');

  const built = buildVerbatimEdition(nextNum, {
    arxivPapers,
    hfPapers,
    innovationPapers: innovationCache.papers,
    pythonRepos: reposCache.repos,
    simonPosts,
    perspectives: perspectivesCache.items,
  });

  const previewId = 'preview-live';
  return {
    ...built,
    id: previewId,
    title: built.title,
    subtitle: 'Transient on-demand preview built from latest live feeds (not stored in DuckDB).',
    editorNote:
      'On-demand preview only — this snapshot is not saved to DuckDB. The next official issue is released and stacked automatically on Monday at 08:00 UTC.',
    releaseType: 'preview',
    leadItemId: built.leadItemId.replace(built.id, previewId),
    items: built.items.map((item) => ({
      ...item,
      id: item.id.replace(built.id, previewId),
    })),
  };
}

/**
 * Ensures DuckDB contains an initial synchronized snapshot and releases the weekly
 * Monday edition if one is due for the current slot.
 */
export async function ensureBootstrapped(
  visitorId = 'default'
): Promise<WorkspaceSnapshot> {
  const existing = await getWorkspaceSnapshotFromDb(visitorId);
  const needsInitialSync =
    existing.editions.length === 0 ||
    existing.papers.length === 0 ||
    existing.dailyNews.length === 0 ||
    existing.perspectives.length === 0 ||
    existing.innovationPapers.length === 0 ||
    existing.applications.length === 0;

  if (needsInitialSync) {
    return await runFullSync({ releaseWeeklyIfDue: true, visitorId });
  }

  if (existing.syncMeta.schedule && !existing.syncMeta.schedule.currentWeekStored) {
    return await runFullSync({ releaseWeeklyIfDue: true, visitorId });
  }

  return existing;
}
