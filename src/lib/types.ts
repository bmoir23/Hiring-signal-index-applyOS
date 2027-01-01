export type WorkMode = 'all' | 'remote' | 'hybrid' | 'onsite';

export type IndicatorId =
  | 'ghost_risk_index'
  | 'response_latency_days'
  | 'stale_listing_rate'
  | 'repost_churn'
  | 'comp_transparency'
  | 'fresh_req_ratio'
  | 'apply_friction'
  | 'posting_cadence';

export type InfographicFormat = 'landscape' | 'portrait';

export type HeatmapThemeId = 'paper_editorial' | 'obsidian_slate' | 'cobalt_ledger';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface IndicatorMeta {
  id: IndicatorId;
  label: string;
  shortLabel: string;
  unit: string;
  description: string;
  /** 'higher_worse' (e.g. ghost risk) or 'higher_better' (e.g. comp transparency) or 'neutral' */
  polarity: 'higher_worse' | 'higher_better' | 'neutral';
  caveat: string;
}

export const INDICATORS: IndicatorMeta[] = [
  {
    id: 'ghost_risk_index',
    label: 'Ghost Risk Index',
    shortLabel: 'Ghost Risk',
    unit: '/100',
    description: 'Observed non-response & repost-without-hire composite signal',
    polarity: 'higher_worse',
    caveat: 'Heuristic estimate from public repost patterns and listing age, not private ATS dispositions.',
  },
  {
    id: 'response_latency_days',
    label: 'Response Latency',
    shortLabel: 'Resp. Days',
    unit: 'd',
    description: 'Estimated median initial recruiter turnaround bucket in days',
    polarity: 'higher_worse',
    caveat: 'Modeled median turnaround bucket inferred from closing velocity and listing churn.',
  },
  {
    id: 'stale_listing_rate',
    label: 'Stale Listing Rate',
    shortLabel: 'Stale >30d',
    unit: '%',
    description: 'Share of active postings open > 30 days without substantive edits',
    polarity: 'higher_worse',
    caveat: 'Measured from public first-seen timestamps and page diff snapshots.',
  },
  {
    id: 'repost_churn',
    label: 'Repost Churn',
    shortLabel: 'Reposts',
    unit: '%',
    description: 'Share of requisitions repeatedly closed and reopened within 60 days',
    polarity: 'higher_worse',
    caveat: 'Includes legitimate evergreen pipelines alongside stalled searches.',
  },
  {
    id: 'comp_transparency',
    label: 'Comp Transparency',
    shortLabel: 'Pay Band',
    unit: '%',
    description: 'Percentage of postings publishing explicit base salary ranges',
    polarity: 'higher_better',
    caveat: 'Detects explicit currency bands; excludes equity-only or unlisted ranges.',
  },
  {
    id: 'fresh_req_ratio',
    label: 'Fresh Req Ratio',
    shortLabel: 'Fresh Reqs',
    unit: '%',
    description: 'Share of net-new requisitions vs. recycled evergreen listings',
    polarity: 'higher_better',
    caveat: 'Derived from first-appearance novelty across indexed ATS career pages.',
  },
  {
    id: 'apply_friction',
    label: 'Apply Friction',
    shortLabel: 'Friction',
    unit: '/100',
    description: 'Application drop-off score from multi-hop redirects, login walls, or broken links',
    polarity: 'higher_worse',
    caveat: 'Lower is smoother: direct ATS forms score well; multi-hop logins increase friction.',
  },
  {
    id: 'posting_cadence',
    label: 'Posting Cadence',
    shortLabel: 'Mid-Wk Surge',
    unit: '%',
    description: 'Share of postings published during peak Tue–Thu hiring windows',
    polarity: 'neutral',
    caveat: 'Tracks day-of-week publishing concentration for timing outreach.',
  },
];

export const INDICATOR_MAP: Record<IndicatorId, IndicatorMeta> = Object.fromEntries(
  INDICATORS.map((item) => [item.id, item]),
) as Record<IndicatorId, IndicatorMeta>;

export const INDUSTRY_OPTIONS = [
  'All Industries',
  'AI & DevTools',
  'FinTech',
  'Enterprise SaaS',
  'HealthTech',
  'CyberSecurity',
  'ClimateTech',
] as const;

export const ROLE_PRESETS = [
  'Software Engineer',
  'Staff Software Engineer',
  'Product Manager',
  'Machine Learning Engineer',
  'Product Designer',
  'Data Scientist',
  'Enterprise Account Executive',
] as const;

export const ATS_FILTER_OPTIONS = [
  '',
  'Ashby',
  'Greenhouse',
  'Lever',
  'Workday',
  'SmartRecruiters',
] as const;

export interface HeatmapParams {
  roleQuery: string;
  industry: string;
  workMode: WorkMode;
  companyAtsFilter: string;
  indicators: IndicatorId[];
  format: InfographicFormat;
  theme: HeatmapThemeId;
  utmCampaign: string;
  utmContent: string;
}

export const DEFAULT_HEATMAP_PARAMS: HeatmapParams = {
  roleQuery: 'Software Engineer',
  industry: 'All Industries',
  workMode: 'remote',
  companyAtsFilter: '',
  indicators: [
    'ghost_risk_index',
    'response_latency_days',
    'stale_listing_rate',
    'repost_churn',
    'comp_transparency',
    'fresh_req_ratio',
  ],
  format: 'landscape',
  theme: 'paper_editorial',
  utmCampaign: 'linkedin_hiring_signals',
  utmContent: 'q4_benchmark',
};

export interface RawJobPosting {
  id: string;
  title: string;
  roleFamily: string;
  company: string;
  ats: 'Ashby' | 'Greenhouse' | 'Lever' | 'Workday' | 'SmartRecruiters';
  industry: string;
  workMode: Exclude<WorkMode, 'all'>;
  postedDaysAgo: number;
  lastEditedDaysAgo: number;
  repostCount: number;
  hasPayBand: boolean;
  payMinK?: number;
  payMaxK?: number;
  isDirectAts: boolean;
  redirectHops: number;
  isBrokenLink: boolean;
  estimatedLatencyDays: number;
  postedDayOfWeek: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  nonResponseSignal: number; // 0..1 observed signal estimate
  isEvergreen: boolean;
  sourceUrl: string;
  snippet: string;
}

export interface HeatmapCell {
  rowKey: string;
  indicatorId: IndicatorId;
  rawValue: number;
  displayValue: string;
  /** 0..100 visual severity/intensity where 100 = strongest accent/risk or highlight */
  intensity: number;
  sampleSize: number;
  confidence: ConfidenceLevel;
  lowSampleWarning: boolean;
  detailText: string;
}

export interface HeatmapRow {
  key: string;
  label: string;
  sublabel: string;
  sampleSize: number;
  confidence: ConfidenceLevel;
  cells: HeatmapCell[];
}

export interface DayCadencePoint {
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  count: number;
  sharePct: number;
}

export interface HeatmapMatrix {
  rowDimensionLabel: string;
  rows: HeatmapRow[];
  indicators: IndicatorId[];
  totalSampleSize: number;
  overallConfidence: ConfidenceLevel;
  insufficientSample: boolean;
  insufficientReason?: string;
  averagesByIndicator: Record<IndicatorId, { value: number; displayValue: string }>;
  cadenceByDay: DayCadencePoint[];
  methodologyNote: string;
  generatedAt: string;
  sourceMode: 'firecrawl_live' | 'cached_snapshot' | 'fixture_benchmark';
  samplePostings: Array<{
    id: string;
    title: string;
    company: string;
    ats: string;
    workMode: string;
    postedDaysAgo: number;
    hasPayBand: boolean;
    snippet: string;
  }>;
}

export interface TakeawaysBundle {
  headline: string;
  subheadline: string;
  takeaways: [string, string, string];
  linkedinDraft: string;
  generatedBy: 'gemini-helium' | 'deterministic_fallback';
  aiWarning?: string;
}

export interface HeatmapSnapshotRecord {
  id: string;
  slug: string;
  querySignature: string;
  params: HeatmapParams;
  matrix: HeatmapMatrix;
  takeaways: TakeawaysBundle;
  sourceMode: string;
  sampleSize: number;
  createdAt: string;
  cached?: boolean;
}

export interface DecisionAuditResult {
  postingTitle: string;
  ghostRiskProbability: number;
  ghostRiskConfidence: number;
  hiringIntent: string;
  hiringIntentConfidence: number;
  hiringIntentProbabilities: Record<string, number>;
  listingQualityScore: number;
  listingQualityNormalized: number;
  listingQualityLabel: string;
  listingQualityConfidence: number;
  verdict: 'Apply Directly' | 'Proceed with Caution' | 'High Ghost Risk';
  model: string;
}

export interface DeepResearchState {
  interactionId: string;
  status: string;
  thoughts: string[];
  searches: string[];
  reportMarkdown: string;
  citations: Array<{ title: string; url: string }>;
  error?: string;
}
