import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  LayoutList,
  Leaf,
  RefreshCw,
  ShieldCheck,
  Table2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { InnovationPaperItem, LivePaperItem } from '../../shared/types';
import { formatRelativeDate, safeHref } from '../lib/safeUrl';
import { HeuristicCard } from './HeuristicCard';

interface ResearchDeskViewProps {
  papers: LivePaperItem[];
  innovationPapers: InnovationPaperItem[];
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onSync: () => void;
  searchQuery?: string;
  readIds: string[];
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  onOpenInnovation: () => void;
}

type CitationStyle = 'apa' | 'bibtex';
type SourceFilter = 'all' | 'eco' | 'arXiv' | 'HF Daily Papers' | 'unread';

interface UnifiedPaper {
  id: string;
  title: string;
  summary: string;
  authors: string;
  published: string;
  url: string;
  sourceLabel: string;
  sourceType: 'arXiv' | 'HF Daily Papers' | 'Eco & Frugal';
  category: string;
  arxivId?: string;
  upvotes?: number;
  ecoPriority: boolean;
  matchedSignals: string[];
}

function normalizeArxivKey(arxivId?: string, url?: string): string {
  if (arxivId) return arxivId.replace(/^arXiv:|v\d+$/gi, '').trim().toLowerCase();
  const match = url?.match(/arxiv\.org\/(?:abs|pdf)\/([0-9]+\.[0-9]+)/i);
  if (match) return match[1].toLowerCase();
  return (url ?? '').trim().toLowerCase();
}

function formatCitation(p: UnifiedPaper, style: CitationStyle): string {
  const year = p.published.match(/(20\d{2})/)?.[1] ?? String(new Date().getFullYear());
  const eprint = p.arxivId?.replace(/^arXiv:/i, '');
  if (style === 'bibtex') {
    const keyWord =
      p.title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .trim()
        .split(/\s+/)[0] || 'paper';
    const suffix = p.id.replace(/[^a-z0-9]/gi, '').slice(-4).toLowerCase() || 'ref';
    return [
      `@article{${keyWord}${suffix}${year},`,
      `  title = {${p.title}},`,
      `  author = {${p.authors || p.sourceLabel}},`,
      `  year = {${year}},`,
      eprint ? `  eprint = {${eprint}},` : `  journal = {${p.sourceLabel}},`,
      `  url = {${p.url}}`,
      `}`,
    ].join('\n');
  }
  return `${p.authors || p.sourceLabel} (${year}). ${p.title}. ${
    eprint ? `arXiv:${eprint}` : p.sourceLabel
  }. ${p.url}`;
}

export function ResearchDeskView({
  papers,
  innovationPapers,
  lastSyncedAt,
  isSyncing,
  onSync,
  searchQuery = '',
  readIds,
  onToggleRead,
  onMarkRead,
  onOpenInnovation,
}: ResearchDeskViewProps) {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [format, setFormat] = useState<'broadsheet' | 'table'>('broadsheet');
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('apa');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAudit, setShowAudit] = useState(false);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  // Deduplicate papers across arXiv, HF Daily Papers, and Eco/Frugal Innovation
  const unifiedPapers = useMemo<UnifiedPaper[]>(() => {
    const map = new Map<string, UnifiedPaper>();

    for (const p of papers) {
      const key = normalizeArxivKey(p.arxivId, p.url);
      if (!key || map.has(key)) continue;
      map.set(key, {
        id: p.id,
        title: p.title,
        summary: p.summary,
        authors: p.authors,
        published: p.published,
        url: p.url,
        sourceLabel: p.source === 'arXiv' ? `arXiv · ${p.category}` : 'HF Daily Papers',
        sourceType: p.source,
        category: p.category,
        arxivId: p.arxivId,
        upvotes: p.upvotes,
        ecoPriority: false,
        matchedSignals: [],
      });
    }

    for (const p of innovationPapers) {
      const key = normalizeArxivKey(p.arxivId, p.url);
      const existing = map.get(key);
      if (existing) {
        existing.ecoPriority = p.ecoPriority;
        existing.matchedSignals = p.matchedSignals;
      } else {
        map.set(key, {
          id: p.id,
          title: p.title,
          summary: p.summary,
          authors: p.authors,
          published: p.published,
          url: p.url,
          sourceLabel: p.ecoPriority ? `arXiv · Eco-Priority` : `arXiv · ${p.category}`,
          sourceType: 'Eco & Frugal',
          category: p.category,
          arxivId: p.arxivId,
          ecoPriority: p.ecoPriority,
          matchedSignals: p.matchedSignals,
        });
      }
    }

    // Precedence: unread/eco-prioritized research & newest preprints first
    return Array.from(map.values()).sort(
      (a, b) =>
        Number(b.ecoPriority) - Number(a.ecoPriority) ||
        b.published.localeCompare(a.published) ||
        (b.upvotes ?? 0) - (a.upvotes ?? 0)
    );
  }, [papers, innovationPapers]);

  const counts = useMemo(
    () => ({
      all: unifiedPapers.length,
      eco: unifiedPapers.filter((p) => p.ecoPriority).length,
      arXiv: unifiedPapers.filter((p) => p.sourceType === 'arXiv').length,
      hf: unifiedPapers.filter((p) => p.sourceType === 'HF Daily Papers').length,
      unread: unifiedPapers.filter((p) => !readSet.has(p.id)).length,
    }),
    [unifiedPapers, readSet]
  );

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedPapers.filter((p) => {
      if (sourceFilter === 'eco' && !p.ecoPriority) return false;
      if (sourceFilter === 'unread' && readSet.has(p.id)) return false;
      if (
        (sourceFilter === 'arXiv' || sourceFilter === 'HF Daily Papers') &&
        p.sourceType !== sourceFilter
      ) {
        return false;
      }
      if (!q) return true;
      return `${p.title} ${p.summary} ${p.authors} ${p.sourceLabel} ${p.category} ${p.arxivId ?? ''} ${p.matchedSignals.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [unifiedPapers, sourceFilter, readSet, searchQuery]);

  const handleCopy = async (p: UnifiedPaper) => {
    try {
      await navigator.clipboard.writeText(formatCitation(p, citationStyle));
      setCopiedId(p.id);
      setTimeout(() => setCopiedId((prev) => (prev === p.id ? null : prev)), 1800);
    } catch {
      // Optional
    }
  };

  return (
    <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-10 py-7 space-y-6">
      <header className="pb-5 border-b border-[#141413]/25 dark:border-[#3A3833] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[11px] font-semibold text-[#B91C1C] dark:text-[#F87171]">
            Research Desk · Primary Precedence · Verbatim Source Abstracts
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[#141413] dark:text-[#F0EEE9]">
            Research &amp; Preprints
          </h1>
          <p className="mt-2 text-[0.95rem] leading-[1.65] text-[#4A4945] dark:text-[#C7C3B9] max-w-[68ch]">
            Original titles, authors, and abstracts retrieved directly from arXiv (cs.AI, cs.CL, cs.MA), Hugging Face Daily Papers, and eco-prioritized frugal model tracks. No AI rewriting—synchronized straight from DuckDB.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenInnovation}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20] px-3 py-2 font-mono text-xs text-[#15803D] dark:text-[#4ADE80] hover:border-[#16A34A] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Leaf className="h-3.5 w-3.5" />
            Eco &amp; Frugal ({counts.eco})
          </button>
          <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20] px-3 py-2 font-mono text-xs text-[#141413] dark:text-[#F0EEE9] hover:border-[#B91C1C] dark:hover:border-[#F87171] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Syncing…' : 'Sync Desk'}
          </button>
        </div>
      </header>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'unread', label: `Unread (${counts.unread})` },
              { id: 'eco', label: `Eco-Priority (${counts.eco})` },
              { id: 'arXiv', label: `arXiv (${counts.arXiv})` },
              { id: 'HF Daily Papers', label: `HF Daily (${counts.hf})` },
            ] as const
          ).map((opt) => {
            const active = sourceFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`rounded-sm px-2.5 py-1.5 font-mono text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? opt.id === 'eco'
                      ? 'bg-[#15803D] text-white'
                      : 'bg-[#B91C1C] text-white'
                    : 'text-[#4A4945] dark:text-[#A8A49B] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <div className="inline-flex items-center gap-2 text-[#6E6C66] dark:text-[#A8A49B]">
            <span>Cite:</span>
            {(['apa', 'bibtex'] as const).map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => setCitationStyle(style)}
                className={`cursor-pointer ${
                  citationStyle === style
                    ? 'font-semibold text-[#B91C1C] dark:text-[#F87171] underline underline-offset-4'
                    : 'hover:text-[#141413] dark:hover:text-[#F0EEE9]'
                }`}
              >
                {style.toUpperCase()}
              </button>
            ))}
          </div>

          <div
            role="tablist"
            aria-label="Research view format"
            className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2926]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={format === 'broadsheet'}
              onClick={() => setFormat('broadsheet')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs cursor-pointer ${
                format === 'broadsheet'
                  ? 'bg-white dark:bg-[#272A34] text-[#141413] dark:text-[#F0EEE9]'
                  : 'text-[#52525B] dark:text-[#A1A1AA]'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              Abstracts
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === 'table'}
              onClick={() => setFormat('table')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs cursor-pointer ${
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
      </div>

      {lastSyncedAt && (
        <p className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
          Showing {visible.length} of {unifiedPapers.length} deduplicated papers · Synced{' '}
          {formatRelativeDate(lastSyncedAt)} · Stored in DuckDB
        </p>
      )}

      {visible.length === 0 ? (
        <p className="py-10 text-sm text-[#6E6C66] dark:text-[#A8A49B]">
          No research papers match the current filter.
        </p>
      ) : format === 'broadsheet' ? (
        <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
          {visible.map((p, idx) => {
            const isRead = readSet.has(p.id);
            return (
              <article
                key={p.id}
                className="pb-6 border-b border-[#DEDAD0] dark:border-[#2A2926] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-[#6E6C66] dark:text-[#A8A49B]">
                      <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                        [R{idx + 1}] {p.sourceLabel}
                      </span>
                      {p.ecoPriority && (
                        <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#4ADE80] font-semibold">
                          <Leaf className="h-3 w-3" />
                          Eco
                        </span>
                      )}
                      <span>· {p.published}</span>
                      {typeof p.upvotes === 'number' && p.upvotes > 0 && (
                        <span>· {p.upvotes} upvotes</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleRead(p.id)}
                      aria-label={isRead ? 'Mark as unread' : 'Mark as read'}
                      className={`inline-flex items-center gap-1 text-[11px] cursor-pointer whitespace-nowrap ${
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
                  </div>

                  <h2
                    className={`font-display text-[1.2rem] font-semibold leading-[1.26] ${
                      isRead
                        ? 'text-[#6E6C66] dark:text-[#A8A49B]'
                        : 'text-[#141413] dark:text-[#F0EEE9]'
                    }`}
                  >
                    <a
                      href={safeHref(p.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onMarkRead(p.id)}
                      className="hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors"
                    >
                      {p.title}
                    </a>
                  </h2>

                  {p.authors && (
                    <p className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
                      {p.authors}
                      {p.arxivId ? ` · ${p.arxivId}` : ''}
                    </p>
                  )}

                  <p className="text-[0.92rem] leading-[1.64] text-[#2B2A27] dark:text-[#DCD8CE]">
                    {p.summary}
                  </p>

                  {p.matchedSignals.length > 0 && (
                    <p className="font-mono text-[10px] text-[#15803D] dark:text-[#4ADE80]">
                      Signals: {p.matchedSignals.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs">
                  <a
                    href={safeHref(p.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onMarkRead(p.id)}
                    className="inline-flex items-center gap-1 font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                  >
                    Read original paper
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy(p)}
                    className="inline-flex items-center gap-1 text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer"
                  >
                    {copiedId === p.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Cite ({citationStyle.toUpperCase()})
                      </>
                    )}
                  </button>
                </div>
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
                <th className="py-2.5 px-3 font-medium">Title &amp; Authors</th>
                <th className="py-2.5 px-3 font-medium">Source</th>
                <th className="py-2.5 px-3 font-medium">Published</th>
                <th className="py-2.5 px-3 font-medium text-right">Cite / Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2926]">
              {visible.map((p) => {
                const isRead = readSet.has(p.id);
                return (
                  <tr
                    key={p.id}
                    className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1D24] transition-colors"
                  >
                    <td className="py-2.5 px-3 align-top">
                      <button
                        type="button"
                        onClick={() => onToggleRead(p.id)}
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
                        href={safeHref(p.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead(p.id)}
                        className={`font-display text-sm font-semibold hover:text-[#B91C1C] dark:hover:text-[#F87171] ${
                          isRead
                            ? 'text-[#6E6C66] dark:text-[#A8A49B]'
                            : 'text-[#141413] dark:text-[#F0EEE9]'
                        }`}
                      >
                        {p.title}
                      </a>
                      {p.authors && (
                        <p className="mt-0.5 font-mono text-[10px] text-[#6E6C66] dark:text-[#A8A49B]">
                          {p.authors}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-[11px] whitespace-nowrap">
                      <span className="text-[#4A4945] dark:text-[#C7C3B9]">{p.sourceLabel}</span>
                      {p.ecoPriority && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-[#15803D] dark:text-[#4ADE80]">
                          <Leaf className="h-3 w-3" /> Eco
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-[11px] tabular-nums text-[#6E6C66] dark:text-[#A8A49B] whitespace-nowrap">
                      {p.published}
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopy(p)}
                        className="mr-3 text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer"
                      >
                        {copiedId === p.id ? 'Copied' : citationStyle.toUpperCase()}
                      </button>
                      <a
                        href={safeHref(p.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead(p.id)}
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

      {/* Optional On-Demand Benchmark Claim Check */}
      <div className="pt-4 border-t border-[#DEDAD0] dark:border-[#2A2926]">
        <button
          type="button"
          onClick={() => setShowAudit((prev) => !prev)}
          className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          {showAudit
            ? 'Hide benchmark claim check'
            : 'Verify a benchmark claim (optional on-demand audit)'}
        </button>
        {showAudit && (
          <div className="mt-4">
            <HeuristicCard defaultOpen />
          </div>
        )}
      </div>
    </section>
  );
}
