interface BrandMarkProps {
  compact?: boolean;
}

/**
 * Iconic rectangular press emblem for "The Agentic Ledger"
 * Inspired by classic weekly broadsheets: sharp vermilion stamp with a clean
 * geometric monogram formed by a folded dispatch nib and ledger rule.
 */
export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        aria-hidden="true"
        viewBox="0 0 28 28"
        className={compact ? 'h-6 w-6 shrink-0' : 'h-7 w-7 shrink-0'}
        fill="none"
      >
        <rect width="28" height="28" fill="#B91C1C" />
        {/* Stylized 'A' apex + horizontal ledger rule evoking a newsroom nib */}
        <path
          d="M14 5.5L6.5 21.5H9.6L11.2 17.8H16.8L18.4 21.5H21.5L14 5.5ZM12.3 15.2L14 10.9L15.7 15.2H12.3Z"
          fill="#FAF9F6"
        />
        <rect x="6.5" y="23.2" width="15" height="1.4" fill="#FAF9F6" opacity="0.9" />
      </svg>
      <span
        className={`font-display font-bold tracking-[-0.025em] text-[#141413] dark:text-[#F0EEE9] ${
          compact ? 'text-[1.05rem] sm:text-[1.15rem]' : 'text-[1.35rem]'
        }`}
      >
        The Agentic <span className="italic font-semibold text-[#B91C1C] dark:text-[#F87171]">Ledger</span>
      </span>
    </span>
  );
}
