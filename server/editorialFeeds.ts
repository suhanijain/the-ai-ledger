import crypto from 'crypto';
import type {
  ApplicationItem,
  ApplicationLens,
  InnovationPaperItem,
  InnovationTrack,
  NewspaperItem,
  PerspectiveItem,
} from '../shared/types';
import { sanitizeExternalUrl } from './liveSources';

const FEED_ALLOWLIST = new Set([
  'www.ft.com',
  'feeds.a.dj.com',
  'www.economist.com',
  'rss.nytimes.com',
  'www.theguardian.com',
  'feeds.bbci.co.uk',
  'news.harvard.edu',
  'knowledge.wharton.upenn.edu',
  'news.mit.edu',
  'bair.berkeley.edu',
  'export.arxiv.org',
  'www.mckinsey.com',
  'sloanreview.mit.edu',
  'www.cfodive.com',
  'www.hrdive.com',
  'www.ciodive.com',
  'techcrunch.com',
]);

async function safeFeedFetch(urlString: string): Promise<string> {
  const parsed = new URL(urlString);
  if (parsed.protocol !== 'https:' || !FEED_ALLOWLIST.has(parsed.hostname)) {
    throw new Error(`Feed host not allowed: ${parsed.hostname}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'TheAgenticLedger/1.0 (Academic & Technical Reader)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Feed ${parsed.hostname} returned ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function decodeText(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<figure[\s\S]*?<\/figure>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashId(prefix: string, input: string): string {
  const h = crypto.createHash('sha1').update(input).digest('hex').slice(0, 12);
  return `${prefix}-${h}`;
}

function normalizeDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return new Date().toISOString().slice(0, 10);
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return trimmed.slice(0, 10);
}

interface ParsedFeedEntry {
  title: string;
  link: string;
  summary: string;
  published: string;
  authors?: string;
}

function parseRssOrAtom(xml: string): ParsedFeedEntry[] {
  const itemBlocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  const results: ParsedFeedEntry[] = [];

  for (const block of itemBlocks) {
    const titleRaw = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    const title = decodeText(titleRaw);
    if (!title) continue;

    // Extract link (RSS <link>text</link> or Atom <link href="..."/>)
    let link = '';
    const atomLinkMatch =
      block.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i) ??
      block.match(/<link[^>]+href=["']([^"']+)["']/i);
    if (atomLinkMatch?.[1]) {
      link = atomLinkMatch[1];
    } else {
      const rssLinkMatch = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
      if (rssLinkMatch?.[1]) {
        link = decodeText(rssLinkMatch[1]);
      }
    }
    if (!link) continue;

    const descRaw =
      block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ??
      block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ??
      block.match(/<content[^>]*>([\s\S]*?)<\/content>/i)?.[1] ??
      '';
    const summary = decodeText(descRaw).slice(0, 340);

    const dateRaw =
      block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ??
      block.match(/<published[^>]*>([\s\S]*?)<\/published>/i)?.[1] ??
      block.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ??
      block.match(/<dc:date[^>]*>([\s\S]*?)<\/dc:date>/i)?.[1] ??
      '';

    const creatorRaw =
      block.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i)?.[1] ??
      block.match(/<author>[\s\S]*?<name[^>]*>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i)?.[1] ??
      block.match(/<author[^>]*>([^<]+)<\/author>/i)?.[1] ??
      '';
    const authors = creatorRaw ? decodeText(creatorRaw).slice(0, 120) : undefined;

    results.push({
      title,
      link: sanitizeExternalUrl(link.trim()),
      summary,
      published: normalizeDate(decodeText(dateRaw)),
      authors: authors || undefined,
    });
  }

  return results;
}

const AI_TECH_REGEX =
  /\b(ai|artificial intelligence|agent|agentic|llm|model|openai|anthropic|google|deepmind|gemini|claude|meta|microsoft|nvidia|chip|gpu|compute|data cent(?:er|re)|robot|algorithm|machine learning|neural|software|automation|reasoning|energy|power|benchmark|open[- ]source)\b/gi;

function scoreAiRelevance(title: string, summary: string): number {
  const titleMatches = (title.match(AI_TECH_REGEX) ?? []).length;
  const summaryMatches = (summary.match(AI_TECH_REGEX) ?? []).length;
  return titleMatches * 3 + Math.min(summaryMatches, 5);
}

const NEWSPAPER_FEEDS: Array<{
  outlet: NewspaperItem['outlet'];
  url: string;
  limit: number;
}> = [
  { outlet: 'Financial Times', url: 'https://www.ft.com/technology?format=rss', limit: 4 },
  { outlet: 'Wall Street Journal', url: 'https://feeds.a.dj.com/rss/RSSWSJD.xml', limit: 4 },
  {
    outlet: 'The Economist',
    url: 'https://www.economist.com/science-and-technology/rss.xml',
    limit: 4,
  },
  {
    outlet: 'New York Times',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml',
    limit: 4,
  },
  {
    outlet: 'The Guardian',
    url: 'https://www.theguardian.com/technology/artificialintelligenceai/rss',
    limit: 4,
  },
  { outlet: 'BBC News', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', limit: 4 },
];

export async function fetchDailyNewspapersLive(): Promise<NewspaperItem[]> {
  const settled = await Promise.allSettled(
    NEWSPAPER_FEEDS.map(async (feed) => {
      const xml = await safeFeedFetch(feed.url);
      const entries = parseRssOrAtom(xml).map((e) => ({
        ...e,
        aiScore: scoreAiRelevance(e.title, e.summary),
      }));
      // Prioritize AI & compute stories while still keeping recent top-tech headlines
      entries.sort((a, b) => b.aiScore - a.aiScore || b.published.localeCompare(a.published));
      return entries.slice(0, feed.limit).map((e) => ({
        id: hashId('news', `${feed.outlet}:${e.link}`),
        outlet: feed.outlet,
        title: e.title,
        summary: e.summary || `Reported by ${feed.outlet}. Open the article to read the full briefing.`,
        url: e.link,
        published: e.published,
        aiScore: e.aiScore,
      }));
    })
  );

  const items: NewspaperItem[] = [];
  const seen = new Set<string>();
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      for (const item of res.value) {
        if (!seen.has(item.url)) {
          seen.add(item.url);
          items.push(item);
        }
      }
    }
  }
  items.sort((a, b) => b.aiScore - a.aiScore || b.published.localeCompare(a.published));
  return items;
}

const PERSPECTIVE_FEEDS: Array<{
  institution: PerspectiveItem['institution'];
  sourceLabel: string;
  url: string;
  limit: number;
  strictAi?: boolean;
}> = [
  {
    institution: 'Harvard',
    sourceLabel: 'Harvard Gazette',
    url: 'https://news.harvard.edu/gazette/feed/',
    limit: 5,
    strictAi: true,
  },
  {
    institution: 'Wharton',
    sourceLabel: 'Knowledge at Wharton',
    url: 'https://knowledge.wharton.upenn.edu/feed/',
    limit: 5,
  },
  {
    institution: 'MIT',
    sourceLabel: 'MIT News · AI',
    url: 'https://news.mit.edu/rss/topic/artificial-intelligence2',
    limit: 6,
  },
  {
    institution: 'Berkeley',
    sourceLabel: 'Berkeley AI Research',
    url: 'https://bair.berkeley.edu/blog/feed.xml',
    limit: 5,
  },
];

export async function fetchPerspectivesLive(): Promise<PerspectiveItem[]> {
  const settled = await Promise.allSettled(
    PERSPECTIVE_FEEDS.map(async (feed) => {
      const xml = await safeFeedFetch(feed.url);
      const scored = parseRssOrAtom(xml).map((e) => ({
        ...e,
        aiScore: scoreAiRelevance(e.title, e.summary),
      }));
      scored.sort((a, b) => b.aiScore - a.aiScore || b.published.localeCompare(a.published));
      const pool = feed.strictAi
        ? scored.filter((e) => e.aiScore >= 1).length >= 2
          ? scored.filter((e) => e.aiScore >= 1)
          : scored
        : scored;
      return pool.slice(0, feed.limit).map((e) => ({
        id: hashId('persp', `${feed.institution}:${e.link}`),
        institution: feed.institution,
        sourceLabel: feed.sourceLabel,
        title: e.title,
        summary: e.summary || `Published by ${feed.sourceLabel}.`,
        authors: e.authors,
        url: e.link,
        published: e.published,
        aiScore: e.aiScore,
      }));
    })
  );

  const items: PerspectiveItem[] = [];
  const seen = new Set<string>();
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      for (const item of res.value) {
        if (!seen.has(item.url)) {
          seen.add(item.url);
          items.push(item);
        }
      }
    }
  }
  items.sort((a, b) => b.aiScore - a.aiScore || b.published.localeCompare(a.published));
  return items;
}

const ECO_PATTERNS: Array<[RegExp, string]> = [
  [/\b(energy[- ]efficient|energy consumption|energy saving|joule|watt|power consumption|low[- ]power)\b/i, 'Energy Efficiency'],
  [/\b(carbon|emission|co2|green ai|eco[- ]friendly|sustainable|sustainability|environmental)\b/i, 'Carbon / Green AI'],
  [/\b(on[- ]device|edge device|edge inference|edge llm|mobile|raspberry pi|consumer hardware|laptop)\b/i, 'On-Device / Edge'],
  [/\b(flops|compute[- ]optimal|frugal|resource[- ]constrained|low[- ]memory|memory footprint)\b/i, 'Low Compute'],
];

const BONSAI_PATTERNS: Array<[RegExp, string]> = [
  [/\b(bonsai|1[- ]bit|one[- ]bit|bitnet|b1\.58|1\.58[- ]bit|binary weight)\b/i, '1-Bit / Bonsai'],
  [/\b(ternary|2[- ]bit|sub[- ]byte|extreme quantization|low[- ]bit|ultra[- ]compact)\b/i, 'Ternary / Low-Bit'],
  [/\b(quantiz\w*|prun\w*|compress\w*|distill\w*)\b/i, 'Compression'],
];

const SYSTEM_MODELS_PATTERNS: Array<[RegExp, string]> = [
  [/\b(continual learning|continuous learning|lifelong learning|online learning|test[- ]time training|test[- ]time adaptation|catastrophic forgetting|self[- ]improv\w*)\b/i, 'Continuous Learning'],
  [/\b(long[- ]horizon|multi[- ]step planning|credit assignment|temporal abstraction|hierarchical (?:rl|planning|agent))\b/i, 'Long-Horizon Learning'],
  [/\b(world model|system model|system[- ]?1|system[- ]?2|cognitive architecture|episodic memory|persistent memory|memory[- ]augmented)\b/i, 'System / World Model'],
  [/\b(router|routing|cascade|guardrail|calibrated|decision model|uncertainty)\b/i, 'Routing & Calibration'],
];

const RL_LOWCOST_PATTERNS: Array<[RegExp, string]> = [
  [/\b(grpo|rlvr|low[- ]cost rl|efficient rl|budget[- ]?aware|token[- ]efficient)\b/i, 'Low-Cost RL'],
  [/\b(reinforcement learning|reward model|policy optimization|verifiable reward)\b/i, 'RL Training'],
  [/\b(small reasoning|cost[- ]effective|cost reduction|cheap|lightweight|tiny)\b/i, 'Low-Cost Inference'],
];

function classifyInnovationPaper(title: string, summary: string): {
  track: InnovationTrack;
  ecoPriority: boolean;
  ecoScore: number;
  relevanceScore: number;
  matchedSignals: string[];
  rationale: string;
} {
  const hay = `${title} ${summary}`;
  const titleHay = title;

  const matchedSignals: string[] = [];
  let ecoScore = 0;
  let bonsaiScore = 0;
  let systemScore = 0;
  let rlScore = 0;

  for (const [re, label] of ECO_PATTERNS) {
    if (re.test(hay)) {
      ecoScore += re.test(titleHay) ? 5 : 3;
      matchedSignals.push(label);
    }
  }
  for (const [re, label] of BONSAI_PATTERNS) {
    if (re.test(hay)) {
      bonsaiScore += re.test(titleHay) ? 5 : 3;
      matchedSignals.push(label);
    }
  }
  for (const [re, label] of SYSTEM_MODELS_PATTERNS) {
    if (re.test(hay)) {
      systemScore += re.test(titleHay) ? 5 : 3;
      matchedSignals.push(label);
    }
  }
  for (const [re, label] of RL_LOWCOST_PATTERNS) {
    if (re.test(hay)) {
      rlScore += re.test(titleHay) ? 4 : 2;
      matchedSignals.push(label);
    }
  }

  // Unique signals capped nicely
  const uniqueSignals = Array.from(new Set(matchedSignals)).slice(0, 4);

  // Give eco-friendly, 1-bit/bonsai edge, and low-cost implementations explicit priority
  const ecoPriority = ecoScore >= 3 || bonsaiScore >= 5;

  let track: InnovationTrack = 'rl-lowcost';
  if (ecoScore >= 3 && ecoScore >= bonsaiScore && ecoScore >= systemScore) {
    track = 'eco-friendly';
  } else if (bonsaiScore > 0 && bonsaiScore >= systemScore && bonsaiScore >= rlScore) {
    track = 'bonsai-lowbit';
  } else if (systemScore > 0 && systemScore >= rlScore) {
    track = 'system-models';
  } else if (ecoScore > 0) {
    track = 'eco-friendly';
  }

  const relevanceScore = ecoScore * 2 + bonsaiScore + systemScore + rlScore;

  const rationaleParts: string[] = [];
  if (ecoPriority) rationaleParts.push('Prioritized for energy, carbon, or on-device efficiency');
  if (track === 'bonsai-lowbit') rationaleParts.push('explores 1-bit, ternary, or extreme compression');
  else if (track === 'system-models') rationaleParts.push('advances system/world models, continuous learning, or long-horizon adaptation');
  else if (track === 'rl-lowcost') rationaleParts.push('targets lower-cost RL training or efficient reasoning');
  else rationaleParts.push('advances lower-footprint sustainable AI computation');

  return {
    track,
    ecoPriority,
    ecoScore,
    relevanceScore,
    matchedSignals: uniqueSignals,
    rationale:
      rationaleParts.length > 0
        ? rationaleParts.join('; ').replace(/^./, (c) => c.toUpperCase()) + '.'
        : 'Matched efficiency and system model signals in arXiv abstract.',
  };
}

function parseArxivEntries(xml: string): Array<{
  arxivId: string;
  title: string;
  summary: string;
  authors: string;
  published: string;
  url: string;
  category: string;
}> {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  return entries.map((entry) => {
    const idRaw = entry.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim() ?? '';
    const arxivId = idRaw.split('/abs/').pop()?.replace(/v\d+$/, '') ?? '';
    const title = decodeText(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? 'Untitled');
    const summary = decodeText(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? '').slice(0, 440);
    const published = (entry.match(/<published>([\s\S]*?)<\/published>/)?.[1] ?? '').slice(0, 10);
    const category = entry.match(/<category[^>]*term="([^"]+)"/)?.[1] ?? 'cs.LG';
    const authorNames = Array.from(entry.matchAll(/<name>([\s\S]*?)<\/name>/g)).map((m) =>
      decodeText(m[1])
    );
    return {
      arxivId: arxivId ? `arXiv:${arxivId}` : '',
      title,
      summary,
      authors: authorNames.slice(0, 3).join(', ') + (authorNames.length > 3 ? ' et al.' : ''),
      published,
      url: sanitizeExternalUrl(idRaw || `https://arxiv.org/abs/${arxivId}`),
      category,
    };
  });
}

const INNOVATION_QUERIES = [
  // Eco-friendly, energy & carbon-aware AI
  'https://export.arxiv.org/api/query?search_query=(all:energy-efficient+OR+all:"green+AI"+OR+all:"carbon+footprint"+OR+all:"power+consumption"+OR+all:"inference+energy")+AND+(cat:cs.LG+OR+cat:cs.AI+OR+cat:cs.CL)&sortBy=submittedDate&sortOrder=descending&max_results=10',
  // Bonsai / 1-bit / ternary / extreme quantization
  'https://export.arxiv.org/api/query?search_query=(all:1-bit+OR+all:BitNet+OR+all:ternary+OR+all:bonsai+OR+all:"2-bit"+OR+all:"on-device+LLM")+AND+(cat:cs.LG+OR+cat:cs.CL+OR+cat:cs.AI)&sortBy=submittedDate&sortOrder=descending&max_results=10',
  // RL low-cost / GRPO / RLVR / efficient reasoning
  'https://export.arxiv.org/api/query?search_query=(all:GRPO+OR+all:RLVR+OR+all:"efficient+RL"+OR+all:"low-cost"+OR+all:"LLM+routing")+AND+all:"reinforcement+learning"+AND+(cat:cs.LG+OR+cat:cs.AI+OR+cat:cs.CL)&sortBy=submittedDate&sortOrder=descending&max_results=10',
  // System models: continuous/lifelong learning, long-horizon planning, world models, memory
  'https://export.arxiv.org/api/query?search_query=(all:"continual+learning"+OR+all:"continuous+learning"+OR+all:"lifelong+learning"+OR+all:"long-horizon"+OR+all:"world+model"+OR+all:"test-time+training"+OR+all:"episodic+memory")+AND+(cat:cs.LG+OR+cat:cs.AI+OR+cat:cs.CL)&sortBy=submittedDate&sortOrder=descending&max_results=12',
];

export async function fetchInnovationPapersLive(): Promise<InnovationPaperItem[]> {
  const settled = await Promise.allSettled(INNOVATION_QUERIES.map((q) => safeFeedFetch(q)));
  const seen = new Set<string>();
  const papers: InnovationPaperItem[] = [];

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const raw of parseArxivEntries(res.value)) {
      const dedupeKey = raw.arxivId || raw.url;
      if (!dedupeKey || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const classified = classifyInnovationPaper(raw.title, raw.summary);
      if (classified.relevanceScore <= 0) continue;

      papers.push({
        id: hashId('innov', dedupeKey),
        title: raw.title,
        summary: raw.summary,
        authors: raw.authors,
        published: raw.published,
        url: raw.url,
        arxivId: raw.arxivId || undefined,
        category: raw.category,
        track: classified.track,
        ecoPriority: classified.ecoPriority,
        ecoScore: classified.ecoScore,
        relevanceScore: classified.relevanceScore,
        matchedSignals: classified.matchedSignals,
        rationale: classified.rationale,
      });
    }
  }

  // Sort: eco-friendly implementations first, then relevance score, then recency
  papers.sort(
    (a, b) =>
      Number(b.ecoPriority) - Number(a.ecoPriority) ||
      b.ecoScore - a.ecoScore ||
      b.relevanceScore - a.relevanceScore ||
      b.published.localeCompare(a.published)
  );

  return papers.slice(0, 30);
}

// =========================================================================
// APPLICATIONS — Industry Deployments, P&L Impact & HR / Workforce Signals
// =========================================================================

const APP_DEPLOYMENT_PATTERNS: Array<[RegExp, string]> = [
  [/\b(deploy\w*|rollout|production|workflow|enterprise ai|use case|copilot|agentic|agent|automation|implement\w*)\b/i, 'Enterprise Rollout'],
  [/\b(customer service|support|contact cent\w*|underwriting|fraud|logistics|supply chain|procurement|coding|software engineering)\b/i, 'Operations & Workflow'],
  [/\b(cio|cto|it leader|tech stack|vendor|platform|governance|security|data infrastructure)\b/i, 'IT & Governance'],
];

const APP_PNL_PATTERNS: Array<[RegExp, string]> = [
  [/\b(roi|return on investment|payback|value creation|business case)\b/i, 'ROI & Value'],
  [/\b(margin|profit\w*|ebitda|earnings|revenue|growth|pricing|p&l|bottom line|top line)\b/i, 'Revenue & Margins'],
  [/\b(cost[- ]?cut\w*|cost reduction|cost saving|capex|opex|budget|spend|spending|efficiency|unit economics|productivity)\b/i, 'Cost & Capex/Opex'],
];

const APP_HR_PATTERNS: Array<[RegExp, string]> = [
  [/\b(hiring|recruit\w*|layoff|job cut|headcount|staffing|workforce|jobs?\b|entry[- ]level|roles?)\b/i, 'Hiring & Headcount'],
  [/\b(reskill\w*|upskill\w*|training|talent|skills?|learning|literacy|career)\b/i, 'Reskilling & Talent'],
  [/\b(hr\b|chro|employee|worker|manager|org design|culture|compensation|burnout|remote|hybrid|labor|labour)\b/i, 'Org & Workforce'],
];

const SECTOR_PATTERNS: Array<[RegExp, string]> = [
  [/\b(bank\w*|fintech|insur\w*|wall street|financial|asset management|trading|cfo|payment|underwriting)\b/i, 'Finance & Banking'],
  [/\b(health\w*|hospital|pharma|biotech|clinical|patient|medical|drug)\b/i, 'Healthcare'],
  [/\b(retail|consumer|e-?commerce|store|shopper|brand|marketing|advertising|media)\b/i, 'Retail & Consumer'],
  [/\b(manufactur\w*|factory|industrial|automotive|supply chain|logistics|warehouse|energy|grid|utility)\b/i, 'Industrial & Ops'],
  [/\b(law firm|legal|consult\w*|account\w*|audit|advisory|tax)\b/i, 'Professional Services'],
  [/\b(software|saas|cloud|chip|semiconductor|developer|cyber|data cent(?:er|re)|it\b|cio)\b/i, 'Software & IT'],
];

function detectSector(text: string): string {
  for (const [re, label] of SECTOR_PATTERNS) {
    if (re.test(text)) return label;
  }
  return 'Cross-Industry';
}

function classifyApplication(
  title: string,
  summary: string,
  hintLens: ApplicationLens
): {
  lens: ApplicationLens;
  secondaryLenses: ApplicationLens[];
  sector: string;
  matchedSignals: string[];
  pnlImpact?: string;
  hrImpact?: string;
  relevanceScore: number;
} {
  const hay = `${title} ${summary}`;
  const deploySignals: string[] = [];
  const pnlSignals: string[] = [];
  const hrSignals: string[] = [];

  let deployScore = 0;
  let pnlScore = 0;
  let hrScore = 0;

  for (const [re, label] of APP_DEPLOYMENT_PATTERNS) {
    if (re.test(hay)) {
      deployScore += re.test(title) ? 4 : 2;
      deploySignals.push(label);
    }
  }
  for (const [re, label] of APP_PNL_PATTERNS) {
    if (re.test(hay)) {
      pnlScore += re.test(title) ? 4 : 2;
      pnlSignals.push(label);
    }
  }
  for (const [re, label] of APP_HR_PATTERNS) {
    if (re.test(hay)) {
      hrScore += re.test(title) ? 4 : 2;
      hrSignals.push(label);
    }
  }

  // Specialist feed hint gives modest tie-breaking signal
  if (hintLens === 'pnl') pnlScore += 1;
  if (hintLens === 'hr') hrScore += 1;
  if (hintLens === 'deployment') deployScore += 1;

  const ranked: Array<[ApplicationLens, number]> = [
    ['deployment', deployScore],
    ['pnl', pnlScore],
    ['hr', hrScore],
  ];
  ranked.sort((a, b) => b[1] - a[1]);

  const lens = ranked[0][0];
  const secondaryLenses = ranked
    .slice(1)
    .filter(([, score]) => score >= 2)
    .map(([l]) => l);

  const aiBonus = scoreAiRelevance(title, summary);
  const allSignals = Array.from(new Set([...deploySignals, ...pnlSignals, ...hrSignals])).slice(0, 5);

  return {
    lens,
    secondaryLenses,
    sector: detectSector(hay),
    matchedSignals: allSignals,
    pnlImpact: pnlSignals.length > 0 ? Array.from(new Set(pnlSignals)).join(' · ') : undefined,
    hrImpact: hrSignals.length > 0 ? Array.from(new Set(hrSignals)).join(' · ') : undefined,
    relevanceScore: deployScore + pnlScore + hrScore + aiBonus * 2,
  };
}

const APPLICATION_FEEDS: Array<{
  sourceLabel: string;
  url: string;
  hintLens: ApplicationLens;
  limit: number;
  strictAi?: boolean;
}> = [
  { sourceLabel: 'McKinsey Insights', url: 'https://www.mckinsey.com/insights/rss', hintLens: 'deployment', limit: 4, strictAi: true },
  { sourceLabel: 'MIT Sloan Review', url: 'https://sloanreview.mit.edu/feed/', hintLens: 'deployment', limit: 4 },
  { sourceLabel: 'CIO Dive', url: 'https://www.ciodive.com/feeds/news/', hintLens: 'deployment', limit: 4 },
  { sourceLabel: 'CFO Dive', url: 'https://www.cfodive.com/feeds/news/', hintLens: 'pnl', limit: 4 },
  { sourceLabel: 'HR Dive', url: 'https://www.hrdive.com/feeds/news/', hintLens: 'hr', limit: 4 },
  { sourceLabel: 'FT · Work & Careers', url: 'https://www.ft.com/work-careers?format=rss', hintLens: 'hr', limit: 3 },
  { sourceLabel: 'FT · Companies', url: 'https://www.ft.com/companies?format=rss', hintLens: 'pnl', limit: 3, strictAi: true },
  { sourceLabel: 'The Economist · Business', url: 'https://www.economist.com/business/rss.xml', hintLens: 'pnl', limit: 3, strictAi: true },
  { sourceLabel: 'TechCrunch · Enterprise AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', hintLens: 'deployment', limit: 3 },
];

const APP_ARXIV_QUERY =
  'https://export.arxiv.org/api/query?search_query=(all:enterprise+OR+all:productivity+OR+all:labor+OR+all:workforce+OR+all:ROI+OR+all:profit)+AND+(all:LLM+OR+all:agent+OR+all:"generative+AI")+AND+(cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.CY+OR+cat:econ.GN)&sortBy=submittedDate&sortOrder=descending&max_results=6';

export async function fetchApplicationsLive(): Promise<ApplicationItem[]> {
  const [rssSettled, arxivRes] = await Promise.all([
    Promise.allSettled(
      APPLICATION_FEEDS.map(async (feed) => {
        const xml = await safeFeedFetch(feed.url);
        const entries = parseRssOrAtom(xml).map((e) => ({
          ...e,
          aiScore: scoreAiRelevance(e.title, e.summary),
          classified: classifyApplication(e.title, e.summary, feed.hintLens),
        }));
        entries.sort(
          (a, b) =>
            b.classified.relevanceScore - a.classified.relevanceScore ||
            b.published.localeCompare(a.published)
        );
        const pool = feed.strictAi
          ? entries.filter((e) => e.aiScore >= 1).length >= 2
            ? entries.filter((e) => e.aiScore >= 1)
            : entries
          : entries;

        return pool.slice(0, feed.limit).map((e) => ({
          id: hashId('app', `${feed.sourceLabel}:${e.link}`),
          sourceLabel: feed.sourceLabel,
          title: e.title,
          summary: e.summary || `Published by ${feed.sourceLabel}. Open the source article for the full brief.`,
          url: e.link,
          published: e.published,
          lens: e.classified.lens,
          secondaryLenses: e.classified.secondaryLenses,
          sector: e.classified.sector,
          matchedSignals: e.classified.matchedSignals,
          pnlImpact: e.classified.pnlImpact,
          hrImpact: e.classified.hrImpact,
          relevanceScore: e.classified.relevanceScore,
        }));
      })
    ),
    safeFeedFetch(APP_ARXIV_QUERY)
      .then((xml) => parseArxivEntries(xml))
      .catch(() => []),
  ]);

  const items: ApplicationItem[] = [];
  const seen = new Set<string>();

  for (const res of rssSettled) {
    if (res.status !== 'fulfilled') continue;
    for (const item of res.value) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      items.push(item);
    }
  }

  for (const paper of arxivRes.slice(0, 4)) {
    if (seen.has(paper.url)) continue;
    seen.add(paper.url);
    const classified = classifyApplication(paper.title, paper.summary, 'pnl');
    items.push({
      id: hashId('app', paper.arxivId || paper.url),
      sourceLabel: `arXiv · Empirical (${paper.category})`,
      title: paper.title,
      summary: paper.summary,
      url: paper.url,
      published: paper.published,
      lens: classified.lens,
      secondaryLenses: classified.secondaryLenses,
      sector: classified.sector,
      matchedSignals: classified.matchedSignals,
      pnlImpact: classified.pnlImpact,
      hrImpact: classified.hrImpact,
      relevanceScore: classified.relevanceScore + 2,
    });
  }

  items.sort(
    (a, b) => b.relevanceScore - a.relevanceScore || b.published.localeCompare(a.published)
  );
  return items.slice(0, 32);
}

