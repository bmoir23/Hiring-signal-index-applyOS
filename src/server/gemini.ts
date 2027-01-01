import { GoogleGenAI } from '@google/genai';
import type {
  DecisionAuditResult,
  DeepResearchState,
  HeatmapMatrix,
  HeatmapParams,
  TakeawaysBundle,
} from '../lib/types.ts';

function getApiKey(): string {
  const key = process.env['GEMINI_API_KEY'];
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return key;
}

let _defaultAi: GoogleGenAI | null = null;
let _decisionsAi: GoogleGenAI | null = null;
let _imageBetaAi: GoogleGenAI | null = null;

function getDefaultAi(): GoogleGenAI {
  if (!_defaultAi) {
    _defaultAi = new GoogleGenAI({
      apiKey: getApiKey(),
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return _defaultAi;
}

function getDecisionsAi(): GoogleGenAI {
  if (!_decisionsAi) {
    _decisionsAi = new GoogleGenAI({
      apiKey: getApiKey(),
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return _decisionsAi;
}

function getImageBetaAi(): GoogleGenAI {
  if (!_imageBetaAi) {
    _imageBetaAi = new GoogleGenAI({
      apiKey: getApiKey(),
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 300_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return _imageBetaAi;
}

/**
 * Generates 3 crisp executive takeaways and a ready-to-paste LinkedIn post draft
 * using Gemini Helium via the Interactions API with structured JSON output.
 */
export async function generateGeminiTakeaways(
  matrix: HeatmapMatrix,
  params: HeatmapParams,
  slug: string,
): Promise<TakeawaysBundle> {
  const ai = getDefaultAi();
  const utmUrl = `https://applyos.me/h/${slug}?utm_source=linkedin&utm_medium=organic_heatmap&utm_campaign=${params.utmCampaign}${params.utmContent ? `&utm_content=${params.utmContent}` : ''}`;

  const compactSummary = {
    scope: {
      role: params.roleQuery || 'All Tech Roles',
      industry: params.industry,
      workMode: params.workMode,
      companyAtsFilter: params.companyAtsFilter || 'All ATS Platforms',
    },
    totalSampleSize: matrix.totalSampleSize,
    overallConfidence: matrix.overallConfidence,
    averages: matrix.averagesByIndicator,
    rows: matrix.rows.map((r) => ({
      bucket: r.label,
      n: r.sampleSize,
      confidence: r.confidence,
      metrics: Object.fromEntries(r.cells.map((c) => [c.indicatorId, c.displayValue])),
    })),
    shareUrl: utmUrl,
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are an editorial labor-market data journalist writing for ApplyOS (applyos.me). ' +
      'Produce strictly accurate, high-signal hiring insights grounded ONLY in the provided JSON matrix. ' +
      'Always frame metrics as transparent public signal estimates (never verified private ATS logs). ' +
      'Keep headline under 60 characters, each takeaway under 130 characters, and the LinkedIn post concise, insightful, and non-spammy with the provided shareUrl.',
    input: `Analyze this hiring signal heatmap matrix and produce an infographic headline, subheadline, exactly 3 concise data-backed takeaways, and a LinkedIn post draft:\n\n${JSON.stringify(compactSummary)}`,
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          headline: { type: 'string', description: 'Crisp editorial chart headline under 60 characters.' },
          subheadline: { type: 'string', description: 'One-line subtitle mentioning scope and sample size n.' },
          takeaways: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exactly 3 concise, quantitative bullet takeaways under 130 characters each.',
          },
          linkedinDraft: {
            type: 'string',
            description: 'Ready-to-paste LinkedIn post draft referencing the numbers, caveat, and shareUrl.',
          },
        },
        required: ['headline', 'subheadline', 'takeaways', 'linkedinDraft'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty takeaways response.');
  }

  const parsed = JSON.parse(rawText) as {
    headline: string;
    subheadline: string;
    takeaways: string[];
    linkedinDraft: string;
  };

  const t = parsed.takeaways ?? [];
  const three: [string, string, string] = [
    t[0] || `Analyzed n=${matrix.totalSampleSize} public postings across ${matrix.rows.length} segments.`,
    t[1] || `Estimated ghost risk averages ${matrix.averagesByIndicator.ghost_risk_index.displayValue}/100.`,
    t[2] || `Explicit pay bands appear in ${matrix.averagesByIndicator.comp_transparency.displayValue} of postings.`,
  ];

  return {
    headline: parsed.headline,
    subheadline: parsed.subheadline,
    takeaways: three,
    linkedinDraft: parsed.linkedinDraft,
    generatedBy: 'gemini-helium',
  };
}

/**
 * Calibrated signal scoring via Gemini Decision 2 (`ai.decisions.create`, v1beta).
 * Evaluates yes/no ghost risk (`noul`), hiring intent (`choice`), and listing quality (`score`).
 */
export async function evaluatePostingWithDecisions(input: {
  title: string;
  company: string;
  ats: string;
  postingText: string;
}): Promise<DecisionAuditResult> {
  const decisionsAi = getDecisionsAi();

  const qualityCriteria = [
    'Poor: vague responsibilities, missing compensation, signs of stale/reposted evergreen req.',
    'Basic: standard boilerplate description with limited specificity or unclear urgency.',
    'Strong: concrete role scope, clear team context, and transparent hiring expectations.',
    'Exceptional: explicit compensation band, fresh urgent requisition, clear interview process and direct ATS.',
  ];

  const payload = {
    title: input.title,
    company: input.company,
    ats: input.ats,
    postingText: input.postingText,
  };

  const result = await decisionsAi.decisions.create({
    model: 'gemini-decision-2',
    input: [{ type: 'text', text: JSON.stringify(payload) }],
    questions: {
      is_ghost_risk: {
        type: 'noul',
        instructions:
          'Based on the job posting metadata and text, does this posting exhibit elevated ghost-job or low-response risk?',
        criteria: {
          true_description:
            'Repeatedly reposted, open >30 days without edits, vague evergreen boilerplate, or lacking pay transparency.',
          false_description:
            'Freshly posted net-new requisition with specific scope, transparent compensation, and active team context.',
        },
      },
      hiring_intent: {
        type: 'choice',
        instructions: 'Which hiring intent category best characterizes this job posting?',
        criteria: {
          active_headcount: 'Concrete funded role with clear deliverables, fresh timestamp, and specific team need.',
          evergreen_pipeline: 'Always-open resume collector or continuous pipeline requisition without immediate urgency.',
          stale_repost: 'Requisition repeatedly reopened or lingering over 30 days with stalled activity.',
          other: 'Insufficient signal to classify into the above categories.',
        },
      },
      listing_quality: {
        type: 'score',
        instructions: 'Rate the candidate transparency and signal quality of this job listing on the 4-level rubric.',
        criteria: qualityCriteria,
      },
    },
  });

  if (!result.answers) {
    throw new Error('Gemini Decision 2 did not return answers (input may have been blocked or rejected).');
  }

  const ghostAns = result.answers.is_ghost_risk;
  const intentAns = result.answers.hiring_intent;
  const qualityAns = result.answers.listing_quality;

  if (ghostAns?.type !== 'noul' || intentAns?.type !== 'choice' || qualityAns?.type !== 'score') {
    throw new Error('Unexpected response shape from Gemini Decision 2.');
  }

  const normalizedQuality = qualityAns.score / (qualityCriteria.length - 1);
  const topQualityIdx = Object.entries(qualityAns.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0];
  const qualityLabel =
    (topQualityIdx && qualityAns.legend[topQualityIdx]?.split(':')[0]) || 'Evaluated';

  let verdict: DecisionAuditResult['verdict'] = 'Proceed with Caution';
  if (ghostAns.noul >= 0.62 || intentAns.choice === 'stale_repost') {
    verdict = 'High Ghost Risk';
  } else if (ghostAns.noul <= 0.35 && normalizedQuality >= 0.55) {
    verdict = 'Apply Directly';
  }

  return {
    postingTitle: input.title,
    ghostRiskProbability: Number(ghostAns.noul.toFixed(4)),
    ghostRiskConfidence: Number(ghostAns.confidence.toFixed(4)),
    hiringIntent: intentAns.choice,
    hiringIntentConfidence: Number(intentAns.confidence.toFixed(4)),
    hiringIntentProbabilities: intentAns.probabilities,
    listingQualityScore: Number(qualityAns.score.toFixed(2)),
    listingQualityNormalized: Number(normalizedQuality.toFixed(3)),
    listingQualityLabel: qualityLabel,
    listingQualityConfidence: Number(qualityAns.confidence.toFixed(4)),
    verdict,
    model: 'gemini-decision-2',
  };
}

/**
 * Starts an autonomous Deep Research background task (`deep-research-preview-04-2026`).
 */
export async function startDeepMarketResearch(input: {
  roleQuery: string;
  industry: string;
  workMode: string;
  focusPrompt?: string;
}): Promise<{ interactionId: string; status: string }> {
  const ai = getDefaultAi();

  const prompt = `Conduct a concise, evidence-backed labor market research brief for ApplyOS (applyos.me) focused on:
- Target Role: ${input.roleQuery || 'Software Engineer'}
- Industry Segment: ${input.industry}
- Work Mode: ${input.workMode}
${input.focusPrompt ? `- Additional Focus: ${input.focusPrompt}\n` : ''}
Structure your report in clean markdown with:
1. Executive Hiring Signal Summary (current demand, ghost-job prevalence, and response latency trends)
2. Compensation Transparency & Pay Band Benchmarks (with recent cited data)
3. ATS & Application Channel Effectiveness (direct career portals vs. aggregators)
4. 3 Actionable Candidate & Recruiting Takeaways`;

  const interaction = await ai.interactions.create({
    agent: 'deep-research-preview-04-2026',
    input: prompt,
    agent_config: {
      type: 'deep-research',
      thinking_summaries: 'auto',
    },
    background: true,
  });

  return {
    interactionId: interaction.id,
    status: interaction.status ?? 'in_progress',
  };
}

/**
 * Polls an active Deep Research interaction and extracts full chronological output,
 * thought summaries, search queries, and citations.
 */
export async function pollDeepMarketResearch(interactionId: string): Promise<DeepResearchState> {
  const ai = getDefaultAi();
  const interaction = await ai.interactions.get(interactionId);

  let fullReport = '';
  const thoughts: string[] = [];
  const searches: string[] = [];
  const citationMap = new Map<string, string>();

  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const contentItem of step.content ?? []) {
        if (contentItem.type === 'text' && contentItem.text) {
          fullReport += contentItem.text;
          const annotations = (contentItem as { annotations?: Array<{ type?: string; url?: string; title?: string }> })
            .annotations;
          if (Array.isArray(annotations)) {
            for (const ann of annotations) {
              if (ann.url) {
                citationMap.set(ann.url, ann.title || ann.url);
              }
            }
          }
        }
      }
    } else if (step.type === 'thought') {
      const summaryArr = (step as { summary?: Array<{ type?: string; text?: string }> }).summary;
      if (Array.isArray(summaryArr)) {
        const text = summaryArr
          .filter((c) => c.type === 'text' && c.text)
          .map((c) => c.text)
          .join('')
          .trim();
        if (text) thoughts.push(text);
      }
    } else if (step.type === 'google_search_call') {
      const queries = (step as { arguments?: { queries?: string[] } }).arguments?.queries;
      if (Array.isArray(queries)) {
        for (const q of queries) {
          if (q && !searches.includes(q)) searches.push(q);
        }
      }
    } else if (step.type === 'google_search_result') {
      const results = (step as { result?: Array<{ url?: string; title?: string }> }).result;
      if (Array.isArray(results)) {
        for (const r of results) {
          if (r.url && !citationMap.has(r.url)) {
            citationMap.set(r.url, r.title || r.url);
          }
        }
      }
    }
  }

  return {
    interactionId: interaction.id,
    status: interaction.status ?? 'in_progress',
    thoughts: thoughts.slice(-8),
    searches: searches.slice(-10),
    reportMarkdown: fullReport,
    citations: Array.from(citationMap.entries())
      .slice(0, 12)
      .map(([url, title]) => ({ url, title })),
    error:
      interaction.status === 'failed'
        ? String((interaction as { error?: unknown }).error ?? 'Deep Research task failed.')
        : undefined,
  };
}

/**
 * Generates an editable layered SVG graphic using Nano Banana 3 (`gemini-nano-banana-3`)
 * on the dedicated v1beta `imageBetaAi` client with `task: "svg_layering"`.
 */
export async function generateEditableLayeredSvg(input: {
  headline: string;
  scopeSummary: string;
  topMetricText: string;
  stylePrompt: string;
  aspectRatio: '16:9' | '4:5' | '1:1';
}): Promise<{ svgMarkup: string; previewPngDataUrl?: string }> {
  const imageBetaAi = getImageBetaAi();

  const prompt = `Create a clean, crisp, editable layered vector infographic visual for LinkedIn branded for ApplyOS (applyos.me).
Theme & Style: ${input.stylePrompt}. Editorial data-journalism aesthetic, flat geometric shapes, high-contrast typography, no cluttered clutter.
Organize the SVG into clearly grouped <g> layers (background_grid, accent_shapes, data_visual, headline_text, brand_footer).
Include editable <text> elements containing:
- Headline: "${input.headline}"
- Subtitle: "${input.scopeSummary}"
- Highlight callout: "${input.topMetricText}"
- Brand mark: "ApplyOS · applyos.me"`;

  const interaction = await imageBetaAi.interactions.create({
    model: 'gemini-nano-banana-3',
    input: prompt,
    response_format: {
      type: 'image',
      aspect_ratio: input.aspectRatio,
    },
    generation_config: {
      image_config: { task: 'svg_layering' },
      thinking_level: 'medium',
    },
    store: false,
  });

  let svgMarkup = '';
  let previewPngDataUrl: string | undefined;

  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'image' && block.data) {
          if (block.mime_type === 'image/svg+xml') {
            svgMarkup = Buffer.from(block.data, 'base64').toString('utf-8');
          } else if (block.mime_type === 'image/png' || block.mime_type === 'image/jpeg') {
            previewPngDataUrl = `data:${block.mime_type};base64,${block.data}`;
          }
        }
      }
    }
  }

  if (!svgMarkup && interaction.output_image?.data && interaction.output_image.mime_type === 'image/svg+xml') {
    svgMarkup = Buffer.from(interaction.output_image.data, 'base64').toString('utf-8');
  }

  if (!svgMarkup) {
    throw new Error('Nano Banana 3 did not return an image/svg+xml layered vector block.');
  }

  return { svgMarkup, previewPngDataUrl };
}
