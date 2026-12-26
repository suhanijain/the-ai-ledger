import type { ImageKey, ItemCategory } from '../../shared/types';

export const GENERATED_IMAGES: Record<ImageKey, { src: string; alt: string; caption: string }> = {
  hero: {
    src: '/src/assets/images/hero_agentic_journal_1798030823243.jpg',
    alt: 'Minimalist architectural ink diagram of interconnected agent nodes on archival drafting paper with a fountain pen',
    caption: 'Fig. 1 — Agentic workflow topology & verification graph',
  },
  research: {
    src: '/src/assets/images/feature_research_desk_1798030826017.jpg',
    alt: 'Academic researcher desk with printed archival papers, ink diagrams, and reading glasses in morning light',
    caption: 'Fig. 2 — Primary research papers & benchmark verification splits',
  },
  python: {
    src: '/src/assets/images/feature_python_workbench_1798030824087.jpg',
    alt: 'Calm software engineering workbench with dark mechanical keyboard and dot-grid notebook showing state-flow sketches',
    caption: 'Fig. 3 — Explicit Python state-graphs and MCP tool interfaces',
  },
  broadcast: {
    src: '/src/assets/images/feature_broadcast_studio_1798030825959.jpg',
    alt: 'Minimalist studio condenser microphone in a sunlit library room for long-form technical podcasts',
    caption: 'Fig. 4 — Long-form builder interviews & researcher conversations',
  },
};

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  research: 'Research Paper',
  'python-repo': 'Python Repo',
  video: 'Video & Podcast',
  blog: 'Engineering Blog',
  newsletter: 'Newsletter Digest',
  benchmark: 'Benchmark',
  event: 'Conference & Event',
};

export function safeHref(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '#';
  const trimmed = raw.trim();
  if (trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}

export function formatCompactNumber(num: number): string {
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(num);
}

export function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return '1d ago';
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
