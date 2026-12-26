import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  Download,
  Layers,
  LayoutList,
  Loader2,
  RefreshCw,
  Table2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ArchiveRoundup,
  ConsolidatedStack,
  Edition,
  RoundupPaperItem,
  RoundupPeriodMeta,
  WeeklyScheduleMeta,
} from '../../shared/types';
import { formatRelativeDate, safeHref } from '../lib/safeUrl';

interface ArchiveViewProps {
  editions: Edition[];
  activeEditionId: string;
  onOpenEdition: (editionId: string) => void;
  readIds: string[];
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  searchQuery?: string;
  schedule?: WeeklyScheduleMeta;
}

type ArchiveTab = 'editions' | 'yearly' | 'quarterly';
type PaperFormat = 'abstracts' | 'table';
type CitationStyle = 'apa' | 'bibtex';

function formatCitation(p: RoundupPaperItem, style: CitationStyle): string {
  const year = p.published.match(/(20\d{2})/)?.[1] ?? p.periodKey.slice(0, 4);
  const eprint = p.arxivId?.replace(/^arXiv:/i, '');
  if (style === 'bibtex') {
    const keyWord =
      p.title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .trim()
        .split(/\s+/)[0] || 'paper';
    const suffix = (eprint ?? p.id).replace(/[^a-z0-9]/gi, '').slice(-4).toLowerCase() || 'ref';
    return [
      `@article{${keyWord}${suffix}${year},`,
      `  title = {${p.title}},`,
      `  author = {${p.authors || 'arXiv Authors'}},`,
      `  year = {${year}},`,
      eprint ? `  eprint = {${eprint}},` : `  journal = {arXiv},`,
      `  url = {${p.url}}`,
      `}`,
    ].join('\n');
  }
  return `${p.authors || 'arXiv Authors'} (${year}). ${p.title}. ${
    eprint ? `arXiv:${eprint}` : 'arXiv'
  }. ${p.url}`;
}

export function ArchiveView({
  editions,
  activeEditionId,
  onOpenEdition,
  readIds,
  onToggleRead,
  onMarkRead,
  searchQuery = '',
  schedule,
}: ArchiveViewProps) {
  const [tab, setTab] = useState<ArchiveTab>('editions');
  const [periods, setPeriods] = useState<RoundupPeriodMeta[]>([]);
  const [loadingPeriods, setLoadingPeriods] = useState(true);
  const [periodsError, setPeriodsError] = useState<string | null>(null);

  const [selectedYearKey, setSelectedYearKey] = useState<string>('');
  const [selectedQuarterKey, setSelectedQuarterKey] = useState<string>('');

  const [roundupCache, setRoundupCache] = useState<Record<string, ArchiveRoundup>>({});
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [roundupError, setRoundupError] = useState<string | null>(null);
  const [preloadingYears, setPreloadingYears] = useState(false);
  const autoFetchedRef = useRef<Set<string>>(new Set());

  const [paperFormat, setPaperFormat] = useState<PaperFormat>('abstracts');
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('apa');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [stacks, setStacks] = useState<ConsolidatedStack[]>([]);
  const [expandedStackKey, setExpandedStackKey] = useState<string | null>(null);
  const [allArchiveEditions, setAllArchiveEditions] = useState<Edition[] | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const loadPeriods = useCallback(async () => {
    setLoadingPeriods(true);
    setPeriodsError(null);
    try {
      const res = await fetch('/api/archive/periods');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load archive periods.');
      }
      const nextPeriods: RoundupPeriodMeta[] = data.periods ?? [];
      setPeriods(nextPeriods);
      const years = nextPeriods.filter((p) => p.granularity === 'yearly');
      const quarters = nextPeriods.filter((p) => p.granularity === 'quarterly');
      if (years.length > 0) {
        setSelectedYearKey((prev) =>
          prev && years.some((y) => y.key === prev) ? prev : years[0].key
        );
      }
      if (quarters.length > 0) {
        setSelectedQuarterKey((prev) =>
          prev && quarters.some((q) => q.key === prev) ? prev : quarters[0].key
        );
      }
    } catch (err) {
      setPeriodsError(err instanceof Error ? err.message : 'Unable to reach archive endpoint.');
    } finally {
      setLoadingPeriods(false);
    }
  }, []);

  useEffect(() => {
    loadPeriods();
    fetch('/api/archive/stacks')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.stacks) setStacks(data.stacks as ConsolidatedStack[]);
      })
      .catch(() => {
        // Optional
      });
  }, [loadPeriods]);

  const handleLoadAllEditions = async () => {
    setLoadingOlder(true);
    try {
      const res = await fetch('/api/archive/editions');
      if (res.ok) {
        const data = await res.json();
        setAllArchiveEditions(data.editions ?? []);
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const fetchRoundup = useCallback(async (periodKey: string, forceRefresh = false) => {
    if (!periodKey) return;
    setLoadingKey(periodKey);
    setRoundupError(null);
    try {
      const url = `/api/archive/roundup/${encodeURIComponent(periodKey)}${
        forceRefresh ? '?refresh=true' : ''
      }`;
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Could not fetch ${periodKey} round-up.`);
      }
      const roundup = data as ArchiveRoundup;
      setRoundupCache((prev) => ({ ...prev, [periodKey]: roundup }));
      setPeriods((prev) =>
        prev.map((p) => (p.key === roundup.period.key ? roundup.period : p))
      );
    } catch (err) {
      setRoundupError(
        err instanceof Error ? err.message : `Failed to load round-up for ${periodKey}.`
      );
    } finally {
      setLoadingKey(null);
    }
  }, []);

  const handlePreloadAll = async () => {
    setPreloadingYears(true);
    setRoundupError(null);
    try {
      const res = await fetch('/api/archive/preload-all', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not sync all archive periods.');
      }
      await loadPeriods();
      const activeKey = tab === 'yearly' ? selectedYearKey : selectedQuarterKey;
      if (activeKey) {
        await fetchRoundup(activeKey, false);
      }
    } catch (err) {
      setRoundupError(
        err instanceof Error ? err.message : 'Failed to sync all archive periods.'
      );
    } finally {
      setPreloadingYears(false);
    }
  };

  // Auto-load active yearly / quarterly round-up once when tab or selection changes
  useEffect(() => {
    const key = tab === 'yearly' ? selectedYearKey : tab === 'quarterly' ? selectedQuarterKey : '';
    if (!key || roundupCache[key] || loadingKey === key || autoFetchedRef.current.has(key)) return;
    autoFetchedRef.current.add(key);
    fetchRoundup(key, false);
  }, [tab, selectedYearKey, selectedQuarterKey, roundupCache, loadingKey, fetchRoundup]);

  const yearlyPeriods = useMemo(
    () =>
      periods
        .filter((p) => p.granularity === 'yearly')
        .sort((a, b) => b.year - a.year),
    [periods]
  );

  const quarterlyPeriods = useMemo(
    () => periods.filter((p) => p.granularity === 'quarterly'),
    [periods]
  );

  const quartersByYear = useMemo(() => {
    const map = new Map<number, Array<RoundupPeriodMeta | null>>();
    const years = Array.from(new Set(quarterlyPeriods.map((q) => q.year))).sort((a, b) => b - a);
    for (const yr of years) {
      const row: Array<RoundupPeriodMeta | null> = [null, null, null, null];
      for (const q of quarterlyPeriods) {
        if (q.year === yr && q.quarter) {
          row[q.quarter - 1] = q;
        }
      }
      map.set(yr, row);
    }
    return Array.from(map.entries());
  }, [quarterlyPeriods]);

  const anyPeriodUncached = useMemo(
    () => periods.some((p) => p.cachedCount === 0),
    [periods]
  );

  const maxYearMatches = useMemo(
    () => Math.max(1, ...yearlyPeriods.map((y) => y.totalMatches || 0)),
    [yearlyPeriods]
  );

  const activePeriodKey = tab === 'yearly' ? selectedYearKey : selectedQuarterKey;
  const activeRoundup = activePeriodKey ? roundupCache[activePeriodKey] ?? null : null;
  const activePeriodMeta = periods.find((p) => p.key === activePeriodKey) ?? activeRoundup?.period ?? null;

  const qLower = searchQuery.trim().toLowerCase();

  const displayedEditions = allArchiveEditions ?? editions;

  const filteredEditions = useMemo(() => {
    if (!qLower) return displayedEditions;
    return displayedEditions.filter((ed) => {
      const lead = ed.items.find((i) => i.id === ed.leadItemId) ?? ed.items[0];
      return `issue ${ed.issueNumber} ${ed.title} ${ed.subtitle} ${ed.dateRange} ${
        lead?.title ?? ''
      }`
        .toLowerCase()
        .includes(qLower);
    });
  }, [displayedEditions, qLower]);

  const filteredPapers = useMemo(() => {
    const list = activeRoundup?.papers ?? [];
    if (!qLower) return list;
    return list.filter((p) =>
      `${p.title} ${p.summary} ${p.authors} ${p.category} ${p.arxivId ?? ''}`
        .toLowerCase()
        .includes(qLower)
    );
  }, [activeRoundup, qLower]);

  const copyCitation = async (paper: RoundupPaperItem) => {
    const text = formatCitation(paper, citationStyle);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(paper.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Optional
    }
  };

  const renderPaperReadButton = (id: string) => {
    const isRead = readSet.has(id);
    return (
      <button
        type="button"
        onClick={() => onToggleRead(id)}
        aria-label={isRead ? 'Mark as unread' : 'Mark as read'}
        className={`inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
          isRead
            ? 'text-[#15803D] dark:text-[#4ADE80] hover:text-[#166534] dark:hover:text-[#86EFAC]'
            : 'text-[#C2410C] dark:text-[#FB923C] hover:text-[#9A3412] dark:hover:text-[#FDBA74]'
        }`}
      >
        {isRead ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A34A] dark:text-[#4ADE80]" />
        ) : (
          <Circle className="h-3.5 w-3.5 shrink-0 text-[#EA580C] dark:text-[#FB923C]" />
        )}
        <span>{isRead ? 'Read' : 'Unread'}</span>
      </button>
    );
  };

  const cachedYearlyCount = yearlyPeriods.filter((y) => y.cachedCount > 0).length;
  const cachedQuarterlyCount = quarterlyPeriods.filter((q) => q.cachedCount > 0).length;

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Broadsheet Masthead */}
      <section className="pb-5 border-b border-[#DEDAD0] dark:border-[#2A2D36] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
              ARCHIVE DESK
            </span>
            <span aria-hidden="true">·</span>
            <span>{editions.length} weekly {editions.length === 1 ? 'edition' : 'editions'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {cachedYearlyCount}/{yearlyPeriods.length || 5} annual cached
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {cachedQuarterlyCount}/{quarterlyPeriods.length || 20} quarters cached
            </span>
          </div>
          <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
            {schedule
              ? `Released ${schedule.releaseLabel} · Next: ${new Date(
                  schedule.nextReleaseAt
                ).toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  timeZone: 'UTC',
                })}`
              : 'Source-verbatim arXiv · Beginning 2022'}
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-3xl">
            <h1 className="font-display editorial-balance text-[clamp(1.6rem,2.8vw,2.25rem)] font-semibold leading-[1.15] tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
              Archive &amp; Round-Ups
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              Browse past weekly editions stored in DuckDB, alongside Yearly and Quarterly arXiv round-ups (2022–present) aligned with agentic AI, System Models, continuous &amp; long-horizon learning, world models, 1-bit, and eco-friendly research.
            </p>
          </div>

          {tab !== 'editions' && anyPeriodUncached && (
            <button
              type="button"
              onClick={handlePreloadAll}
              disabled={preloadingYears}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#B91C1C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#991B1B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {preloadingYears ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {preloadingYears ? 'Syncing 2022–Present...' : 'Sync All 2022+ Periods'}
            </button>
          )}
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Archive sections"
          className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2D36] overflow-x-auto max-w-full"
        >
          {(
            [
              {
                id: 'editions',
                label: 'Past Editions',
                count: editions.length,
                icon: BookOpen,
              },
              {
                id: 'yearly',
                label: 'Yearly (2022+)',
                count: yearlyPeriods.length || 5,
                icon: Calendar,
              },
              {
                id: 'quarterly',
                label: 'Quarterly (Q1 2022+)',
                count: quarterlyPeriods.length || 20,
                icon: Table2,
              },
            ] as const
          ).map((entry) => {
            const Icon = entry.icon;
            const active = tab === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(entry.id)}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5]'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{entry.label}</span>
                <span className="font-mono text-[10px] tabular-nums text-[#71717A] dark:text-[#A1A1AA]">
                  {entry.count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {periodsError && tab !== 'editions' && (
        <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] px-4 py-2.5 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {periodsError}
        </div>
      )}

      {/* TAB 1: Past Weekly Editions */}
      {tab === 'editions' && (
        <section className="space-y-5">
          <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-[#F2EFE9]/60 dark:bg-[#14161B] px-4 py-2.5 text-xs text-[#52525B] dark:text-[#A1A1AA] flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                Active window: last {schedule?.activeWeeklyLimit ?? 12} weekly editions.
              </strong>{' '}
              Released Mondays at 08:00 UTC; older issues stay archived in DuckDB and roll into Quarterly &amp; Yearly stacks as periods close.
            </span>
            {schedule?.nextReleaseAt && (
              <span className="font-mono text-[11px] tabular-nums text-[#B91C1C] dark:text-[#F87171] shrink-0">
                Next release:{' '}
                {new Date(schedule.nextReleaseAt).toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
              </span>
            )}
          </div>

          {filteredEditions.length === 0 ? (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] py-12 px-6 text-center text-sm text-[#71717A] dark:text-[#A1A1AA]">
              No stored weekly editions match “{searchQuery.trim()}”.
            </div>
          ) : (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
              {filteredEditions.map((ed) => {
                const readCount = ed.items.filter((i) => readSet.has(i.id)).length;
                const total = ed.items.length;
                const unreadCount = total - readCount;
                const allRead = total > 0 && readCount === total;
                const leadItem = ed.items.find((i) => i.id === ed.leadItemId) ?? ed.items[0];
                const isCurrent = ed.id === activeEditionId;

                return (
                  <article
                    key={ed.id}
                    className="p-5 sm:p-6 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-[#FAF9F6]/60 dark:hover:bg-[#1C1E26]/60 transition-colors"
                  >
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums">
                        <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                          Issue #{ed.issueNumber}
                        </span>
                        <span aria-hidden="true" className="text-[#A1A1AA]">
                          ·
                        </span>
                        <span className="text-[#52525B] dark:text-[#A1A1AA]">{ed.dateRange}</span>
                        <span aria-hidden="true" className="text-[#A1A1AA]">
                          ·
                        </span>
                        <span className="text-[#71717A] dark:text-[#A1A1AA]">
                          {total} entries · {ed.readTimeTotal}
                        </span>
                        {isCurrent && (
                          <>
                            <span aria-hidden="true" className="text-[#A1A1AA]">
                              ·
                            </span>
                            <span className="text-[#18181B] dark:text-[#F4F4F5] font-semibold">
                              Active
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="font-display text-xl font-semibold leading-snug text-[#18181B] dark:text-[#F4F4F5]">
                        <button
                          type="button"
                          onClick={() => onOpenEdition(ed.id)}
                          className="text-left hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors cursor-pointer"
                        >
                          {ed.title}
                        </button>
                      </h2>

                      {leadItem && (
                        <p className="text-xs text-[#3F3F46] dark:text-[#D4D4D8] pt-1">
                          <span className="font-mono uppercase tracking-[0.04em] text-[10px] text-[#71717A] dark:text-[#A1A1AA] mr-2">
                            Lead
                          </span>
                          <span className="font-medium">{leadItem.title}</span>
                          <span className="text-[#71717A] dark:text-[#A1A1AA]">
                            {' '}
                            — {leadItem.sourceName}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex md:flex-col items-center md:items-end justify-between gap-3 shrink-0 pt-1">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono text-xs tabular-nums ${
                          allRead
                            ? 'text-[#15803D] dark:text-[#4ADE80]'
                            : 'text-[#C2410C] dark:text-[#FB923C]'
                        }`}
                      >
                        {allRead ? (
                          <CheckCircle2 className="h-4 w-4 text-[#16A34A] dark:text-[#4ADE80]" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 text-[#EA580C] dark:text-[#FB923C]" />
                        )}
                        {allRead ? 'All read' : `${unreadCount} unread`}
                      </span>

                      <button
                        type="button"
                        onClick={() => onOpenEdition(ed.id)}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#14161B] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:border-[#B91C1C] dark:hover:border-[#F87171] hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span>Open Issue</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Deep DuckDB archive loader when more than 12 weekly issues exist */}
          {schedule && schedule.archivedEditionsCount > 0 && !allArchiveEditions && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleLoadAllEditions}
                disabled={loadingOlder}
                className="inline-flex items-center gap-2 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-4 py-2 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:border-[#B91C1C] dark:hover:border-[#F87171] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loadingOlder ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Show older archived issues in DuckDB ({schedule.archivedEditionsCount} more)
              </button>
            </div>
          )}

          {/* Consolidated Quarterly & Yearly Edition Stacks */}
          {stacks.length > 0 && (
            <div className="pt-4 border-t border-[#DEDAD0] dark:border-[#2A2D36] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5] inline-flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#B91C1C] dark:text-[#F87171]" />
                    Quarterly &amp; Yearly Edition Stacks
                  </h2>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    As each quarter and year closes, weekly editions are consolidated automatically into immutable DuckDB stacks.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {stacks.map((stack) => {
                  const isOpen = expandedStackKey === stack.periodKey;
                  const sealed = stack.status === 'consolidated';
                  return (
                    <article
                      key={stack.periodKey}
                      className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#B91C1C] dark:text-[#F87171]">
                            {stack.granularity === 'yearly' ? 'Annual Stack' : 'Quarterly Stack'}
                          </div>
                          <h3 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                            {stack.label}
                          </h3>
                        </div>
                        <span
                          className={`font-mono text-[11px] inline-flex items-center gap-1 shrink-0 ${
                            sealed
                              ? 'text-[#15803D] dark:text-[#4ADE80]'
                              : 'text-[#C2410C] dark:text-[#FB923C]'
                          }`}
                        >
                          {sealed ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Circle className="h-3 w-3" />
                          )}
                          {sealed ? 'Consolidated' : 'Accumulating'}
                        </span>
                      </div>

                      <div className="font-mono text-[11px] tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
                        <span className="text-[#18181B] dark:text-[#F4F4F5] font-medium">
                          {stack.editionCount}
                        </span>{' '}
                        weekly {stack.editionCount === 1 ? 'edition' : 'editions'} ·{' '}
                        <span className="text-[#18181B] dark:text-[#F4F4F5] font-medium">
                          {stack.itemCount}
                        </span>{' '}
                        entries
                      </div>

                      <p className="text-xs text-[#3F3F46] dark:text-[#D4D4D8] line-clamp-2">
                        Lead: {stack.leadHeadline}
                      </p>

                      <button
                        type="button"
                        onClick={() => setExpandedStackKey(isOpen ? null : stack.periodKey)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-2 cursor-pointer"
                      >
                        {isOpen ? (
                          <>
                            Hide consolidated headlines <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            View {stack.topItems.length} deduplicated headlines{' '}
                            <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>

                      {isOpen && (
                        <ul className="pt-2 border-t border-[#DEDAD0] dark:border-[#2A2D36] space-y-1.5 text-xs">
                          {stack.topItems.map((it, idx) => (
                            <li key={`${stack.periodKey}-${idx}`} className="flex items-start gap-2">
                              <span className="font-mono text-[10px] text-[#71717A] dark:text-[#A1A1AA] shrink-0 pt-0.5 tabular-nums">
                                #{it.issueNumber}
                              </span>
                              <a
                                href={safeHref(it.sourceUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#18181B] dark:text-[#F4F4F5] hover:text-[#B91C1C] dark:hover:text-[#F87171] leading-snug"
                              >
                                {it.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Yearly Round-Ups (2022–Present) */}
      {tab === 'yearly' && (
        <section className="space-y-5">
          {loadingPeriods && yearlyPeriods.length === 0 ? (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] py-12 px-6 flex items-center justify-center gap-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
              <Loader2 className="h-4 w-4 animate-spin text-[#B91C1C]" />
              Loading yearly archive catalog...
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {yearlyPeriods.map((yp) => {
                const selected = yp.key === selectedYearKey;
                const isCached = yp.cachedCount > 0;
                const barPct =
                  yp.totalMatches > 0
                    ? Math.max(6, Math.round((yp.totalMatches / maxYearMatches) * 100))
                    : 0;
                return (
                  <button
                    key={yp.key}
                    type="button"
                    onClick={() => setSelectedYearKey(yp.key)}
                    className={`rounded-sm border p-3.5 text-left transition-colors cursor-pointer space-y-2 ${
                      selected
                        ? 'border-[#B91C1C] dark:border-[#F87171] bg-white dark:bg-[#1F222A]'
                        : 'border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] hover:border-[#B91C1C]/60 dark:hover:border-[#F87171]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xl font-semibold text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
                        {yp.year}
                      </span>
                      {isCached ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-[#EA580C] dark:text-[#FB923C]" />
                      )}
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
                      {isCached ? (
                        <>
                          <span className="text-[#18181B] dark:text-[#F4F4F5] font-medium">
                            {yp.totalMatches.toLocaleString()}
                          </span>{' '}
                          arXiv matches
                        </>
                      ) : (
                        'Click to fetch'
                      )}
                    </div>
                    <div className="h-1 w-full bg-[#EFECE6] dark:bg-[#232630] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          selected
                            ? 'bg-[#B91C1C] dark:bg-[#F87171]'
                            : 'bg-[#A1A1AA] dark:bg-[#52525B]'
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                    <p className="font-mono text-[10px] text-[#71717A] dark:text-[#A1A1AA]">
                      {isCached ? `${yp.cachedCount} curated papers` : 'Not cached yet'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Quarterly Matrix (Q1 2022–Present) */}
      {tab === 'quarterly' && (
        <section className="overflow-x-auto rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20]">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B] font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                <th className="py-2.5 px-4 text-left w-24">Year</th>
                <th className="py-2.5 px-3 text-left">Q1 (Jan–Mar)</th>
                <th className="py-2.5 px-3 text-left">Q2 (Apr–Jun)</th>
                <th className="py-2.5 px-3 text-left">Q3 (Jul–Sep)</th>
                <th className="py-2.5 px-3 text-left">Q4 (Oct–Dec)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
              {quartersByYear.map(([yr, row]) => (
                <tr key={yr}>
                  <td className="py-2.5 px-4 font-display text-base font-semibold tabular-nums text-[#18181B] dark:text-[#F4F4F5]">
                    {yr}
                  </td>
                  {row.map((cell, idx) => {
                    if (!cell) {
                      return (
                        <td
                          key={`${yr}-q${idx + 1}`}
                          className="py-2.5 px-3 font-mono text-[11px] text-[#A1A1AA] dark:text-[#52525B]"
                        >
                          —
                        </td>
                      );
                    }
                    const selected = cell.key === selectedQuarterKey;
                    const cached = cell.cachedCount > 0;
                    return (
                      <td key={cell.key} className="py-2 px-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedQuarterKey(cell.key)}
                          className={`w-full flex items-center justify-between gap-2 rounded-sm border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#B91C1C] dark:border-[#F87171] bg-[#FEF2F2]/60 dark:bg-[#2A191B] text-[#B91C1C] dark:text-[#F87171]'
                              : 'border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6]/60 dark:bg-[#14161B] text-[#18181B] dark:text-[#F4F4F5] hover:border-[#B91C1C]/60 dark:hover:border-[#F87171]/60'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block font-mono text-[11px] font-semibold">
                              Q{cell.quarter} {cell.year}
                            </span>
                            <span className="block font-mono text-[10px] tabular-nums text-[#71717A] dark:text-[#A1A1AA]">
                              {cached
                                ? `${cell.totalMatches.toLocaleString()} matches`
                                : 'Fetch live'}
                            </span>
                          </span>
                          {cached ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A34A] dark:text-[#4ADE80]" />
                          ) : (
                            <Circle className="h-3 w-3 shrink-0 text-[#EA580C] dark:text-[#FB923C]" />
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Shared Paper Listing for Yearly & Quarterly Tabs */}
      {tab !== 'editions' && (
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-[#DEDAD0] dark:border-[#2A2D36]">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                {activePeriodMeta ? activePeriodMeta.label : 'Select a period'}
              </h2>
              {activePeriodMeta && (
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#71717A] dark:text-[#A1A1AA]">
                  {activePeriodMeta.dateRange}
                  {activePeriodMeta.totalMatches > 0 && (
                    <>
                      {' '}
                      ·{' '}
                      <span className="text-[#18181B] dark:text-[#F4F4F5] font-medium">
                        {activePeriodMeta.totalMatches.toLocaleString()}
                      </span>{' '}
                      total arXiv matches
                    </>
                  )}
                  {activeRoundup && (
                    <>
                      {' '}
                      ·{' '}
                      {activeRoundup.source === 'duckdb'
                        ? 'Cached in DuckDB'
                        : 'Live arXiv synced to DuckDB'}
                    </>
                  )}
                  {activePeriodMeta.fetchedAt && (
                    <> · {formatRelativeDate(activePeriodMeta.fetchedAt)}</>
                  )}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Citation toggle */}
              <div className="inline-flex items-center rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-0.5 border border-[#DEDAD0] dark:border-[#2A2D36] text-[11px] font-mono">
                {(['apa', 'bibtex'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setCitationStyle(style)}
                    className={`rounded-sm px-2 py-1 uppercase transition-colors cursor-pointer ${
                      citationStyle === style
                        ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5] font-semibold'
                        : 'text-[#52525B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>

              {/* Abstracts vs Table toggle */}
              <div className="inline-flex items-center rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-0.5 border border-[#DEDAD0] dark:border-[#2A2D36] text-xs">
                <button
                  type="button"
                  onClick={() => setPaperFormat('abstracts')}
                  className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 transition-colors cursor-pointer ${
                    paperFormat === 'abstracts'
                      ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5] font-medium'
                      : 'text-[#52525B] dark:text-[#A1A1AA]'
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  Abstracts
                </button>
                <button
                  type="button"
                  onClick={() => setPaperFormat('table')}
                  className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 transition-colors cursor-pointer ${
                    paperFormat === 'table'
                      ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5] font-medium'
                      : 'text-[#52525B] dark:text-[#A1A1AA]'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Table
                </button>
              </div>

              {activePeriodKey && (
                <button
                  type="button"
                  onClick={() => fetchRoundup(activePeriodKey, true)}
                  disabled={loadingKey === activePeriodKey}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:border-[#B91C1C] dark:hover:border-[#F87171] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      loadingKey === activePeriodKey ? 'animate-spin' : ''
                    }`}
                  />
                  Refresh from arXiv
                </button>
              )}
            </div>
          </div>

          {roundupError && (
            <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] px-4 py-2.5 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
              {roundupError}
            </div>
          )}

          {loadingKey === activePeriodKey && !activeRoundup ? (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] py-16 px-6 flex flex-col items-center justify-center gap-2 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-[#B91C1C] dark:text-[#F87171]" />
              <p className="font-display text-base text-[#18181B] dark:text-[#F4F4F5]">
                Fetching {activePeriodMeta?.label ?? activePeriodKey} from arXiv
              </p>
              <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
                Results are stored verbatim in DuckDB so future reads are instant.
              </p>
            </div>
          ) : filteredPapers.length === 0 ? (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] py-12 px-6 text-center text-sm text-[#71717A] dark:text-[#A1A1AA]">
              {qLower
                ? `No papers in this round-up match “${searchQuery.trim()}”.`
                : 'No papers returned for this period yet.'}
            </div>
          ) : paperFormat === 'abstracts' ? (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
              {filteredPapers.map((paper, idx) => {
                const isRead = readSet.has(paper.id);
                const isCopied = copiedId === paper.id;
                return (
                  <article key={paper.id} className="p-4 sm:p-5">
                    <div className="grid gap-2 md:grid-cols-12 items-start">
                      <div className="md:col-span-3 text-[11px] font-mono text-[#71717A] dark:text-[#A1A1AA] flex md:flex-col flex-wrap gap-x-2 gap-y-0.5 tabular-nums">
                        <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                          {String(idx + 1).padStart(2, '0')} · {paper.category || 'cs.AI'}
                        </span>
                        <span>{paper.published.slice(0, 10)}</span>
                        {paper.arxivId && <span>{paper.arxivId}</span>}
                      </div>

                      <div className="md:col-span-9 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <h3
                            className={`font-display text-lg font-medium leading-snug ${
                              isRead
                                ? 'text-[#52525B] dark:text-[#A1A1AA]'
                                : 'text-[#18181B] dark:text-[#F4F4F5]'
                            }`}
                          >
                            <a
                              href={safeHref(paper.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => onMarkRead(paper.id)}
                              className="hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors"
                            >
                              {paper.title}
                            </a>
                          </h3>
                          <div className="shrink-0 pt-0.5">{renderPaperReadButton(paper.id)}</div>
                        </div>

                        {paper.authors && (
                          <p className="text-xs italic text-[#52525B] dark:text-[#A1A1AA]">
                            {paper.authors}
                          </p>
                        )}

                        <p className="text-sm leading-[1.65] text-[#3F3F46] dark:text-[#D4D4D8] max-w-[70ch]">
                          {paper.summary}
                        </p>

                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium">
                          <a
                            href={safeHref(paper.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onMarkRead(paper.id)}
                            className="inline-flex items-center gap-1 text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                          >
                            Read on arXiv
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => copyCitation(paper)}
                            className="inline-flex items-center gap-1 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                                Copied {citationStyle.toUpperCase()}
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Copy {citationStyle.toUpperCase()}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B] text-[11px] font-semibold text-[#52525B] dark:text-[#A1A1AA]">
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3">Title &amp; Authors</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Category</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Published</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
                  {filteredPapers.map((paper) => {
                    const isRead = readSet.has(paper.id);
                    const isCopied = copiedId === paper.id;
                    return (
                      <tr
                        key={paper.id}
                        className="hover:bg-[#FAF9F6]/80 dark:hover:bg-[#1E2028] transition-colors"
                      >
                        <td className="py-3 px-3 align-top whitespace-nowrap">
                          {renderPaperReadButton(paper.id)}
                        </td>
                        <td className="py-3 px-3 align-top max-w-lg">
                          <a
                            href={safeHref(paper.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onMarkRead(paper.id)}
                            className={`text-sm font-medium hover:text-[#B91C1C] dark:hover:text-[#F87171] ${
                              isRead
                                ? 'text-[#52525B] dark:text-[#A1A1AA]'
                                : 'text-[#18181B] dark:text-[#F4F4F5]'
                            }`}
                          >
                            {paper.title}
                          </a>
                          {paper.authors && (
                            <p className="mt-0.5 text-[11px] italic text-[#71717A] dark:text-[#A1A1AA] line-clamp-1">
                              {paper.authors}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap font-mono text-[11px] text-[#B91C1C] dark:text-[#F87171]">
                          {paper.category || 'cs.AI'}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA]">
                          {paper.published.slice(0, 10)}
                        </td>
                        <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => copyCitation(paper)}
                              className="inline-flex items-center gap-1 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              {citationStyle.toUpperCase()}
                            </button>
                            <a
                              href={safeHref(paper.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => onMarkRead(paper.id)}
                              className="inline-flex items-center gap-0.5 font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline"
                            >
                              arXiv
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
