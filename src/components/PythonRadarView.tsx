import {
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Circle,
  GitFork,
  LayoutGrid,
  Loader2,
  RefreshCw,
  Star,
  Table2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { LivePaperItem, PythonRepoStatus } from '../../shared/types';
import { formatCompactNumber, formatRelativeDate, safeHref } from '../lib/safeUrl';
import { HeuristicCard } from './HeuristicCard';

interface PythonRadarViewProps {
  initialTab?: 'repos' | 'papers';
  searchQuery?: string;
  reposData?: PythonRepoStatus[];
  papersData?: LivePaperItem[];
  onDataUpdated?: (repos: PythonRepoStatus[], papers: LivePaperItem[]) => void;
  readIds?: string[];
  onMarkRead?: (id: string) => void;
}

type RepoFormat = 'table' | 'cards' | 'bars';
type RepoSort = 'stars' | 'forks' | 'updated' | 'name';

export function PythonRadarView({
  initialTab = 'repos',
  searchQuery = '',
  reposData,
  papersData,
  onDataUpdated,
  readIds = [],
  onMarkRead,
}: PythonRadarViewProps) {
  const [tab, setTab] = useState<'repos' | 'papers'>(initialTab);
  const [repoFormat, setRepoFormat] = useState<RepoFormat>('table');
  const [repoSort, setRepoSort] = useState<RepoSort>('stars');
  const [sortAsc, setSortAsc] = useState(false);
  const [repoFilter, setRepoFilter] = useState<
    'all' | 'Core Watchlist' | 'Weekly Trending' | 'Benchmark Suite'
  >('all');
  const [repos, setRepos] = useState<PythonRepoStatus[]>(reposData ?? []);
  const [papers, setPapers] = useState<LivePaperItem[]>(papersData ?? []);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [loadingPapers, setLoadingPapers] = useState(false);
  const [reposError, setReposError] = useState<string | null>(null);
  const [papersError, setPapersError] = useState<string | null>(null);
  const [reposFetchedAt, setReposFetchedAt] = useState<string | null>(null);
  const [papersFetchedAt, setPapersFetchedAt] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (reposData && reposData.length > 0 && repos.length === 0) {
      setRepos(reposData);
    }
  }, [reposData, repos.length]);

  useEffect(() => {
    if (papersData && papersData.length > 0 && papers.length === 0) {
      setPapers(papersData);
    }
  }, [papersData, papers.length]);

  const loadRepos = async () => {
    setLoadingRepos(true);
    setReposError(null);
    try {
      const res = await fetch('/api/repos/python');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load GitHub Python repos.');
      const list = data.repos ?? [];
      setRepos(list);
      setReposFetchedAt(data.fetchedAt ?? null);
      onDataUpdated?.(list, papers);
    } catch (err) {
      setReposError(err instanceof Error ? err.message : 'Network error loading Python repos.');
    } finally {
      setLoadingRepos(false);
    }
  };

  const loadPapers = async () => {
    setLoadingPapers(true);
    setPapersError(null);
    try {
      const res = await fetch('/api/papers/live');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load live papers.');
      const list = data.papers ?? [];
      setPapers(list);
      setPapersFetchedAt(data.fetchedAt ?? null);
      onDataUpdated?.(repos, list);
    } catch (err) {
      setPapersError(err instanceof Error ? err.message : 'Network error loading paper feeds.');
    } finally {
      setLoadingPapers(false);
    }
  };

  useEffect(() => {
    if (repos.length === 0) loadRepos();
    if (papers.length === 0) loadPapers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSort = (key: RepoSort) => {
    if (repoSort === key) {
      setSortAsc((prev) => !prev);
    } else {
      setRepoSort(key);
      setSortAsc(key === 'name');
    }
  };

  const visibleRepos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = repos.filter((r) => {
      if (repoFilter !== 'all' && r.category !== repoFilter) return false;
      if (!q) return true;
      return `${r.fullName} ${r.description} ${r.category} ${r.latestRelease ?? ''}`
        .toLowerCase()
        .includes(q);
    });
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (repoSort === 'stars') cmp = a.stars - b.stars;
      else if (repoSort === 'forks') cmp = a.forks - b.forks;
      else if (repoSort === 'updated') cmp = a.pushedAt.localeCompare(b.pushedAt);
      else cmp = a.fullName.localeCompare(b.fullName);
      return sortAsc ? cmp : -cmp;
    });
  }, [repos, repoFilter, searchQuery, repoSort, sortAsc]);

  const maxStars = useMemo(
    () => visibleRepos.reduce((m, r) => Math.max(m, r.stars || 0), 1),
    [visibleRepos]
  );

  const visiblePapers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return papers;
    return papers.filter((p) =>
      `${p.title} ${p.summary} ${p.source} ${p.category} ${p.authors ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [papers, searchQuery]);

  return (
    <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#DEDAD0] dark:border-[#2A2D36]">
        <div className="max-w-2xl">
          <p className="text-xs font-mono text-[#B91C1C] dark:text-[#F87171] font-semibold">
            Live feeds · Python repositories only
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
            Watch the code, not just the tweets
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
            Snapshots pulled directly from GitHub (<code className="font-mono text-xs">language:python</code>), arXiv (<code className="font-mono text-xs">cs.AI, cs.CL, cs.MA</code>), and Hugging Face Daily Papers, cached in DuckDB.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (tab === 'repos' ? loadRepos() : loadPapers())}
          disabled={loadingRepos || loadingPapers}
          className="inline-flex items-center gap-2 self-start md:self-auto rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-3.5 py-2 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:border-[#B91C1C] dark:hover:border-[#F87171] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${
              (tab === 'repos' ? loadingRepos : loadingPapers) ? 'animate-spin' : ''
            }`}
          />
          Refresh {tab === 'repos' ? 'Python Repos' : 'Paper Feeds'}
        </button>
      </div>

      {/* Primary tab switch + sync timestamp */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2D36]">
          <button
            type="button"
            onClick={() => setTab('repos')}
            className={`rounded-sm px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'repos'
                ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5]'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B]'
            }`}
          >
            Python Repositories ({visibleRepos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('papers')}
            className={`rounded-sm px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'papers'
                ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5]'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B]'
            }`}
          >
            arXiv & HF Papers ({visiblePapers.length})
          </button>
        </div>

        <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] font-mono tabular-nums">
          {tab === 'repos' && reposFetchedAt
            ? `Synced ${formatRelativeDate(reposFetchedAt)}`
            : tab === 'papers' && papersFetchedAt
            ? `Synced ${formatRelativeDate(papersFetchedAt)}`
            : ''}
        </span>
      </div>

      {/* Python Repositories */}
      {tab === 'repos' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(['all', 'Core Watchlist', 'Weekly Trending', 'Benchmark Suite'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setRepoFilter(cat)}
                    className={`rounded-sm px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      repoFilter === cat
                        ? 'bg-[#B91C1C] text-white dark:bg-[#B91C1C]'
                        : 'text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028]'
                    }`}
                  >
                    {cat === 'all' ? 'All Python Repos' : cat}
                  </button>
                )
              )}
            </div>

            {/* Repo display format toggle */}
            <div
              role="tablist"
              aria-label="Choose repository display format"
              className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2D36] self-start sm:self-auto"
            >
              {(
                [
                  { id: 'table', label: 'Table', icon: Table2 },
                  { id: 'cards', label: 'Grid', icon: LayoutGrid },
                  { id: 'bars', label: 'Compare', icon: BarChart3 },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={repoFormat === id}
                  onClick={() => setRepoFormat(id)}
                  className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    repoFormat === id
                      ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5]'
                      : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {loadingRepos && repos.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#52525B] dark:text-[#A1A1AA]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Fetching live Python repository metrics from GitHub...
            </div>
          ) : reposError && repos.length === 0 ? (
            <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] p-5 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
              {reposError}
            </div>
          ) : visibleRepos.length === 0 ? (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] py-10 text-center text-xs text-[#71717A]">
              No Python repositories match the active filter.
            </div>
          ) : (
            <>
              {/* FORMAT A: Sortable Table */}
              {repoFormat === 'table' && (
                <div className="overflow-x-auto border border-[#DEDAD0] dark:border-[#2A2D36] rounded-sm bg-white dark:bg-[#181A20]">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B] text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA]">
                        <th className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => toggleSort('name')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#18181B]"
                          >
                            Repository (Python)
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-4">Group</th>
                        <th className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort('stars')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#18181B]"
                          >
                            Stars
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort('forks')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#18181B]"
                          >
                            Forks
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-4">Release / Status</th>
                        <th className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => toggleSort('updated')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#18181B]"
                          >
                            Updated
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
                      {visibleRepos.map((repo) => (
                        <tr
                          key={repo.fullName}
                          className="hover:bg-[#FAF9F6]/80 dark:hover:bg-[#1E2028] transition-colors"
                        >
                          <td className="py-3.5 px-4 align-top max-w-md">
                            <a
                              href={safeHref(repo.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                            >
                              {repo.fullName}
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                            <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                              {repo.description}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 align-top text-xs text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                            {repo.category}
                          </td>
                          <td className="py-3.5 px-4 align-top text-right font-mono text-xs tabular-nums text-[#18181B] dark:text-[#F4F4F5] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <Star className="h-3 w-3 text-[#71717A]" />
                              {formatCompactNumber(repo.stars)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 align-top text-right font-mono text-xs tabular-nums text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <GitFork className="h-3 w-3" />
                              {formatCompactNumber(repo.forks)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 align-top text-xs whitespace-nowrap font-mono">
                            {repo.archived ? (
                              <span className="text-[#991B1B] dark:text-[#FCA5A5] font-semibold">
                                Archived
                              </span>
                            ) : repo.latestRelease ? (
                              <span className="text-[#15803D] dark:text-[#4ADE80]">
                                {repo.latestRelease}
                              </span>
                            ) : (
                              <span className="text-[#71717A]">Active ({repo.license})</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 align-top text-xs text-[#71717A] dark:text-[#A1A1AA] font-mono tabular-nums whitespace-nowrap">
                            {formatRelativeDate(repo.pushedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* FORMAT B: Pure-Text Comparison Grid */}
              {repoFormat === 'cards' && (
                <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3 items-stretch">
                  {visibleRepos.map((repo) => (
                    <article
                      key={repo.fullName}
                      className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#71717A] dark:text-[#A1A1AA]">
                          <span>{repo.category}</span>
                          <span>{formatRelativeDate(repo.pushedAt)}</span>
                        </div>
                        <a
                          href={safeHref(repo.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                        >
                          {repo.fullName}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                        <p className="text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA] line-clamp-3">
                          {repo.description}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-[#DEDAD0] dark:border-[#2A2D36] flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                        <span className="inline-flex items-center gap-3 text-[#18181B] dark:text-[#F4F4F5]">
                          <span className="inline-flex items-center gap-1">
                            <Star className="h-3 w-3 text-[#71717A]" />
                            {formatCompactNumber(repo.stars)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#52525B] dark:text-[#A1A1AA]">
                            <GitFork className="h-3 w-3" />
                            {formatCompactNumber(repo.forks)}
                          </span>
                        </span>
                        <span
                          className={
                            repo.archived
                              ? 'text-[#991B1B] dark:text-[#FCA5A5] font-semibold'
                              : repo.latestRelease
                              ? 'text-[#15803D] dark:text-[#4ADE80]'
                              : 'text-[#71717A]'
                          }
                        >
                          {repo.archived ? 'Archived' : repo.latestRelease ?? repo.license}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {/* FORMAT C: Star Count Comparison Bars */}
              {repoFormat === 'bars' && (
                <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                    <span>Relative GitHub star count (Python repositories)</span>
                    <span className="font-mono tabular-nums">
                      Peak: {formatCompactNumber(maxStars)} stars
                    </span>
                  </div>
                  <div className="space-y-3">
                    {visibleRepos.map((repo) => {
                      const pct = Math.max(2, Math.round((repo.stars / maxStars) * 100));
                      return (
                        <div key={repo.fullName} className="space-y-1">
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0 flex items-center gap-2">
                              <a
                                href={safeHref(repo.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline truncate"
                              >
                                {repo.fullName}
                              </a>
                              <span className="hidden sm:inline text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                                {repo.category}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-[#18181B] dark:text-[#F4F4F5] shrink-0">
                              {formatCompactNumber(repo.stars)} stars · {formatCompactNumber(repo.forks)} forks
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-sm bg-[#F2EFE9] dark:bg-[#232630] overflow-hidden">
                            <div
                              className="h-full bg-[#B91C1C] dark:bg-[#F87171] transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
            Filtered strictly to Python repositories. Also check{' '}
            <a
              href="https://github.com/trending/python?since=weekly"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#B91C1C] dark:text-[#F87171] underline underline-offset-2"
            >
              GitHub Trending (Python, week)
            </a>{' '}
            and{' '}
            <a
              href="https://huggingface.co/spaces"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#B91C1C] dark:text-[#F87171] underline underline-offset-2"
            >
              Hugging Face Spaces
            </a>
            .
          </p>
        </div>
      )}

      {/* Live arXiv & HF Daily Papers */}
      {tab === 'papers' && (
        <div className="space-y-4">
          <HeuristicCard compact />
          {loadingPapers && papers.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#52525B] dark:text-[#A1A1AA]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Fetching latest papers from arXiv & Hugging Face...
            </div>
          ) : papersError && papers.length === 0 ? (
            <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] p-5 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
              {papersError}
            </div>
          ) : (
            <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] divide-y divide-[#DEDAD0] dark:divide-[#2A2D36]">
              {visiblePapers.map((paper) => {
                const isRead = readIds.includes(paper.id);
                return (
                  <article key={paper.id} className="p-4 grid gap-2 md:grid-cols-12">
                    <div className="md:col-span-3 text-[11px] text-[#71717A] dark:text-[#A1A1AA] space-y-0.5 font-mono tabular-nums">
                      <div className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                        {paper.source}
                      </div>
                      <div>{paper.category}</div>
                      <div>{paper.published}</div>
                      {typeof paper.upvotes === 'number' && paper.upvotes > 0 && (
                        <div className="text-[#15803D] dark:text-[#4ADE80]">
                          {paper.upvotes} upvotes
                        </div>
                      )}
                    </div>
                    <div className="md:col-span-9">
                      <div className="flex items-start justify-between gap-3">
                        <h3
                          className={`font-display text-base font-medium leading-snug ${
                            isRead
                              ? 'text-[#52525B] dark:text-[#A1A1AA]'
                              : 'text-[#18181B] dark:text-[#F4F4F5]'
                          }`}
                        >
                          <a
                            href={safeHref(paper.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onMarkRead?.(paper.id)}
                            className="hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors"
                          >
                            {paper.title}
                          </a>
                        </h3>
                        {isRead ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D] dark:text-[#4ADE80] shrink-0">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                            Read
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C2410C] dark:text-[#FB923C] shrink-0">
                            <Circle className="h-3.5 w-3.5 text-[#EA580C] dark:text-[#FB923C]" />
                            Unread
                          </span>
                        )}
                      </div>
                      {paper.authors && (
                        <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                          {paper.authors}
                        </p>
                      )}
                      <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA] max-w-prose">
                        {paper.summary}
                        {paper.summary.length >= 420 ? '…' : ''}
                      </p>
                      <a
                        href={safeHref(paper.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead?.(paper.id)}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                      >
                        Open paper
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
