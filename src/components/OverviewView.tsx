import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { SOURCE_GROUP_META } from '../../shared/sourcesCatalog';
import type {
  ApplicationItem,
  DispatchItem,
  Edition,
  InnovationPaperItem,
  ItemCategory,
  LivePaperItem,
  NewspaperItem,
  PerspectiveItem,
  PythonRepoStatus,
  SourceEntry,
} from '../../shared/types';
import {
  CATEGORY_LABELS,
  formatCompactNumber,
  formatRelativeDate,
  safeHref,
} from '../lib/safeUrl';
import { HeuristicCard } from './HeuristicCard';

type CitationStyle = 'apa' | 'bibtex';

interface OverviewViewProps {
  edition: Edition;
  editionsCount: number;
  repos: PythonRepoStatus[];
  papers: LivePaperItem[];
  innovationPapers: InnovationPaperItem[];
  perspectives: PerspectiveItem[];
  applications: ApplicationItem[];
  dailyNews: NewspaperItem[];
  lastSyncedAt: string | null;
  sources: Array<SourceEntry & { checked: boolean }>;
  readIds: string[];
  checkedSourceIds: string[];
  searchQuery: string;
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  onOpenResearch: () => void;
  onOpenNewsletter: (filter?: 'all' | 'unread' | 'saved' | ItemCategory) => void;
  onOpenInnovation: () => void;
  onOpenPerspectives: () => void;
  onOpenApplications: () => void;
  onOpenNews: () => void;
  onOpenRadar: (tab?: 'repos' | 'papers') => void;
  onOpenLab: () => void;
  onOpenSources: () => void;
}

const SECTION_LABELS: Record<ItemCategory, string> = {
  research: 'Research Paper',
  benchmark: 'Benchmark & Eval',
  'python-repo': 'Python Code',
  blog: 'Commentary',
  video: 'Recorded Talk',
  newsletter: 'Digest',
  event: 'Conference',
};

function extractYear(dateStr?: string): string {
  const match = dateStr?.match(/(20\d{2})/);
  return match ? match[1] : String(new Date().getFullYear());
}

function slugKey(title: string, id: string): string {
  const cleanWord =
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .split(/\s+/)[0] || 'entry';
  const suffix = id.replace(/[^a-z0-9]/gi, '').slice(-4).toLowerCase() || 'ref';
  return `${cleanWord}${suffix}`;
}

function buildItemCitation(item: DispatchItem, style: CitationStyle): string {
  const year = extractYear(item.publishedDate);
  const authors = item.authors || item.sourceName;
  const venue = item.arxivId ? `arXiv:${item.arxivId.replace(/^arXiv:/i, '')}` : item.sourceName;
  if (style === 'bibtex') {
    const key = slugKey(item.title, item.id);
    return [
      `@article{${key}${year},`,
      `  title = {${item.title}},`,
      `  author = {${authors}},`,
      `  year = {${year}},`,
      item.arxivId
        ? `  eprint = {${item.arxivId.replace(/^arXiv:/i, '')}},`
        : `  journal = {${item.sourceName}},`,
      `  url = {${item.sourceUrl}}`,
      `}`,
    ].join('\n');
  }
  return `${authors} (${year}). ${item.title}. ${venue}. ${item.sourceUrl}`;
}

function buildPaperCitation(paper: LivePaperItem, style: CitationStyle): string {
  const year = extractYear(paper.published);
  const authors = paper.authors || paper.source;
  const eprint = paper.arxivId?.replace(/^arXiv:/i, '');
  if (style === 'bibtex') {
    const key = slugKey(paper.title, paper.id);
    return [
      `@article{${key}${year},`,
      `  title = {${paper.title}},`,
      `  author = {${authors}},`,
      `  year = {${year}},`,
      eprint ? `  eprint = {${eprint}},` : `  journal = {${paper.source}},`,
      `  url = {${paper.url}}`,
      `}`,
    ].join('\n');
  }
  return `${authors} (${year}). ${paper.title}. ${eprint ? `arXiv:${eprint}` : paper.source}. ${paper.url}`;
}

function formatHeuristicSummary(item: DispatchItem): string | null {
  if (!item.heuristic) return null;
  const labels = { yes: 'Yes', partial: 'Partial', no: 'No', na: 'Unreported' };
  return `Verified split: ${labels[item.heuristic.verifiedSplit]} · Traces: ${labels[item.heuristic.releasedTraces]} · Cost: ${item.heuristic.costPerTask}`;
}

export function OverviewView({
  edition,
  editionsCount,
  repos,
  papers,
  innovationPapers,
  perspectives,
  applications,
  dailyNews,
  lastSyncedAt,
  sources,
  readIds,
  checkedSourceIds,
  searchQuery,
  onToggleRead,
  onMarkRead,
  onOpenResearch,
  onOpenNewsletter,
  onOpenInnovation,
  onOpenPerspectives,
  onOpenApplications,
  onOpenNews,
  onOpenRadar,
  onOpenLab,
  onOpenSources,
}: OverviewViewProps) {
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('apa');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [showClaimCheck, setShowClaimCheck] = useState(false);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const q = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    if (!q) return edition.items;
    return edition.items.filter((i) =>
      `${i.title} ${i.summary} ${i.sourceName} ${i.authors ?? ''} ${i.arxivId ?? ''} ${CATEGORY_LABELS[i.category]}`
        .toLowerCase()
        .includes(q)
    );
  }, [edition.items, q]);

  const filteredRepos = useMemo(() => {
    if (!q) return repos;
    return repos.filter((r) =>
      `${r.fullName} ${r.description} ${r.category}`.toLowerCase().includes(q)
    );
  }, [repos, q]);

  const filteredPapers = useMemo(() => {
    const editionArxivSet = new Set(
      edition.items
        .map((i) => i.arxivId?.replace(/^arXiv:|v\d+$/gi, '').trim())
        .filter(Boolean)
    );
    const editionTitleSet = new Set(edition.items.map((i) => i.title.toLowerCase().trim()));
    return papers.filter((p) => {
      const normalized = p.arxivId?.replace(/^arXiv:|v\d+$/gi, '').trim();
      if (normalized && editionArxivSet.has(normalized)) return false;
      if (editionTitleSet.has(p.title.toLowerCase().trim())) return false;
      if (!q) return true;
      return `${p.title} ${p.summary} ${p.authors} ${p.source} ${p.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [papers, edition.items, q]);

  const citationNumbers = useMemo(() => {
    const map = new Map<string, number>();
    edition.items.forEach((item, idx) => map.set(item.id, idx + 1));
    return map;
  }, [edition.items]);

  const leadItem = useMemo(() => {
    if (q) return null;
    return (
      edition.items.find((i) => i.id === edition.leadItemId) ??
      edition.items[0] ??
      null
    );
  }, [edition, q]);

  // Classic WSJ left rail "What's News" briefs (next 3 items)
  const leftBriefs = useMemo(() => {
    if (q || !leadItem) return [];
    return edition.items.filter((i) => i.id !== leadItem.id).slice(0, 3);
  }, [edition.items, leadItem, q]);

  // Second fold: remaining stories flowing naturally in two editorial columns
  const belowFoldItems = useMemo(() => {
    if (q) return filteredItems;
    const used = new Set([leadItem?.id, ...leftBriefs.map((i) => i.id)]);
    return edition.items.filter((i) => !used.has(i.id));
  }, [edition.items, filteredItems, leadItem, leftBriefs, q]);

  const editionReadCount = edition.items.filter((i) => readSet.has(i.id)).length;
  const editionTotal = edition.items.length;
  const editionUnread = editionTotal - editionReadCount;

  const sourcesChecked = checkedSourceIds.filter((id) =>
    sources.some((s) => s.id === id)
  ).length;

  const slideCounts = useMemo(() => {
    const labelMap: Record<1 | 2 | 3, string> = {
      1: 'Papers & Benchmarks',
      2: 'Blogs & Digests',
      3: 'Code & Communities',
    };
    return ([1, 2, 3] as const).map((slide) => {
      const list = sources.filter(
        (s) => SOURCE_GROUP_META[s.group]?.slideOrigin === slide
      );
      return {
        slide,
        label: labelMap[slide],
        done: list.filter((s) => checkedSourceIds.includes(s.id)).length,
        total: list.length,
      };
    });
  }, [sources, checkedSourceIds]);

  const handleCopyCitation = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard optional
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const opening = !prev.includes(id);
      if (opening) onMarkRead(id);
      return opening ? [...prev, id] : prev.filter((item) => item !== id);
    });
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderReadMark = (id: string, compact = false) => {
    const isRead = readSet.has(id);
    return (
      <button
        type="button"
        onClick={() => onToggleRead(id)}
        aria-label={isRead ? 'Mark as unread' : 'Mark as read'}
        className={`inline-flex items-center gap-1 text-[11px] font-mono font-medium whitespace-nowrap cursor-pointer transition-colors ${
          isRead
            ? 'text-[#15803D] dark:text-[#4ADE80] hover:text-[#166534]'
            : 'text-[#C2410C] dark:text-[#FB923C] hover:text-[#9A3412]'
        }`}
      >
        {isRead ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A34A] dark:text-[#4ADE80]" />
        ) : (
          <Circle className="h-3.5 w-3.5 shrink-0 text-[#EA580C] dark:text-[#FB923C]" />
        )}
        {!compact && <span>{isRead ? 'Read' : 'Unread'}</span>}
      </button>
    );
  };

  return (
    <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
      {/* =================================================================
          CLASSIC BROADSHEET MASTHEAD (Wall Street Journal / Economist)
      ================================================================= */}
      <header className="text-center space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#4A4945] dark:text-[#A8A49B] pb-2 border-b border-[#DEDAD0] dark:border-[#2A2926]">
          <span>
            Issue {edition.issueNumber} · {edition.dateRange}
          </span>
          <span className="hidden sm:inline">
            {editionsCount} {editionsCount === 1 ? 'edition' : 'editions'} in DuckDB · Original sources verbatim
            {lastSyncedAt ? ` · Synced ${formatRelativeDate(lastSyncedAt)}` : ''}
          </span>
          <span
            className={
              editionUnread === 0 && editionTotal > 0
                ? 'inline-flex items-center gap-1 font-medium text-[#15803D] dark:text-[#4ADE80]'
                : 'inline-flex items-center gap-1 font-medium text-[#C2410C] dark:text-[#FB923C]'
            }
          >
            {editionUnread === 0 && editionTotal > 0 ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <Circle className="h-3 w-3" />
            )}
            {editionReadCount}/{editionTotal} read · {edition.readTimeTotal}
          </span>
        </div>

        <div className="py-2 sm:py-3">
          <div className="inline-flex items-center justify-center gap-3">
            <svg
              aria-hidden="true"
              viewBox="0 0 28 28"
              className="h-8 w-8 sm:h-10 sm:w-10 shrink-0"
              fill="none"
            >
              <rect width="28" height="28" fill="#B91C1C" />
              <path
                d="M14 5.5L6.5 21.5H9.6L11.2 17.8H16.8L18.4 21.5H21.5L14 5.5ZM12.3 15.2L14 10.9L15.7 15.2H12.3Z"
                fill="#FAF9F6"
              />
              <rect x="6.5" y="23.2" width="15" height="1.4" fill="#FAF9F6" opacity="0.9" />
            </svg>
            <h1 className="font-display editorial-balance text-[clamp(2rem,4.6vw,3.45rem)] font-bold leading-none tracking-[-0.03em] text-[#141413] dark:text-[#F0EEE9]">
              The Agentic{' '}
              <span className="italic font-semibold text-[#B91C1C] dark:text-[#F87171]">
                Ledger
              </span>
            </h1>
          </div>
          <p className="mt-2 text-sm italic text-[#4A4945] dark:text-[#A8A49B]">
            Weekly intelligence on agentic AI research, benchmarks &amp; Python engineering
          </p>
        </div>

        <div className="broadsheet-double-rule" aria-hidden="true" />

        {/* Quiet Single-Line Section Strip */}
        <nav
          aria-label="Front page sections"
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 py-2 border-b border-[#DEDAD0] dark:border-[#2A2926] text-xs font-mono text-[#4A4945] dark:text-[#A8A49B]"
        >
          <button
            type="button"
            onClick={onOpenResearch}
            className="font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4 cursor-pointer"
          >
            Research ({papers.length})
          </button>
          <button
            type="button"
            onClick={() => onOpenNewsletter('all')}
            className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
          >
            Weekly Edition
          </button>
          <button
            type="button"
            onClick={onOpenInnovation}
            className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
          >
            Innovation ({innovationPapers.filter((p) => p.ecoPriority).length} eco)
          </button>
          <button
            type="button"
            onClick={onOpenPerspectives}
            className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
          >
            Perspectives ({perspectives.length})
          </button>
          <button
            type="button"
            onClick={onOpenApplications}
            className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
          >
            Applications ({applications.length})
          </button>
          <button
            type="button"
            onClick={onOpenNews}
            className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
          >
            Daily News ({dailyNews.length})
          </button>
          <button
            type="button"
            onClick={() => onOpenRadar('repos')}
            className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
          >
            Python Code ({repos.length})
          </button>
        </nav>

        {q && (
          <p className="pt-2 text-xs font-mono text-[#4A4945] dark:text-[#A8A49B]">
            Filtering for “{searchQuery}” · {filteredItems.length} stories · {filteredPapers.length} preprints · {filteredRepos.length} repos
          </p>
        )}
      </header>

      {/* =================================================================
          ABOVE-THE-FOLD: 3-COLUMN BROADSHEET GRID (NO CARD BOXES)
      ================================================================= */}
      {!q && leadItem && (
        <section
          id="fp-lead"
          className="scroll-mt-20 mt-7 pb-8 border-b border-[#141413]/25 dark:border-[#3A3833] grid gap-8 lg:grid-cols-12 items-start"
        >
          {/* LEFT COLUMN — WSJ "What's News" Style Secondary Briefs */}
          <div className="lg:col-span-3 lg:pr-6 lg:border-r border-[#DEDAD0] dark:border-[#2A2926] order-2 lg:order-1">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.06em] text-[#B91C1C] dark:text-[#F87171] pb-2 border-b border-[#141413]/20 dark:border-[#3A3833]">
              In This Issue
            </h2>
            <div className="divide-y divide-[#DEDAD0] dark:divide-[#2A2926]">
              {leftBriefs.map((item) => {
                const isRead = readSet.has(item.id);
                return (
                  <article key={item.id} className="py-4 first:pt-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-medium text-[#6E6C66] dark:text-[#A8A49B]">
                        {SECTION_LABELS[item.category]} · [{citationNumbers.get(item.id)}]
                      </span>
                      {renderReadMark(item.id, true)}
                    </div>
                    <h3
                      className={`font-display text-[1.06rem] font-semibold leading-[1.28] ${
                        isRead
                          ? 'text-[#6E6C66] dark:text-[#A8A49B]'
                          : 'text-[#141413] dark:text-[#F0EEE9]'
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
                    </h3>
                    <p className="text-[0.84rem] leading-[1.58] text-[#4A4945] dark:text-[#C7C3B9]">
                      {item.summary.length > 155
                        ? `${item.summary.slice(0, 155).trimEnd()}…`
                        : item.summary}
                    </p>
                    <p className="text-[11px] font-mono text-[#6E6C66] dark:text-[#A8A49B] pt-0.5">
                      {item.authors ? item.authors.split(',')[0] + (item.authors.includes(',') ? ' et al.' : '') : item.sourceName}{' '}
                      · {item.readTime}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>

          {/* CENTER COLUMN — Dominant Economist/WSJ Lead Story with Drop Cap */}
          <article className="lg:col-span-6 lg:px-2 order-1 lg:order-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-[#B91C1C] dark:text-[#F87171]">
                Lead Dispatch · {SECTION_LABELS[leadItem.category]} · [{citationNumbers.get(leadItem.id)}]
              </span>
              {renderReadMark(leadItem.id)}
            </div>

            <h2 className="font-display editorial-balance text-[clamp(1.75rem,2.9vw,2.4rem)] font-bold leading-[1.12] tracking-[-0.02em] text-[#141413] dark:text-[#F0EEE9]">
              <a
                href={safeHref(leadItem.sourceUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onMarkRead(leadItem.id)}
                className="hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors"
              >
                {leadItem.title}
              </a>
            </h2>

            <div className="py-2.5 border-y border-[#DEDAD0] dark:border-[#2A2926] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#4A4945] dark:text-[#A8A49B]">
              <span>
                {leadItem.authors ? `${leadItem.authors} · ` : ''}
                {leadItem.arxivId
                  ? `arXiv:${leadItem.arxivId.replace(/^arXiv:/i, '')}`
                  : leadItem.sourceName}
              </span>
              <span className="tabular-nums">{leadItem.readTime}</span>
            </div>

            <p className="drop-cap text-[1.03rem] leading-[1.72] text-[#1E1E1C] dark:text-[#E8E5DD] max-w-[66ch]">
              {leadItem.summary}
            </p>

            {leadItem.whyItMatters && (
              <p className="text-[0.95rem] leading-[1.68] text-[#4A4945] dark:text-[#C7C3B9] max-w-[66ch]">
                <strong className="font-semibold text-[#141413] dark:text-[#F0EEE9]">
                  Why it matters:{' '}
                </strong>
                {leadItem.whyItMatters}
              </p>
            )}

            {formatHeuristicSummary(leadItem) && (
              <p className="pt-1 text-[11px] font-mono tabular-nums text-[#6E6C66] dark:text-[#A8A49B]">
                Evaluation check — {formatHeuristicSummary(leadItem)}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono">
              <a
                href={safeHref(leadItem.sourceUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onMarkRead(leadItem.id)}
                className="inline-flex items-center gap-1 font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
              >
                Read original paper
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() =>
                  handleCopyCitation(
                    leadItem.id,
                    buildItemCitation(leadItem, citationStyle)
                  )
                }
                className="inline-flex items-center gap-1 text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer"
              >
                {copiedId === leadItem.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                    Copied {citationStyle.toUpperCase()}
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Cite ({citationStyle.toUpperCase()})
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenNewsletter('all')}
                className="inline-flex items-center gap-1 text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer"
              >
                All {editionTotal} entries
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </article>

          {/* RIGHT COLUMN — Editor's Note + WSJ Market-Table Python Watchlist */}
          <aside className="lg:col-span-3 lg:pl-6 lg:border-l border-[#DEDAD0] dark:border-[#2A2926] order-3 space-y-6">
            {edition.editorNote && (
              <section className="space-y-2">
                <h2 className="font-mono text-[11px] font-semibold tracking-[0.06em] text-[#B91C1C] dark:text-[#F87171] pb-2 border-b border-[#141413]/20 dark:border-[#3A3833]">
                  From the Editor
                </h2>
                <p className="text-[0.86rem] leading-[1.64] text-[#3F3E3A] dark:text-[#C7C3B9]">
                  {edition.editorNote}
                </p>
              </section>
            )}

            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[#141413]/20 dark:border-[#3A3833]">
                <h2 className="font-mono text-[11px] font-semibold tracking-[0.06em] text-[#141413] dark:text-[#F0EEE9]">
                  Python Code Index
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenRadar('repos')}
                  className="font-mono text-[10px] text-[#B91C1C] dark:text-[#F87171] hover:underline cursor-pointer"
                >
                  All {repos.length} →
                </button>
              </div>

              {filteredRepos.length === 0 ? (
                <p className="text-xs text-[#6E6C66] dark:text-[#A8A49B]">
                  Loading Python repositories…
                </p>
              ) : (
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[#DEDAD0] dark:border-[#2A2926] font-mono text-[10px] text-[#6E6C66] dark:text-[#A8A49B]">
                      <th className="py-1 text-left font-normal">Repository</th>
                      <th className="py-1 text-right font-normal">Stars</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DEDAD0] dark:divide-[#2A2926]">
                    {filteredRepos.slice(0, 6).map((repo) => (
                      <tr key={repo.fullName}>
                        <td className="py-2 pr-2">
                          <a
                            href={safeHref(repo.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono font-medium text-[#141413] dark:text-[#F0EEE9] hover:text-[#B91C1C] dark:hover:text-[#F87171] block truncate max-w-[165px]"
                          >
                            {repo.fullName.split('/')[1] ?? repo.fullName}
                          </a>
                          <span className="font-mono text-[10px] text-[#6E6C66] dark:text-[#A8A49B]">
                            {repo.archived
                              ? 'Archived'
                              : repo.latestRelease ?? formatRelativeDate(repo.pushedAt)}
                          </span>
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-[#141413] dark:text-[#F0EEE9] whitespace-nowrap align-top">
                          {formatCompactNumber(repo.stars)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {perspectives.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[#141413]/20 dark:border-[#3A3833]">
                  <h2 className="font-mono text-[11px] font-semibold tracking-[0.06em] text-[#141413] dark:text-[#F0EEE9]">
                    University Voices
                  </h2>
                  <button
                    type="button"
                    onClick={onOpenPerspectives}
                    className="font-mono text-[10px] text-[#B91C1C] dark:text-[#F87171] hover:underline cursor-pointer"
                  >
                    All {perspectives.length} →
                  </button>
                </div>
                <div className="divide-y divide-[#DEDAD0] dark:divide-[#2A2926]">
                  {perspectives.slice(0, 2).map((item) => (
                    <article key={item.id} className="py-2.5 space-y-0.5">
                      <span className="font-mono text-[10px] font-semibold text-[#B91C1C] dark:text-[#F87171]">
                        {item.institution}
                      </span>
                      <a
                        href={safeHref(item.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead(item.id)}
                        className="block font-display text-[0.9rem] font-semibold leading-[1.3] text-[#141413] dark:text-[#F0EEE9] hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                      >
                        {item.title}
                      </a>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </section>
      )}

      {/* =================================================================
          SECOND FOLD: NATURAL 2-COLUMN READING FLOW ("The Research Desk")
      ================================================================= */}
      {belowFoldItems.length > 0 && (
        <section
          id="fp-desk"
          className="scroll-mt-20 py-8 border-b border-[#141413]/25 dark:border-[#3A3833]"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-6 border-b border-[#141413]/20 dark:border-[#3A3833]">
            <h2 className="font-display text-2xl font-bold text-[#141413] dark:text-[#F0EEE9]">
              {q ? 'Matching Entries' : 'Also in This Edition'}
            </h2>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-[#6E6C66] dark:text-[#A8A49B]">Cite as:</span>
              {(['apa', 'bibtex'] as const).map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => setCitationStyle(style)}
                  className={`cursor-pointer transition-colors ${
                    citationStyle === style
                      ? 'font-semibold text-[#B91C1C] dark:text-[#F87171] underline underline-offset-4'
                      : 'text-[#6E6C66] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9]'
                  }`}
                >
                  {style.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
            {belowFoldItems.map((item) => {
              const isRead = readSet.has(item.id);
              const isExpanded = expandedIds.includes(item.id);
              const refNum = citationNumbers.get(item.id);
              const heuristicLine = formatHeuristicSummary(item);

              return (
                <article
                  key={item.id}
                  className="pb-6 border-b border-[#DEDAD0] dark:border-[#2A2926] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="font-semibold text-[#B91C1C] dark:text-[#F87171]">
                        {SECTION_LABELS[item.category]}
                        {typeof refNum === 'number' ? ` · [${refNum}]` : ''}
                      </span>
                      {renderReadMark(item.id)}
                    </div>

                    <h3
                      className={`font-display text-[1.28rem] font-semibold leading-[1.24] ${
                        isRead
                          ? 'text-[#6E6C66] dark:text-[#A8A49B]'
                          : 'text-[#141413] dark:text-[#F0EEE9]'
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
                    </h3>

                    <p className="text-[11px] font-mono text-[#6E6C66] dark:text-[#A8A49B]">
                      {item.authors ? `${item.authors} · ` : ''}
                      {item.sourceName}
                      {item.arxivId ? ` · arXiv:${item.arxivId.replace(/^arXiv:/i, '')}` : ''}
                      {item.pythonRepo?.stars
                        ? ` · ★ ${formatCompactNumber(item.pythonRepo.stars)}`
                        : ''}
                      {' · '}
                      {item.readTime}
                    </p>

                    <p className="text-[0.94rem] leading-[1.68] text-[#2B2A27] dark:text-[#DCD8CE]">
                      {item.summary}
                    </p>

                    {heuristicLine && (
                      <p className="text-[11px] font-mono tabular-nums text-[#6E6C66] dark:text-[#A8A49B]">
                        {heuristicLine}
                      </p>
                    )}

                    {isExpanded && (
                      <div className="pt-2 text-[0.86rem] leading-[1.6] text-[#4A4945] dark:text-[#C7C3B9] space-y-1.5 border-t border-dotted border-[#DEDAD0] dark:border-[#3A3833]">
                        <p>
                          <strong className="font-semibold text-[#141413] dark:text-[#F0EEE9]">
                            Significance:{' '}
                          </strong>
                          {item.whyItMatters}
                        </p>
                        {item.pythonRepo?.installCmd && (
                          <p className="font-mono text-[11px] text-[#15803D] dark:text-[#4ADE80]">
                            {item.pythonRepo.installCmd}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
                    <a
                      href={safeHref(item.sourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onMarkRead(item.id)}
                      className="inline-flex items-center gap-1 font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                    >
                      Source <ArrowUpRight className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="inline-flex items-center gap-1 text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer"
                    >
                      {isExpanded ? (
                        <>
                          Less <ChevronUp className="h-3 w-3" />
                        </>
                      ) : (
                        <>
                          Significance <ChevronDown className="h-3 w-3" />
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyCitation(
                          item.id,
                          buildItemCitation(item, citationStyle)
                        )
                      }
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
        </section>
      )}

      {/* =================================================================
          THIRD FOLD: PREPRINT WIRES (2-Column Scholarly Bibliography)
      ================================================================= */}
      {filteredPapers.length > 0 && (
        <section id="fp-preprints" className="scroll-mt-20 py-8 border-b border-[#DEDAD0] dark:border-[#2A2926]">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-5 border-b border-[#141413]/20 dark:border-[#3A3833]">
            <h2 className="font-display text-2xl font-bold text-[#141413] dark:text-[#F0EEE9]">
              From the Preprint Wires
            </h2>
            <button
              type="button"
              onClick={onOpenResearch}
              className="font-mono text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4 cursor-pointer"
            >
              Open Research Desk ({papers.length} papers) →
            </button>
          </div>

          <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
            {filteredPapers.slice(0, 6).map((paper, idx) => {
              const isRead = readSet.has(paper.id);
              return (
                <article
                  key={paper.id}
                  className="pb-5 border-b border-[#DEDAD0] dark:border-[#2A2926] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
                    <span>
                      [P{idx + 1}] {paper.source} · {paper.category} · {paper.published}
                      {typeof paper.upvotes === 'number' && paper.upvotes > 0
                        ? ` · ${paper.upvotes} upvotes`
                        : ''}
                    </span>
                    {renderReadMark(paper.id, true)}
                  </div>
                  <h3
                    className={`font-display text-[1.06rem] font-semibold leading-[1.3] ${
                      isRead
                        ? 'text-[#6E6C66] dark:text-[#A8A49B]'
                        : 'text-[#141413] dark:text-[#F0EEE9]'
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
                  {paper.authors && (
                    <p className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
                      {paper.authors}
                    </p>
                  )}
                  <p className="text-[0.86rem] leading-[1.6] text-[#4A4945] dark:text-[#C7C3B9]">
                    {paper.summary.length > 210
                      ? `${paper.summary.slice(0, 210).trimEnd()}…`
                      : paper.summary}
                  </p>
                  <div className="pt-1 flex items-center gap-4 text-[11px] font-mono">
                    <a
                      href={safeHref(paper.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onMarkRead(paper.id)}
                      className="inline-flex items-center gap-1 text-[#B91C1C] dark:text-[#F87171] hover:underline"
                    >
                      Open preprint <ArrowUpRight className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyCitation(
                          paper.id,
                          buildPaperCitation(paper, citationStyle)
                        )
                      }
                      className="inline-flex items-center gap-1 text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer"
                    >
                      {copiedId === paper.id ? (
                        <>
                          <Check className="h-3 w-3 text-[#16A34A] dark:text-[#4ADE80]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Cite ({citationStyle.toUpperCase()})
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================
          INDUSTRY APPLICATIONS STRIP (P&L & HR Highlights)
      ================================================================= */}
      {!q && applications.length > 0 && (
        <section
          aria-label="Industry applications highlights"
          className="py-6 border-b border-[#DEDAD0] dark:border-[#2A2926] space-y-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.06em] uppercase text-[#141413] dark:text-[#F0EEE9]">
              Industry Applications · P&amp;L &amp; HR Signals
            </h2>
            <button
              type="button"
              onClick={onOpenApplications}
              className="font-mono text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4 cursor-pointer"
            >
              Open Applications desk ({applications.length}) →
            </button>
          </div>
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-3 text-xs">
            {applications.slice(0, 3).map((app) => (
              <div key={app.id} className="space-y-0.5">
                <span className="font-mono text-[10px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                  {app.sourceLabel} · {app.sector}
                </span>
                <a
                  href={safeHref(app.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onMarkRead(app.id)}
                  className="block font-display text-[0.94rem] font-semibold leading-[1.3] text-[#141413] dark:text-[#F0EEE9] hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                >
                  {app.title}
                </a>
                {(app.pnlImpact || app.hrImpact) && (
                  <p className="font-mono text-[10px] text-[#6E6C66] dark:text-[#A8A49B]">
                    {[app.pnlImpact && `P&L: ${app.pnlImpact}`, app.hrImpact && `HR: ${app.hrImpact}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =================================================================
          RESTRAINED SEPARATE PRESS STRIP (Links to Dedicated Daily News Page)
      ================================================================= */}
      {!q && dailyNews.length > 0 && (
        <section
          aria-label="Daily newspaper headlines link"
          className="py-6 border-b border-[#DEDAD0] dark:border-[#2A2926] space-y-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.06em] uppercase text-[#6E6C66] dark:text-[#A8A49B]">
              Daily Press Desk · Separate Coverage
            </h2>
            <button
              type="button"
              onClick={onOpenNews}
              className="font-mono text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4 cursor-pointer"
            >
              Read all {dailyNews.length} newspaper headlines →
            </button>
          </div>
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-3 text-xs">
            {dailyNews.slice(0, 3).map((article) => (
              <div key={article.id} className="space-y-0.5">
                <span className="font-mono text-[10px] font-semibold text-[#B91C1C] dark:text-[#F87171]">
                  {article.outlet} · {article.published}
                </span>
                <a
                  href={safeHref(article.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onMarkRead(article.id)}
                  className="block font-display text-[0.94rem] font-semibold leading-[1.3] text-[#141413] dark:text-[#F0EEE9] hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                >
                  {article.title}
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =================================================================
          BROADSHEET COLOPHON STRIP
      ================================================================= */}
      <section className="pt-7 grid gap-6 sm:grid-cols-3 text-xs">
        <div className="space-y-2">
          <h3 className="font-mono text-[11px] font-semibold text-[#141413] dark:text-[#F0EEE9]">
            Tracked Source Pillars ({sourcesChecked}/{sources.length})
          </h3>
          <ul className="space-y-1 text-[#4A4945] dark:text-[#A8A49B]">
            {slideCounts.map((s) => (
              <li key={s.slide} className="flex items-center justify-between gap-2 max-w-[240px]">
                <button
                  type="button"
                  onClick={onOpenSources}
                  className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
                >
                  {s.label}
                </button>
                <span className="font-mono text-[11px] tabular-nums">
                  {s.done}/{s.total}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="font-mono text-[11px] font-semibold text-[#141413] dark:text-[#F0EEE9]">
            Reader Tools
          </h3>
          <div className="flex flex-col items-start gap-1.5 text-[#4A4945] dark:text-[#A8A49B]">
            <button
              type="button"
              onClick={() => onOpenNewsletter('all')}
              className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
            >
              Switch formats (Digest, Table, Board, Timeline) →
            </button>
            <button
              type="button"
              onClick={onOpenLab}
              className="hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
            >
              Interactive Python Mini-Lab (4 tutorials) →
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="font-mono text-[11px] font-semibold text-[#141413] dark:text-[#F0EEE9]">
            Methodology Audit
          </h3>
          <p className="text-[#4A4945] dark:text-[#A8A49B] leading-relaxed">
            Test any benchmark score for verified splits, released traces, and cost-per-task.
          </p>
          <button
            type="button"
            onClick={() => setShowClaimCheck((prev) => !prev)}
            className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4 cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {showClaimCheck ? 'Hide claim check' : 'Verify a benchmark claim'}
          </button>
        </div>
      </section>

      {showClaimCheck && (
        <section className="mt-6 pt-6 border-t border-[#DEDAD0] dark:border-[#2A2926]">
          <HeuristicCard defaultOpen />
        </section>
      )}
    </div>
  );
}
