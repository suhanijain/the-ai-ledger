import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { READING_HEURISTIC } from '../../shared/sourcesCatalog';
import type { HeuristicAuditResult } from '../../shared/types';

interface HeuristicCardProps {
  compact?: boolean;
  defaultOpen?: boolean;
  initialClaim?: string;
  titleOverride?: string;
}

const SAMPLE_CLAIMS = [
  'Our agent achieves 71.2% on SWE-bench Verified using 500 tasks, releasing full JSON execution logs and averaging $0.42 per solved issue.',
  'New autonomous browser agent hits 89% SOTA on a custom 60-task WebArena subset with no traces or token costs published yet.',
];

export function HeuristicCard({
  compact = false,
  defaultOpen = false,
  initialClaim = '',
  titleOverride,
}: HeuristicCardProps) {
  const [showAuditor, setShowAuditor] = useState(defaultOpen);
  const [claimText, setClaimText] = useState(initialClaim);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audit, setAudit] = useState<HeuristicAuditResult | null>(null);

  useEffect(() => {
    if (initialClaim) {
      setClaimText(initialClaim);
    }
  }, [initialClaim]);

  const runAudit = async () => {
    if (claimText.trim().length < 10) {
      setError('Paste at least a sentence describing the benchmark claim.');
      return;
    }
    setLoading(true);
    setError(null);
    setAudit(null);
    try {
      const res = await fetch('/api/heuristic/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claim: claimText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete audit.');
      }
      setAudit(data.audit);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audit request failed.');
    } finally {
      setLoading(false);
    }
  };

  const renderStatus = (status: 'pass' | 'warn' | 'missing') => {
    if (status === 'pass') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] dark:text-[#86EFAC]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Verified
        </span>
      );
    }
    if (status === 'warn') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#92400E] dark:text-[#FCD34D]">
          <AlertTriangle className="h-3.5 w-3.5" />
          Partial
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
        <XCircle className="h-3.5 w-3.5" />
        Missing
      </span>
    );
  };

  return (
    <div className="rounded-sm border border-[#CBD5E1] dark:border-[#2E3748] bg-[#F1F5F9]/75 dark:bg-[#161B26] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[#B91C1C] dark:text-[#F87171]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <h3 className="font-display text-sm font-semibold tracking-tight">
            {titleOverride ?? 'Benchmark Claim Check'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowAuditor((prev) => !prev)}
          className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171] underline underline-offset-4 hover:text-[#991B1B] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showAuditor ? 'Hide checker' : 'Check a claim'}
        </button>
      </div>

      <p className="mt-1.5 text-xs text-[#3F3F46] dark:text-[#D4D4D8] leading-relaxed">
        Seeing a headline <strong>state-of-the-art (SOTA)</strong> benchmark claim? Before trusting the score, check three things:{' '}
        <span className="font-medium text-[#18181B] dark:text-[#F4F4F5]">
          Verified split, released traces, and cost-per-task.
        </span>
      </p>

      {!compact && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3 pt-3 border-t border-[#CBD5E1]/70 dark:border-[#2E3748]">
          {READING_HEURISTIC.checklist.map((item, idx) => (
            <div key={item.label}>
              <p className="text-xs font-semibold text-[#B91C1C] dark:text-[#FECACA]">
                0{idx + 1}. {item.label}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      )}

      {showAuditor && (
        <div className="mt-3 pt-3 border-t border-[#CBD5E1]/70 dark:border-[#2E3748] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
            <span>Load example:</span>
            {SAMPLE_CLAIMS.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setClaimText(sample)}
                className="underline underline-offset-2 text-[#B91C1C] dark:text-[#F87171] hover:text-[#991B1B] cursor-pointer"
              >
                Example {idx + 1}
              </button>
            ))}
          </div>
          <textarea
            value={claimText}
            onChange={(e) => setClaimText(e.target.value)}
            rows={2}
            placeholder="Paste a benchmark score, leaderboard claim, or paper abstract snippet to check..."
            className="w-full rounded-sm border border-[#CBD5E1] dark:border-[#3F3F46] bg-white dark:bg-[#111216] px-3 py-2 text-xs text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={runAudit}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#B91C1C] dark:bg-[#B91C1C] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {loading ? 'Checking...' : 'Check Claim'}
            </button>
            {error && (
              <span className="text-xs text-[#991B1B] dark:text-[#FCA5A5]">{error}</span>
            )}
          </div>

          {audit && (
            <div className="mt-2 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#111216] p-3.5 space-y-3">
              <div>
                <p className="text-[11px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                  Verdict
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  {audit.verdict}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3 pt-2.5 border-t border-[#DEDAD0] dark:border-[#2A2D36]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Verified split
                    </span>
                    {renderStatus(audit.verifiedSplit.status)}
                  </div>
                  <p className="mt-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    {audit.verifiedSplit.explanation}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Released traces
                    </span>
                    {renderStatus(audit.releasedTraces.status)}
                  </div>
                  <p className="mt-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    {audit.releasedTraces.explanation}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Cost-per-task
                    </span>
                    {renderStatus(audit.costPerTask.status)}
                  </div>
                  <p className="mt-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    {audit.costPerTask.explanation}
                  </p>
                </div>
              </div>
              {audit.questionsToAsk.length > 0 && (
                <div className="pt-2.5 border-t border-[#DEDAD0] dark:border-[#2A2D36]">
                  <p className="text-[11px] font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Follow-up questions before trusting this number
                  </p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                    {audit.questionsToAsk.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
