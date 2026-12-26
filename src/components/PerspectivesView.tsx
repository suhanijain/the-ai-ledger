import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  LayoutList,
  Loader2,
  RefreshCw,
  Table2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PerspectiveItem } from '../../shared/types';
import { formatRelativeDate, safeHref } from '../lib/safeUrl';

interface PerspectivesViewProps {
  items: PerspectiveItem[];
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onSync: () => void;
  searchQuery?: string;
  readIds: string[];
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
}

const INSTITUTIONS: Array<'all' | PerspectiveItem['institution']> = [
  'all',
  'Harvard',
  'Wharton',
  'MIT',
  'Berkeley',
];

export function PerspectivesView({
  items,
  lastSyncedAt,
  isSyncing,
  onSync,
  searchQuery = '',
  readIds,
  onToggleRead,
  onMarkRead,
}: PerspectivesViewProps) {
  const [institution, setInstitution] = useState<'all' | PerspectiveItem['institution']>('all');
  const [format, setFormat] = useState<'broadsheet' | 'table'>('broadsheet');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const loading = isSyncing;
  const fetchedAt = lastSyncedAt;
  const error: string | null = null;
  const loadPerspectives = onSync;

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (institution !== 'all' && item.institution !== institution) return false;
      if (!q) return true;
      return `${item.institution} ${item.sourceLabel} ${item.title} ${item.summary} ${item.authors ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, institution, searchQuery]);

  const copyCitation = async (item: PerspectiveItem) => {
    const year = item.published.slice(0, 4) || String(new Date().getFullYear());
    const text = `${item.authors || item.sourceLabel} (${year}). ${item.title}. ${item.sourceLabel}. ${item.url}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((p) => (p === item.id ? null : p)), 1800);
    } catch {
      // Optional
    }
  };

  return (
    <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-10 py-7 space-y-6">
      <header className="pb-5 border-b border-[#141413]/25 dark:border-[#3A3833] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[11px] font-semibold text-[#B91C1C] dark:text-[#F87171]">
            Academic Perspectives · Harvard · Wharton · MIT · UC Berkeley
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[#141413] dark:text-[#F0EEE9]">
            University Perspectives
          </h1>
          <p className="mt-2 text-[0.95rem] leading-[1.65] text-[#4A4945] dark:text-[#C7C3B9] max-w-[66ch]">
            Dispatches, faculty commentary, and institutional research drawn live from the Harvard Gazette, Knowledge at Wharton (UPenn), MIT News AI, and Berkeley AI Research (BAIR)—cached in DuckDB.
          </p>
        </div>

        <button
          type="button"
          onClick={loadPerspectives}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start md:self-auto rounded-sm border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20] px-3.5 py-2 font-mono text-xs text-[#141413] dark:text-[#F0EEE9] hover:border-[#B91C1C] dark:hover:border-[#F87171] disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Feeds
        </button>
      </header>

      {/* Institution Filters + Format Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {INSTITUTIONS.map((inst) => {
            const active = institution === inst;
            const count =
              inst === 'all' ? items.length : items.filter((i) => i.institution === inst).length;
            return (
              <button
                key={inst}
                type="button"
                onClick={() => setInstitution(inst)}
                className={`rounded-sm px-3 py-1.5 font-mono text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#B91C1C] text-white'
                    : 'text-[#4A4945] dark:text-[#A8A49B] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028]'
                }`}
              >
                {inst === 'all' ? `All (${count})` : `${inst} (${count})`}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          {fetchedAt && (
            <span className="hidden md:inline font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
              Synced {formatRelativeDate(fetchedAt)}
            </span>
          )}
          <div className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2926]">
            <button
              type="button"
              onClick={() => setFormat('broadsheet')}
              className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 font-mono text-[11px] font-medium cursor-pointer ${
                format === 'broadsheet'
                  ? 'bg-white dark:bg-[#272A34] text-[#141413] dark:text-[#F0EEE9]'
                  : 'text-[#4A4945] dark:text-[#A8A49B]'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              Columns
            </button>
            <button
              type="button"
              onClick={() => setFormat('table')}
              className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 font-mono text-[11px] font-medium cursor-pointer ${
                format === 'table'
                  ? 'bg-white dark:bg-[#272A34] text-[#141413] dark:text-[#F0EEE9]'
                  : 'text-[#4A4945] dark:text-[#A8A49B]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
          </div>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm font-mono text-[#6E6C66] dark:text-[#A8A49B]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Fetching live stories from Harvard, Wharton, MIT &amp; Berkeley…
        </div>
      ) : error && items.length === 0 ? (
        <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] p-5 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      ) : visibleItems.length === 0 ? (
        <p className="py-12 text-center text-sm text-[#6E6C66] dark:text-[#A8A49B]">
          No university perspectives match your current filter.
        </p>
      ) : format === 'broadsheet' ? (
        <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
          {visibleItems.map((item) => {
            const isRead = readSet.has(item.id);
            return (
              <article
                key={item.id}
                className="pb-6 border-b border-[#DEDAD0] dark:border-[#2A2926] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                      {item.sourceLabel} · {item.published}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleRead(item.id)}
                      className={`inline-flex items-center gap-1 cursor-pointer ${
                        isRead
                          ? 'text-[#15803D] dark:text-[#4ADE80]'
                          : 'text-[#C2410C] dark:text-[#FB923C]'
                      }`}
                    >
                      {isRead ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-[#EA580C] dark:text-[#FB923C]" />
                      )}
                      {isRead ? 'Read' : 'Unread'}
                    </button>
                  </div>

                  <h2
                    className={`font-display text-[1.24rem] font-semibold leading-[1.25] ${
                      isRead
                        ? 'text-[#6E6C66] dark:text-[#A8A49B]'
                        : 'text-[#141413] dark:text-[#F0EEE9]'
                    }`}
                  >
                    <a
                      href={safeHref(item.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onMarkRead(item.id)}
                      className="hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors"
                    >
                      {item.title}
                    </a>
                  </h2>

                  {item.authors && (
                    <p className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
                      By {item.authors}
                    </p>
                  )}

                  <p className="text-[0.92rem] leading-[1.66] text-[#2B2A27] dark:text-[#DCD8CE]">
                    {item.summary}
                  </p>
                </div>

                <div className="flex items-center gap-4 font-mono text-xs">
                  <a
                    href={safeHref(item.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onMarkRead(item.id)}
                    className="inline-flex items-center gap-1 font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                  >
                    Read essay <ArrowUpRight className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => copyCitation(item)}
                    className="inline-flex items-center gap-1 text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3 w-3 text-[#16A34A] dark:text-[#4ADE80]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Cite
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DEDAD0] dark:border-[#2A2926] bg-[#FAF9F6] dark:bg-[#14161B] font-mono text-[11px] text-[#4A4945] dark:text-[#A8A49B]">
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3">Institution</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3 text-right">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2926]">
              {visibleItems.map((item) => {
                const isRead = readSet.has(item.id);
                return (
                  <tr key={item.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1E2028]">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onToggleRead(item.id)}
                        className={`inline-flex items-center gap-1 font-mono text-[11px] cursor-pointer ${
                          isRead
                            ? 'text-[#15803D] dark:text-[#4ADE80]'
                            : 'text-[#C2410C] dark:text-[#FB923C]'
                        }`}
                      >
                        {isRead ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Circle className="h-3.5 w-3.5" />
                        )}
                        {isRead ? 'Read' : 'Unread'}
                      </button>
                    </td>
                    <td className="py-3 px-3 max-w-md">
                      <a
                        href={safeHref(item.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead(item.id)}
                        className="font-display text-sm font-medium text-[#141413] dark:text-[#F0EEE9] hover:text-[#B91C1C]"
                      >
                        {item.title}
                      </a>
                    </td>
                    <td className="py-3 px-3 font-mono whitespace-nowrap text-[#B91C1C] dark:text-[#F87171]">
                      {item.sourceLabel}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap text-[#6E6C66] dark:text-[#A8A49B]">
                      {item.published}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <a
                        href={safeHref(item.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead(item.id)}
                        className="inline-flex items-center gap-0.5 font-mono text-[#B91C1C] dark:text-[#F87171] hover:underline"
                      >
                        Open <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
