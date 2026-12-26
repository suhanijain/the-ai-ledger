import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type { AnalyticsEventType, HeuristicAuditResult, LabReviewResult } from './shared/types';
import {
  closeDatabase,
  consolidateClosedPeriods,
  getAllEditionsFromDb,
  getAnalyticsSummary,
  getApplicationsCache,
  getConsolidatedStacksOverview,
  getDailyNewsCache,
  getDatabaseStats,
  getEditionByIdFromDb,
  getInnovationPapersCache,
  getLivePapersCache,
  getPerspectivesCache,
  getPythonReposCache,
  getSourcesFromDb,
  getUserStateFromDb,
  markManyItemsRead,
  recordAnalyticsEvent,
  toggleSourceChecked,
  upsertItemState,
} from './server/db';
import {
  getOrFetchArchiveRoundup,
  listArchivePeriods,
  syncAllArchivePeriods,
  syncYearlyRoundups,
} from './server/archive';
import { GEMINI_MODEL, getGeminiClient } from './server/gemini';
import {
  buildOnDemandPreviewEdition,
  ensureBootstrapped,
  releaseWeeklyEditionIfDue,
  runFullSync,
} from './server/sync';

dotenv.config();

const PORT = Number(process.env.PORT ?? 3000);

const VALID_ANALYTICS_EVENTS = new Set<AnalyticsEventType>([
  'session_start',
  'page_view',
  'article_read',
  'article_save',
  'outbound_click',
  'lab_review',
  'heuristic_audit',
  'archive_query',
  'sync_trigger',
  'search',
]);

function isValidItemId(raw: unknown): raw is string {
  return (
    typeof raw === 'string' &&
    raw.length >= 1 &&
    raw.length <= 160 &&
    /^[a-zA-Z0-9._:-]+$/.test(raw)
  );
}

function sanitizeTrackingId(raw: unknown, fallback = 'anonymous'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 80);
  return /^[a-zA-Z0-9_-]{6,80}$/.test(trimmed) ? trimmed : fallback;
}

function getRequestVisitorId(req: express.Request): string {
  return sanitizeTrackingId(
    req.headers['x-visitor-id'] ?? req.query.visitorId ?? req.body?.visitorId,
    'default'
  );
}

function sanitizeReferrerHost(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'direct';
  try {
    const parsed = new URL(raw.trim());
    return parsed.hostname.slice(0, 120) || 'direct';
  } catch {
    const clean = raw.trim().replace(/[^a-zA-Z0-9.-]/g, '').slice(0, 120);
    return clean || 'direct';
  }
}

function checkAdminAccess(req: express.Request): boolean {
  const configuredToken = process.env.ADMIN_TOKEN;
  if (!configuredToken) return true;
  const headerToken = String(req.headers['x-admin-token'] ?? '').trim();
  const authHeader = String(req.headers.authorization ?? '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const provided = headerToken || bearerToken;
  if (!provided || provided.length !== configuredToken.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configuredToken));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  // Health & DuckDB row counts
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, database: 'DuckDB', mode: 'source-verbatim' });
  });

  app.get('/api/db/stats', async (_req, res) => {
    try {
      const stats = await getDatabaseStats();
      res.json(stats);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database stats failed.' });
    }
  });

  // Anonymous, privacy-friendly usage & funnel analytics stored in DuckDB
  app.post('/api/analytics/event', async (req, res) => {
    const eventType = String(req.body?.eventType ?? '').trim() as AnalyticsEventType;
    if (!VALID_ANALYTICS_EVENTS.has(eventType)) {
      res.status(400).json({ error: 'Invalid analytics eventType.' });
      return;
    }
    const visitorId = sanitizeTrackingId(
      req.body?.visitorId ?? req.headers['x-visitor-id']
    );
    const sessionId = sanitizeTrackingId(
      req.body?.sessionId ?? req.headers['x-session-id'],
      'session-unknown'
    );
    const viewName =
      typeof req.body?.viewName === 'string'
        ? req.body.viewName.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
        : null;
    const targetId =
      typeof req.body?.targetId === 'string'
        ? req.body.targetId.trim().slice(0, 160)
        : null;
    const referrer = sanitizeReferrerHost(req.body?.referrer);

    try {
      await recordAnalyticsEvent({
        id: crypto.randomUUID(),
        visitorId,
        sessionId,
        eventType,
        viewName,
        targetId,
        referrer,
      });
      res.status(204).end();
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to record event.' });
    }
  });

  app.get('/api/analytics/summary', async (req, res) => {
    if (!checkAdminAccess(req)) {
      res.status(401).json({
        error: 'Admin token required to view usage analytics.',
        adminProtected: true,
      });
      return;
    }
    const rawDays = Number(req.query.days ?? 30);
    const days = Number.isFinite(rawDays) ? rawDays : 30;
    try {
      const summary = await getAnalyticsSummary(days);
      res.json(summary);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Analytics query failed.' });
    }
  });

  // Single DuckDB source-of-truth snapshot (synchronous headlines across all views)
  app.get('/api/snapshot', async (req, res) => {
    try {
      const snapshot = await ensureBootstrapped(getRequestVisitorId(req));
      res.json(snapshot);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not load DuckDB snapshot.',
      });
    }
  });

  // Single live sync endpoint — refreshes feed caches only; never stores on-demand editions
  app.post('/api/sync', async (req, res) => {
    try {
      const snapshot = await runFullSync({
        releaseWeeklyIfDue: false,
        visitorId: getRequestVisitorId(req),
      });
      res.json(snapshot);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to sync upstream feeds right now.',
      });
    }
  });

  // DuckDB-backed weekly editions list (?refresh=true refreshes feeds only, never stores an on-demand edition)
  app.get('/api/editions', async (req, res) => {
    try {
      const snapshot =
        req.query.refresh === 'true'
          ? await runFullSync({ releaseWeeklyIfDue: false })
          : await ensureBootstrapped();
      res.json({ editions: snapshot.editions, syncMeta: snapshot.syncMeta, engine: 'DuckDB' });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not load editions from DuckDB.',
        editions: [],
      });
    }
  });

  // Transient on-demand edition preview — never stored in DuckDB
  app.get('/api/editions/preview', async (req, res) => {
    try {
      const refreshFeeds = req.query.refresh === 'true';
      const edition = await buildOnDemandPreviewEdition(refreshFeeds);
      res.json({ edition, stored: false });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not build on-demand preview.',
      });
    }
  });

  app.get('/api/editions/:id', async (req, res) => {
    const rawId = String(req.params.id ?? '').trim();
    if (!/^(?:issue-\d{1,5}|weekly-\d{4}-\d{2}-\d{2})$/.test(rawId)) {
      res.status(400).json({ error: 'Invalid edition identifier.' });
      return;
    }
    try {
      const found = await getEditionByIdFromDb(rawId);
      if (!found) {
        res.status(404).json({ error: 'Edition not found.' });
        return;
      }
      res.json({ edition: found });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Query failed.' });
    }
  });

  app.post('/api/editions/refresh', async (_req, res) => {
    try {
      const preview = await buildOnDemandPreviewEdition(true);
      const editions = await getAllEditionsFromDb();
      res.json({
        edition: preview,
        editions,
        stored: false,
        engine: 'DuckDB',
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to refresh live preview right now.',
      });
    }
  });

  // Read/saved state persisted per anonymous visitor in DuckDB
  app.get('/api/state', async (req, res) => {
    try {
      const state = await getUserStateFromDb(getRequestVisitorId(req));
      res.json(state);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'State read failed.' });
    }
  });

  app.post('/api/state/item', async (req, res) => {
    const itemId = req.body?.itemId;
    if (!isValidItemId(itemId)) {
      res.status(400).json({ error: 'Invalid itemId.' });
      return;
    }
    const isRead = typeof req.body?.isRead === 'boolean' ? req.body.isRead : undefined;
    const isSaved = typeof req.body?.isSaved === 'boolean' ? req.body.isSaved : undefined;
    try {
      const state = await upsertItemState(
        itemId,
        { isRead, isSaved },
        getRequestVisitorId(req)
      );
      res.json(state);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'State update failed.' });
    }
  });

  app.post('/api/state/batch-read', async (req, res) => {
    const rawIds = req.body?.itemIds;
    if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 100) {
      res.status(400).json({ error: 'Provide 1 to 100 valid item IDs.' });
      return;
    }
    const validIds = rawIds.filter(isValidItemId);
    if (validIds.length === 0) {
      res.status(400).json({ error: 'No valid item IDs provided.' });
      return;
    }
    try {
      const state = await markManyItemsRead(validIds, getRequestVisitorId(req));
      res.json(state);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Batch read failed.' });
    }
  });

  // Curated sources registry (per-visitor checked state persisted in DuckDB)
  app.get('/api/sources', async (req, res) => {
    try {
      const sources = await getSourcesFromDb(getRequestVisitorId(req));
      res.json({ sources });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sources query failed.' });
    }
  });

  app.post('/api/sources/:id/toggle', async (req, res) => {
    const rawId = String(req.params.id ?? '').trim();
    if (!isValidItemId(rawId)) {
      res.status(400).json({ error: 'Invalid source ID.' });
      return;
    }
    try {
      const checkedSourceIds = await toggleSourceChecked(rawId, getRequestVisitorId(req));
      res.json({ checkedSourceIds });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Source toggle failed.' });
    }
  });

  // DuckDB-first feed routes (keep backward compatibility, no redundant live hitting on reads)
  app.get('/api/repos/python', async (req, res) => {
    try {
      if (req.query.refresh === 'true') await runFullSync();
      const cached = await getPythonReposCache();
      res.json({ ...cached, source: 'duckdb' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Python repos query failed.' });
    }
  });

  app.get('/api/papers/live', async (req, res) => {
    try {
      if (req.query.refresh === 'true') await runFullSync();
      const cached = await getLivePapersCache();
      res.json({ ...cached, source: 'duckdb' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Papers query failed.' });
    }
  });

  app.get('/api/news/daily', async (req, res) => {
    try {
      if (req.query.refresh === 'true') await runFullSync();
      const cached = await getDailyNewsCache();
      res.json({ ...cached, source: 'duckdb' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Daily news query failed.' });
    }
  });

  app.get('/api/perspectives', async (req, res) => {
    try {
      if (req.query.refresh === 'true') await runFullSync();
      const cached = await getPerspectivesCache();
      res.json({ ...cached, source: 'duckdb' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Perspectives query failed.' });
    }
  });

  app.get('/api/innovation', async (req, res) => {
    try {
      if (req.query.refresh === 'true') await runFullSync();
      const cached = await getInnovationPapersCache();
      res.json({ ...cached, source: 'duckdb' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Innovation papers query failed.' });
    }
  });

  app.get('/api/applications', async (req, res) => {
    try {
      if (req.query.refresh === 'true') await runFullSync();
      const cached = await getApplicationsCache();
      res.json({ ...cached, source: 'duckdb' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Applications query failed.' });
    }
  });

  // Historical Archive — Yearly & Quarterly round-ups beginning 2022 (DuckDB-cached verbatim arXiv)
  app.get('/api/archive/periods', async (_req, res) => {
    try {
      const periods = await listArchivePeriods();
      res.json({ periods, engine: 'DuckDB' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not list archive periods.' });
    }
  });

  app.get('/api/archive/roundup/:periodKey', async (req, res) => {
    const rawKey = String(req.params.periodKey ?? '').trim();
    if (!/^(202[2-9])(?:-Q[1-4])?$/.test(rawKey)) {
      res.status(400).json({ error: 'Invalid archive period key. Expected YYYY or YYYY-Q#.' });
      return;
    }
    try {
      const forceRefresh = req.query.refresh === 'true';
      const roundup = await getOrFetchArchiveRoundup(rawKey, forceRefresh);
      const periods = await listArchivePeriods();
      res.json({ ...roundup, periods });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not fetch archive round-up.',
      });
    }
  });

  // Full DuckDB editions archive (all stored weekly editions, beyond the active 12-week window)
  app.get('/api/archive/editions', async (_req, res) => {
    try {
      const editions = await getAllEditionsFromDb();
      res.json({ editions, total: editions.length, activeWindow: 12, engine: 'DuckDB' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not load full edition archive.' });
    }
  });

  // Consolidated quarterly & yearly edition stacks (sealed closed periods + live accumulating periods)
  app.get('/api/archive/stacks', async (_req, res) => {
    try {
      const stacks = await getConsolidatedStacksOverview();
      res.json({ stacks, engine: 'DuckDB' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not load consolidated stacks.' });
    }
  });

  app.post('/api/archive/preload-years', async (req, res) => {
    try {
      const forceRefresh = Boolean(req.body?.forceRefresh);
      const periods = await syncYearlyRoundups(forceRefresh);
      res.json({ periods, engine: 'DuckDB' });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not preload yearly round-ups.',
      });
    }
  });

  app.post('/api/archive/preload-all', async (req, res) => {
    try {
      const forceRefresh = Boolean(req.body?.forceRefresh);
      const result = await syncAllArchivePeriods(forceRefresh);
      res.json({ ...result, engine: 'DuckDB' });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not sync all archive periods.',
      });
    }
  });

  // Optional on-demand Benchmark Claim Check auditor (Gemini only runs when user clicks Audit)
  app.post('/api/heuristic/audit', async (req, res) => {
    const claim = typeof req.body?.claim === 'string' ? req.body.claim.trim() : '';
    if (claim.length < 10 || claim.length > 4000) {
      res.status(400).json({
        error: 'Please enter between 10 and 4,000 characters describing the benchmark claim.',
      });
      return;
    }
    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You audit SOTA (state-of-the-art) claims on AI agent benchmarks using strictly three criteria: (1) Verified split (human-validated, contamination-checked split like SWE-bench Verified), (2) Released traces (raw execution logs/trajectories released for inspection), (3) Cost-per-task (tokens, latency, or USD per solved task). Be skeptical, fair, and concise.',
        input: `Audit this agent benchmark claim against the 3-part Reading Heuristic:\n\n${claim}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              claimSummary: { type: 'string' },
              verifiedSplit: {
                type: 'object',
                properties: {
                  status: { type: 'string', enum: ['pass', 'warn', 'missing'] },
                  explanation: { type: 'string' },
                },
                required: ['status', 'explanation'],
              },
              releasedTraces: {
                type: 'object',
                properties: {
                  status: { type: 'string', enum: ['pass', 'warn', 'missing'] },
                  explanation: { type: 'string' },
                },
                required: ['status', 'explanation'],
              },
              costPerTask: {
                type: 'object',
                properties: {
                  status: { type: 'string', enum: ['pass', 'warn', 'missing'] },
                  explanation: { type: 'string' },
                },
                required: ['status', 'explanation'],
              },
              verdict: { type: 'string' },
              questionsToAsk: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'claimSummary',
              'verifiedSplit',
              'releasedTraces',
              'costPerTask',
              'verdict',
              'questionsToAsk',
            ],
          },
        },
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('Audit returned an empty response.');
      }
      const audit = JSON.parse(text) as HeuristicAuditResult;
      res.json({ audit });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to audit benchmark claim right now.',
      });
    }
  });

  // Optional on-demand Mini-Lab Python code reviewer (Gemini only runs when user clicks Review)
  app.post('/api/lab/review', async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim() : 'Review this Python agent code';
    const track = typeof req.body?.track === 'string' ? req.body.track.trim().slice(0, 80) : 'Python Agent Lab';
    if (code.length < 10 || code.length > 8000) {
      res.status(400).json({
        error: 'Provide a Python snippet between 10 and 8,000 characters.',
      });
      return;
    }
    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are a pragmatic senior Python agentic systems engineer reviewing a hands-on lab snippet. Focus on loop termination, tool interface clarity (ACI), trace logging, Pydantic validation, error recovery, and cost-per-task hygiene.',
        input: `Lab track: ${track}\nFocus: ${goal.slice(0, 400)}\n\nPython snippet:\n\`\`\`python\n${code}\n\`\`\``,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              strengths: { type: 'array', items: { type: 'string' } },
              issues: { type: 'array', items: { type: 'string' } },
              suggestedFix: { type: 'string' },
              costAndTraceAdvice: { type: 'string' },
            },
            required: ['summary', 'strengths', 'issues', 'suggestedFix', 'costAndTraceAdvice'],
          },
        },
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('Code review returned an empty response.');
      }
      const review = JSON.parse(text) as LabReviewResult;
      res.json({ review });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to review Python snippet right now.',
      });
    }
  });

  // Serve frontend: Vite middleware in dev, dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `The Agentic Ledger (DuckDB, weekly Monday 08:00 UTC editions) running on http://0.0.0.0:${PORT}`
    );

    // Check on startup and hourly for new Monday 08:00 UTC edition & closed quarter/year consolidation
    const runScheduledMaintenance = () => {
      releaseWeeklyEditionIfDue()
        .then(() => consolidateClosedPeriods())
        .catch((err) => {
          console.error('Weekly schedule / consolidation check failed:', err);
        });
    };
    consolidateClosedPeriods().catch((err) => {
      console.error('Initial stack consolidation check failed:', err);
    });
    const timer = setInterval(runScheduledMaintenance, 60 * 60 * 1000);
    timer.unref();
  });

  // Gracefully flush DuckDB WAL (CHECKPOINT) on deploy/restart signals
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; checkpointing DuckDB and shutting down...`);
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
