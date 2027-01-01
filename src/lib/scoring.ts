import {
  DEFAULT_HEATMAP_PARAMS,
  INDICATOR_MAP,
  INDICATORS,
  type ConfidenceLevel,
  type DayCadencePoint,
  type HeatmapCell,
  type HeatmapMatrix,
  type HeatmapParams,
  type HeatmapRow,
  type HeatmapThemeId,
  type IndicatorId,
  type InfographicFormat,
  type RawJobPosting,
  type TakeawaysBundle,
  type WorkMode,
} from './types';

export const MIN_TOTAL_SAMPLE_SIZE = 5;
export const LOW_CELL_SAMPLE_THRESHOLD = 5;

const VALID_INDICATORS = new Set<IndicatorId>(INDICATORS.map((i) => i.id));
const VALID_WORK_MODES = new Set<WorkMode>(['all', 'remote', 'hybrid', 'onsite']);
const VALID_FORMATS = new Set<InfographicFormat>(['landscape', 'portrait']);
const VALID_THEMES = new Set<HeatmapThemeId>(['paper_editorial', 'obsidian_slate', 'cobalt_ledger']);

export function sanitizeParams(input: Partial<HeatmapParams>): HeatmapParams {
  const roleQuery = (input.roleQuery ?? DEFAULT_HEATMAP_PARAMS.roleQuery).trim().slice(0, 80);
  const industry = (input.industry ?? DEFAULT_HEATMAP_PARAMS.industry).trim().slice(0, 60) || 'All Industries';
  const workMode: WorkMode = VALID_WORK_MODES.has(input.workMode as WorkMode)
    ? (input.workMode as WorkMode)
    : DEFAULT_HEATMAP_PARAMS.workMode;
  const companyAtsFilter = (input.companyAtsFilter ?? '').trim().slice(0, 60);

  const rawIndicators = Array.isArray(input.indicators) ? input.indicators : DEFAULT_HEATMAP_PARAMS.indicators;
  const filteredIndicators = Array.from(
    new Set(rawIndicators.filter((id): id is IndicatorId => VALID_INDICATORS.has(id as IndicatorId))),
  );
  const indicators: IndicatorId[] =
    filteredIndicators.length > 0 ? filteredIndicators : DEFAULT_HEATMAP_PARAMS.indicators;

  const format: InfographicFormat = VALID_FORMATS.has(input.format as InfographicFormat)
    ? (input.format as InfographicFormat)
    : 'landscape';

  const theme: HeatmapThemeId = VALID_THEMES.has(input.theme as HeatmapThemeId)
    ? (input.theme as HeatmapThemeId)
    : 'paper_editorial';

  const cleanUtm = (v?: string) =>
    (v ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 48);

  return {
    roleQuery,
    industry,
    workMode,
    companyAtsFilter,
    indicators,
    format,
    theme,
    utmCampaign: cleanUtm(input.utmCampaign) || DEFAULT_HEATMAP_PARAMS.utmCampaign,
    utmContent: cleanUtm(input.utmContent),
  };
}

export function computeQuerySignature(params: HeatmapParams): string {
  const p = sanitizeParams(params);
  const canonical = {
    r: p.roleQuery.toLowerCase(),
    i: p.industry.toLowerCase(),
    w: p.workMode,
    c: p.companyAtsFilter.toLowerCase(),
    m: [...p.indicators].sort(),
    f: p.format,
    t: p.theme,
  };
  const str = JSON.stringify(canonical);
  let hash = 2166136261;
  for (let idx = 0; idx < str.length; idx++) {
    hash ^= str.charCodeAt(idx);
    hash = Math.imul(hash, 16777619);
  }
  return `sig_${(hash >>> 0).toString(36)}`;
}

export function buildSlugFromParams(params: HeatmapParams, suffix: string): string {
  const base = [
    params.roleQuery || 'all-roles',
    params.industry === 'All Industries' ? 'market' : params.industry,
    params.workMode,
  ]
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'hiring-signals'}-${suffix}`;
}

export function encodeParamsToSearchParams(params: HeatmapParams): URLSearchParams {
  const p = sanitizeParams(params);
  const sp = new URLSearchParams();
  if (p.roleQuery) sp.set('role', p.roleQuery);
  if (p.industry) sp.set('industry', p.industry);
  sp.set('mode', p.workMode);
  if (p.companyAtsFilter) sp.set('filter', p.companyAtsFilter);
  sp.set('indicators', p.indicators.join(','));
  sp.set('format', p.format);
  sp.set('theme', p.theme);
  if (p.utmCampaign) sp.set('utm_campaign', p.utmCampaign);
  if (p.utmContent) sp.set('utm_content', p.utmContent);
  return sp;
}

export function decodeParamsFromSearchParams(sp: URLSearchParams): HeatmapParams {
  const indicatorsRaw = sp.get('indicators');
  const indicators = indicatorsRaw
    ? (indicatorsRaw.split(',').filter(Boolean) as IndicatorId[])
    : DEFAULT_HEATMAP_PARAMS.indicators;

  return sanitizeParams({
    roleQuery: sp.get('role') ?? DEFAULT_HEATMAP_PARAMS.roleQuery,
    industry: sp.get('industry') ?? DEFAULT_HEATMAP_PARAMS.industry,
    workMode: (sp.get('mode') as WorkMode) ?? DEFAULT_HEATMAP_PARAMS.workMode,
    companyAtsFilter: sp.get('filter') ?? DEFAULT_HEATMAP_PARAMS.companyAtsFilter,
    indicators,
    format: (sp.get('format') as InfographicFormat) ?? DEFAULT_HEATMAP_PARAMS.format,
    theme: (sp.get('theme') as HeatmapThemeId) ?? DEFAULT_HEATMAP_PARAMS.theme,
    utmCampaign: sp.get('utm_campaign') ?? DEFAULT_HEATMAP_PARAMS.utmCampaign,
    utmContent: sp.get('utm_content') ?? DEFAULT_HEATMAP_PARAMS.utmContent,
  });
}

export function filterPostings(postings: RawJobPosting[], params: HeatmapParams): RawJobPosting[] {
  const p = sanitizeParams(params);
  const roleTokens = p.roleQuery
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const filterToken = p.companyAtsFilter.toLowerCase();

  return postings.filter((job) => {
    if (p.industry !== 'All Industries' && job.industry.toLowerCase() !== p.industry.toLowerCase()) {
      return false;
    }
    if (p.workMode !== 'all' && job.workMode !== p.workMode) {
      return false;
    }
    if (filterToken) {
      const hay = `${job.company} ${job.ats}`.toLowerCase();
      if (!hay.includes(filterToken)) return false;
    }
    if (roleTokens.length > 0) {
      const roleHay = `${job.title} ${job.roleFamily}`.toLowerCase();
      // Match all significant tokens (allowing broad "engineer" or specific "staff software engineer")
      const matchesAll = roleTokens.every((tok) => roleHay.includes(tok));
      if (!matchesAll) return false;
    }
    return true;
  });
}

export function getConfidenceLevel(sampleSize: number): ConfidenceLevel {
  if (sampleSize >= 12) return 'high';
  if (sampleSize >= 5) return 'medium';
  return 'low';
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function computeIndicatorValue(
  group: RawJobPosting[],
  indicatorId: IndicatorId,
): { rawValue: number; displayValue: string; intensity: number; detailText: string } {
  const n = group.length;
  if (n === 0) {
    return { rawValue: 0, displayValue: '—', intensity: 0, detailText: 'No postings in bucket' };
  }

  switch (indicatorId) {
    case 'ghost_risk_index': {
      const avg = group.reduce((acc, j) => acc + j.nonResponseSignal * 100, 0) / n;
      const val = Math.round(avg);
      return {
        rawValue: val,
        displayValue: `${val}`,
        intensity: Math.min(100, Math.max(0, val)),
        detailText: `Composite ghost-risk estimate ${val}/100 across n=${n} public postings.`,
      };
    }
    case 'response_latency_days': {
      const med = Math.round(median(group.map((j) => j.estimatedLatencyDays)));
      // Map 3d..32d to 0..100 heat intensity
      const intensity = Math.min(100, Math.max(5, Math.round(((med - 3) / 29) * 100)));
      return {
        rawValue: med,
        displayValue: `${med}d`,
        intensity,
        detailText: `Estimated median turnaround bucket: ~${med} days (n=${n}).`,
      };
    }
    case 'stale_listing_rate': {
      const staleCount = group.filter((j) => j.postedDaysAgo > 30 && j.lastEditedDaysAgo > 25).length;
      const pct = Math.round((staleCount / n) * 100);
      return {
        rawValue: pct,
        displayValue: `${pct}%`,
        intensity: pct,
        detailText: `${staleCount} of ${n} listings open >30d without substantive edits (${pct}%).`,
      };
    }
    case 'repost_churn': {
      const reposted = group.filter((j) => j.repostCount >= 2).length;
      const pct = Math.round((reposted / n) * 100);
      return {
        rawValue: pct,
        displayValue: `${pct}%`,
        intensity: Math.min(100, Math.round(pct * 1.25)),
        detailText: `${reposted} of ${n} roles reopened ≥2× within 60 days (${pct}%).`,
      };
    }
    case 'comp_transparency': {
      const withPay = group.filter((j) => j.hasPayBand).length;
      const pct = Math.round((withPay / n) * 100);
      return {
        rawValue: pct,
        displayValue: `${pct}%`,
        intensity: pct,
        detailText: `${withPay} of ${n} postings publish an explicit salary band (${pct}%).`,
      };
    }
    case 'fresh_req_ratio': {
      const fresh = group.filter((j) => !j.isEvergreen && j.postedDaysAgo <= 21).length;
      const pct = Math.round((fresh / n) * 100);
      return {
        rawValue: pct,
        displayValue: `${pct}%`,
        intensity: pct,
        detailText: `${fresh} of ${n} postings appear to be net-new requisitions (${pct}%).`,
      };
    }
    case 'apply_friction': {
      const avgFriction =
        group.reduce((acc, j) => {
          const base = j.isDirectAts ? 15 : 55;
          const hops = j.redirectHops * 11;
          const broken = j.isBrokenLink ? 25 : 0;
          return acc + Math.min(100, base + hops + broken);
        }, 0) / n;
      const val = Math.round(avgFriction);
      return {
        rawValue: val,
        displayValue: `${val}`,
        intensity: val,
        detailText: `Apply friction score ${val}/100 (direct ATS vs. multi-hop/broken redirects).`,
      };
    }
    case 'posting_cadence': {
      const midWeek = group.filter((j) =>
        j.postedDayOfWeek === 'Tue' || j.postedDayOfWeek === 'Wed' || j.postedDayOfWeek === 'Thu',
      ).length;
      const pct = Math.round((midWeek / n) * 100);
      return {
        rawValue: pct,
        displayValue: `${pct}%`,
        intensity: pct,
        detailText: `${pct}% of listings were published during Tue–Thu peak hiring windows.`,
      };
    }
  }
}

export function computeSignalMatrix(
  allPostings: RawJobPosting[],
  rawParams: Partial<HeatmapParams>,
  sourceMode: HeatmapMatrix['sourceMode'] = 'fixture_benchmark',
): HeatmapMatrix {
  const params = sanitizeParams(rawParams);
  const matched = filterPostings(allPostings, params);
  const totalSampleSize = matched.length;
  const overallConfidence = getConfidenceLevel(totalSampleSize);

  const daysOrder: DayCadencePoint['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const cadenceByDay: DayCadencePoint[] = daysOrder.map((day) => {
    const count = matched.filter((j) => j.postedDayOfWeek === day).length;
    return {
      day,
      count,
      sharePct: totalSampleSize > 0 ? Math.round((count / totalSampleSize) * 100) : 0,
    };
  });

  const averagesByIndicator = {} as HeatmapMatrix['averagesByIndicator'];
  for (const ind of INDICATORS) {
    const calc = computeIndicatorValue(matched, ind.id);
    averagesByIndicator[ind.id] = { value: calc.rawValue, displayValue: calc.displayValue };
  }

  if (totalSampleSize < MIN_TOTAL_SAMPLE_SIZE) {
    return {
      rowDimensionLabel: 'ATS Platform',
      rows: [],
      indicators: params.indicators,
      totalSampleSize,
      overallConfidence: 'low',
      insufficientSample: true,
      insufficientReason: `Insufficient sample size (n=${totalSampleSize}; minimum n=${MIN_TOTAL_SAMPLE_SIZE} required)—broaden filters such as role query, industry, work mode, or ATS filter.`,
      averagesByIndicator,
      cadenceByDay,
      methodologyNote:
        'Signal Estimates derived from public job-board snapshots & heuristic scoring; not verified private ATS telemetry.',
      generatedAt: new Date().toISOString(),
      sourceMode,
      samplePostings: [],
    };
  }

  // Choose grouping dimension: if user filtered to a specific ATS/company, group by Industry or Work Mode; otherwise group by ATS Platform.
  const distinctAts = new Set(matched.map((j) => j.ats));
  const distinctIndustries = new Set(matched.map((j) => j.industry));

  let rowDimensionLabel = 'ATS Platform';
  let groupFn: (j: RawJobPosting) => { key: string; label: string; sublabel: string };

  if (distinctAts.size > 1) {
    rowDimensionLabel = 'ATS Platform';
    const atsOrder: Record<string, string> = {
      Ashby: 'Modern Startup ATS',
      Greenhouse: 'Growth & Tech ATS',
      Lever: 'Mid-Market ATS',
      SmartRecruiters: 'Volume Enterprise ATS',
      Workday: 'Legacy Enterprise ATS',
    };
    groupFn = (j) => ({
      key: j.ats,
      label: j.ats,
      sublabel: atsOrder[j.ats] ?? 'Public Career Board',
    });
  } else if (distinctIndustries.size > 1) {
    rowDimensionLabel = 'Industry Segment';
    groupFn = (j) => ({
      key: j.industry,
      label: j.industry,
      sublabel: `${j.ats} cohort`,
    });
  } else {
    rowDimensionLabel = 'Work Mode';
    groupFn = (j) => ({
      key: j.workMode,
      label: j.workMode.charAt(0).toUpperCase() + j.workMode.slice(1),
      sublabel: `${j.industry} cohort`,
    });
  }

  const buckets = new Map<string, { label: string; sublabel: string; items: RawJobPosting[] }>();
  for (const job of matched) {
    const g = groupFn(job);
    const existing = buckets.get(g.key);
    if (existing) {
      existing.items.push(job);
    } else {
      buckets.set(g.key, { label: g.label, sublabel: g.sublabel, items: [job] });
    }
  }

  const rows: HeatmapRow[] = Array.from(buckets.entries())
    .map(([key, bucket]) => {
      const sampleSize = bucket.items.length;
      const confidence = getConfidenceLevel(sampleSize);
      const lowSampleWarning = sampleSize < LOW_CELL_SAMPLE_THRESHOLD;

      const cells: HeatmapCell[] = params.indicators.map((indicatorId) => {
        const computed = computeIndicatorValue(bucket.items, indicatorId);
        return {
          rowKey: key,
          indicatorId,
          rawValue: computed.rawValue,
          displayValue: computed.displayValue,
          intensity: computed.intensity,
          sampleSize,
          confidence,
          lowSampleWarning,
          detailText: lowSampleWarning
            ? `${computed.detailText} Low-sample caution (n=${sampleSize}).`
            : computed.detailText,
        };
      });

      return {
        key,
        label: bucket.label,
        sublabel: bucket.sublabel,
        sampleSize,
        confidence,
        cells,
      };
    })
    .sort((a, b) => {
      // Sort rows cleanly by Ghost Risk ascending (healthiest hiring funnels at top)
      const ghostA = computeIndicatorValue(buckets.get(a.key)!.items, 'ghost_risk_index').rawValue;
      const ghostB = computeIndicatorValue(buckets.get(b.key)!.items, 'ghost_risk_index').rawValue;
      return ghostA - ghostB;
    });

  // Diversify samplePostings across distinct ATS platforms first for balanced Signal Audit examples
  const diverseSamples: RawJobPosting[] = [];
  const seenAts = new Set<string>();
  for (const job of matched) {
    if (!seenAts.has(job.ats)) {
      seenAts.add(job.ats);
      diverseSamples.push(job);
    }
  }
  for (const job of matched) {
    if (diverseSamples.length >= 8) break;
    if (!diverseSamples.includes(job)) {
      diverseSamples.push(job);
    }
  }

  return {
    rowDimensionLabel,
    rows,
    indicators: params.indicators,
    totalSampleSize,
    overallConfidence,
    insufficientSample: false,
    averagesByIndicator,
    cadenceByDay,
    methodologyNote:
      'Signal Estimates computed from public career-board snapshots (n=' +
      totalSampleSize +
      '). Estimates reflect public posting behavior, not verified internal ATS disposition logs.',
    generatedAt: new Date().toISOString(),
    sourceMode,
    samplePostings: diverseSamples.map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      ats: j.ats,
      workMode: j.workMode,
      postedDaysAgo: j.postedDaysAgo,
      hasPayBand: j.hasPayBand,
      snippet: j.snippet,
    })),
  };
}

export function buildDeterministicTakeaways(
  matrix: HeatmapMatrix,
  params: HeatmapParams,
  slug: string,
  aiWarning?: string,
): TakeawaysBundle {
  const scopeLabel = `${params.roleQuery || 'Tech Roles'} · ${params.industry} (${params.workMode})`;
  if (matrix.insufficientSample || matrix.rows.length === 0) {
    return {
      headline: `Insufficient Signal Sample for ${params.roleQuery || 'Selected Scope'}`,
      subheadline: `Only n=${matrix.totalSampleSize} postings matched—broaden filters to unlock benchmark reliability.`,
      takeaways: [
        `Only ${matrix.totalSampleSize} postings matched the current filter combination; ApplyOS enforces a minimum n=${MIN_TOTAL_SAMPLE_SIZE} guardrail.`,
        `Remove the ATS/company filter or switch Work Mode to "All" to compare platform-level ghost-job and response latency splits.`,
        `Every ApplyOS heatmap distinguishes observed public signals from private ATS telemetry.`,
      ],
      linkedinDraft: `Testing hiring signals for ${scopeLabel} on ApplyOS—narrowing too far dropped sample size below n=${MIN_TOTAL_SAMPLE_SIZE}, so we expanded the cohort before publishing. Explore live hiring benchmarks at https://applyos.me/h/${slug}?utm_source=linkedin&utm_campaign=${params.utmCampaign}`,
      generatedBy: 'deterministic_fallback',
      aiWarning,
    };
  }

  const bestRow = matrix.rows[0];
  const worstRow = matrix.rows[matrix.rows.length - 1];
  const ghostAvg = matrix.averagesByIndicator.ghost_risk_index.value;
  const latencyAvg = matrix.averagesByIndicator.response_latency_days.value;
  const payAvg = matrix.averagesByIndicator.comp_transparency.value;
  const bestGhost = bestRow.cells.find((c) => c.indicatorId === 'ghost_risk_index')?.rawValue ?? ghostAvg;
  const worstGhost = worstRow.cells.find((c) => c.indicatorId === 'ghost_risk_index')?.rawValue ?? ghostAvg;

  const utmUrl = `https://applyos.me/h/${slug}?utm_source=linkedin&utm_medium=organic_heatmap&utm_campaign=${params.utmCampaign}${params.utmContent ? `&utm_content=${params.utmContent}` : ''}`;

  const t1 = `${bestRow.label} leads signal health (${bestGhost}/100 est. ghost risk) vs. ${worstRow.label} (${worstGhost}/100) across n=${matrix.totalSampleSize} postings.`;
  const t2 = `Median estimated turnaround sits at ~${latencyAvg} days, while ${payAvg}% of indexed listings publish an explicit salary band.`;
  const t3 = `Stale listings (>30d unedited) average ${matrix.averagesByIndicator.stale_listing_rate.value}% with ${matrix.averagesByIndicator.repost_churn.value}% repeat repost churn.`;

  return {
    headline: `${params.roleQuery || 'Hiring'} Signal Benchmark: ${params.industry}`,
    subheadline: `${params.workMode === 'all' ? 'All work modes' : `${params.workMode[0].toUpperCase()}${params.workMode.slice(1)} roles`} · n=${matrix.totalSampleSize} indexed postings · ${matrix.overallConfidence} confidence`,
    takeaways: [t1, t2, t3],
    linkedinDraft: `Where are ${params.roleQuery || 'tech'} applications actually getting read right now?\n\nWe benchmarked n=${matrix.totalSampleSize} public ${params.industry} postings (${params.workMode}) on ApplyOS:\n\n1. ${t1}\n2. ${t2}\n3. ${t3}\n\nNote: These are transparent public signal estimates (not private ATS logs). Interactive heatmap & filters:\n${utmUrl}\n\n#HiringSignals #JobSearch #ApplyOS #RecruitingData`,
    generatedBy: 'deterministic_fallback',
    aiWarning,
  };
}

export function getCellColorHex(
  indicatorId: IndicatorId,
  intensity: number,
  theme: HeatmapThemeId,
): { bg: string; text: string; border: string } {
  const meta = INDICATOR_MAP[indicatorId];
  // Convert to semantic 0..100 "heat":
  // For higher_worse: high intensity = crimson/amber alert, low intensity = cool emerald/slate
  // For higher_better: high intensity = strong emerald/cobalt positive, low intensity = muted amber/rose
  // For neutral: cobalt blue gradient
  const clamped = Math.max(0, Math.min(100, intensity));

  if (theme === 'obsidian_slate') {
    if (meta.polarity === 'higher_worse') {
      if (clamped >= 62) return { bg: '#7f1d1d', text: '#fecaca', border: '#991b1b' };
      if (clamped >= 44) return { bg: '#78350f', text: '#fde68a', border: '#92400e' };
      if (clamped >= 28) return { bg: '#1e293b', text: '#e2e8f0', border: '#334155' };
      return { bg: '#064e3b', text: '#a7f3d0', border: '#065f46' };
    }
    if (meta.polarity === 'higher_better') {
      if (clamped >= 72) return { bg: '#065f46', text: '#d1fae5', border: '#047857' };
      if (clamped >= 52) return { bg: '#1e3a5f', text: '#bfdbfe', border: '#1d4ed8' };
      if (clamped >= 35) return { bg: '#1e293b', text: '#e2e8f0', border: '#334155' };
      return { bg: '#78350f', text: '#fde68a', border: '#92400e' };
    }
    if (clamped >= 65) return { bg: '#1e3a8a', text: '#dbeafe', border: '#2563eb' };
    if (clamped >= 45) return { bg: '#1e293b', text: '#cbd5e1', border: '#334155' };
    return { bg: '#0f172a', text: '#94a3b8', border: '#1e293b' };
  }

  if (theme === 'cobalt_ledger') {
    if (meta.polarity === 'higher_worse') {
      if (clamped >= 62) return { bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' };
      if (clamped >= 44) return { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
      if (clamped >= 28) return { bg: '#eff6ff', text: '#1e3a8a', border: '#bfdbfe' };
      return { bg: '#dbeafe', text: '#1e40af', border: '#93c5fd' };
    }
    if (meta.polarity === 'higher_better') {
      if (clamped >= 72) return { bg: '#1d4ed8', text: '#ffffff', border: '#1e40af' };
      if (clamped >= 52) return { bg: '#dbeafe', text: '#1e3a8a', border: '#93c5fd' };
      if (clamped >= 35) return { bg: '#eff6ff', text: '#1e40af', border: '#bfdbfe' };
      return { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
    }
    if (clamped >= 65) return { bg: '#1e40af', text: '#ffffff', border: '#1e3a8a' };
    return { bg: '#eff6ff', text: '#1e3a8a', border: '#bfdbfe' };
  }

  // Default: paper_editorial (high-contrast Financial Times / Economist data desk palette)
  if (meta.polarity === 'higher_worse') {
    if (clamped >= 62) return { bg: '#fde8e8', text: '#9b1c1c', border: '#f8b4b4' };
    if (clamped >= 44) return { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
    if (clamped >= 28) return { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' };
    return { bg: '#dcfce7', text: '#166534', border: '#86efac' };
  }
  if (meta.polarity === 'higher_better') {
    if (clamped >= 72) return { bg: '#dcfce7', text: '#166534', border: '#86efac' };
    if (clamped >= 52) return { bg: '#e0f2fe', text: '#075985', border: '#7dd3fc' };
    if (clamped >= 35) return { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' };
    return { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
  }
  if (clamped >= 65) return { bg: '#dbeafe', text: '#1e40af', border: '#93c5fd' };
  return { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' };
}
