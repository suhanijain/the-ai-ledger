import { HelpCircle, Menu, RefreshCw, Search, X } from 'lucide-react';
import { type RefObject, useState } from 'react';
import { BrandMark } from './BrandMark';
import type { AppView } from './Sidebar';

export type { AppView };

interface HeaderProps {
  activeView: AppView;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  onOpenHelp: () => void;
  onOpenMobileMenu: () => void;
  onGoHome: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

const VIEW_LABELS: Record<AppView, string> = {
  overview: 'Front Page',
  research: 'Research',
  newsletter: 'Weekly Edition',
  innovation: 'Innovation',
  perspectives: 'Perspectives',
  applications: 'Applications',
  news: 'Daily News',
  radar: 'Python Code',
  lab: 'Mini-Lab',
  archive: 'Archive',
  sources: 'Sources',
  analytics: 'Usage & Funnel',
};

export function Header({
  activeView,
  searchQuery,
  onSearchChange,
  searchInputRef,
  onOpenHelp,
  onOpenMobileMenu,
  onGoHome,
  onRefresh,
  isRefreshing,
}: HeaderProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6]/95 dark:bg-[#111216]/95 backdrop-blur-sm">
      <div className="flex h-14 items-center justify-between gap-3 sm:gap-4 px-3 sm:px-6">
        {/* Zone 1: Brand mark + mobile drawer trigger */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <button
            type="button"
            aria-label="Open browsing sidebar"
            onClick={onOpenMobileMenu}
            className="inline-flex lg:hidden items-center justify-center rounded-sm p-2 text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028] transition-colors cursor-pointer min-h-[40px] min-w-[40px]"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandMark compact />
          </button>

          <span className="hidden xl:inline text-xs text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap">
            <span aria-hidden="true" className="mr-2 opacity-50">/</span>
            {VIEW_LABELS[activeView]}
          </span>
        </div>

        {/* Zone 2: Inline search + Help trigger */}
        <div className="hidden md:flex flex-1 max-w-lg items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#71717A]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={`Search ${VIEW_LABELS[activeView].toLowerCase()}... (press /)`}
              aria-label="Filter items across the current section"
              className="w-full rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] pl-8 pr-8 py-1.5 text-xs text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Open Help and FAQ guide"
            title="Help & FAQ (?)"
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] px-2.5 py-1.5 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#B91C1C] dark:hover:border-[#F87171] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Help &amp; FAQ</span>
          </button>
        </div>

        {/* Zone 3: Mobile utility icons + single primary action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            aria-label={mobileSearchOpen ? 'Hide search' : 'Search current section'}
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            className="inline-flex md:hidden items-center justify-center rounded-sm p-2 text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028] min-h-[40px] min-w-[40px] cursor-pointer"
          >
            {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </button>

          <button
            type="button"
            aria-label="Open quick read help guide"
            onClick={onOpenHelp}
            className="inline-flex md:hidden items-center justify-center rounded-sm p-2 text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2028] min-h-[40px] min-w-[40px] cursor-pointer"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh live upstream feeds without archiving an on-demand edition"
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#B91C1C] dark:bg-[#B91C1C] px-3 sm:px-4 py-2 text-xs font-medium text-white hover:bg-[#991B1B] dark:hover:bg-[#991B1B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRefreshing ? 'Refreshing...' : 'Refresh Feeds'}</span>
            <span className="sm:hidden">{isRefreshing ? '...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Expandable mobile search bar (collapsed by default so sticky height stays <= 56px) */}
      {mobileSearchOpen && (
        <div className="md:hidden px-3 pb-3 pt-1 border-t border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#111216]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#71717A]" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={`Search ${VIEW_LABELS[activeView].toLowerCase()}...`}
              aria-label="Filter items across the current section"
              className="w-full rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] pl-8 pr-8 py-2 text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#71717A]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
