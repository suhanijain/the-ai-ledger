import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  LayoutList,
  RefreshCw,
  Table2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { NewspaperItem } from '../../shared/types';
import { formatRelativeDate, safeHref } from '../lib/safeUrl';

interface DailyNewsViewProps {
  items: NewspaperItem[];
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onSync: () => void;
  searchQuery?: string;
  readIds: string[];
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
}

const OUTLET_ORDER: Array<'all' | 'unread' | NewspaperItem['outlet']> = [
  'all',
  'unread',
  'Financial Times',
  'Wall Street Journal',
  'The Economist',
  'New York Times',
  'The Guardian',
  'BBC News',
];

const SHORT_LABEL: Record<'all' | 'unread' | NewspaperItem['outlet'], string> = {
  all: 'All Press',
  unread: 'Unread',
  'Financial Times': 'FT',
  'Wall Street Journal': 'WSJ',
  'The Economist': 'Economist',
  'New York Times': 'NYT',
  'The Guardian': 'Guardian',
  'BBC News': 'BBC',
};

export function DailyNewsView({
  items,
  lastSyncedAt,
  isSyncing,
  onSync,
  searchQuery = '',
  readIds,
  onToggleRead,
  onMarkRead,
}: DailyNewsViewProps) {
  const [outlet, setOutlet] = useState<'all' | 'unread' | NewspaperItem['outlet']>('all');
  const [format, setFormat] = useState<'broadsheet' | 'table'>('broadsheet');

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (outlet === 'unread' && readSet.has(item.id)) return false;
      if (outlet !== 'all' && outlet !== 'unread' && item.outlet !== outlet) return false;
      if (!q) return true;
      return `${item.outlet} ${item.title} ${item.summary}`.toLowerCase().includes(q);
    });
  }, [items, outlet, readSet, searchQuery]);

  const unreadCount = useMemo(
    () => items.filter((i) => !readSet.has(i.id)).length,
    [items, readSet]
  );

  return (
    <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-10 py-7 space-y-6">
      <header className="pb-5 border-b border-[#141413]/25 dark:border-[#3A3833] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[11px] font-semibold text-[#B91C1C] dark:text-[#F87171]">
            Daily Press Desk · Separate from Research · Verbatim RSS Headlines
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[#141413] dark:text-[#F0EEE9]">
            Daily Newspapers
          </h1>
          <p className="mt-2 text-[0.95rem] leading-[1.65] text-[#4A4945] dark:text-[#C7C3B9] max-w-[68ch]">
            Original technology and AI headlines from the <em>Financial Times</em>, <em>Wall Street Journal</em>, <em>The Economist</em>, <em>New York Times</em>, <em>The Guardian</em>, and <em>BBC News</em>—kept separate from primary research for clean reading focus.
          </p>
        </div>

        <button
          type="button"
          onClick={onSync}
          disabled={isSyncing}
          className="inline-flex items-center gap-2 self-start md:self-auto rounded-sm border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20] px-3.5 py-2 font-mono text-xs text-[#141413] dark:text-[#F0EEE9] hover:border-[#B91C1C] dark:hover:border-[#F87171] disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Syncing…' : 'Sync Desk'}
        </button>
      </header>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {OUTLET_ORDER.map((id) => {
            const active = outlet === id;
            const count =
              id === 'all'
                ? items.length
                : id === 'unread'
                ? unreadCount
                : items.filter((i) => i.outlet === id).length;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setOutlet(id)}
                className={`rounded-sm px-2.5 py-1.5 font-mono text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#B91C1C] text-white'
                    : 'text-[#4A4945] dark:text-[#A8A49B] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028]'
                }`}
              >
                {SHORT_LABEL[id]} ({count})
              </button>
            );
          })}
        </div>

        <div
          role="tablist"
          aria-label="Daily news format"
          className="inline-flex items-center gap-1 self-start lg:self-auto rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2926]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={format === 'broadsheet'}
            onClick={() => setFormat('broadsheet')}
            className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 font-mono text-xs cursor-pointer ${
              format === 'broadsheet'
                ? 'bg-white dark:bg-[#272A34] text-[#141413] dark:text-[#F0EEE9]'
                : 'text-[#52525B] dark:text-[#A1A1AA]'
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" />
            Columns
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={format === 'table'}
            onClick={() => setFormat('table')}
            className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 font-mono text-xs cursor-pointer ${
              format === 'table'
                ? 'bg-white dark:bg-[#272A34] text-[#141413] dark:text-[#F0EEE9]'
                : 'text-[#52525B] dark:text-[#A1A1AA]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </div>

      {lastSyncedAt && (
        <p className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
          Showing {visibleItems.length} of {items.length} headlines · Synced{' '}
          {formatRelativeDate(lastSyncedAt)} · Stored in DuckDB
        </p>
      )}

      {visibleItems.length === 0 ? (
        <p className="py-10 text-sm text-[#6E6C66] dark:text-[#A8A49B]">
          No newspaper articles match the current filter.
        </p>
      ) : format === 'broadsheet' ? (
        <div className="grid gap-x-9 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => {
            const isRead = readSet.has(item.id);
            return (
              <article
                key={item.id}
                className="pb-5 border-b border-[#DEDAD0] dark:border-[#2A2926] flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                      {item.outlet} · {item.published}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleRead(item.id)}
                      aria-label={isRead ? 'Mark as unread' : 'Mark as read'}
                      className={`inline-flex items-center gap-1 cursor-pointer ${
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
                    </button>
                  </div>
                  <h2
                    className={`font-display text-[1.1rem] font-semibold leading-[1.28] ${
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
                  <p className="text-[0.88rem] leading-[1.6] text-[#4A4945] dark:text-[#C7C3B9]">
                    {item.summary}
                  </p>
                </div>
                <a
                  href={safeHref(item.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onMarkRead(item.id)}
                  className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4 self-start"
                >
                  Read original article
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#14161B]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DEDAD0] dark:border-[#2A2926] bg-[#F2EFE9]/70 dark:bg-[#181A20] font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium">Headline</th>
                <th className="py-2.5 px-3 font-medium">Publication</th>
                <th className="py-2.5 px-3 font-medium">Published</th>
                <th className="py-2.5 px-3 font-medium text-right">Article</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2926]">
              {visibleItems.map((item) => {
                const isRead = readSet.has(item.id);
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1D24] transition-colors"
                  >
                    <td className="py-2.5 px-3 align-top">
                      <button
                        type="button"
                        onClick={() => onToggleRead(item.id)}
                        aria-label={isRead ? 'Mark as unread' : 'Mark as read'}
                        className="cursor-pointer"
                      >
                        {isRead ? (
                          <CheckCircle2 className="h-4 w-4 text-[#16A34A] dark:text-[#4ADE80]" />
                        ) : (
                          <Circle className="h-4 w-4 text-[#EA580C] dark:text-[#FB923C]" />
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <a
                        href={safeHref(item.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead(item.id)}
                        className={`font-display text-sm font-semibold hover:text-[#B91C1C] dark:hover:text-[#F87171] ${
                          isRead
                            ? 'text-[#6E6C66] dark:text-[#A8A49B]'
                            : 'text-[#141413] dark:text-[#F0EEE9]'
                        }`}
                      >
                        {item.title}
                      </a>
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-[11px] font-medium text-[#B91C1C] dark:text-[#F87171] whitespace-nowrap">
                      {item.outlet}
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-[11px] tabular-nums text-[#6E6C66] dark:text-[#A8A49B] whitespace-nowrap">
                      {item.published}
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono whitespace-nowrap">
                      <a
                        href={safeHref(item.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead(item.id)}
                        className="inline-flex items-center gap-0.5 text-[#B91C1C] dark:text-[#F87171] hover:underline"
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
