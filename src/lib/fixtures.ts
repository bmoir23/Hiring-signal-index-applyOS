import type { RawJobPosting } from './types';

interface SeedCompany {
  company: string;
  ats: RawJobPosting['ats'];
  industry: string;
  baseGhost: number;
  baseLatency: number;
  payRate: number;
  directRate: number;
  staleBias: number;
  repostBias: number;
}

const SEED_COMPANIES: SeedCompany[] = [
  // AI & DevTools
  { company: 'Linearity Labs', ats: 'Ashby', industry: 'AI & DevTools', baseGhost: 0.19, baseLatency: 5, payRate: 0.88, directRate: 0.96, staleBias: 0.14, repostBias: 0.12 },
  { company: 'VectorForge AI', ats: 'Ashby', industry: 'AI & DevTools', baseGhost: 0.24, baseLatency: 7, payRate: 0.82, directRate: 0.94, staleBias: 0.18, repostBias: 0.16 },
  { company: 'CompileCloud', ats: 'Greenhouse', industry: 'AI & DevTools', baseGhost: 0.32, baseLatency: 10, payRate: 0.74, directRate: 0.88, staleBias: 0.25, repostBias: 0.22 },
  { company: 'TensorMesh', ats: 'Lever', industry: 'AI & DevTools', baseGhost: 0.36, baseLatency: 12, payRate: 0.69, directRate: 0.82, staleBias: 0.29, repostBias: 0.26 },
  { company: 'OmniCompute Corp', ats: 'Workday', industry: 'AI & DevTools', baseGhost: 0.64, baseLatency: 23, payRate: 0.56, directRate: 0.38, staleBias: 0.58, repostBias: 0.49 },
  { company: 'PromptGrid', ats: 'SmartRecruiters', industry: 'AI & DevTools', baseGhost: 0.52, baseLatency: 17, payRate: 0.58, directRate: 0.54, staleBias: 0.44, repostBias: 0.38 },

  // FinTech
  { company: 'LedgerPulse', ats: 'Ashby', industry: 'FinTech', baseGhost: 0.22, baseLatency: 6, payRate: 0.84, directRate: 0.92, staleBias: 0.17, repostBias: 0.14 },
  { company: 'ClearVault Financial', ats: 'Greenhouse', industry: 'FinTech', baseGhost: 0.34, baseLatency: 11, payRate: 0.78, directRate: 0.85, staleBias: 0.28, repostBias: 0.24 },
  { company: 'PayStream Global', ats: 'Lever', industry: 'FinTech', baseGhost: 0.41, baseLatency: 14, payRate: 0.66, directRate: 0.76, staleBias: 0.35, repostBias: 0.31 },
  { company: 'Apex Clearing Bank', ats: 'Workday', industry: 'FinTech', baseGhost: 0.71, baseLatency: 27, payRate: 0.61, directRate: 0.29, staleBias: 0.64, repostBias: 0.55 },
  { company: 'MerchantRail', ats: 'SmartRecruiters', industry: 'FinTech', baseGhost: 0.55, baseLatency: 19, payRate: 0.52, directRate: 0.48, staleBias: 0.48, repostBias: 0.41 },

  // Enterprise SaaS
  { company: 'RelayFlow', ats: 'Ashby', industry: 'Enterprise SaaS', baseGhost: 0.25, baseLatency: 7, payRate: 0.79, directRate: 0.93, staleBias: 0.19, repostBias: 0.15 },
  { company: 'MetricStack', ats: 'Greenhouse', industry: 'Enterprise SaaS', baseGhost: 0.37, baseLatency: 12, payRate: 0.71, directRate: 0.84, staleBias: 0.31, repostBias: 0.27 },
  { company: 'WorkflowPilot', ats: 'Lever', industry: 'Enterprise SaaS', baseGhost: 0.43, baseLatency: 15, payRate: 0.63, directRate: 0.75, staleBias: 0.38, repostBias: 0.34 },
  { company: 'CloudScale Systems', ats: 'Workday', industry: 'Enterprise SaaS', baseGhost: 0.68, baseLatency: 25, payRate: 0.54, directRate: 0.33, staleBias: 0.61, repostBias: 0.52 },
  { company: 'RevOps HQ', ats: 'SmartRecruiters', industry: 'Enterprise SaaS', baseGhost: 0.51, baseLatency: 18, payRate: 0.57, directRate: 0.51, staleBias: 0.43, repostBias: 0.37 },

  // HealthTech
  { company: 'HelixCare OS', ats: 'Ashby', industry: 'HealthTech', baseGhost: 0.26, baseLatency: 8, payRate: 0.76, directRate: 0.91, staleBias: 0.21, repostBias: 0.18 },
  { company: 'CarePath Digital', ats: 'Greenhouse', industry: 'HealthTech', baseGhost: 0.39, baseLatency: 13, payRate: 0.68, directRate: 0.81, staleBias: 0.34, repostBias: 0.28 },
  { company: 'BioChart Labs', ats: 'Lever', industry: 'HealthTech', baseGhost: 0.44, baseLatency: 16, payRate: 0.62, directRate: 0.72, staleBias: 0.39, repostBias: 0.33 },
  { company: 'MedCore Health', ats: 'Workday', industry: 'HealthTech', baseGhost: 0.73, baseLatency: 29, payRate: 0.49, directRate: 0.27, staleBias: 0.67, repostBias: 0.58 },

  // CyberSecurity
  { company: 'ZeroTrust Foundry', ats: 'Ashby', industry: 'CyberSecurity', baseGhost: 0.21, baseLatency: 6, payRate: 0.85, directRate: 0.95, staleBias: 0.16, repostBias: 0.14 },
  { company: 'SentinelMesh', ats: 'Greenhouse', industry: 'CyberSecurity', baseGhost: 0.35, baseLatency: 11, payRate: 0.77, directRate: 0.86, staleBias: 0.29, repostBias: 0.25 },
  { company: 'CipherWatch', ats: 'Lever', industry: 'CyberSecurity', baseGhost: 0.42, baseLatency: 14, payRate: 0.67, directRate: 0.78, staleBias: 0.34, repostBias: 0.31 },
  { company: 'Aegis Enterprise Sec', ats: 'Workday', industry: 'CyberSecurity', baseGhost: 0.66, baseLatency: 24, payRate: 0.59, directRate: 0.35, staleBias: 0.59, repostBias: 0.50 },

  // ClimateTech
  { company: 'GridSpark Energy', ats: 'Ashby', industry: 'ClimateTech', baseGhost: 0.23, baseLatency: 7, payRate: 0.83, directRate: 0.91, staleBias: 0.18, repostBias: 0.15 },
  { company: 'VoltHarbor', ats: 'Greenhouse', industry: 'ClimateTech', baseGhost: 0.33, baseLatency: 11, payRate: 0.75, directRate: 0.84, staleBias: 0.27, repostBias: 0.22 },
  { company: 'CarbonTrace IO', ats: 'Lever', industry: 'ClimateTech', baseGhost: 0.40, baseLatency: 15, payRate: 0.65, directRate: 0.74, staleBias: 0.35, repostBias: 0.29 },
  { company: 'TerraPower Grid', ats: 'Workday', industry: 'ClimateTech', baseGhost: 0.62, baseLatency: 22, payRate: 0.58, directRate: 0.37, staleBias: 0.55, repostBias: 0.46 },
];

const ROLE_TEMPLATES = [
  { title: 'Senior Software Engineer', family: 'Software Engineer', payBase: 175 },
  { title: 'Staff Software Engineer', family: 'Staff Software Engineer', payBase: 225 },
  { title: 'Full-Stack Software Engineer', family: 'Software Engineer', payBase: 160 },
  { title: 'Senior Product Manager', family: 'Product Manager', payBase: 185 },
  { title: 'Machine Learning Engineer', family: 'Machine Learning Engineer', payBase: 210 },
  { title: 'Senior Product Designer', family: 'Product Designer', payBase: 168 },
  { title: 'Lead Data Scientist', family: 'Data Scientist', payBase: 180 },
  { title: 'Enterprise Account Executive', family: 'Enterprise Account Executive', payBase: 145 },
] as const;

const WORK_MODES: Array<'remote' | 'hybrid' | 'onsite'> = ['remote', 'hybrid', 'onsite'];
const DAYS: RawJobPosting['postedDayOfWeek'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function deterministicUnit(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

let _cachedFixtures: RawJobPosting[] | null = null;

export function getFixturePostings(): RawJobPosting[] {
  if (_cachedFixtures) return _cachedFixtures;

  const postings: RawJobPosting[] = [];
  let seq = 1;

  for (let cIdx = 0; cIdx < SEED_COMPANIES.length; cIdx++) {
    const comp = SEED_COMPANIES[cIdx];
    for (let rIdx = 0; rIdx < ROLE_TEMPLATES.length; rIdx++) {
      const role = ROLE_TEMPLATES[rIdx];
      // Generate 2 postings per (company, role) for realistic sample depth across filters
      for (let variant = 0; variant < 2; variant++) {
        const seed = cIdx * 97 + rIdx * 31 + variant * 13 + 7;
        const u1 = deterministicUnit(seed);
        const u2 = deterministicUnit(seed + 101);
        const u3 = deterministicUnit(seed + 211);
        const u4 = deterministicUnit(seed + 307);
        const u5 = deterministicUnit(seed + 419);

        // Work mode distribution weighted slightly toward remote & hybrid
        const workMode: 'remote' | 'hybrid' | 'onsite' =
          u1 < 0.46 ? WORK_MODES[0] : u1 < 0.82 ? WORK_MODES[1] : WORK_MODES[2];

        const isStale = u2 < comp.staleBias;
        const postedDaysAgo = isStale
          ? Math.round(32 + u3 * 55)
          : Math.round(2 + u3 * 26);

        const lastEditedDaysAgo = isStale
          ? Math.max(31, postedDaysAgo - Math.round(u4 * 6))
          : Math.max(1, Math.round(postedDaysAgo * (0.4 + u4 * 0.5)));

        const isReposted = u3 < comp.repostBias;
        const repostCount = isReposted ? (u5 > 0.6 ? 3 : 2) : 0;

        const hasPayBand = u4 < comp.payRate;
        const payMinK = hasPayBand ? role.payBase + Math.round((u2 - 0.5) * 20) : undefined;
        const payMaxK = hasPayBand && payMinK ? payMinK + 35 : undefined;

        const isDirectAts = u5 < comp.directRate;
        const redirectHops = isDirectAts ? (u1 > 0.85 ? 1 : 0) : Math.round(2 + u2 * 3);
        const isBrokenLink = !isDirectAts && u3 > 0.86;

        const latencyJitter = Math.round((u2 - 0.45) * 8);
        const estimatedLatencyDays = Math.max(2, comp.baseLatency + latencyJitter);

        // Mid-week heavy publishing cadence
        const dayIndex =
          u5 < 0.14 ? 0 : u5 < 0.39 ? 1 : u5 < 0.65 ? 2 : u5 < 0.86 ? 3 : u5 < 0.96 ? 4 : u5 < 0.985 ? 5 : 6;
        const postedDayOfWeek = DAYS[dayIndex];

        const nonResponseSignal = Math.min(
          0.98,
          Math.max(
            0.05,
            comp.baseGhost + (isStale ? 0.14 : -0.05) + (repostCount > 0 ? 0.12 : 0) + (u1 - 0.5) * 0.12,
          ),
        );

        const isEvergreen = isReposted || (isStale && u4 > 0.52);

        const titlePrefix = variant === 1 && role.family === 'Software Engineer' ? 'Backend ' : '';
        const fullTitle = `${titlePrefix}${role.title}`;

        const payText =
          hasPayBand && payMinK && payMaxK
            ? `Base salary range: $${payMinK},000 - $${payMaxK},000 + equity.`
            : 'Competitive compensation package commensurate with experience.';

        const snippet = `${comp.company} (${comp.industry}) is hiring a ${fullTitle} (${workMode}) via ${comp.ats}. ${payText} ${
          repostCount >= 2
            ? `Requisition reopened ${repostCount} times over the last 60 days; originally indexed ${postedDaysAgo} days ago.`
            : `First indexed ${postedDaysAgo} days ago with direct team hiring manager review.`
        }`;

        postings.push({
          id: `fix_${seq++}`,
          title: fullTitle,
          roleFamily: role.family,
          company: comp.company,
          ats: comp.ats,
          industry: comp.industry,
          workMode,
          postedDaysAgo,
          lastEditedDaysAgo,
          repostCount,
          hasPayBand,
          payMinK,
          payMaxK,
          isDirectAts,
          redirectHops,
          isBrokenLink,
          estimatedLatencyDays,
          postedDayOfWeek,
          nonResponseSignal: Number(nonResponseSignal.toFixed(3)),
          isEvergreen,
          sourceUrl: `https://jobs.${comp.ats.toLowerCase()}.example/${comp.company.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/${seq}`,
          snippet,
        });
      }
    }
  }

  _cachedFixtures = postings;
  return postings;
}
