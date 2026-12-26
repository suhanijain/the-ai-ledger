import {
  Activity,
  BarChart3,
  ExternalLink,
  Eye,
  Lock,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AnalyticsSummary } from '../../shared/types';

const TOKEN_STORAGE_KEY = 'agentic_ledger_admin_token_v1';

const WINDOW_OPTIONS = [
  { label: '7d', value: 7 },
  { label: '30d', value: 30 },
  { label: '90d', value: 90 },
  { label: 'All (365d)', value: 365 },
];

export function AnalyticsView() {
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsToken, setNeedsToken] = useState(false);
  const [tokenInput, setTokenInput] = useState<string>(() => {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const loadSummary = useCallback(
    async (overrideToken?: string) => {
      setLoading(true);
      setError(null);
      const activeToken = (overrideToken ?? tokenInput).trim();
      try {
        const res = await fetch(`/api/analytics/summary?days=${days}`, {
          headers: activeToken ? { 'x-admin-token': activeToken } : undefined,
        });
        const data = await res.json();
        if (res.status === 401) {
          setNeedsToken(true);
          setSummary(null);
          setError(data.error || 'Admin token required.');
          return;
        }
        if (!res.ok) {
          throw new Error(data.error || 'Could not load usage analytics.');
        }
        setNeedsToken(false);
        setSummary(data as AnalyticsSummary);
        if (activeToken) {
          try {
            localStorage.setItem(TOKEN_STORAGE_KEY, activeToken);
          } catch {
            // Optional
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to reach analytics endpoint.');
      } finally {
        setLoading(false);
      }
    },
    [days, tokenInput]
  );

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const maxDailyVisitors = Math.max(1, ...(summary?.daily.map((d) => d.visitors) ?? [1]));

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-10 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DEDAD0] dark:border-[#2A2D36] pb-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#B91C1C] dark:text-[#F87171]">
            Portal Telemetry · DuckDB
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B] dark:text-[#F4F4F5] mt-1">
            Usage &amp; Funnel Analytics
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A1AA] mt-1">
            Anonymous visitor volume, retention, and reading-to-action funnel stored directly in DuckDB (no cookies, no PII).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-0.5">
            {WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDays(opt.value)}
                className={`px-2.5 py-1 text-xs font-mono rounded-sm transition-colors cursor-pointer ${
                  days === opt.value
                    ? 'bg-[#B91C1C] text-white'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:border-[#B91C1C] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {needsToken && (
        <div className="rounded-sm border border-[#E5D7D1] dark:border-[#3A282B] bg-[#FAF6F4] dark:bg-[#1B1517] p-5 max-w-md space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
            <Lock className="h-4 w-4" />
            Protected by ADMIN_TOKEN
          </div>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
            The portal is open and free for everyone to read. Enter your server <code>ADMIN_TOKEN</code> to view usage and funnel statistics.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadSummary(tokenInput);
            }}
            className="flex gap-2"
          >
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Enter ADMIN_TOKEN"
              className="flex-1 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-sm bg-[#B91C1C] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B] cursor-pointer"
            >
              Unlock
            </button>
          </form>
        </div>
      )}

      {error && !needsToken && (
        <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] px-4 py-3 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {summary && (
        <>
          {/* Volume KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <KpiCard
              label="Unique Visitors"
              value={summary.totals.uniqueVisitors}
              sub={`${summary.totals.returningVisitors} returning`}
              icon={Users}
            />
            <KpiCard
              label="Active Today"
              value={summary.totals.activeToday}
              sub={`${summary.totals.sessions} sessions (${summary.days}d)`}
              icon={Activity}
            />
            <KpiCard
              label="Page Views"
              value={summary.totals.pageViews}
              sub={`${summary.totals.totalEvents} total events`}
              icon={Eye}
            />
            <KpiCard
              label="Source Click-Throughs"
              value={summary.totals.outboundClicks}
              sub={`${summary.totals.reads} reads · ${summary.totals.saves} saves`}
              icon={ExternalLink}
            />
          </div>

          {/* Conversion Funnel */}
          <section className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#B91C1C] dark:text-[#F87171]" />
                <h2 className="font-display text-base sm:text-lg font-semibold">
                  Usage Conversion Funnel
                </h2>
              </div>
              <span className="font-mono text-[10.5px] text-[#71717A] dark:text-[#A1A1AA]">
                Distinct visitors · last {summary.days} days
              </span>
            </div>

            <div className="space-y-3">
              {summary.funnel.map((step) => {
                const widthPct = Math.max(step.visitors > 0 ? 4 : 0, step.conversionFromTop);
                return (
                  <div key={step.key} className="space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {step.label}
                        </span>
                        <span className="ml-2 text-[#71717A] dark:text-[#A1A1AA]">
                          {step.description}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-[11.5px] shrink-0">
                        <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {step.visitors}
                        </span>
                        <span className="ml-2 text-[#B91C1C] dark:text-[#F87171]">
                          {step.conversionFromTop}% of landed
                        </span>
                        {step.key !== 'visited' && (
                          <span className="ml-2 text-[#71717A] dark:text-[#A1A1AA]">
                            ({step.conversionFromPrev}% step)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="h-2.5 w-full rounded-sm bg-[#F2EFE9] dark:bg-[#232630] overflow-hidden">
                      <div
                        className="h-full bg-[#B91C1C] dark:bg-[#E11D48] transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Daily Visitor Volume */}
          <section className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#B91C1C] dark:text-[#F87171]" />
              <h2 className="font-display text-base sm:text-lg font-semibold">
                Daily Visitor Volume
              </h2>
            </div>

            {summary.daily.length === 0 ? (
              <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] py-4">
                No traffic recorded yet in this window. Navigate around the portal to generate DuckDB analytics events.
              </p>
            ) : (
              <div className="flex items-end gap-1.5 h-36 pt-2 overflow-x-auto">
                {summary.daily.map((d) => {
                  const barPct = Math.max(8, Math.round((d.visitors / maxDailyVisitors) * 100));
                  return (
                    <div
                      key={d.date}
                      title={`${d.date}: ${d.visitors} visitors, ${d.sessions} sessions, ${d.pageViews} views`}
                      className="flex-1 min-w-[24px] flex flex-col items-center justify-end h-full gap-1"
                    >
                      <span className="font-mono text-[10px] tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
                        {d.visitors}
                      </span>
                      <div
                        className="w-full max-w-[34px] rounded-t-sm bg-[#B91C1C]/85 dark:bg-[#F87171]/80"
                        style={{ height: `${barPct}%` }}
                      />
                      <span className="font-mono text-[9.5px] text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap">
                        {d.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <BreakdownCard title="Top Sections" items={summary.topViews} emptyText="No page views yet." />
            <BreakdownCard title="Event Breakdown" items={summary.topEvents} emptyText="No events yet." />
            <BreakdownCard title="Top Referrers" items={summary.topReferrers} emptyText="No referrers yet." />
          </div>

          <p className="font-mono text-[10.5px] text-[#71717A] dark:text-[#A1A1AA]">
            Snapshot generated {new Date(summary.generatedAt).toLocaleString()} · Mode:{' '}
            {summary.adminProtected ? 'ADMIN_TOKEN protected' : 'Open read-only (set ADMIN_TOKEN to restrict)'}
          </p>
        </>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: number;
  sub: string;
  icon: typeof Users;
}) {
  return (
    <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-4 space-y-1.5">
      <div className="flex items-center justify-between text-[#71717A] dark:text-[#A1A1AA]">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.05em]">{label}</span>
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="font-display text-2xl sm:text-3xl font-semibold tabular-nums text-[#18181B] dark:text-[#F4F4F5]">
        {value.toLocaleString()}
      </div>
      <div className="font-mono text-[10.5px] text-[#71717A] dark:text-[#A1A1AA]">{sub}</div>
    </div>
  );
}

function BreakdownCard({
  title,
  items,
  emptyText,
}: {
  title: string;
  items: Array<{ name: string; count: number; visitors: number }>;
  emptyText: string;
}) {
  return (
    <section className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-4 space-y-3">
      <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">{emptyText}</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li
              key={item.name}
              className="flex items-center justify-between gap-2 text-xs border-b border-[#F2EFE9] dark:border-[#232630] pb-1 last:border-0"
            >
              <span className="truncate font-mono text-[11.5px] text-[#27272A] dark:text-[#E4E4E7]">
                {item.name}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                {item.count} ({item.visitors}u)
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
