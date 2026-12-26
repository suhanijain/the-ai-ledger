import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  Leaf,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { InnovationPaperItem, InnovationTrack } from '../../shared/types';
import { formatRelativeDate, safeHref } from '../lib/safeUrl';

interface InnovationViewProps {
  papers: InnovationPaperItem[];
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onSync: () => void;
  searchQuery?: string;
  readIds: string[];
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
}

const TRACK_LABELS: Record<InnovationTrack, string> = {
  'eco-friendly': 'Eco-Friendly & Green AI',
  'bonsai-lowbit': 'Bonsai & 1-Bit / Ternary',
  'rl-lowcost': 'Low-Cost RL & Reasoning',
  'system-models': 'System Models & Learning',
};

type TrackFilter = 'all' | 'eco-priority' | InnovationTrack;

export function InnovationView({
  papers,
  lastSyncedAt,
  isSyncing,
  onSync,
  searchQuery = '',
  readIds,
  onToggleRead,
  onMarkRead,
}: InnovationViewProps) {
  const [filter, setFilter] = useState<TrackFilter>('all');
  const [showMethod, setShowMethod] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const loading = isSyncing;
  const fetchedAt = lastSyncedAt;
  const error: string | null = null;
  const loadInnovation = onSync;

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const ecoCount = useMemo(() => papers.filter((p) => p.ecoPriority).length, [papers]);

  const visiblePapers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return papers.filter((p) => {
      if (filter === 'eco-priority' && !p.ecoPriority) return false;
      if (filter !== 'all' && filter !== 'eco-priority' && p.track !== filter) return false;
      if (!q) return true;
      return `${p.title} ${p.summary} ${p.authors} ${p.matchedSignals.join(' ')} ${p.rationale}`
        .toLowerCase()
        .includes(q);
    });
  }, [papers, filter, searchQuery]);

  const copyCitation = async (paper: InnovationPaperItem) => {
    const year = paper.published.slice(0, 4) || String(new Date().getFullYear());
    const ref = paper.arxivId ? paper.arxivId : 'arXiv';
    const text = `${paper.authors || 'arXiv Authors'} (${year}). ${paper.title}. ${ref}. ${paper.url}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(paper.id);
      setTimeout(() => setCopiedId((prev) => (prev === paper.id ? null : prev)), 1800);
    } catch {
      // Optional
    }
  };

  return (
    <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-10 py-7 space-y-6">
      <header className="pb-5 border-b border-[#141413]/25 dark:border-[#3A3833] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80] inline-flex items-center gap-1.5">
            <Leaf className="h-3.5 w-3.5" />
            Eco-Friendly Priority · Bonsai / 1-Bit · Low-Cost RL · System Models &amp; Learning
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[#141413] dark:text-[#F0EEE9]">
            Innovation &amp; System Models
          </h1>
          <p className="mt-2 text-[0.95rem] leading-[1.65] text-[#4A4945] dark:text-[#C7C3B9] max-w-[68ch]">
            Live arXiv extraction ranking eco-friendly implementations first alongside native 1-bit &amp; ternary models (Bonsai/BitNet class), low-cost RL reasoning (GRPO/RLVR), and a wider spectrum of system models—including continuous &amp; lifelong learning, long-horizon planning, world models, and persistent memory.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowMethod((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-sm border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20] px-3 py-2 font-mono text-xs text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer whitespace-nowrap"
          >
            Extraction logic
            {showMethod ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={loadInnovation}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-sm border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20] px-3.5 py-2 font-mono text-xs text-[#141413] dark:text-[#F0EEE9] hover:border-[#15803D] dark:hover:border-[#4ADE80] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </header>

      {/* Transparent Extraction Logic Panel */}
      {showMethod && (
        <div className="grid gap-4 md:grid-cols-3 p-4 border border-[#DEDAD0] dark:border-[#2A2926] bg-[#F2EFE9]/70 dark:bg-[#181A20] text-xs leading-[1.6]">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#15803D] dark:text-[#4ADE80]">
              1. Eco-Friendly Priority
            </h2>
            <p className="mt-1 text-[#4A4945] dark:text-[#C7C3B9]">
              Papers mentioning energy efficiency, joules/watts, carbon footprint, green AI, low-power serving, or on-device execution receive double relevance weight and appear first.
            </p>
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-[#141413] dark:text-[#F0EEE9]">
              2. Bonsai &amp; 1-Bit Compression
            </h2>
            <p className="mt-1 text-[#4A4945] dark:text-[#C7C3B9]">
              Queries arXiv for native 1-bit, BitNet, ternary, 2-bit, Bonsai-class, and edge LLM weights that cut memory bandwidth and inference energy per token.
            </p>
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-[#141413] dark:text-[#F0EEE9]">
              3. Low-Cost RL &amp; System Models
            </h2>
            <p className="mt-1 text-[#4A4945] dark:text-[#C7C3B9]">
              Captures GRPO, RLVR, continuous/lifelong learning, test-time adaptation, long-horizon planning, world models, memory-augmented architectures, and calibrated routing.
            </p>
          </div>
        </div>
      )}

      {/* Track Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
          {(
            [
              { id: 'all', label: `All (${papers.length})` },
              { id: 'eco-priority', label: `Eco-Friendly Priority (${ecoCount})` },
              {
                id: 'bonsai-lowbit',
                label: `Bonsai & 1-Bit (${papers.filter((p) => p.track === 'bonsai-lowbit').length})`,
              },
              {
                id: 'rl-lowcost',
                label: `Low-Cost RL (${papers.filter((p) => p.track === 'rl-lowcost').length})`,
              },
              {
                id: 'system-models',
                label: `System Models (${papers.filter((p) => p.track === 'system-models').length})`,
              },
            ] as const
          ).map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`rounded-sm px-3 py-1.5 font-mono text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? opt.id === 'eco-priority'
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

        {fetchedAt && (
          <span className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
            Synced {formatRelativeDate(fetchedAt)}
          </span>
        )}
      </div>

      {/* Innovation Papers List */}
      {loading && papers.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm font-mono text-[#6E6C66] dark:text-[#A8A49B]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Extracting eco-friendly, 1-bit, low-cost RL &amp; calibrated decision papers from arXiv…
        </div>
      ) : error && papers.length === 0 ? (
        <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] p-5 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      ) : visiblePapers.length === 0 ? (
        <p className="py-12 text-center text-sm text-[#6E6C66] dark:text-[#A8A49B]">
          No papers match this track or search query.
        </p>
      ) : (
        <div className="divide-y divide-[#DEDAD0] dark:divide-[#2A2926] border-t border-[#DEDAD0] dark:border-[#2A2926]">
          {visiblePapers.map((paper, idx) => {
            const isRead = readSet.has(paper.id);
            return (
              <article key={paper.id} className="py-5 grid gap-3 md:grid-cols-12 items-start">
                <div className="md:col-span-3 space-y-1 font-mono text-[11px]">
                  <div
                    className={`font-semibold ${
                      paper.ecoPriority
                        ? 'text-[#15803D] dark:text-[#4ADE80]'
                        : 'text-[#B91C1C] dark:text-[#F87171]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')} · {TRACK_LABELS[paper.track]}
                  </div>
                  {paper.ecoPriority && (
                    <div className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#4ADE80] font-medium">
                      <Leaf className="h-3 w-3 shrink-0" />
                      Eco-friendly priority
                    </div>
                  )}
                  <div className="text-[#6E6C66] dark:text-[#A8A49B]">
                    {paper.arxivId ?? 'arXiv'} · {paper.category}
                  </div>
                  <div className="text-[#6E6C66] dark:text-[#A8A49B] tabular-nums">
                    {paper.published}
                  </div>
                </div>

                <div className="md:col-span-9 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h2
                      className={`font-display text-[1.22rem] font-semibold leading-[1.26] max-w-[66ch] ${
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
                    </h2>
                    <button
                      type="button"
                      onClick={() => onToggleRead(paper.id)}
                      className={`inline-flex items-center gap-1 font-mono text-[11px] shrink-0 pt-1 cursor-pointer ${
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

                  {paper.authors && (
                    <p className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
                      {paper.authors}
                    </p>
                  )}

                  <p className="text-[0.93rem] leading-[1.66] text-[#2B2A27] dark:text-[#DCD8CE] max-w-[68ch]">
                    {paper.summary}
                    {paper.summary.length >= 420 ? '…' : ''}
                  </p>

                  <p className="font-mono text-[11px] text-[#4A4945] dark:text-[#A8A49B]">
                    Signals: {paper.matchedSignals.join(' · ')} — {paper.rationale}
                  </p>

                  <div className="pt-1 flex items-center gap-5 font-mono text-xs">
                    <a
                      href={safeHref(paper.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onMarkRead(paper.id)}
                      className="inline-flex items-center gap-1 font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                    >
                      Open paper <ArrowUpRight className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => copyCitation(paper)}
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
                          Cite
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
