import {
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  DollarSign,
  LayoutList,
  RefreshCw,
  Table2,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ApplicationItem, ApplicationLens } from '../../shared/types';
import { formatRelativeDate, safeHref } from '../lib/safeUrl';

interface ApplicationsViewProps {
  items: ApplicationItem[];
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onSync: () => void;
  searchQuery?: string;
  readIds: string[];
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
}

const LENS_META: Record<
  ApplicationLens,
  { label: string; short: string; colorClass: string; icon: typeof Building2 }
> = {
  deployment: {
    label: 'Industry Deployment',
    short: 'Deployment',
    colorClass: 'text-[#B91C1C] dark:text-[#F87171]',
    icon: Building2,
  },
  pnl: {
    label: 'P&L & Margins',
    short: 'P&L',
    colorClass: 'text-[#15803D] dark:text-[#4ADE80]',
    icon: DollarSign,
  },
  hr: {
    label: 'HR & Workforce',
    short: 'HR',
    colorClass: 'text-[#9A3412] dark:text-[#FB923C]',
    icon: Users,
  },
};

type LensFilter = 'all' | 'unread' | ApplicationLens;

export function ApplicationsView({
  items,
  lastSyncedAt,
  isSyncing,
  onSync,
  searchQuery = '',
  readIds,
  onToggleRead,
  onMarkRead,
}: ApplicationsViewProps) {
  const [lensFilter, setLensFilter] = useState<LensFilter>('all');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [format, setFormat] = useState<'broadsheet' | 'matrix'>('broadsheet');
  const [showMethod, setShowMethod] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const matchesLens = (item: ApplicationItem, lens: ApplicationLens) =>
    item.lens === lens || item.secondaryLenses.includes(lens);

  const stats = useMemo(() => {
    const deploymentCount = items.filter((i) => matchesLens(i, 'deployment')).length;
    const pnlCount = items.filter((i) => matchesLens(i, 'pnl')).length;
    const hrCount = items.filter((i) => matchesLens(i, 'hr')).length;

    const sectorCounts = new Map<string, number>();
    for (const i of items) {
      sectorCounts.set(i.sector, (sectorCounts.get(i.sector) ?? 0) + 1);
    }
    const topSectors = Array.from(sectorCounts.entries())
      .filter(([name]) => name !== 'Cross-Industry')
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);

    const pnlSignals = Array.from(
      new Set(
        items
          .flatMap((i) => (i.pnlImpact ? i.pnlImpact.split(' · ') : []))
          .filter(Boolean)
      )
    ).slice(0, 3);

    const hrSignals = Array.from(
      new Set(
        items
          .flatMap((i) => (i.hrImpact ? i.hrImpact.split(' · ') : []))
          .filter(Boolean)
      )
    ).slice(0, 3);

    return { deploymentCount, pnlCount, hrCount, topSectors, pnlSignals, hrSignals };
  }, [items]);

  const sectors = useMemo(() => {
    const set = new Set<string>(items.map((i) => i.sector));
    return ['all', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (lensFilter === 'unread' && readSet.has(item.id)) return false;
      if (
        (lensFilter === 'deployment' || lensFilter === 'pnl' || lensFilter === 'hr') &&
        !matchesLens(item, lensFilter)
      ) {
        return false;
      }
      if (sectorFilter !== 'all' && item.sector !== sectorFilter) return false;
      if (!q) return true;
      return `${item.sourceLabel} ${item.title} ${item.summary} ${item.sector} ${item.matchedSignals.join(' ')} ${item.pnlImpact ?? ''} ${item.hrImpact ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, lensFilter, sectorFilter, readSet, searchQuery]);

  const copyCitation = async (item: ApplicationItem) => {
    const year = item.published.match(/(20\d{2})/)?.[1] ?? String(new Date().getFullYear());
    const text = `${item.sourceLabel} (${year}). ${item.title}. ${item.url}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // Optional
    }
  };

  const unreadCount = useMemo(
    () => items.filter((i) => !readSet.has(i.id)).length,
    [items, readSet]
  );

  return (
    <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-10 py-7 space-y-6">
      {/* Masthead */}
      <header className="pb-5 border-b border-[#141413]/25 dark:border-[#3A3833] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[11px] font-semibold text-[#B91C1C] dark:text-[#F87171]">
            Industry Applications · P&amp;L Implications · HR &amp; Workforce Impact
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[#141413] dark:text-[#F0EEE9]">
            Applications in Industry
          </h1>
          <p className="mt-2 text-[0.95rem] leading-[1.65] text-[#4A4945] dark:text-[#C7C3B9] max-w-[68ch]">
            How enterprises are deploying AI and agents in production, paired with live reporting on margins, capex/opex, ROI, hiring, and reskilling—sourced verbatim from McKinsey, MIT Sloan Review, CIO/CFO/HR Dive, FT, <em>The Economist</em>, TechCrunch, and empirical arXiv research.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowMethod((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20] px-3 py-2 font-mono text-xs text-[#4A4945] dark:text-[#C7C3B9] hover:border-[#B91C1C] dark:hover:border-[#F87171] cursor-pointer whitespace-nowrap"
          >
            {showMethod ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            How lenses work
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

      {/* Transparent Zero-AI Classification Logic */}
      {showMethod && (
        <div className="border border-[#DEDAD0] dark:border-[#2A2926] bg-[#F2EFE9]/70 dark:bg-[#14161B] px-4 py-3.5 text-xs leading-relaxed text-[#3F3E3A] dark:text-[#C7C3B9] space-y-1.5">
          <p className="font-mono text-[11px] font-semibold text-[#141413] dark:text-[#F0EEE9]">
            Deterministic Lens Classification (zero AI rewriting)
          </p>
          <p>
            Every headline and excerpt is pulled verbatim from its original publisher feed and stored in DuckDB. Articles are tagged strictly by matching transparent keyword signals for{' '}
            <strong className="text-[#141413] dark:text-[#F0EEE9]">Industry Deployment</strong> (rollout, workflow, IT governance),{' '}
            <strong className="text-[#141413] dark:text-[#F0EEE9]">P&amp;L</strong> (revenue, margin, EBITDA, ROI, capex/opex, unit economics), and{' '}
            <strong className="text-[#141413] dark:text-[#F0EEE9]">HR &amp; Workforce</strong> (hiring, headcount, reskilling, talent, org design, labor).
          </p>
        </div>
      )}

      {/* Executive 3-Column Broadsheet Summary Strip (Live DuckDB Counts) */}
      <div className="grid gap-6 md:grid-cols-3 pb-5 border-b border-[#DEDAD0] dark:border-[#2A2926]">
        <button
          type="button"
          onClick={() => setLensFilter((prev) => (prev === 'deployment' ? 'all' : 'deployment'))}
          className={`text-left space-y-1 md:pr-6 md:border-r border-[#DEDAD0] dark:border-[#2A2926] cursor-pointer group ${
            lensFilter === 'deployment' ? 'opacity-100' : 'opacity-90 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#B91C1C] dark:text-[#F87171]">
              <Building2 className="h-3.5 w-3.5" />
              How Industry Applies
            </span>
            <span className="tabular-nums text-[#141413] dark:text-[#F0EEE9] font-semibold">
              {stats.deploymentCount}
            </span>
          </div>
          <p className="text-[0.84rem] leading-relaxed text-[#4A4945] dark:text-[#C7C3B9] group-hover:text-[#141413] dark:group-hover:text-[#F0EEE9] transition-colors">
            Active sectors: {stats.topSectors.length > 0 ? stats.topSectors.join(', ') : 'Cross-industry rollouts'}.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setLensFilter((prev) => (prev === 'pnl' ? 'all' : 'pnl'))}
          className={`text-left space-y-1 md:px-2 md:border-r border-[#DEDAD0] dark:border-[#2A2926] cursor-pointer group ${
            lensFilter === 'pnl' ? 'opacity-100' : 'opacity-90 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#15803D] dark:text-[#4ADE80]">
              <DollarSign className="h-3.5 w-3.5" />
              P&amp;L Implications
            </span>
            <span className="tabular-nums text-[#141413] dark:text-[#F0EEE9] font-semibold">
              {stats.pnlCount}
            </span>
          </div>
          <p className="text-[0.84rem] leading-relaxed text-[#4A4945] dark:text-[#C7C3B9] group-hover:text-[#141413] dark:group-hover:text-[#F0EEE9] transition-colors">
            Signals: {stats.pnlSignals.length > 0 ? stats.pnlSignals.join(', ') : 'ROI, margins & cost structure'}.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setLensFilter((prev) => (prev === 'hr' ? 'all' : 'hr'))}
          className={`text-left space-y-1 md:pl-2 cursor-pointer group ${
            lensFilter === 'hr' ? 'opacity-100' : 'opacity-90 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#9A3412] dark:text-[#FB923C]">
              <Users className="h-3.5 w-3.5" />
              HR &amp; Workforce
            </span>
            <span className="tabular-nums text-[#141413] dark:text-[#F0EEE9] font-semibold">
              {stats.hrCount}
            </span>
          </div>
          <p className="text-[0.84rem] leading-relaxed text-[#4A4945] dark:text-[#C7C3B9] group-hover:text-[#141413] dark:group-hover:text-[#F0EEE9] transition-colors">
            Signals: {stats.hrSignals.length > 0 ? stats.hrSignals.join(', ') : 'Hiring, reskilling & org design'}.
          </p>
        </button>
      </div>

      {/* Filter & Format Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: `All (${items.length})` },
              { id: 'unread', label: `Unread (${unreadCount})` },
              { id: 'deployment', label: `Deployment (${stats.deploymentCount})` },
              { id: 'pnl', label: `P&L Impact (${stats.pnlCount})` },
              { id: 'hr', label: `HR & Workforce (${stats.hrCount})` },
            ] as const
          ).map((opt) => {
            const active = lensFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLensFilter(opt.id)}
                className={`rounded-sm px-2.5 py-1.5 font-mono text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? opt.id === 'pnl'
                      ? 'bg-[#15803D] text-white'
                      : opt.id === 'hr'
                      ? 'bg-[#9A3412] text-white'
                      : 'bg-[#B91C1C] text-white'
                    : 'text-[#4A4945] dark:text-[#A8A49B] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 font-mono text-xs text-[#52525B] dark:text-[#A1A1AA]">
            <span>Sector:</span>
            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#181A20] px-2 py-1 text-xs text-[#141413] dark:text-[#F0EEE9]"
            >
              {sectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec === 'all' ? 'All sectors' : sec}
                </option>
              ))}
            </select>
          </label>

          <div
            role="tablist"
            aria-label="Applications display format"
            className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2926]"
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
              Briefings
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === 'matrix'}
              onClick={() => setFormat('matrix')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 font-mono text-xs cursor-pointer ${
                format === 'matrix'
                  ? 'bg-white dark:bg-[#272A34] text-[#141413] dark:text-[#F0EEE9]'
                  : 'text-[#52525B] dark:text-[#A1A1AA]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              P&amp;L / HR Matrix
            </button>
          </div>
        </div>
      </div>

      {lastSyncedAt && (
        <p className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
          Showing {visibleItems.length} of {items.length} industry reports · Synced{' '}
          {formatRelativeDate(lastSyncedAt)} · Stored in DuckDB
        </p>
      )}

      {visibleItems.length === 0 ? (
        <p className="py-10 text-sm text-[#6E6C66] dark:text-[#A8A49B]">
          No industry application stories match the current filter.
        </p>
      ) : format === 'broadsheet' ? (
        <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
          {visibleItems.map((item) => {
            const isRead = readSet.has(item.id);
            const meta = LENS_META[item.lens];
            const LensIcon = meta.icon;
            return (
              <article
                key={item.id}
                className="pb-6 border-b border-[#DEDAD0] dark:border-[#2A2926] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#6E6C66] dark:text-[#A8A49B]">
                      <span className={`inline-flex items-center gap-1 font-semibold ${meta.colorClass}`}>
                        <LensIcon className="h-3 w-3" />
                        {meta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.sector}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.published}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleRead(item.id)}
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
                    className={`font-display text-[1.18rem] font-semibold leading-[1.27] ${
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

                  <p className="font-mono text-[11px] text-[#6E6C66] dark:text-[#A8A49B]">
                    {item.sourceLabel}
                  </p>

                  <p className="text-[0.91rem] leading-[1.62] text-[#2B2A27] dark:text-[#DCD8CE]">
                    {item.summary}
                  </p>

                  {(item.pnlImpact || item.hrImpact) && (
                    <div className="pt-1 flex flex-col gap-0.5 font-mono text-[11px]">
                      {item.pnlImpact && (
                        <p className="text-[#15803D] dark:text-[#4ADE80]">
                          P&amp;L lens: <span className="text-[#3F3E3A] dark:text-[#C7C3B9]">{item.pnlImpact}</span>
                        </p>
                      )}
                      {item.hrImpact && (
                        <p className="text-[#9A3412] dark:text-[#FB923C]">
                          HR lens: <span className="text-[#3F3E3A] dark:text-[#C7C3B9]">{item.hrImpact}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs">
                  <a
                    href={safeHref(item.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onMarkRead(item.id)}
                    className="inline-flex items-center gap-1 font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline underline-offset-4"
                  >
                    Read source
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => copyCitation(item)}
                    className="inline-flex items-center gap-1 text-[#4A4945] dark:text-[#A8A49B] hover:text-[#141413] dark:hover:text-[#F0EEE9] cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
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
        <div className="overflow-x-auto border border-[#DEDAD0] dark:border-[#2A2926] bg-white dark:bg-[#14161B]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DEDAD0] dark:border-[#2A2926] bg-[#F2EFE9]/70 dark:bg-[#181A20] font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                <th className="py-2.5 px-3 font-medium">Read</th>
                <th className="py-2.5 px-3 font-medium">Report &amp; Source</th>
                <th className="py-2.5 px-3 font-medium">Sector</th>
                <th className="py-2.5 px-3 font-medium">P&amp;L Signals</th>
                <th className="py-2.5 px-3 font-medium">HR Signals</th>
                <th className="py-2.5 px-3 font-medium text-right">Date</th>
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
                    <td className="py-2.5 px-3 align-top max-w-md">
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
                      <p className="mt-0.5 font-mono text-[10px] text-[#6E6C66] dark:text-[#A8A49B]">
                        {item.sourceLabel}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-[11px] text-[#4A4945] dark:text-[#C7C3B9] whitespace-nowrap">
                      {item.sector}
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-[11px] text-[#15803D] dark:text-[#4ADE80]">
                      {item.pnlImpact ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-[11px] text-[#9A3412] dark:text-[#FB923C]">
                      {item.hrImpact ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 align-top text-right font-mono text-[11px] tabular-nums text-[#6E6C66] dark:text-[#A8A49B] whitespace-nowrap">
                      {item.published}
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
