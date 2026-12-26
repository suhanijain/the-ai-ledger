import { WATCHED_PYTHON_REPOS } from '../shared/sourcesCatalog';
import type {
  DispatchItem,
  Edition,
  InnovationPaperItem,
  LivePaperItem,
  PerspectiveItem,
  PythonRepoStatus,
} from '../shared/types';

const ALLOWLISTED_HOSTS = new Set([
  'export.arxiv.org',
  'huggingface.co',
  'api.github.com',
  'simonwillison.net',
]);

async function safeFetch(urlString: string, headers: Record<string, string> = {}): Promise<Response> {
  const parsed = new URL(urlString);
  if (parsed.protocol !== 'https:' || !ALLOWLISTED_HOSTS.has(parsed.hostname)) {
    throw new Error(`Host not allowed: ${parsed.hostname}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    return await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'WhatIsUpAgenticAI/1.0',
        ...headers,
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeExternalUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return 'https://arxiv.org/list/cs.MA/recent';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return 'https://arxiv.org/list/cs.MA/recent';
}

export async function fetchArxivPapers(): Promise<LivePaperItem[]> {
  const query =
    'https://export.arxiv.org/api/query?search_query=(cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.MA)+AND+(all:agent+OR+all:agentic)&sortBy=submittedDate&sortOrder=descending&max_results=8';
  const res = await safeFetch(query);
  if (!res.ok) {
    throw new Error(`arXiv returned status ${res.status}`);
  }
  const xml = await res.text();
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  const papers: LivePaperItem[] = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/);
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
    const publishedMatch = entry.match(/<published>([\s\S]*?)<\/published>/);
    const catMatch = entry.match(/<category[^>]*term="([^"]+)"/);
    const authorMatches = Array.from(entry.matchAll(/<name>([\s\S]*?)<\/name>/g)).map((m) =>
      decodeXmlEntities(m[1])
    );

    const rawId = idMatch ? idMatch[1].trim() : '';
    const arxivId = rawId.split('/abs/').pop()?.replace(/v\d+$/, '') ?? '';
    const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : 'Untitled paper';
    const summary = summaryMatch ? decodeXmlEntities(summaryMatch[1]).slice(0, 420) : '';
    const published = publishedMatch ? publishedMatch[1].slice(0, 10) : '';

    papers.push({
      id: `arxiv-${arxivId || papers.length}`,
      title,
      summary,
      authors: authorMatches.slice(0, 3).join(', ') + (authorMatches.length > 3 ? ' et al.' : ''),
      published,
      url: sanitizeExternalUrl(rawId || `https://arxiv.org/abs/${arxivId}`),
      source: 'arXiv',
      category: catMatch ? catMatch[1] : 'cs.AI',
      arxivId: arxivId ? `arXiv:${arxivId}` : undefined,
    });
  }

  return papers;
}

export async function fetchHfDailyPapers(): Promise<LivePaperItem[]> {
  const res = await safeFetch('https://huggingface.co/api/daily_papers?limit=12');
  if (!res.ok) {
    throw new Error(`Hugging Face returned status ${res.status}`);
  }
  const data = (await res.json()) as Array<{
    paper?: {
      id?: string;
      title?: string;
      summary?: string;
      publishedAt?: string;
      upvotes?: number;
      authors?: Array<{ name?: string }>;
    };
    title?: string;
    summary?: string;
  }>;

  const filtered = data
    .filter((item) => {
      const hay = `${item.paper?.title ?? item.title ?? ''} ${item.paper?.summary ?? item.summary ?? ''}`.toLowerCase();
      return /agent|tool|mcp|browser|swe|benchmark|reason|workflow/.test(hay);
    })
    .slice(0, 6);

  const chosen = filtered.length > 0 ? filtered : data.slice(0, 4);

  return chosen.map((item, idx) => {
    const pid = item.paper?.id ?? `hf-${idx}`;
    const authorsList = (item.paper?.authors ?? [])
      .map((a) => a.name)
      .filter((n): n is string => Boolean(n));
    return {
      id: `hf-${pid}`,
      title: decodeXmlEntities(item.paper?.title ?? item.title ?? 'HF Daily Paper'),
      summary: decodeXmlEntities(item.paper?.summary ?? item.summary ?? '').slice(0, 420),
      authors:
        authorsList.slice(0, 3).join(', ') + (authorsList.length > 3 ? ' et al.' : ''),
      published: (item.paper?.publishedAt ?? '').slice(0, 10),
      url: sanitizeExternalUrl(`https://huggingface.co/papers/${encodeURIComponent(pid)}`),
      source: 'HF Daily Papers',
      category: 'Community-voted',
      upvotes: item.paper?.upvotes ?? 0,
      arxivId: /^\d{4}\.\d+/.test(pid) ? `arXiv:${pid}` : undefined,
    };
  });
}

export async function fetchSimonWillisonPosts(): Promise<Array<{ title: string; url: string; summary: string; published: string }>> {
  try {
    const res = await safeFetch('https://simonwillison.net/atom/everything/');
    if (!res.ok) return [];
    const xml = await res.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
    const posts: Array<{ title: string; url: string; summary: string; published: string }> = [];
    for (const entry of entries) {
      const title = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '';
      const link = entry.match(/<link[^>]*href="([^"]+)"/)?.[1] ?? '';
      const summary = entry.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1] ?? '';
      const updated = entry.match(/<updated>([\s\S]*?)<\/updated>/)?.[1] ?? '';
      const cleanTitle = decodeXmlEntities(title);
      const cleanSummary = decodeXmlEntities(summary).slice(0, 300);
      if (/agent|mcp|llm|claude|gemini|openai|python|eval|prompt|tool/i.test(`${cleanTitle} ${cleanSummary}`)) {
        posts.push({
          title: cleanTitle,
          url: sanitizeExternalUrl(link),
          summary: cleanSummary,
          published: updated.slice(0, 10),
        });
      }
      if (posts.length >= 3) break;
    }
    return posts;
  } catch {
    return [];
  }
}

interface GitHubRepoApi {
  full_name: string;
  name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  language: string | null;
  pushed_at: string;
  archived: boolean;
  topics?: string[];
  license?: { spdx_id?: string | null } | null;
}

export async function fetchPythonReposLive(): Promise<PythonRepoStatus[]> {
  const ghHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (process.env.GITHUB_TOKEN) {
    ghHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const results: PythonRepoStatus[] = [];

  // Fetch core watched Python repositories in parallel (strictly Python only)
  const watchedPromises = WATCHED_PYTHON_REPOS.map(async (entry) => {
    const res = await safeFetch(
      `https://api.github.com/repos/${entry.fullName}`,
      ghHeaders
    );
    if (!res.ok) {
      throw new Error(`GitHub ${entry.fullName} returned ${res.status}`);
    }
    const repo = (await res.json()) as GitHubRepoApi;
    if (repo.language && repo.language.toLowerCase() !== 'python') {
      return null;
    }

    let latestRelease: string | undefined;
    try {
      const relRes = await safeFetch(
        `https://api.github.com/repos/${entry.fullName}/releases/latest`,
        ghHeaders
      );
      if (relRes.ok) {
        const rel = (await relRes.json()) as { tag_name?: string };
        latestRelease = rel.tag_name;
      }
    } catch {
      // Optional release tag
    }

    return {
      fullName: repo.full_name,
      name: repo.name,
      description: repo.description ?? entry.notes,
      url: sanitizeExternalUrl(repo.html_url),
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      openIssues: repo.open_issues_count,
      language: 'Python' as const,
      pushedAt: repo.pushed_at,
      archived: Boolean(repo.archived),
      topics: (repo.topics ?? []).slice(0, 5),
      license: repo.license?.spdx_id ?? 'See repo',
      latestRelease,
      watched: true,
      category: entry.category,
      notes: entry.notes,
    };
  });

  const watchedSettled = await Promise.allSettled(watchedPromises);
  for (const item of watchedSettled) {
    if (item.status === 'fulfilled' && item.value) {
      results.push(item.value);
    }
  }

  // Also fetch trending Python agentic repos updated in the last 30 days
  try {
    const sinceDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const searchUrl = `https://api.github.com/search/repositories?q=topic:ai-agents+language:python+pushed:>${sinceDate}&sort=stars&order=desc&per_page=8`;
    const searchRes = await safeFetch(searchUrl, ghHeaders);
    if (searchRes.ok) {
      const searchData = (await searchRes.json()) as { items?: GitHubRepoApi[] };
      const existingNames = new Set(results.map((r) => r.fullName.toLowerCase()));
      for (const repo of searchData.items ?? []) {
        if (
          repo.language?.toLowerCase() === 'python' &&
          !existingNames.has(repo.full_name.toLowerCase())
        ) {
          existingNames.add(repo.full_name.toLowerCase());
          results.push({
            fullName: repo.full_name,
            name: repo.name,
            description: repo.description ?? 'Python AI agent repository',
            url: sanitizeExternalUrl(repo.html_url),
            stars: repo.stargazers_count,
            forks: repo.forks_count,
            openIssues: repo.open_issues_count,
            language: 'Python',
            pushedAt: repo.pushed_at,
            archived: Boolean(repo.archived),
            topics: (repo.topics ?? []).slice(0, 5),
            license: repo.license?.spdx_id ?? 'See repo',
            watched: false,
            category: 'Weekly Trending',
            notes: 'Surfaced via live GitHub search (language:python, pushed in last 30 days).',
          });
        }
        if (results.filter((r) => !r.watched).length >= 5) break;
      }
    }
  } catch {
    // Non-fatal if search rate-limited
  }

  return results;
}

export interface PreFetchedEditionInputs {
  arxivPapers: LivePaperItem[];
  hfPapers: LivePaperItem[];
  innovationPapers?: InnovationPaperItem[];
  pythonRepos: PythonRepoStatus[];
  simonPosts: Array<{ title: string; url: string; summary: string; published: string }>;
  perspectives?: PerspectiveItem[];
}

/**
 * Deterministically assembles a Weekly Edition directly from original upstream sources.
 * Zero AI rewriting: headlines, authors, and summaries come verbatim from source feeds.
 * Research papers take editorial precedence (lead slot + top items).
 */
export function buildVerbatimEdition(
  nextIssueNumber: number,
  inputs: PreFetchedEditionInputs
): Edition {
  const {
    arxivPapers,
    hfPapers,
    innovationPapers = [],
    pythonRepos,
    simonPosts,
    perspectives = [],
  } = inputs;

  const today = new Date();
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const publishedDate = today.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const editionId = `issue-${String(nextIssueNumber).padStart(3, '0')}`;
  const items: DispatchItem[] = [];
  const seenUrls = new Set<string>();

  const pushUnique = (item: DispatchItem) => {
    const key = item.sourceUrl.trim().toLowerCase();
    if (!key || seenUrls.has(key)) return;
    seenUrls.add(key);
    items.push(item);
  };

  // 1. RESEARCH PRECEDENCE — Original arXiv preprints (cs.AI / cs.CL / cs.MA)
  for (const p of arxivPapers.slice(0, 3)) {
    pushUnique({
      id: `${editionId}-arxiv-${items.length + 1}`,
      title: p.title,
      category: 'research',
      sourceName: `arXiv · ${p.category}`,
      sourceUrl: sanitizeExternalUrl(p.url),
      publishedDate: p.published || publishedDate,
      readTime: '4 min abstract',
      summary: p.summary,
      whyItMatters: `Verbatim preprint abstract retrieved from arXiv (${p.category}). Verify split, traces, and compute cost in the full paper.`,
      arxivId: p.arxivId,
      authors: p.authors,
      heuristic: {
        verifiedSplit: 'na',
        releasedTraces: 'na',
        costPerTask: 'See original paper',
      },
      featured: items.length === 0,
      tags: ['arXiv', p.category],
    });
  }

  // 2. RESEARCH & BENCHMARKS — Hugging Face Daily Papers (community-voted)
  for (const p of hfPapers.slice(0, 2)) {
    pushUnique({
      id: `${editionId}-hf-${items.length + 1}`,
      title: p.title,
      category: 'benchmark',
      sourceName: 'HF Daily Papers',
      sourceUrl: sanitizeExternalUrl(p.url),
      publishedDate: p.published || publishedDate,
      readTime: '3 min abstract',
      summary: p.summary,
      whyItMatters: `Community-voted on Hugging Face Daily Papers (${p.upvotes ?? 0} upvotes). Verbatim abstract from the original paper page.`,
      arxivId: p.arxivId,
      authors: p.authors,
      heuristic: {
        verifiedSplit: 'na',
        releasedTraces: 'na',
        costPerTask: 'See original paper',
      },
      tags: ['HF Daily Papers', p.category],
    });
  }

  // 3. ECO-PRIORITY INNOVATION — Top sustainable / 1-bit / low-cost RL paper
  const topEco = innovationPapers.find((p) => p.ecoPriority) ?? innovationPapers[0];
  if (topEco) {
    pushUnique({
      id: `${editionId}-innov-${items.length + 1}`,
      title: topEco.title,
      category: 'research',
      sourceName: topEco.ecoPriority ? 'arXiv · Eco-Priority' : 'arXiv · Innovation',
      sourceUrl: sanitizeExternalUrl(topEco.url),
      publishedDate: topEco.published || publishedDate,
      readTime: '4 min abstract',
      summary: topEco.summary,
      whyItMatters: topEco.rationale,
      arxivId: topEco.arxivId,
      authors: topEco.authors,
      tags: topEco.matchedSignals.slice(0, 3),
    });
  }

  // 4. PYTHON-ONLY CODE — Verified GitHub repositories
  for (const r of pythonRepos.slice(0, 2)) {
    pushUnique({
      id: `${editionId}-repo-${items.length + 1}`,
      title: `${r.fullName}: ${r.description}`,
      category: 'python-repo',
      sourceName: `GitHub · ${r.category}`,
      sourceUrl: sanitizeExternalUrl(r.url),
      publishedDate: r.pushedAt.slice(0, 10),
      readTime: '2 min release',
      summary: `${r.description} (${r.stars.toLocaleString()} stars, ${r.forks.toLocaleString()} forks, license: ${r.license}${r.archived ? ', archived' : ''}).`,
      whyItMatters: r.notes,
      pythonRepo: {
        fullName: r.fullName,
        stars: r.stars,
        language: 'Python',
        releaseTag: r.latestRelease,
        archived: r.archived,
      },
      tags: ['Python', r.category],
    });
  }

  // 5. ACADEMIC PERSPECTIVE — Top Harvard / Wharton / MIT / Berkeley dispatch
  const topPersp = perspectives[0];
  if (topPersp) {
    pushUnique({
      id: `${editionId}-persp-${items.length + 1}`,
      title: topPersp.title,
      category: 'blog',
      sourceName: topPersp.sourceLabel,
      sourceUrl: sanitizeExternalUrl(topPersp.url),
      publishedDate: topPersp.published || publishedDate,
      readTime: '3 min excerpt',
      summary: topPersp.summary,
      whyItMatters: `Academic dispatch directly from ${topPersp.institution} (${topPersp.sourceLabel}).`,
      authors: topPersp.authors,
      tags: [topPersp.institution, 'Perspective'],
    });
  }

  // 6. BUILDER BLOG — Verbatim Simon Willison Atom feed entry
  for (const s of simonPosts.slice(0, 2)) {
    pushUnique({
      id: `${editionId}-blog-${items.length + 1}`,
      title: s.title,
      category: 'blog',
      sourceName: "Simon Willison's blog",
      sourceUrl: sanitizeExternalUrl(s.url),
      publishedDate: s.published || publishedDate,
      readTime: '3 min excerpt',
      summary: s.summary || 'Direct dispatch from simonwillison.net Atom feed.',
      whyItMatters: 'Verbatim entry pulled directly from simonwillison.net.',
      tags: ['Engineering Blog'],
    });
  }

  if (items.length === 0) {
    throw new Error(
      'All live upstream feeds are currently unreachable. Please try syncing again shortly.'
    );
  }

  const lead = items[0];
  const countByCat = (cat: DispatchItem['category']) =>
    items.filter((i) => i.category === cat).length;
  const researchCount = countByCat('research');
  const benchmarkCount = countByCat('benchmark');
  const repoCount = countByCat('python-repo');
  const commentaryCount = countByCat('blog') + countByCat('newsletter');
  const parts: string[] = [];
  if (researchCount > 0) {
    parts.push(`${researchCount} research ${researchCount === 1 ? 'paper' : 'papers'}`);
  }
  if (benchmarkCount > 0) {
    parts.push(`${benchmarkCount} ${benchmarkCount === 1 ? 'benchmark' : 'benchmarks'}`);
  }
  if (repoCount > 0) {
    parts.push(`${repoCount} Python ${repoCount === 1 ? 'repo' : 'repos'}`);
  }
  if (commentaryCount > 0) {
    parts.push(`${commentaryCount} commentary ${commentaryCount === 1 ? 'note' : 'notes'}`);
  }
  const deckSummary =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`
      : parts[0] ?? `${items.length} entries`;

  return {
    id: editionId,
    issueNumber: nextIssueNumber,
    title: lead.title,
    subtitle: `${deckSummary} — original headlines and abstracts from primary sources.`,
    publishedDate,
    dateRange: `${fmt(weekAgo)} – ${fmt(today)}`,
    editorNote:
      'Every headline, author line, and abstract in this issue comes verbatim from its original source. Research papers lead each Monday edition; Daily News sits separately on its own page.',
    readTimeTotal: `${Math.max(6, items.length * 3)} min read`,
    isLiveGenerated: true,
    updatedAt: today.toISOString(),
    leadItemId: lead.id,
    items,
    sourceCoverageCount:
      arxivPapers.length +
      hfPapers.length +
      innovationPapers.length +
      pythonRepos.length +
      simonPosts.length +
      perspectives.length,
  };
}

export async function generateLiveEdition(nextIssueNumber: number): Promise<Edition> {
  const [papersRes, hfRes, reposRes, simonRes] = await Promise.allSettled([
    fetchArxivPapers(),
    fetchHfDailyPapers(),
    fetchPythonReposLive(),
    fetchSimonWillisonPosts(),
  ]);

  return buildVerbatimEdition(nextIssueNumber, {
    arxivPapers: papersRes.status === 'fulfilled' ? papersRes.value : [],
    hfPapers: hfRes.status === 'fulfilled' ? hfRes.value : [],
    pythonRepos: reposRes.status === 'fulfilled' ? reposRes.value : [],
    simonPosts: simonRes.status === 'fulfilled' ? simonRes.value : [],
  });
}

