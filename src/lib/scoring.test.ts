import test from 'node:test';
import assert from 'node:assert/strict';
import { getFixturePostings } from './fixtures';
import {
  buildDeterministicTakeaways,
  computeQuerySignature,
  computeSignalMatrix,
  decodeParamsFromSearchParams,
  encodeParamsToSearchParams,
  MIN_TOTAL_SAMPLE_SIZE,
} from './scoring';
import { renderInfographicSvg } from './infographicSvg';
import { DEFAULT_HEATMAP_PARAMS, type HeatmapParams } from './types';

test('URL search params round-trip encodes and decodes exact heatmap state', () => {
  const custom: HeatmapParams = {
    roleQuery: 'Machine Learning Engineer',
    industry: 'FinTech',
    workMode: 'hybrid',
    companyAtsFilter: 'Ashby',
    indicators: ['ghost_risk_index', 'comp_transparency', 'posting_cadence'],
    format: 'portrait',
    theme: 'obsidian_slate',
    utmCampaign: 'spring_launch',
    utmContent: 'ml_card',
  };

  const sp = encodeParamsToSearchParams(custom);
  const decoded = decodeParamsFromSearchParams(sp);

  assert.deepEqual(decoded, custom);
});

test('query signature is deterministic regardless of indicator selection order', () => {
  const a = computeQuerySignature({
    ...DEFAULT_HEATMAP_PARAMS,
    indicators: ['ghost_risk_index', 'comp_transparency', 'apply_friction'],
  });
  const b = computeQuerySignature({
    ...DEFAULT_HEATMAP_PARAMS,
    indicators: ['apply_friction', 'ghost_risk_index', 'comp_transparency'],
  });
  assert.equal(a, b);
});

test('computeSignalMatrix computes valid aggregates across ATS platforms for default scope', () => {
  const fixtures = getFixturePostings();
  const matrix = computeSignalMatrix(fixtures, {
    ...DEFAULT_HEATMAP_PARAMS,
    roleQuery: 'Software Engineer',
    industry: 'All Industries',
    workMode: 'all',
    indicators: [
      'ghost_risk_index',
      'response_latency_days',
      'stale_listing_rate',
      'repost_churn',
      'comp_transparency',
      'fresh_req_ratio',
      'apply_friction',
      'posting_cadence',
    ],
  });

  assert.equal(matrix.insufficientSample, false);
  assert.ok(matrix.totalSampleSize >= 30);
  assert.equal(matrix.rowDimensionLabel, 'ATS Platform');
  assert.ok(matrix.rows.length >= 4);

  // Ashby should exhibit lower ghost risk than Workday in benchmark fixtures
  const ashby = matrix.rows.find((r) => r.key === 'Ashby');
  const workday = matrix.rows.find((r) => r.key === 'Workday');
  assert.ok(ashby && workday);
  const ashbyGhost = ashby.cells.find((c) => c.indicatorId === 'ghost_risk_index')!.rawValue;
  const workdayGhost = workday.cells.find((c) => c.indicatorId === 'ghost_risk_index')!.rawValue;
  assert.ok(ashbyGhost < workdayGhost, `Expected Ashby (${ashbyGhost}) < Workday (${workdayGhost})`);

  // Cadence across 7 days sums to totalSampleSize
  const cadenceTotal = matrix.cadenceByDay.reduce((sum, d) => sum + d.count, 0);
  assert.equal(cadenceTotal, matrix.totalSampleSize);
});

test('computeSignalMatrix enforces insufficient sample guardrail when n < minimum', () => {
  const fixtures = getFixturePostings();
  const matrix = computeSignalMatrix(fixtures, {
    ...DEFAULT_HEATMAP_PARAMS,
    roleQuery: 'Quantum Underwater Welder',
  });

  assert.equal(matrix.insufficientSample, true);
  assert.ok(matrix.totalSampleSize < MIN_TOTAL_SAMPLE_SIZE);
  assert.match(matrix.insufficientReason ?? '', /Insufficient sample size/i);
});

test('renderInfographicSvg produces valid landscape and portrait SVGs with ApplyOS branding and XML escaping', () => {
  const fixtures = getFixturePostings();
  const params: HeatmapParams = {
    ...DEFAULT_HEATMAP_PARAMS,
    industry: 'AI & DevTools',
    workMode: 'all',
    format: 'landscape',
  };
  const matrix = computeSignalMatrix(fixtures, params);
  const takeaways = buildDeterministicTakeaways(matrix, params, 'test-slug');

  const landscapeSvg = renderInfographicSvg({ params, matrix, takeaways, slug: 'test-slug' });
  assert.ok(landscapeSvg.includes('width="1200" height="627"'));
  assert.ok(landscapeSvg.includes('ApplyOS'));
  assert.ok(landscapeSvg.includes('applyos.me'));
  assert.ok(landscapeSvg.includes('AI &amp; DevTools'));

  const portraitSvg = renderInfographicSvg({
    params: { ...params, format: 'portrait', theme: 'obsidian_slate' },
    matrix,
    takeaways,
    slug: 'test-slug',
  });
  assert.ok(portraitSvg.includes('width="1080" height="1350"'));
  assert.ok(portraitSvg.includes('Key Signal Takeaways'));
});
