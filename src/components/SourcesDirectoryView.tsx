import { ArrowUpRight, CheckSquare, LayoutGrid, Search, Square, Table2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SOURCE_GROUP_META } from '../../shared/sourcesCatalog';
import type { SourceEntry } from '../../shared/types';
import { safeHref } from '../lib/safeUrl';
import { HeuristicCard } from './HeuristicCard';

interface SourcesDirectoryViewProps {
  sources: Array<SourceEntry & { checked: boolean }>;
  checkedSourceIds: string[];
  globalSearch?: string;
  onToggleChecked: (id: string) => void;
  onOpenLab: () => void;
}

const SLIDE_FILTERS: Array<{ id: 'all' | 1 | 2 | 3; label: string }> = [
  { id: 'all', label: 'All Sources' },
  { id: 1, label: 'Research & Benchmarks' },
  { id: 2, label: 'Builder Channels' },
  { id: 3, label: 'Code & Practice' },
];

export function SourcesDirectoryView({
  sources,
  checkedSourceIds,
  globalSearch = '',
  onToggleChecked,
  onOpenLab,
}: SourcesDirectoryViewProps) {
  const [slideFilter, setSlideFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [format, setFormat] = useState<'directory' | 'table'>('directory');

  const effectiveQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return sources.filter((s) => {
      if (slideFilter !== 'all' && SOURCE_GROUP_META[s.group]?.slideOrigin !== slideFilter) {
        return false;
      }
      if (!effectiveQuery) return true;
      return `${s.name} ${s.description} ${s.focusTag} ${s.repoHandle ?? ''} ${SOURCE_GROUP_META[s.group]?.label ?? ''}`
        .toLowerCase()
        .includes(effectiveQuery);
    });
  }, [slideFilter, effectiveQuery, sources]);

  const filteredGroups = useMemo(() => {
    const groups = Object.keys(SOURCE_GROUP_META) as Array<SourceEntry['group']>;
    return groups
      .filter((g) => slideFilter === 'all' || SOURCE_GROUP_META[g].slideOrigin === slideFilter)
      .map((group) => ({
        group,
        meta: SOURCE_GROUP_META[group],
        items: filteredItems.filter((s) => s.group === group),
      }))
      .filter((g) => g.items.length > 0);
  }, [slideFilter, filteredItems]);

  const completedCount = checkedSourceIds.filter((id) =>
    sources.some((s) => s.id === id)
  ).length;

  return (
    <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#DEDAD0] dark:border-[#2A2D36]">
        <div className="max-w-2xl">
          <p className="text-xs font-mono text-[#B91C1C] dark:text-[#F87171] font-semibold">
            Editorial charter · {sources.length} sources stored in DuckDB
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
            Where the Signal Lives
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
            Complete source index covering every paper stream, benchmark suite, weekly newsletter, engineering blog, podcast, practitioner summit, Python repository, community, and learning habit tracked here.
          </p>
        </div>

        <div className="text-xs font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA] shrink-0">
          Weekly skim:{' '}
          <strong className="text-[#18181B] dark:text-[#F4F4F5]">
            {completedCount} / {sources.length}
          </strong>{' '}
          checked
        </div>
      </div>

      {/* Filters, Search & View Format Switch */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {SLIDE_FILTERS.map((opt) => (
            <button
              key={String(opt.id)}
              type="button"
              onClick={() => setSlideFilter(opt.id)}
              className={`rounded-sm px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                slideFilter === opt.id
                  ? 'bg-[#B91C1C] text-white dark:bg-[#B91C1C]'
                  : 'text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#71717A]" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter sources..."
              className="w-full rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] pl-8 pr-3 py-1.5 text-xs text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/25"
            />
          </div>

          <div
            role="tablist"
            aria-label="Sources display format"
            className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2D36]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={format === 'directory'}
              onClick={() => setFormat('directory')}
              className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-xs font-medium cursor-pointer ${
                format === 'directory'
                  ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5]'
                  : 'text-[#52525B] dark:text-[#A1A1AA]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Directory
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === 'table'}
              onClick={() => setFormat('table')}
              className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-xs font-medium cursor-pointer ${
                format === 'table'
                  ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5]'
                  : 'text-[#52525B] dark:text-[#A1A1AA]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
          </div>
        </div>
      </div>

      {/* Format 1: Grouped Directory */}
      {format === 'directory' && (
        <div className="space-y-8">
          {filteredGroups.map(({ group, meta, items }) => (
            <div key={group}>
              <div className="pb-2.5 border-b border-[#DEDAD0] dark:border-[#2A2D36] flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  {meta.label}
                </h2>
                <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">{meta.subtitle}</span>
              </div>

              {group === 'benchmarks' && (
                <div className="mt-4">
                  <HeuristicCard />
                </div>
              )}

              <div className="grid gap-x-8 sm:grid-cols-2">
                {items.map((source) => {
                  const checked = checkedSourceIds.includes(source.id);
                  const isInternalLab = source.url === '#lab';
                  return (
                    <div
                      key={source.id}
                      className="flex items-start gap-3 py-3.5 border-b border-[#DEDAD0] dark:border-[#2A2D36]"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleChecked(source.id)}
                        aria-label={`Mark ${source.name} as reviewed`}
                        className="mt-0.5 text-[#71717A] hover:text-[#16A34A] dark:hover:text-[#4ADE80] shrink-0 cursor-pointer"
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[#16A34A] dark:text-[#4ADE80]" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          {isInternalLab ? (
                            <button
                              type="button"
                              onClick={onOpenLab}
                              className={`text-sm font-semibold text-left hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer ${
                                checked
                                  ? 'line-through text-[#71717A]'
                                  : 'text-[#18181B] dark:text-[#F4F4F5]'
                              }`}
                            >
                              {source.name}
                            </button>
                          ) : (
                            <a
                              href={safeHref(source.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1 text-sm font-semibold hover:text-[#B91C1C] dark:hover:text-[#F87171] ${
                                checked
                                  ? 'line-through text-[#71717A]'
                                  : 'text-[#18181B] dark:text-[#F4F4F5]'
                              }`}
                            >
                              {source.name}
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
                            </a>
                          )}

                          <span className="text-[11px] font-mono text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap">
                            {source.focusTag}
                          </span>
                        </div>

                        <p className="mt-0.5 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                          {source.description}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                          <span>{source.cadence}</span>
                          {source.isPythonSpecific && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#15803D] dark:text-[#4ADE80]">
                                Python
                              </span>
                            </>
                          )}
                          {source.repoHandle && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{source.repoHandle}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Format 2: Compact Checklist Table */}
      {format === 'table' && (
        <div className="overflow-x-auto rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B] text-[11px] font-semibold text-[#52525B] dark:text-[#A1A1AA]">
                <th className="py-2.5 px-3 w-10">Done</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-3">Group</th>
                <th className="py-2.5 px-3">Focus</th>
                <th className="py-2.5 px-3">Cadence</th>
                <th className="py-2.5 px-3 text-right">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
              {filteredItems.map((source) => {
                const checked = checkedSourceIds.includes(source.id);
                const isInternalLab = source.url === '#lab';
                return (
                  <tr
                    key={source.id}
                    className="hover:bg-[#FAF9F6]/80 dark:hover:bg-[#1E2028] transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => onToggleChecked(source.id)}
                        aria-label={`Mark ${source.name} as reviewed`}
                        className="text-[#71717A] hover:text-[#16A34A] dark:hover:text-[#4ADE80] cursor-pointer"
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[#16A34A] dark:text-[#4ADE80]" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <div
                        className={`font-semibold ${
                          checked
                            ? 'line-through text-[#71717A]'
                            : 'text-[#18181B] dark:text-[#F4F4F5]'
                        }`}
                      >
                        {source.name}
                      </div>
                      <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] line-clamp-1 max-w-md">
                        {source.description}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[#52525B] dark:text-[#A1A1AA]">
                      {SOURCE_GROUP_META[source.group]?.label}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-[#B91C1C] dark:text-[#F87171]">
                      {source.focusTag}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[#71717A] dark:text-[#A1A1AA]">
                      {source.cadence}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {isInternalLab ? (
                        <button
                          type="button"
                          onClick={onOpenLab}
                          className="font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline cursor-pointer"
                        >
                          Mini-Lab
                        </button>
                      ) : (
                        <a
                          href={safeHref(source.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline"
                        >
                          Open <ArrowUpRight className="h-3 w-3" />
                        </a>
                      )}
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
