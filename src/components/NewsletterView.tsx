import {
  ArrowUpDown,
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Columns3,
  Copy,
  GitCommitVertical,
  History,
  LayoutList,
  RefreshCw,
  ShieldCheck,
  Table2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { DispatchItem, Edition, ItemCategory, WeeklyScheduleMeta } from '../../shared/types';
import { CATEGORY_LABELS, formatCompactNumber, safeHref } from '../lib/safeUrl';
import { HeuristicCard } from './HeuristicCard';

export type NewsletterFormat = 'digest' | 'table' | 'board' | 'timeline';

type SortKey = 'default' | 'category' | 'source' | 'readTime' | 'status';

interface NewsletterViewProps {
  editions: Edition[];
  activeEdition: Edition;
  onSelectEdition: (id: string) => void;
  filter: 'all' | 'unread' | 'saved' | ItemCategory;
  onChangeFilter: (filter: 'all' | 'unread' | 'saved' | ItemCategory) => void;
  searchQuery: string;
  onRefresh: () => void;
  isRefreshing: boolean;
  refreshError: string | null;
  bookmarks: string[];
  onToggleBookmark: (id: string) => void;
  readIds: string[];
  onMarkRead: (id: string) => void;
  onToggleRead: (id: string) => void;
  onMarkEditionRead: (itemIds: string[]) => void;
  onOpenArchive?: () => void;
  schedule?: WeeklyScheduleMeta;
  isPreview?: boolean;
  onPreviewLive?: () => void;
  onExitPreview?: () => void;
  isLoadingPreview?: boolean;
}

const STORAGE_FORMAT = 'agentic_ai_newsletter_format_v1';

const FILTER_OPTIONS: Array<{ id: 'all' | 'unread' | 'saved' | ItemCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'research', label: 'Research' },
  { id: 'python-repo', label: 'Python' },
  { id: 'benchmark', label: 'Benchmarks' },
  { id: 'video', label: 'Video' },
  { id: 'blog', label: 'Blogs' },
  { id: 'newsletter', label: 'Newsletters' },
  { id: 'saved', label: 'Saved' },
];

const FORMAT_OPTIONS: Array<{
  id: NewsletterFormat;
  label: string;
  hint: string;
  icon: typeof LayoutList;
}> = [
  { id: 'digest', label: 'Digest', hint: 'Structured reading list', icon: LayoutList },
  { id: 'table', label: 'Table', hint: 'Sortable dense ledger', icon: Table2 },
  { id: 'board', label: 'Board', hint: 'Side-by-side by section', icon: Columns3 },
  { id: 'timeline', label: 'Timeline', hint: 'Sequential numbered brief', icon: GitCommitVertical },
];

function parseMinutes(readTime: string): number {
  const m = readTime.match(/(\d+)/);
  return m ? Number(m[1]) : 99;
}

export function NewsletterView({
  editions,
  activeEdition,
  onSelectEdition,
  filter,
  onChangeFilter,
  searchQuery,
  onRefresh,
  isRefreshing,
  refreshError,
  bookmarks,
  onToggleBookmark,
  readIds,
  onMarkRead,
  onToggleRead,
  onMarkEditionRead,
  onOpenArchive,
  schedule,
  isPreview = false,
  onPreviewLive,
  onExitPreview,
  isLoadingPreview = false,
}: NewsletterViewProps) {
  const [format, setFormat] = useState<NewsletterFormat>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_FORMAT);
      if (saved === 'digest' || saved === 'table' || saved === 'board' || saved === 'timeline') {
        return saved;
      }
    } catch {
      // Optional
    }
    return 'digest';
  });
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [sortAsc, setSortAsc] = useState(true);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [auditingItemId, setAuditingItemId] = useState<string | null>(null);
  const [showBottomChecker, setShowBottomChecker] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FORMAT, format);
    } catch {
      // Optional
    }
  }, [format]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const editionReadCount = useMemo(
    () => activeEdition.items.filter((item) => readSet.has(item.id)).length,
    [activeEdition.items, readSet]
  );
  const editionTotal = activeEdition.items.length;
  const editionPct = editionTotal > 0 ? Math.round((editionReadCount / editionTotal) * 100) : 0;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = activeEdition.items;

    if (filter === 'saved') {
      list = list.filter((i) => bookmarks.includes(i.id));
    } else if (filter === 'unread') {
      list = list.filter((i) => !readSet.has(i.id));
    } else if (filter !== 'all') {
      list = list.filter((i) => i.category === filter);
    }

    if (q) {
      list = list.filter((i) =>
        `${i.title} ${i.summary} ${i.sourceName} ${CATEGORY_LABELS[i.category]} ${i.whyItMatters}`
          .toLowerCase()
          .includes(q)
      );
    }

    if (sortKey === 'default') return list;

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'category') {
        cmp = CATEGORY_LABELS[a.category].localeCompare(CATEGORY_LABELS[b.category]);
      } else if (sortKey === 'source') {
        cmp = a.sourceName.localeCompare(b.sourceName);
      } else if (sortKey === 'readTime') {
        cmp = parseMinutes(a.readTime) - parseMinutes(b.readTime);
      } else if (sortKey === 'status') {
        cmp = Number(readSet.has(a.id)) - Number(readSet.has(b.id));
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [activeEdition.items, filter, bookmarks, readSet, searchQuery, sortKey, sortAsc]);

  const boardGroups = useMemo(() => {
    const grouped = new Map<ItemCategory, DispatchItem[]>();
    for (const item of filteredItems) {
      const arr = grouped.get(item.category) ?? [];
      arr.push(item);
      grouped.set(item.category, arr);
    }
    return Array.from(grouped.entries()).map(([category, items]) => ({
      category,
      label: CATEGORY_LABELS[category],
      items,
      readCount: items.filter((i) => readSet.has(i.id)).length,
    }));
  }, [filteredItems, readSet]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const opening = !prev.includes(id);
      if (opening) onMarkRead(id);
      return opening ? [...prev, id] : prev.filter((item) => item !== id);
    });
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd(null), 1800);
    } catch {
      // Optional
    }
  };

  const renderReadButton = (id: string, compact = false) => {
    const isRead = readSet.has(id);
    return (
      <button
        type="button"
        onClick={() => onToggleRead(id)}
        className={`inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
          isRead
            ? 'text-[#15803D] dark:text-[#4ADE80] hover:text-[#166534] dark:hover:text-[#86EFAC]'
            : 'text-[#C2410C] dark:text-[#FB923C] hover:text-[#9A3412] dark:hover:text-[#FDBA74]'
        }`}
        aria-label={isRead ? 'Mark as unread' : 'Mark as read'}
      >
        {isRead ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A34A] dark:text-[#4ADE80]" />
        ) : (
          <Circle className="h-3.5 w-3.5 shrink-0 text-[#EA580C] dark:text-[#FB923C]" />
        )}
        <span>{isRead ? 'Read' : compact ? 'Unread' : 'Mark read'}</span>
      </button>
    );
  };

  const renderHeuristicLine = (item: DispatchItem) => {
    if (!item.heuristic) return null;
    const labelMap = { yes: 'Yes', partial: 'Partial', no: 'No', na: 'Unreported' };
    const isAuditing = auditingItemId === item.id;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
        <span>
          Verified split:{' '}
          <strong className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            {labelMap[item.heuristic.verifiedSplit]}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Traces:{' '}
          <strong className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            {labelMap[item.heuristic.releasedTraces]}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Cost:{' '}
          <strong className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            {item.heuristic.costPerTask}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => {
            setAuditingItemId(isAuditing ? null : item.id);
            onMarkRead(item.id);
          }}
          className="inline-flex items-center gap-1 font-medium text-[#B91C1C] dark:text-[#F87171] underline underline-offset-2 hover:text-[#991B1B] cursor-pointer"
        >
          <ShieldCheck className="h-3 w-3" />
          {isAuditing ? 'Hide check' : 'Check claim'}
        </button>
      </div>
    );
  };

  const unreadCount = activeEdition.items.filter((i) => !readSet.has(i.id)).length;

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Compact Masthead & Format Controls */}
      <section className="pb-4 border-b border-[#DEDAD0] dark:border-[#2A2D36] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
            <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
              {isPreview ? 'Live Preview (Not Stored)' : `Issue #${activeEdition.issueNumber}`}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeEdition.dateRange}</span>
            {schedule && !isPreview && (
              <>
                <span aria-hidden="true">·</span>
                <span>Next Monday: {new Date(schedule.nextReleaseAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{activeEdition.readTimeTotal}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                editionReadCount === editionTotal && editionTotal > 0
                  ? 'font-semibold text-[#15803D] dark:text-[#4ADE80]'
                  : 'font-semibold text-[#C2410C] dark:text-[#FB923C]'
              }
            >
              {editionReadCount}/{editionTotal} read ({editionPct}%)
            </span>
            {onOpenArchive && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenArchive}
                  className="text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-2 cursor-pointer"
                >
                  Browse archive &amp; 2022+ round-ups →
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full lg:hidden">
            <span className="inline-flex items-center gap-1 text-xs text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
              <History className="h-3.5 w-3.5" />
            </span>
            {editions.map((ed) => {
              const selected = ed.id === activeEdition.id;
              const edRead = ed.items.filter((i) => readSet.has(i.id)).length;
              const allDone = ed.items.length > 0 && edRead === ed.items.length;
              return (
                <button
                  key={ed.id}
                  type="button"
                  onClick={() => {
                    onSelectEdition(ed.id);
                    onChangeFilter('all');
                    setAuditingItemId(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#111216]'
                      : 'text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028]'
                  }`}
                >
                  #{ed.issueNumber}
                  {allDone ? (
                    <CheckCircle2 className="h-3 w-3 text-[#4ADE80] dark:text-[#15803D]" />
                  ) : (
                    <span className="text-[10px] text-[#C2410C] dark:text-[#FB923C]">
                      {edRead}/{ed.items.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-3xl">
            <h1 className="font-display editorial-balance text-[clamp(1.5rem,2.6vw,2.15rem)] font-semibold leading-[1.15] tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
              {activeEdition.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isPreview && onExitPreview ? (
              <button
                type="button"
                onClick={onExitPreview}
                className="rounded-sm border border-[#B91C1C] dark:border-[#F87171] bg-white dark:bg-[#181A20] px-3 py-1.5 text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1515] transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to Weekly Issue
              </button>
            ) : (
              onPreviewLive && (
                <button
                  type="button"
                  onClick={onPreviewLive}
                  disabled={isLoadingPreview}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:border-[#B91C1C] dark:hover:border-[#F87171] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoadingPreview ? 'animate-spin' : ''}`} />
                  {isLoadingPreview ? 'Building...' : 'Preview Live'}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => onMarkEditionRead(activeEdition.items.map((i) => i.id))}
              className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:border-[#16A34A] dark:hover:border-[#4ADE80] transition-colors cursor-pointer whitespace-nowrap"
            >
              {editionReadCount === editionTotal && editionTotal > 0
                ? 'All read'
                : 'Mark issue read'}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="sm:hidden inline-flex items-center gap-1.5 rounded-sm bg-[#B91C1C] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {isPreview && (
          <div className="rounded-sm border border-[#FED7AA] dark:border-[#9A3412] bg-[#FFF7ED] dark:bg-[#2A1A12] px-3.5 py-2 text-xs text-[#9A3412] dark:text-[#FDBA74]">
            On-demand preview — this edition is not stored in DuckDB. Official editions are archived automatically every Monday at 08:00 UTC.
          </div>
        )}

        {refreshError && (
          <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] px-3.5 py-2 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
            Live refresh note: {refreshError}
          </div>
        )}
      </section>

      {/* Toolbar: Category Filters + Display Format Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 max-w-full">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            const label =
              opt.id === 'saved' && bookmarks.length > 0
                ? `${opt.label} (${bookmarks.length})`
                : opt.id === 'unread'
                ? `${opt.label} (${unreadCount})`
                : opt.label;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeFilter(opt.id)}
                className={`rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#B91C1C] text-white dark:bg-[#B91C1C]'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Display Format Switcher */}
        <div
          role="tablist"
          aria-label="Choose newsletter display format"
          className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2D36] self-start xl:self-auto overflow-x-auto max-w-full"
        >
          {FORMAT_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = format === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={opt.hint}
                onClick={() => setFormat(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5]'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Format Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71717A] dark:text-[#A1A1AA] font-mono tabular-nums">
        <span>
          Showing {filteredItems.length} of {editionTotal} entries
          {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : ''}
        </span>
        <span>
          Format: <strong className="text-[#18181B] dark:text-[#F4F4F5]">{FORMAT_OPTIONS.find((f) => f.id === format)?.label}</strong> —{' '}
          {FORMAT_OPTIONS.find((f) => f.id === format)?.hint}
        </span>
      </div>

      {/* Empty state */}
      {filteredItems.length === 0 ? (
        <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] py-12 px-6 text-center text-sm text-[#71717A] dark:text-[#A1A1AA]">
          {filter === 'unread'
            ? 'You are all caught up on this issue.'
            : filter === 'saved'
            ? 'No saved items in this issue yet.'
            : 'No entries match your current filter or search.'}
        </div>
      ) : (
        <>
          {/* FORMAT 1: Text-First Digest List */}
          {format === 'digest' && (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
              {filteredItems.map((item, idx) => {
                const isExpanded = expandedIds.includes(item.id);
                const saved = bookmarks.includes(item.id);
                const isRead = readSet.has(item.id);
                const isAuditing = auditingItemId === item.id;
                const isLead = item.id === activeEdition.leadItemId;

                return (
                  <article key={item.id} className="p-4 sm:p-5">
                    <div className="grid gap-2 md:grid-cols-12 items-start">
                      <div className="md:col-span-3 text-[11px] text-[#71717A] dark:text-[#A1A1AA] flex md:flex-col flex-wrap gap-x-2 gap-y-0.5">
                        <div className="font-mono tabular-nums text-[#B91C1C] dark:text-[#F87171] font-semibold">
                          {String(idx + 1).padStart(2, '0')} · {CATEGORY_LABELS[item.category]}
                          {isLead ? ' · Lead' : ''}
                        </div>
                        <div>{item.sourceName}</div>
                        <div className="tabular-nums">
                          {item.duration ? `${item.duration} · ` : ''}
                          {item.readTime}
                        </div>
                        {item.arxivId && <div className="font-mono">{item.arxivId}</div>}
                        {item.pythonRepo && (
                          <div className="font-mono text-[#15803D] dark:text-[#4ADE80]">
                            Python
                            {item.pythonRepo.stars
                              ? ` · ★ ${formatCompactNumber(item.pythonRepo.stars)}`
                              : ''}
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-9">
                        <div className="flex items-start justify-between gap-3">
                          <h2
                            className={`font-display text-lg font-medium leading-snug ${
                              isRead
                                ? 'text-[#52525B] dark:text-[#A1A1AA]'
                                : 'text-[#18181B] dark:text-[#F4F4F5]'
                            }`}
                          >
                            <a
                              href={safeHref(item.sourceUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => onMarkRead(item.id)}
                              className="hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors"
                            >
                              {item.title}
                            </a>
                          </h2>
                          <div className="shrink-0 pt-0.5">{renderReadButton(item.id, true)}</div>
                        </div>

                        <p className="mt-1.5 text-sm leading-[1.65] text-[#3F3F46] dark:text-[#D4D4D8] max-w-[68ch]">
                          {item.summary}
                        </p>

                        {renderHeuristicLine(item)}

                        {isAuditing && (
                          <div className="mt-3 max-w-prose">
                            <HeuristicCard
                              compact
                              defaultOpen
                              initialClaim={`${item.title}. ${item.summary}`}
                              titleOverride="Check this benchmark claim"
                            />
                          </div>
                        )}

                        {isExpanded && (
                          <div className="mt-3 rounded-sm bg-[#FAF9F6] dark:bg-[#14161B] border border-[#DEDAD0] dark:border-[#2A2D36] p-3.5 space-y-2.5 max-w-prose">
                            <div>
                              <p className="text-[11px] font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                                Why it matters for builders
                              </p>
                              <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                                {item.whyItMatters}
                              </p>
                            </div>
                            {item.pythonRepo?.installCmd && (
                              <div className="flex items-center justify-between gap-2 rounded-sm bg-white dark:bg-[#181A20] border border-[#DEDAD0] dark:border-[#2A2D36] px-2.5 py-1.5 font-mono text-[11px]">
                                <span className="truncate">{item.pythonRepo.installCmd}</span>
                                <button
                                  type="button"
                                  onClick={() => copyCommand(item.pythonRepo!.installCmd!)}
                                  className="text-[#52525B] dark:text-[#A1A1AA] hover:text-[#B91C1C] cursor-pointer shrink-0"
                                  aria-label="Copy install command"
                                >
                                  {copiedCmd === item.pythonRepo.installCmd ? (
                                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs font-medium">
                          <a
                            href={safeHref(item.sourceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onMarkRead(item.id)}
                            className="inline-flex items-center gap-1 text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                          >
                            Read source
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => toggleExpand(item.id)}
                            className="inline-flex items-center gap-1 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                Less note <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Why it matters <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleBookmark(item.id)}
                            className="inline-flex items-center gap-1 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                          >
                            <Bookmark
                              className={`h-3.5 w-3.5 ${
                                saved
                                  ? 'fill-[#B91C1C] text-[#B91C1C] dark:fill-[#F87171] dark:text-[#F87171]'
                                  : ''
                              }`}
                            />
                            {saved ? 'Saved' : 'Save'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* FORMAT 2: High-Density Sortable Table Ledger */}
          {format === 'table' && (
            <div className="overflow-x-auto rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B] text-[11px] font-semibold text-[#52525B] dark:text-[#A1A1AA]">
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                      >
                        Status
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3">Title & Summary</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('category')}
                        className="inline-flex items-center gap-1 hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                      >
                        Section
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('source')}
                        className="inline-flex items-center gap-1 hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                      >
                        Source
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('readTime')}
                        className="inline-flex items-center gap-1 hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                      >
                        Read
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
                  {filteredItems.map((item) => {
                    const isRead = readSet.has(item.id);
                    const saved = bookmarks.includes(item.id);
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-[#FAF9F6]/80 dark:hover:bg-[#1E2028] transition-colors"
                      >
                        <td className="py-3 px-3 align-top whitespace-nowrap">
                          {renderReadButton(item.id, true)}
                        </td>
                        <td className="py-3 px-3 align-top max-w-md">
                          <a
                            href={safeHref(item.sourceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onMarkRead(item.id)}
                            className={`text-sm font-medium hover:text-[#B91C1C] dark:hover:text-[#F87171] ${
                              isRead
                                ? 'text-[#52525B] dark:text-[#A1A1AA]'
                                : 'text-[#18181B] dark:text-[#F4F4F5]'
                            }`}
                          >
                            {item.title}
                          </a>
                          <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#A1A1AA] line-clamp-1">
                            {item.summary}
                          </p>
                          {item.pythonRepo?.installCmd && (
                            <div className="mt-1 font-mono text-[10px] text-[#15803D] dark:text-[#4ADE80]">
                              {item.pythonRepo.installCmd}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap font-mono text-[11px] text-[#B91C1C] dark:text-[#F87171]">
                          {CATEGORY_LABELS[item.category]}
                        </td>
                        <td className="py-3 px-3 align-top whitespace-nowrap text-[#52525B] dark:text-[#A1A1AA]">
                          {item.sourceName}
                        </td>
                        <td className="py-3 px-3 align-top text-right font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap">
                          {item.readTime}
                        </td>
                        <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => onToggleBookmark(item.id)}
                              aria-label={saved ? 'Remove bookmark' : 'Save item'}
                              className="text-[#52525B] dark:text-[#A1A1AA] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Bookmark
                                className={`h-3.5 w-3.5 ${
                                  saved
                                    ? 'fill-[#B91C1C] text-[#B91C1C] dark:fill-[#F87171] dark:text-[#F87171]'
                                    : ''
                                }`}
                              />
                            </button>
                            <a
                              href={safeHref(item.sourceUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => onMarkRead(item.id)}
                              className="inline-flex items-center gap-0.5 font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline"
                            >
                              Open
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

          {/* FORMAT 3: Section-Grouped Matrix Board */}
          {format === 'board' && (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 items-start">
              {boardGroups.map((group) => {
                const allDone = group.readCount === group.items.length;
                return (
                  <section
                    key={group.category}
                    className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20]"
                  >
                    <div className="px-4 py-2.5 border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B] flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {group.label}
                      </h2>
                      <span
                        className={`font-mono text-[11px] tabular-nums inline-flex items-center gap-1 ${
                          allDone
                            ? 'text-[#15803D] dark:text-[#4ADE80]'
                            : 'text-[#C2410C] dark:text-[#FB923C]'
                        }`}
                      >
                        {allDone ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Circle className="h-3 w-3" />
                        )}
                        {group.readCount}/{group.items.length}
                      </span>
                    </div>

                    <div className="divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
                      {group.items.map((item) => {
                        const isRead = readSet.has(item.id);
                        const saved = bookmarks.includes(item.id);
                        return (
                          <article key={item.id} className="p-3.5 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] truncate">
                                {item.sourceName} · {item.readTime}
                              </span>
                              <button
                                type="button"
                                onClick={() => onToggleRead(item.id)}
                                aria-label={isRead ? 'Mark unread' : 'Mark read'}
                                className="shrink-0 cursor-pointer"
                              >
                                {isRead ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                                ) : (
                                  <Circle className="h-3.5 w-3.5 text-[#EA580C] dark:text-[#FB923C]" />
                                )}
                              </button>
                            </div>
                            <h3
                              className={`font-display text-sm font-medium leading-snug ${
                                isRead
                                  ? 'text-[#52525B] dark:text-[#A1A1AA]'
                                  : 'text-[#18181B] dark:text-[#F4F4F5]'
                              }`}
                            >
                              <a
                                href={safeHref(item.sourceUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => onMarkRead(item.id)}
                                className="hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                              >
                                {item.title}
                              </a>
                            </h3>
                            <p className="text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA] line-clamp-3">
                              {item.summary}
                            </p>
                            <div className="flex items-center justify-between pt-1 text-[11px]">
                              <a
                                href={safeHref(item.sourceUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => onMarkRead(item.id)}
                                className="inline-flex items-center gap-0.5 font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline"
                              >
                                Source
                                <ArrowUpRight className="h-3 w-3" />
                              </a>
                              <button
                                type="button"
                                onClick={() => onToggleBookmark(item.id)}
                                className="inline-flex items-center gap-1 text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                              >
                                <Bookmark
                                  className={`h-3 w-3 ${
                                    saved
                                      ? 'fill-[#B91C1C] text-[#B91C1C] dark:fill-[#F87171] dark:text-[#F87171]'
                                      : ''
                                  }`}
                                />
                                {saved ? 'Saved' : 'Save'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {/* FORMAT 4: Sequential Reading Timeline */}
          {format === 'timeline' && (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-4 sm:p-6">
              <div className="space-y-6">
                {filteredItems.map((item, idx) => {
                  const isRead = readSet.has(item.id);
                  const saved = bookmarks.includes(item.id);
                  const isLast = idx === filteredItems.length - 1;
                  return (
                    <article key={item.id} className="grid grid-cols-[2.25rem_1fr] gap-4">
                      <div className="flex flex-col items-center">
                        <button
                          type="button"
                          onClick={() => onToggleRead(item.id)}
                          aria-label={isRead ? 'Mark unread' : 'Mark read'}
                          className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-mono font-semibold tabular-nums cursor-pointer transition-colors ${
                            isRead
                              ? 'border-[#16A34A] dark:border-[#4ADE80] text-[#15803D] dark:text-[#4ADE80] bg-[#F0FDF4] dark:bg-[#14261B]'
                              : 'border-[#EA580C] dark:border-[#FB923C] text-[#C2410C] dark:text-[#FB923C] bg-[#FFF7ED] dark:bg-[#2A1A12]'
                          }`}
                        >
                          {isRead ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                        </button>
                        {!isLast && (
                          <div className="w-px flex-1 bg-[#DEDAD0] dark:bg-[#2A2D36] mt-2" />
                        )}
                      </div>

                      <div className={isLast ? '' : 'pb-6 border-b border-[#DEDAD0] dark:border-[#2A2D36]'}>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                            <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                              {CATEGORY_LABELS[item.category]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{item.sourceName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.readTime}</span>
                          </div>
                          {renderReadButton(item.id, true)}
                        </div>
                        <h2
                          className={`mt-1 font-display text-lg font-medium leading-snug ${
                            isRead
                              ? 'text-[#52525B] dark:text-[#A1A1AA]'
                              : 'text-[#18181B] dark:text-[#F4F4F5]'
                          }`}
                        >
                          <a
                            href={safeHref(item.sourceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onMarkRead(item.id)}
                            className="hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                          >
                            {item.title}
                          </a>
                        </h2>
                        <p className="mt-1.5 text-sm leading-[1.65] text-[#3F3F46] dark:text-[#D4D4D8] max-w-[68ch]">
                          {item.summary}
                        </p>
                        <p className="mt-1.5 text-xs leading-[1.6] text-[#52525B] dark:text-[#A1A1AA] max-w-[68ch]">
                          <strong className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
                            Takeaway:
                          </strong>{' '}
                          {item.whyItMatters}
                        </p>
                        <div className="mt-2.5 flex items-center gap-4 text-xs font-medium">
                          <a
                            href={safeHref(item.sourceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onMarkRead(item.id)}
                            className="inline-flex items-center gap-1 text-[#B91C1C] dark:text-[#F87171] hover:underline"
                          >
                            Open original <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onToggleBookmark(item.id)}
                            className="inline-flex items-center gap-1 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                          >
                            <Bookmark
                              className={`h-3.5 w-3.5 ${
                                saved
                                  ? 'fill-[#B91C1C] text-[#B91C1C] dark:fill-[#F87171] dark:text-[#F87171]'
                                  : ''
                              }`}
                            />
                            {saved ? 'Saved' : 'Save'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Quiet, on-demand editorial footnote for checking outside benchmark claims */}
      <div className="pt-4 border-t border-[#DEDAD0] dark:border-[#2A2D36] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          <span>
            <strong className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
              Editor’s note:
            </strong>{' '}
            {activeEdition.editorNote}
          </span>
          <button
            type="button"
            onClick={() => setShowBottomChecker((prev) => !prev)}
            className="inline-flex items-center gap-1 font-medium text-[#B91C1C] dark:text-[#F87171] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {showBottomChecker ? 'Hide Benchmark Claim Check' : 'Check an external claim'}
          </button>
        </div>

        {showBottomChecker && <HeuristicCard defaultOpen />}
      </div>
    </div>
  );
}
