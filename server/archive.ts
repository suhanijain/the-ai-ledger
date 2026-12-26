import crypto from 'crypto';
import type {
  ArchiveRoundup,
  RoundupGranularity,
  RoundupPaperItem,
  RoundupPeriodMeta,
} from '../shared/types';
import {
  getArchivePeriodSummaryMap,
  getArchiveRoundupFromDb,
  saveArchiveRoundup,
} from './db';
import { sanitizeExternalUrl } from './liveSources';

const START_YEAR = 2022;

const QUARTER_BOUNDS: Record<
  1 | 2 | 3 | 4,
  { start: string; end: string; label: string }
> = {
  1: { start: '0101', end: '0331', label: 'Jan 1 – Mar 31' },
  2: { start: '0401', end: '0630', label: 'Apr 1 – Jun 30' },
  3: { start: '0701', end: '0930', label: 'Jul 1 – Sep 30' },
  4: { start: '1001', end: '1231', label: 'Oct 1 – Dec 31' },
};

interface PeriodSpec {
  key: string;
  granularity: RoundupGranularity;
  year: number;
  quarter?: 1 | 2 | 3 | 4;
  label: string;
  dateRange: string;
  arxivRange: string;
  maxResults: number;
}

function getAllPeriodSpecs(): PeriodSpec[] {
  const now = new Date();
  const currentYear = Math.max(START_YEAR, now.getFullYear());
  const currentQuarter = (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4;

  const specs: PeriodSpec[] = [];

  for (let y = currentYear; y >= START_YEAR; y--) {
    specs.push({
      key: String(y),
      granularity: 'yearly',
      year: y,
      label: `${y} Annual Round-Up`,
      dateRange: `Jan 1 – Dec 31, ${y}`,
      arxivRange: `[${y}01010000+TO+${y}12312359]`,
      maxResults: 10,
    });

    const maxQ = y === currentYear ? currentQuarter : 4;
    for (let q = maxQ; q >= 1; q--) {
      const qb = QUARTER_BOUNDS[q as 1 | 2 | 3 | 4];
      specs.push({
        key: `${y}-Q${q}`,
        granularity: 'quarterly',
        year: y,
        quarter: q as 1 | 2 | 3 | 4,
        label: `Q${q} ${y} Round-Up`,
        dateRange: `${qb.label}, ${y}`,
        arxivRange: `[${y}${qb.start}0000+TO+${y}${qb.end}2359]`,
        maxResults: 8,
      });
    }
  }

  return specs;
}

function decodeXmlText(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashPaperId(seed: string): string {
  return `arch-${crypto.createHash('sha1').update(seed).digest('hex').slice(0, 12)}`;
}

async function fetchArxivRange(
  spec: PeriodSpec
): Promise<{ papers: RoundupPaperItem[]; totalMatches: number }> {
  const url =
    `https://export.arxiv.org/api/query?search_query=(cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.LG+OR+cat:cs.MA)` +
    `+AND+(all:"AI+agent"+OR+all:"agentic"+OR+all:"tool+use"+OR+all:ReAct+OR+all:"continual+learning"+OR+all:"long-horizon"+OR+all:"world+model"+OR+all:"test-time+training"+OR+all:"1-bit"+OR+all:"energy-efficient")` +
    `+AND+submittedDate:${spec.arxivRange}` +
    `&sortBy=relevance&sortOrder=descending&max_results=${spec.maxResults}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 11000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'TheAgenticLedger/1.0 (Historical Research Archive)' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`arXiv returned status ${res.status} for ${spec.label}`);
    }
    const xml = await res.text();
    const totalMatch = xml.match(/<opensearch:totalResults[^>]*>(\d+)<\/opensearch:totalResults>/i);
    const totalMatches = totalMatch ? Number(totalMatch[1]) : 0;

    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
    const seen = new Set<string>();
    const papers: RoundupPaperItem[] = [];

    for (const entry of entries) {
      const rawId = entry.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim() ?? '';
      const arxivId = rawId.split('/abs/').pop()?.replace(/v\d+$/, '') ?? '';
      const dedupeKey = arxivId || rawId;
      if (!dedupeKey || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const title = decodeXmlText(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? 'Untitled');
      const summary = decodeXmlText(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? '').slice(0, 440);
      const published = (entry.match(/<published>([\s\S]*?)<\/published>/)?.[1] ?? '').slice(0, 10);
      const category = entry.match(/<category[^>]*term="([^"]+)"/)?.[1] ?? 'cs.AI';
      const authorNames = Array.from(entry.matchAll(/<name>([\s\S]*?)<\/name>/g)).map((m) =>
        decodeXmlText(m[1])
      );

      papers.push({
        id: hashPaperId(`${spec.key}:${dedupeKey}`),
        periodKey: spec.key,
        title,
        summary,
        authors: authorNames.slice(0, 3).join(', ') + (authorNames.length > 3 ? ' et al.' : ''),
        published,
        url: sanitizeExternalUrl(rawId || `https://arxiv.org/abs/${arxivId}`),
        arxivId: arxivId ? `arXiv:${arxivId}` : undefined,
        category,
      });
    }

    return { papers, totalMatches: totalMatches || papers.length };
  } finally {
    clearTimeout(timer);
  }
}

export async function listArchivePeriods(): Promise<RoundupPeriodMeta[]> {
  const specs = getAllPeriodSpecs();
  const cachedMap = await getArchivePeriodSummaryMap();
  return specs.map((spec) => {
    const cached = cachedMap.get(spec.key);
    return {
      key: spec.key,
      granularity: spec.granularity,
      year: spec.year,
      quarter: spec.quarter,
      label: spec.label,
      dateRange: spec.dateRange,
      cachedCount: cached?.cachedCount ?? 0,
      totalMatches: cached?.totalMatches ?? 0,
      fetchedAt: cached?.fetchedAt ?? null,
    };
  });
}

export async function getOrFetchArchiveRoundup(
  periodKey: string,
  forceRefresh = false
): Promise<ArchiveRoundup> {
  const spec = getAllPeriodSpecs().find((s) => s.key === periodKey);
  if (!spec) {
    throw new Error(`Invalid archive period: ${periodKey}`);
  }

  if (!forceRefresh) {
    const cached = await getArchiveRoundupFromDb(periodKey);
    if (cached.papers.length > 0) {
      return {
        period: {
          key: spec.key,
          granularity: spec.granularity,
          year: spec.year,
          quarter: spec.quarter,
          label: spec.label,
          dateRange: spec.dateRange,
          cachedCount: cached.papers.length,
          totalMatches: cached.totalMatches,
          fetchedAt: cached.fetchedAt,
        },
        papers: cached.papers,
        source: 'duckdb',
      };
    }
  }

  const live = await fetchArxivRange(spec);
  if (live.papers.length > 0) {
    await saveArchiveRoundup(
      spec.key,
      spec.granularity,
      spec.year,
      spec.quarter,
      live.papers,
      live.totalMatches
    );
  }

  return {
    period: {
      key: spec.key,
      granularity: spec.granularity,
      year: spec.year,
      quarter: spec.quarter,
      label: spec.label,
      dateRange: spec.dateRange,
      cachedCount: live.papers.length,
      totalMatches: live.totalMatches,
      fetchedAt: new Date().toISOString(),
    },
    papers: live.papers,
    source: 'live+duckdb',
  };
}

/**
 * Populates all Yearly round-ups (2022 → present) sequentially so the annual arc
 * is ready inside DuckDB with zero rate-limit bursts.
 */
export async function syncYearlyRoundups(forceRefresh = false): Promise<RoundupPeriodMeta[]> {
  const years = getAllPeriodSpecs().filter((s) => s.granularity === 'yearly');
  for (const spec of years) {
    try {
      const existing = await getArchiveRoundupFromDb(spec.key);
      if (forceRefresh || existing.papers.length === 0) {
        await getOrFetchArchiveRoundup(spec.key, forceRefresh);
        await new Promise((r) => setTimeout(r, 120));
      }
    } catch {
      // Continue populating remaining years
    }
  }
  return await listArchivePeriods();
}

/**
 * Populates or refreshes ALL Yearly & Quarterly round-ups (2022 → present)
 * sequentially into DuckDB so every period reflects the aligned System Models,
 * agentic, eco-friendly, and frugal AI query without rate-limit bursts.
 */
export async function syncAllArchivePeriods(forceRefresh = false): Promise<{
  periods: RoundupPeriodMeta[];
  synced: number;
  failed: string[];
}> {
  const specs = getAllPeriodSpecs();
  let synced = 0;
  const failed: string[] = [];

  for (const spec of specs) {
    try {
      const existing = await getArchiveRoundupFromDb(spec.key);
      if (forceRefresh || existing.papers.length === 0) {
        await getOrFetchArchiveRoundup(spec.key, forceRefresh);
        synced += 1;
        await new Promise((r) => setTimeout(r, 120));
      }
    } catch {
      failed.push(spec.key);
    }
  }

  return {
    periods: await listArchivePeriods(),
    synced,
    failed,
  };
}
