import {
  CheckCircle2,
  Circle,
  Columns3,
  GitCommitVertical,
  LayoutList,
  RefreshCw,
  Search,
  Table2,
  Type,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import type { Edition } from '../../shared/types';

export type ReadingScale = 'compact' | 'standard' | 'comfortable';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  readingScale: ReadingScale;
  onChangeReadingScale: (scale: ReadingScale) => void;
  activeEdition?: Edition | null;
}

const SCALE_OPTIONS: Array<{ id: ReadingScale; label: string; hint: string }> = [
  { id: 'compact', label: 'Compact', hint: 'More on screen' },
  { id: 'standard', label: 'Standard', hint: 'Balanced default' },
  { id: 'comfortable', label: 'Large', hint: 'Easier long reads' },
];

export function HelpModal({
  open,
  onClose,
  readingScale,
  onChangeReadingScale,
  activeEdition,
}: HelpModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-help-title"
    >
      <button
        type="button"
        aria-label="Close help guide"
        onClick={onClose}
        className="fixed inset-0 bg-black/45 cursor-pointer"
      />

      <div className="relative z-10 w-full max-w-2xl max-h-[88vh] flex flex-col rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B] text-[#18181B] dark:text-[#F4F4F5] shadow-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20]">
          <div>
            <h2
              id="quick-help-title"
              className="font-display text-lg font-semibold leading-snug"
            >
              Help &amp; FAQ
            </h2>
            <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
              Features, reading comfort settings, and how each weekly edition is assembled.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help guide"
            className="inline-flex items-center justify-center rounded-sm p-2 text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F2EFE9] dark:hover:bg-[#232630] min-h-[40px] min-w-[40px] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 text-xs leading-relaxed">
          {/* Reader Text Comfort */}
          <section className="space-y-2 pb-5 border-b border-[#DEDAD0] dark:border-[#2A2D36]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                <Type className="h-3.5 w-3.5 text-[#B91C1C] dark:text-[#F87171]" />
                Reading text size
              </span>
              <div className="inline-flex items-center gap-1 rounded-sm bg-[#F2EFE9] dark:bg-[#181A20] p-1 border border-[#DEDAD0] dark:border-[#2A2D36]">
                {SCALE_OPTIONS.map((opt) => {
                  const active = readingScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeReadingScale(opt.id)}
                      className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-[#272A34] text-[#18181B] dark:text-[#F4F4F5]'
                          : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-[#52525B] dark:text-[#A1A1AA]">
              Switch between Compact, Standard, and Large text. Your choice and Light/Dark reading theme are remembered on this device.
            </p>
          </section>

          {/* Sections Overview */}
          <section className="space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Sections in the Left Pane
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Front Page</p>
                <p className="mt-0.5 text-[#52525B] dark:text-[#A1A1AA]">
                  Synchronized broadsheet giving precedence to research papers, alongside top perspectives, Python code, and a link to Daily News.
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Research</p>
                <p className="mt-0.5 text-[#52525B] dark:text-[#A1A1AA]">
                  Dedicated desk unifying arXiv, Hugging Face Daily Papers, and eco-prioritized preprints with verbatim abstracts and APA/BibTeX citations.
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Weekly Edition &amp; Innovation</p>
                <p className="mt-0.5 text-[#52525B] dark:text-[#A1A1AA]">
                  Archived weekly digests with 4 reading formats, plus dedicated tracking for eco-friendly, Bonsai 1-bit, low-cost RL, and System Models (continuous &amp; long-horizon learning, world models, memory).
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Applications (P&amp;L &amp; HR)</p>
                <p className="mt-0.5 text-[#52525B] dark:text-[#A1A1AA]">
                  Industry rollouts plus margin/ROI and hiring/reskilling signals from McKinsey, MIT Sloan, CIO/CFO/HR Dive, FT, and <em>The Economist</em>.
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Daily News &amp; Perspectives</p>
                <p className="mt-0.5 text-[#52525B] dark:text-[#A1A1AA]">
                  Separate pages for FT, WSJ, The Economist, NYT, The Guardian, and BBC News, plus Harvard, Wharton, MIT, and UC Berkeley commentary.
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Python Code</p>
                <p className="mt-0.5 text-[#52525B] dark:text-[#A1A1AA]">
                  Live GitHub watchlist filtered strictly to Python repositories, synced straight into DuckDB.
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Archive &amp; Round-Ups</p>
                <p className="mt-0.5 text-[#52525B] dark:text-[#A1A1AA]">
                  Past weekly editions plus Yearly and Quarterly arXiv round-ups beginning 2022, cached in DuckDB with APA/BibTeX export.
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Mini-Lab &amp; Sources</p>
                <p className="mt-0.5 text-[#52525B] dark:text-[#A1A1AA]">
                  Interactive Python agent tutorials with trace/cost simulation, plus the full 58-source weekly skim checklist.
                </p>
              </div>
            </div>
          </section>

          {/* Read Indicators */}
          <section className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Read Status Indicators
            </h3>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D] dark:text-[#4ADE80]">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] dark:text-[#4ADE80]" />
                Read / issue complete
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#C2410C] dark:text-[#FB923C]">
                <Circle className="h-4 w-4 text-[#EA580C] dark:text-[#FB923C]" />
                Unread / items remaining
              </span>
            </div>
            <p className="text-[#52525B] dark:text-[#A1A1AA]">
              Opening a source link or expanding “Why it matters” marks an entry as read automatically in DuckDB. Click any indicator to toggle it back.
            </p>
          </section>

          {/* Display Formats */}
          <section className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Display Formats
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <LayoutList className="h-3.5 w-3.5 mt-0.5 text-[#B91C1C] dark:text-[#F87171] shrink-0" />
                <p className="text-[#52525B] dark:text-[#A1A1AA]">
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Digest:</strong> Comfortable reading layout with expandable notes.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Table2 className="h-3.5 w-3.5 mt-0.5 text-[#B91C1C] dark:text-[#F87171] shrink-0" />
                <p className="text-[#52525B] dark:text-[#A1A1AA]">
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Table:</strong> Compact, sortable ledger for rapid scanning.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Columns3 className="h-3.5 w-3.5 mt-0.5 text-[#B91C1C] dark:text-[#F87171] shrink-0" />
                <p className="text-[#52525B] dark:text-[#A1A1AA]">
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Board:</strong> Grouped columns by topic to compare side by side.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <GitCommitVertical className="h-3.5 w-3.5 mt-0.5 text-[#B91C1C] dark:text-[#F87171] shrink-0" />
                <p className="text-[#52525B] dark:text-[#A1A1AA]">
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Timeline:</strong> Numbered sequence for straight-through catch-up.
                </p>
              </div>
            </div>
            <p className="text-[#52525B] dark:text-[#A1A1AA]">
              Python Radar also adds <strong className="text-[#18181B] dark:text-[#F4F4F5]">Grid</strong> and <strong className="text-[#18181B] dark:text-[#F4F4F5]">Compare</strong> star bars, while Sources offers <strong className="text-[#18181B] dark:text-[#F4F4F5]">Directory</strong> and <strong className="text-[#18181B] dark:text-[#F4F4F5]">Table</strong>.
            </p>
          </section>

          {/* Updates, Search & Benchmark Check */}
          <section className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Updates, Search & Claim Checks
            </h3>
            <ul className="space-y-1.5 text-[#52525B] dark:text-[#A1A1AA]">
              <li className="flex items-start gap-2">
                <Search className="h-3.5 w-3.5 mt-0.5 text-[#B91C1C] dark:text-[#F87171] shrink-0" />
                <span>
                  The top search bar filters whatever section you are viewing (Front Page, Research, Weekly Edition, Archive, Innovation, Perspectives, Applications, Daily News, Python Code, or Sources).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <RefreshCw className="h-3.5 w-3.5 mt-0.5 text-[#B91C1C] dark:text-[#F87171] shrink-0" />
                <span>
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Refresh Feeds</strong> syncs upstream sources verbatim without creating a new stored issue. Official editions are released and stacked in DuckDB automatically every <strong className="text-[#18181B] dark:text-[#F4F4F5]">Monday at 08:00 UTC</strong>.
                </span>
              </li>
            </ul>
            <p className="text-[#52525B] dark:text-[#A1A1AA]">
              Use <strong className="text-[#18181B] dark:text-[#F4F4F5]">Check a benchmark claim</strong> at the bottom of Overview or Newsletter to verify whether a headline score includes a verified split, released traces, and cost-per-task.
            </p>
          </section>

          {/* FAQ & Editorial Methodology */}
          <section className="space-y-2.5 pt-2 border-t border-[#DEDAD0] dark:border-[#2A2D36]">
            <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              FAQ &amp; Edition Sync
            </h3>
            <div className="space-y-2.5">
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  What is inside the current edition?
                </p>
                <p className="mt-1 text-[#52525B] dark:text-[#A1A1AA]">
                  {activeEdition ? (
                    <>
                      <strong className="text-[#18181B] dark:text-[#F4F4F5]">
                        Issue #{activeEdition.issueNumber}:
                      </strong>{' '}
                      {activeEdition.subtitle}
                    </>
                  ) : (
                    'Each weekly edition combines original research papers, benchmarks, Python repositories, and verbatim source excerpts — synchronized in DuckDB without AI rewriting.'
                  )}
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  How is content summarized and stored?
                </p>
                <p className="mt-1 text-[#52525B] dark:text-[#A1A1AA]">
                  Every headline, author line, and abstract is pulled verbatim from its primary source and synchronized in DuckDB without AI rewriting. AI is used only on demand if you click <strong>Check claim</strong> or review code in the <strong>Mini-Lab</strong>.
                </p>
              </div>
              <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-3">
                <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  When are editions archived?
                </p>
                <p className="mt-1 text-[#52525B] dark:text-[#A1A1AA]">
                  Official editions are released and stacked immutably every <strong>Monday at 08:00 UTC</strong>. The last 12 weekly issues stay active in the left pane; older issues remain in DuckDB and roll into Quarterly and Yearly stacks as periods close.
                </p>
              </div>
            </div>
          </section>

          {/* Keyboard Shortcuts */}
          <section className="space-y-2 pt-2 border-t border-[#DEDAD0] dark:border-[#2A2D36]">
            <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Keyboard Shortcuts
            </h3>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
              <span>
                <kbd className="rounded-sm border border-[#DEDAD0] dark:border-[#323642] bg-white dark:bg-[#181A20] px-1.5 py-0.5 text-[#18181B] dark:text-[#F4F4F5]">
                  /
                </kbd>{' '}
                Focus search
              </span>
              <span>
                <kbd className="rounded-sm border border-[#DEDAD0] dark:border-[#323642] bg-white dark:bg-[#181A20] px-1.5 py-0.5 text-[#18181B] dark:text-[#F4F4F5]">
                  ?
                </kbd>{' '}
                Open or close guide
              </span>
              <span>
                <kbd className="rounded-sm border border-[#DEDAD0] dark:border-[#323642] bg-white dark:bg-[#181A20] px-1.5 py-0.5 text-[#18181B] dark:text-[#F4F4F5]">
                  Esc
                </kbd>{' '}
                Close dialogs
              </span>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm bg-[#B91C1C] dark:bg-[#B91C1C] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B] dark:hover:bg-[#991B1B] transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
