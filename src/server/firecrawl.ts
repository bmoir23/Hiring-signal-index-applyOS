import { getFixturePostings } from '../lib/fixtures.ts';
import type { HeatmapParams, RawJobPosting } from '../lib/types.ts';

interface FirecrawlCacheEntry {
  expiresAt: number;
  postings: RawJobPosting[];
}

const FIRECRAWL_TTL_MS = 15 * 60 * 1000;
const firecrawlCache = new Map<string, FirecrawlCacheEntry>();
let firecrawlDailyCalls = 0;
let firecrawlWindowStart = Date.now();
const MAX_FIRECRAWL_CALLS_PER_HOUR = 25;

function detectAtsFromUrl(url: string): RawJobPosting['ats'] {
  const lower = url.toLowerCase();
  if (lower.includes('ashbyhq.com')) return 'Ashby';
  if (lower.includes('greenhouse.io')) return 'Greenhouse';
  if (lower.includes('lever.co')) return 'Lever';
  if (lower.includes('myworkdayjobs.com') || lower.includes('workday')) return 'Workday';
  return 'SmartRecruiters';
}

function parseLiveResultToPosting(
  item: { url?: string; title?: string; description?: string; markdown?: string },
  params: HeatmapParams,
  idx: number,
): RawJobPosting {
  const url = item.url || '';
  const ats = detectAtsFromUrl(url);
  const text = `${item.title || ''} ${item.description || ''} ${item.markdown || ''}`;
  const lower = text.toLowerCase();

  const hasPayBand = /\$\s?\d{2,3}[,\d]*\s?(k|000)?\s?(-|–|to)\s?\$?\s?\d{2,3}/i.test(text);
  const workMode: RawJobPosting['workMode'] = lower.includes('remote')
    ? 'remote'
    : lower.includes('hybrid')
      ? 'hybrid'
      : lower.includes('onsite') || lower.includes('on-site')
        ? 'onsite'
        : params.workMode === 'all'
          ? 'hybrid'
          : params.workMode;

  const isDirectAts = /ashbyhq|greenhouse|lever|smartrecruiters|myworkdayjobs/i.test(url);
  const repostCount = /reposted|evergreen|ongoing/i.test(lower) ? 2 : 0;
  const postedDaysAgo = ats === 'Workday' ? 36 : ats === 'Ashby' ? 9 : 18;
  const lastEditedDaysAgo = Math.max(2, postedDaysAgo - 4);
  const estimatedLatencyDays = ats === 'Ashby' ? 6 : ats === 'Greenhouse' ? 11 : ats === 'Lever' ? 14 : 24;
  const nonResponseSignal = Math.min(
    0.92,
    Math.max(0.14, (ats === 'Workday' ? 0.64 : ats === 'Ashby' ? 0.22 : 0.36) + (hasPayBand ? -0.07 : 0.08)),
  );

  let hostnameCompany = 'Indexed Employer';
  try {
    const parsed = new URL(url);
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || parsed.hostname.split('.')[0];
    if (seg) {
      hostnameCompany = seg
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
        .slice(0, 32);
    }
  } catch {
    // keep default
  }

  return {
    id: `fc_${Date.now()}_${idx}`,
    title: (item.title || params.roleQuery || 'Software Engineer').slice(0, 90),
    roleFamily: params.roleQuery || 'Software Engineer',
    company: hostnameCompany,
    ats,
    industry: params.industry === 'All Industries' ? 'Enterprise SaaS' : params.industry,
    workMode,
    postedDaysAgo,
    lastEditedDaysAgo,
    repostCount,
    hasPayBand,
    isDirectAts,
    redirectHops: isDirectAts ? 0 : 2,
    isBrokenLink: false,
    estimatedLatencyDays,
    postedDayOfWeek: (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const)[idx % 5],
    nonResponseSignal: Number(nonResponseSignal.toFixed(3)),
    isEvergreen: repostCount > 0,
    sourceUrl: url,
    snippet: (item.description || item.title || '').slice(0, 260),
  };
}

/**
 * Fetches job postings via Firecrawl server-side when FIRECRAWL_API_KEY is configured
 * and within hourly budget; otherwise returns deterministic cached benchmark fixtures.
 */
export async function aggregatePostingsForScope(
  params: HeatmapParams,
  querySignature: string,
): Promise<{
  postings: RawJobPosting[];
  sourceMode: 'firecrawl_live' | 'cached_snapshot' | 'fixture_benchmark';
}> {
  const fixtures = getFixturePostings();
  const apiKey = process.env['FIRECRAWL_API_KEY'];

  if (!apiKey || apiKey === 'MY_FIRECRAWL_API_KEY') {
    return { postings: fixtures, sourceMode: 'fixture_benchmark' };
  }

  // Check in-memory TTL cache first to prevent Firecrawl credit burn
  const cached = firecrawlCache.get(querySignature);
  if (cached && cached.expiresAt > Date.now()) {
    return { postings: [...cached.postings, ...fixtures], sourceMode: 'cached_snapshot' };
  }

  // Hourly Firecrawl credit guard
  if (Date.now() - firecrawlWindowStart > 60 * 60 * 1000) {
    firecrawlWindowStart = Date.now();
    firecrawlDailyCalls = 0;
  }
  if (firecrawlDailyCalls >= MAX_FIRECRAWL_CALLS_PER_HOUR) {
    return { postings: fixtures, sourceMode: 'fixture_benchmark' };
  }

  try {
    firecrawlDailyCalls += 1;
    const atsScope =
      params.companyAtsFilter && ['Ashby', 'Greenhouse', 'Lever', 'Workday'].includes(params.companyAtsFilter)
        ? params.companyAtsFilter
        : '(site:jobs.ashbyhq.com OR site:boards.greenhouse.io OR site:jobs.lever.co OR site:myworkdayjobs.com)';

    const qParts = [
      params.roleQuery || 'Software Engineer',
      params.industry !== 'All Industries' ? params.industry : '',
      params.workMode !== 'all' ? params.workMode : '',
      atsScope,
    ].filter(Boolean);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8500);

    const resp = await fetch('https://api.firecrawl.dev/v1/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: qParts.join(' '),
        limit: 12,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!resp.ok) {
      return { postings: fixtures, sourceMode: 'fixture_benchmark' };
    }

    const json = (await resp.json()) as {
      data?: Array<{ url?: string; title?: string; description?: string; markdown?: string }>;
    };
    const items = Array.isArray(json.data) ? json.data : [];
    if (items.length === 0) {
      return { postings: fixtures, sourceMode: 'fixture_benchmark' };
    }

    const livePostings = items.map((item, idx) => parseLiveResultToPosting(item, params, idx));
    firecrawlCache.set(querySignature, {
      expiresAt: Date.now() + FIRECRAWL_TTL_MS,
      postings: livePostings,
    });

    return {
      postings: [...livePostings, ...fixtures],
      sourceMode: 'firecrawl_live',
    };
  } catch (err) {
    console.warn('Firecrawl search unavailable, using benchmark snapshot:', err);
    return { postings: fixtures, sourceMode: 'fixture_benchmark' };
  }
}
