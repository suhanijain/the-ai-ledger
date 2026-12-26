import {
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Code2,
  Compass,
  FolderKanban,
  History,
  Landmark,
  LayoutDashboard,
  Leaf,
  Microscope,
  Moon,
  Newspaper,
  Sun,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { Edition, ItemCategory, WeeklyScheduleMeta } from '../../shared/types';
import { CATEGORY_LABELS, formatRelativeDate } from '../lib/safeUrl';

export type AppView =
  | 'overview'
  | 'research'
  | 'newsletter'
  | 'innovation'
  | 'perspectives'
  | 'applications'
  | 'news'
  | 'radar'
  | 'lab'
  | 'archive'
  | 'sources'
  | 'analytics';

interface SidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  editions: Edition[];
  activeEdition: Edition | null;
  onSelectEdition: (id: string) => void;
  activeNewsletterFilter: 'all' | 'unread' | 'saved' | ItemCategory;
  onSelectNewsletterFilter: (filter: 'all' | 'unread' | 'saved' | ItemCategory) => void;
  readIds: string[];
  bookmarksCount: number;
  researchCount: number;
  innovationCount: number;
  perspectivesCount: number;
  applicationsCount: number;
  dailyNewsCount: number;
  repoCount: number;
  sourceTotal: number;
  sourceCheckedCount: number;
  lastSyncedAt: string | null;
  schedule?: WeeklyScheduleMeta;
  isDark: boolean;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SECTION_CATEGORIES: ItemCategory[] = [
  'research',
  'benchmark',
  'python-repo',
  'blog',
  'video',
  'newsletter',
];

/** Subtle archival topic color shades used across the Issue Topics zone. */
const TOPIC_DOT_CLASSES: Record<ItemCategory, string> = {
  research: 'bg-[#B91C1C] dark:bg-[#F87171]',
  benchmark: 'bg-[#1D4ED8] dark:bg-[#60A5FA]',
  'python-repo': 'bg-[#0F766E] dark:bg-[#2DD4BF]',
  blog: 'bg-[#B45309] dark:bg-[#FBBF24]',
  video: 'bg-[#6D28D9] dark:bg-[#A78BFA]',
  newsletter: 'bg-[#475569] dark:bg-[#94A3B8]',
  event: 'bg-[#57534E] dark:bg-[#A8A29E]',
};

/** Subtle per-topic tint for active row highlighting in each zone. */
interface NavEntry {
  id: AppView;
  label: string;
  icon: typeof LayoutDashboard;
  iconTone: string;
  activeTone: string;
  meta: string;
  complete?: boolean;
  hasUnread?: boolean;
}

/** Progressive paper-shade steps so newest -> older past editions stack visually. */
function getPastEditionShade(index: number, selected: boolean): string {
  if (selected) {
    return 'bg-[#2C2418] text-[#FAF6EE] border-[#2C2418] dark:bg-[#EFE7D6] dark:text-[#18140F] dark:border-[#EFE7D6]';
  }
  if (index === 0) {
    return 'bg-[#FFFDF9] text-[#18181B] border-[#E1D5BC] hover:bg-white dark:bg-[#252119] dark:text-[#F4F4F5] dark:border-[#3F3626] dark:hover:bg-[#2D281E]';
  }
  if (index === 1) {
    return 'bg-[#F8F3E8] text-[#27272A] border-[#E0D5BE] hover:bg-[#FFFDF9] dark:bg-[#201D16] dark:text-[#E4E4E7] dark:border-[#373022] dark:hover:bg-[#27231A]';
  }
  return 'bg-[#EFE8D7] text-[#3F3F46] border-[#DACDB1] hover:bg-[#F8F3E8] dark:bg-[#1B1813] dark:text-[#D4D4D8] dark:border-[#302A1E] dark:hover:bg-[#221F18]';
}

export function Sidebar({
  activeView,
  onNavigate,
  editions,
  activeEdition,
  onSelectEdition,
  activeNewsletterFilter,
  onSelectNewsletterFilter,
  readIds,
  bookmarksCount,
  researchCount,
  innovationCount,
  perspectivesCount,
  applicationsCount,
  dailyNewsCount,
  repoCount,
  sourceTotal,
  sourceCheckedCount,
  lastSyncedAt,
  schedule,
  isDark,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [topicsOpen, setTopicsOpen] = useState(true);
  const [pastOpen, setPastOpen] = useState(true);

  const readSet = new Set(readIds);
  const activeItems = activeEdition?.items ?? [];
  const activeReadCount = activeItems.filter((item) => readSet.has(item.id)).length;
  const activeTotal = activeItems.length;
  const activeUnreadCount = activeTotal - activeReadCount;
  const editionPct = activeTotal > 0 ? Math.round((activeReadCount / activeTotal) * 100) : 0;

  // Group 1: Research & Editorial Briefings (warm terracotta/ivory stack)
  const researchItems: NavEntry[] = [
    {
      id: 'overview',
      label: 'Front Page',
      icon: LayoutDashboard,
      iconTone: 'text-[#27272A] dark:text-[#E4E4E7]',
      activeTone:
        'bg-white dark:bg-[#262022] text-[#18181B] dark:text-[#F4F4F5] border-[#D9C4BC] dark:border-[#4B3639]',
      meta: `${editionPct}%`,
      complete: activeTotal > 0 && activeReadCount === activeTotal,
    },
    {
      id: 'research',
      label: 'Research',
      icon: Microscope,
      iconTone: 'text-[#B91C1C] dark:text-[#F87171]',
      activeTone:
        'bg-white dark:bg-[#2B1D1F] text-[#991B1B] dark:text-[#FCA5A5] border-[#E5B8B2] dark:border-[#5C3135]',
      meta: `${researchCount}`,
    },
    {
      id: 'newsletter',
      label: 'Weekly Edition',
      icon: BookOpen,
      iconTone: 'text-[#9F1239] dark:text-[#FB7185]',
      activeTone:
        'bg-white dark:bg-[#2A1D22] text-[#9F1239] dark:text-[#FDA4AF] border-[#E7B8C5] dark:border-[#5A3040]',
      meta: `${activeReadCount}/${activeTotal}`,
      complete: activeTotal > 0 && activeReadCount === activeTotal,
      hasUnread: activeUnreadCount > 0,
    },
    {
      id: 'innovation',
      label: 'Innovation (Eco)',
      icon: Leaf,
      iconTone: 'text-[#15803D] dark:text-[#4ADE80]',
      activeTone:
        'bg-[#F4FAF5] dark:bg-[#17271C] text-[#166534] dark:text-[#86EFAC] border-[#BBDAC2] dark:border-[#2C4B36]',
      meta: `${innovationCount}`,
    },
    {
      id: 'perspectives',
      label: 'Perspectives',
      icon: Landmark,
      iconTone: 'text-[#3730A3] dark:text-[#A5B4FC]',
      activeTone:
        'bg-[#F4F5FC] dark:bg-[#1A1D2D] text-[#312E81] dark:text-[#C7D2FE] border-[#C5CBEB] dark:border-[#343A5E]',
      meta: `${perspectivesCount}`,
    },
    {
      id: 'applications',
      label: 'Applications',
      icon: Building2,
      iconTone: 'text-[#92400E] dark:text-[#FBBF24]',
      activeTone:
        'bg-[#FBF6EC] dark:bg-[#262015] text-[#78350F] dark:text-[#FDE68A] border-[#E3CFA8] dark:border-[#4F4023]',
      meta: `${applicationsCount}`,
    },
  ];

  // Group 2: Press & Practice (cool slate/parchment stack)
  const deskItems: NavEntry[] = [
    {
      id: 'news',
      label: 'Daily News',
      icon: Newspaper,
      iconTone: 'text-[#334155] dark:text-[#CBD5E1]',
      activeTone:
        'bg-white dark:bg-[#1E2530] text-[#0F172A] dark:text-[#F1F5F9] border-[#BFCBD9] dark:border-[#38475C]',
      meta: `${dailyNewsCount}`,
    },
    {
      id: 'radar',
      label: 'Python Code',
      icon: Compass,
      iconTone: 'text-[#0F766E] dark:text-[#5EEAD4]',
      activeTone:
        'bg-[#F1FAF9] dark:bg-[#142524] text-[#115E59] dark:text-[#99F6E4] border-[#B5DCD7] dark:border-[#264A47]',
      meta: `${repoCount}`,
    },
    {
      id: 'lab',
      label: 'Mini-Lab',
      icon: Code2,
      iconTone: 'text-[#1D4ED8] dark:text-[#93C5FD]',
      activeTone:
        'bg-[#F2F6FC] dark:bg-[#162033] text-[#1E3A8A] dark:text-[#BFDBFE] border-[#BFD1EE] dark:border-[#2A3F66]',
      meta: '4 labs',
    },
    {
      id: 'sources',
      label: 'Sources',
      icon: FolderKanban,
      iconTone: 'text-[#57534E] dark:text-[#D6D3D1]',
      activeTone:
        'bg-white dark:bg-[#222428] text-[#1C1917] dark:text-[#F5F5F4] border-[#C9C4BC] dark:border-[#3C3F47]',
      meta: `${sourceCheckedCount}/${sourceTotal}`,
      complete: sourceTotal > 0 && sourceCheckedCount === sourceTotal,
    },
    {
      id: 'analytics',
      label: 'Usage & Funnel',
      icon: BarChart3,
      iconTone: 'text-[#B91C1C] dark:text-[#F87171]',
      activeTone:
        'bg-white dark:bg-[#2B1D1F] text-[#991B1B] dark:text-[#FCA5A5] border-[#E5B8B2] dark:border-[#5C3135]',
      meta: 'Live',
    },
  ];

  const handleNav = (view: AppView) => {
    onNavigate(view);
    onCloseMobile();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCategoryJump = (filter: 'all' | 'unread' | 'saved' | ItemCategory) => {
    onSelectNewsletterFilter(filter);
    onNavigate('newsletter');
    onCloseMobile();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleIssueJump = (editionId: string) => {
    onSelectEdition(editionId);
    onSelectNewsletterFilter('all');
    onNavigate('newsletter');
    onCloseMobile();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const categoryCounts = SECTION_CATEGORIES.map((cat) => {
    const items = activeItems.filter((i) => i.category === cat);
    const read = items.filter((i) => readSet.has(i.id)).length;
    return { cat, total: items.length, read, unread: items.length - read };
  }).filter((entry) => entry.total > 0);

  const renderNavRow = (item: NavEntry, hoverClass: string) => {
    const Icon = item.icon;
    const active = activeView === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNav(item.id)}
        className={`w-full flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-[12.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
          active
            ? item.activeTone
            : `border-transparent text-[#27272A] dark:text-[#E4E4E7] ${hoverClass}`
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Icon className={`h-3.5 w-3.5 shrink-0 ${item.iconTone}`} />
          <span className="truncate">{item.label}</span>
        </span>
        <span
          className={`font-mono text-[10.5px] tabular-nums shrink-0 ${
            item.complete
              ? 'text-[#15803D] dark:text-[#4ADE80]'
              : item.hasUnread
              ? 'text-[#C2410C] dark:text-[#FB923C]'
              : 'text-[#64748B] dark:text-[#A1A1AA]'
          }`}
        >
          {item.meta}
        </span>
      </button>
    );
  };

  const activeWindowLimit = schedule?.activeWeeklyLimit ?? 12;
  const totalStoredCount = schedule?.totalEditionsCount ?? editions.length;
  const nextReleaseLabel = schedule?.nextReleaseAt
    ? new Date(schedule.nextReleaseAt).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : null;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#EEEAE2] dark:bg-[#0F1115] text-[#18181B] dark:text-[#F4F4F5]">
      {/* Mobile drawer header */}
      <div className="flex lg:hidden items-center justify-between px-4 h-14 border-b border-[#DEDAD0] dark:border-[#262932] bg-[#FAF9F6] dark:bg-[#14161B] shrink-0">
        <span className="font-display text-sm font-semibold">Browse Sections</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation pane"
          className="inline-flex items-center justify-center rounded-sm p-2 text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#EAE7E0] dark:hover:bg-[#1E2028] min-h-[44px] min-w-[44px] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Stacked Color-Shaded Zones */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-2.5">
        {/* ZONE 1: Research & Briefings (Warm Ivory-Crimson Paper) */}
        <section className="rounded-sm border border-[#E5D7D1] dark:border-[#312528] bg-[#FAF6F4] dark:bg-[#181416] p-1.5 space-y-0.5">
          <div className="flex items-center justify-between px-2 pt-1 pb-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold tracking-[0.06em] uppercase text-[#991B1B] dark:text-[#F87171]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#B91C1C] dark:bg-[#F87171]" />
              Research &amp; Briefings
            </span>
          </div>
          {researchItems.map((item) =>
            renderNavRow(item, 'hover:bg-[#F1E8E4] dark:hover:bg-[#231C1F]')
          )}
        </section>

        {/* ZONE 2: Press & Practice (Cool Slate-Blue Paper) */}
        <section className="rounded-sm border border-[#CFD9E4] dark:border-[#242E3D] bg-[#F0F4F8] dark:bg-[#131821] p-1.5 space-y-0.5">
          <div className="flex items-center justify-between px-2 pt-1 pb-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold tracking-[0.06em] uppercase text-[#334155] dark:text-[#93C5FD]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#334155] dark:bg-[#60A5FA]" />
              Press &amp; Practice
            </span>
          </div>
          {deskItems.map((item) =>
            renderNavRow(item, 'hover:bg-[#E3EBF3] dark:hover:bg-[#1C2432]')
          )}
        </section>

        {/* ZONE 3: Active Issue Topics (Muted Sage-Stone Paper, Collapsible) */}
        {activeEdition && (
          <section className="rounded-sm border border-[#D4DDD5] dark:border-[#243028] bg-[#F2F6F3] dark:bg-[#131915] p-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => setTopicsOpen((prev) => !prev)}
              className="w-full flex items-center justify-between px-2 pt-1 pb-1 text-left cursor-pointer group"
              aria-expanded={topicsOpen}
            >
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold tracking-[0.06em] uppercase text-[#166534] dark:text-[#86EFAC]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#15803D] dark:bg-[#4ADE80]" />
                Issue #{activeEdition.issueNumber} Topics
              </span>
              {topicsOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#526058] dark:text-[#86EFAC]/70" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#526058] dark:text-[#86EFAC]/70" />
              )}
            </button>

            {topicsOpen && (
              <div className="space-y-0.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => handleCategoryJump('unread')}
                  className={`w-full flex items-center justify-between gap-2 rounded-sm px-2 py-1 text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                    activeView === 'newsletter' && activeNewsletterFilter === 'unread'
                      ? 'bg-white dark:bg-[#1E2822] text-[#18181B] dark:text-[#F4F4F5] font-semibold border-[#BED1C2] dark:border-[#344A3B]'
                      : 'text-[#3F4A42] dark:text-[#D4DDD6] border-transparent hover:bg-[#E4ECE6] dark:hover:bg-[#1B241E]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {activeUnreadCount === 0 ? (
                      <CheckCircle2 className="h-3 w-3 text-[#16A34A] dark:text-[#4ADE80] shrink-0" />
                    ) : (
                      <Circle className="h-3 w-3 text-[#EA580C] dark:text-[#FB923C] shrink-0" />
                    )}
                    <span>Unread queue</span>
                  </span>
                  <span
                    className={`font-mono text-[10.5px] tabular-nums ${
                      activeUnreadCount === 0
                        ? 'text-[#15803D] dark:text-[#4ADE80]'
                        : 'text-[#C2410C] dark:text-[#FB923C]'
                    }`}
                  >
                    {activeUnreadCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCategoryJump('saved')}
                  className={`w-full flex items-center justify-between gap-2 rounded-sm px-2 py-1 text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                    activeView === 'newsletter' && activeNewsletterFilter === 'saved'
                      ? 'bg-white dark:bg-[#1E2822] text-[#18181B] dark:text-[#F4F4F5] font-semibold border-[#BED1C2] dark:border-[#344A3B]'
                      : 'text-[#3F4A42] dark:text-[#D4DDD6] border-transparent hover:bg-[#E4ECE6] dark:hover:bg-[#1B241E]'
                  }`}
                >
                  <span>Saved items</span>
                  <span className="font-mono text-[10.5px] tabular-nums text-[#5A675D] dark:text-[#9CA8A0]">
                    {bookmarksCount}
                  </span>
                </button>

                <div className="my-1 border-t border-[#DCE4DD] dark:border-[#232F27]" />

                {categoryCounts.map(({ cat, total, read, unread }) => {
                  const selected = activeView === 'newsletter' && activeNewsletterFilter === cat;
                  const allDone = unread === 0;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryJump(cat)}
                      className={`w-full flex items-center justify-between gap-2 rounded-sm px-2 py-1 text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'bg-white dark:bg-[#1E2822] text-[#18181B] dark:text-[#F4F4F5] font-semibold border-[#BED1C2] dark:border-[#344A3B]'
                          : 'text-[#3F4A42] dark:text-[#D4DDD6] border-transparent hover:bg-[#E4ECE6] dark:hover:bg-[#1B241E]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${TOPIC_DOT_CLASSES[cat]}`}
                        />
                        <span className="truncate">{CATEGORY_LABELS[cat]}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[10.5px] tabular-nums shrink-0 ${
                          allDone
                            ? 'text-[#15803D] dark:text-[#4ADE80]'
                            : 'text-[#C2410C] dark:text-[#FB923C]'
                        }`}
                      >
                        {allDone ? <CheckCircle2 className="h-2.5 w-2.5" /> : null}
                        {read}/{total}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ZONE 4: Past Editions & Yearly/Quarterly Archive (Archival Sepia-Linen Stack) */}
        <section className="rounded-sm border border-[#DDD0B6] dark:border-[#362F22] bg-[#F4EEE1] dark:bg-[#1B1812] p-1.5 space-y-1">
          <button
            type="button"
            onClick={() => setPastOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-2 pt-1 pb-0.5 text-left cursor-pointer"
            aria-expanded={pastOpen}
          >
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold tracking-[0.06em] uppercase text-[#7C5A26] dark:text-[#E5C185]">
              <History className="h-3 w-3" />
              Past Editions ({totalStoredCount}/{activeWindowLimit})
            </span>
            {pastOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-[#7C5A26]/70 dark:text-[#E5C185]/70" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-[#7C5A26]/70 dark:text-[#E5C185]/70" />
            )}
          </button>

          {pastOpen && (
            <div className="space-y-1 pt-0.5">
              {/* Archive & Round-Ups link sits right at the top of the sepia archive zone */}
              <button
                type="button"
                onClick={() => handleNav('archive')}
                className={`w-full flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] font-medium border transition-colors cursor-pointer ${
                  activeView === 'archive'
                    ? 'bg-[#7C5A26] text-white border-[#7C5A26] dark:bg-[#D4A75E] dark:text-[#18140F] dark:border-[#D4A75E]'
                    : 'bg-[#ECE3CF] text-[#5C4118] border-[#D7C7A5] hover:bg-[#E5DAC2] dark:bg-[#241F16] dark:text-[#EED3A1] dark:border-[#3D3424] dark:hover:bg-[#2D271C]'
                }`}
              >
                <span className="truncate">Archive &amp; Round-Ups</span>
                <span className="font-mono text-[10px] tabular-nums shrink-0 opacity-90">
                  2022+ →
                </span>
              </button>

              {/* Stepped visual stack of the last 12 weekly editions */}
              {editions.length > 0 && (
                <div className="space-y-1 pt-0.5">
                  {editions.map((ed, idx) => {
                    const edRead = ed.items.filter((i) => readSet.has(i.id)).length;
                    const edTotal = ed.items.length;
                    const allDone = edTotal > 0 && edRead === edTotal;
                    const selected = activeEdition?.id === ed.id && activeView === 'newsletter';
                    const isLatest = idx === 0;

                    return (
                      <button
                        key={ed.id}
                        type="button"
                        onClick={() => handleIssueJump(ed.id)}
                        className={`w-full flex items-center justify-between gap-2 rounded-sm border px-2 py-1.5 text-left text-[11.5px] transition-colors cursor-pointer ${getPastEditionShade(
                          idx,
                          selected
                        )}`}
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-mono text-[10.5px] font-semibold tabular-nums">
                            <span>#{ed.issueNumber}</span>
                            {isLatest && (
                              <span
                                className={`text-[9.5px] uppercase tracking-[0.04em] ${
                                  selected
                                    ? 'text-[#FCA5A5] dark:text-[#991B1B]'
                                    : 'text-[#B91C1C] dark:text-[#F87171]'
                                }`}
                              >
                                Latest
                              </span>
                            )}
                          </span>
                          <span
                            className={`block truncate text-[10.5px] font-mono tabular-nums ${
                              selected
                                ? 'text-[#E5DEC9] dark:text-[#3F3626]'
                                : 'text-[#6B6150] dark:text-[#A89D8A]'
                            }`}
                          >
                            {ed.dateRange}
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-1 shrink-0 font-mono text-[10.5px] tabular-nums">
                          {allDone ? (
                            <CheckCircle2
                              className={`h-3.5 w-3.5 ${
                                selected
                                  ? 'text-[#4ADE80] dark:text-[#15803D]'
                                  : 'text-[#16A34A] dark:text-[#4ADE80]'
                              }`}
                            />
                          ) : (
                            <span
                              className={
                                selected
                                  ? 'text-[#FDBA74] dark:text-[#9A3412]'
                                  : 'text-[#C2410C] dark:text-[#FB923C]'
                              }
                            >
                              {edRead}/{edTotal}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {nextReleaseLabel && (
                <p className="px-2 pt-1 font-mono text-[10px] text-[#7C5A26] dark:text-[#C8AF82]">
                  Next Monday edition: {nextReleaseLabel}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Reading Progress & Theme Switch */}
      <div className="border-t border-[#DEDAD0] dark:border-[#262932] bg-[#FAF9F6] dark:bg-[#14161B] px-3.5 py-3 space-y-2.5 shrink-0">
        {activeEdition && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="text-[#52525B] dark:text-[#A1A1AA]">
                Issue #{activeEdition.issueNumber} progress
              </span>
              <span
                className={
                  activeTotal > 0 && activeReadCount === activeTotal
                    ? 'font-semibold text-[#15803D] dark:text-[#4ADE80]'
                    : 'font-semibold text-[#C2410C] dark:text-[#FB923C]'
                }
              >
                {activeReadCount}/{activeTotal} ({editionPct}%)
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E5E0D5] dark:bg-[#232630] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  activeTotal > 0 && activeReadCount === activeTotal
                    ? 'bg-[#16A34A] dark:bg-[#4ADE80]'
                    : 'bg-[#B91C1C] dark:bg-[#F87171]'
                }`}
                style={{ width: `${editionPct}%` }}
              />
            </div>
            {lastSyncedAt && (
              <p className="font-mono text-[10px] text-[#71717A] dark:text-[#A1A1AA] truncate">
                DuckDB synced {formatRelativeDate(lastSyncedAt)}
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light reading mode' : 'Switch to dark reading mode'}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:border-[#B91C1C] dark:hover:border-[#F87171] transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          {isDark ? 'Light paper' : 'Dark study'}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Section navigation"
        className="hidden lg:block w-[264px] shrink-0 border-r border-[#D8D3C7] dark:border-[#262932] sticky top-14 h-[calc(100vh-3.5rem)]"
      >
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/40 cursor-pointer"
          />
          <aside className="relative z-10 w-[284px] max-w-[85vw] h-full border-r border-[#D8D3C7] dark:border-[#262932]">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
