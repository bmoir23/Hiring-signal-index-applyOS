import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { Resvg } from '@resvg/resvg-js';
import {
  deleteUserSnapshot,
  findCachedSnapshotBySignature,
  getOrCreateUser,
  getSnapshotBySlugOrId,
  listRecentSnapshots,
  listUserSnapshots,
  saveSnapshot,
} from './src/db/store.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { aggregatePostingsForScope } from './src/server/firecrawl.ts';
import {
  evaluatePostingWithDecisions,
  generateEditableLayeredSvg,
  generateGeminiTakeaways,
  pollDeepMarketResearch,
  startDeepMarketResearch,
} from './src/server/gemini.ts';
import { createRateLimiter } from './src/server/rateLimit.ts';
import {
  buildDeterministicTakeaways,
  buildSlugFromParams,
  computeQuerySignature,
  computeSignalMatrix,
  sanitizeParams,
} from './src/lib/scoring.ts';
import { renderInfographicSvg } from './src/lib/infographicSvg.ts';

const PORT = 3000;
const SNAPSHOT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 min TTL per query signature

const generateBodySchema = z.object({
  roleQuery: z.string().max(80).optional(),
  industry: z.string().max(60).optional(),
  workMode: z.enum(['all', 'remote', 'hybrid', 'onsite']).optional(),
  companyAtsFilter: z.string().max(60).optional(),
  indicators: z.array(z.string()).min(1).max(8).optional(),
  format: z.enum(['landscape', 'portrait']).optional(),
  theme: z.enum(['paper_editorial', 'obsidian_slate', 'cobalt_ledger']).optional(),
  utmCampaign: z.string().max(48).optional(),
  utmContent: z.string().max(48).optional(),
  bypassCache: z.boolean().optional(),
  useAiSummary: z.boolean().optional(),
});

const decisionBodySchema = z.object({
  title: z.string().min(2).max(120),
  company: z.string().min(1).max(80),
  ats: z.string().min(1).max(40),
  postingText: z.string().min(15).max(4000),
});

const researchStartSchema = z.object({
  roleQuery: z.string().max(80).optional().default('Software Engineer'),
  industry: z.string().max(60).optional().default('AI & DevTools'),
  workMode: z.string().max(20).optional().default('remote'),
  focusPrompt: z.string().max(400).optional(),
});

const layersGenerateSchema = z.object({
  headline: z.string().min(3).max(120),
  scopeSummary: z.string().min(3).max(160),
  topMetricText: z.string().min(2).max(160),
  stylePrompt: z.string().min(3).max(300),
  aspectRatio: z.enum(['16:9', '4:5', '1:1']).default('16:9'),
});

// Track research interaction IDs created by this server session
const activeResearchIds = new Set<string>();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const heatmapLimiter = createRateLimiter({
    keyPrefix: 'hm_gen',
    maxRequests: 30,
    windowMs: 60 * 1000,
  });
  const aiLimiter = createRateLimiter({
    keyPrefix: 'ai_ops',
    maxRequests: 15,
    windowMs: 60 * 1000,
  });

  // 1. POST /api/heatmaps/generate
  app.post('/api/heatmaps/generate', heatmapLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = generateBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid heatmap parameters.', details: parsed.error.flatten() });
        return;
      }

      const params = sanitizeParams(parsed.data as Record<string, unknown>);
      const querySignature = computeQuerySignature(params);

      // TTL cache check (skip when user explicitly bypasses cache or wants fresh Gemini narrative)
      if (!parsed.data.bypassCache && !parsed.data.useAiSummary) {
        try {
          const cached = await findCachedSnapshotBySignature(querySignature, SNAPSHOT_CACHE_TTL_MS);
          if (cached) {
            res.json(cached);
            return;
          }
        } catch (cacheErr) {
          console.warn('Cache check skipped:', cacheErr);
        }
      }

      const { postings, sourceMode } = await aggregatePostingsForScope(params, querySignature);
      const matrix = computeSignalMatrix(postings, params, sourceMode);
      const slugSuffix = crypto.randomBytes(3).toString('hex');
      const slug = buildSlugFromParams(params, slugSuffix);

      let takeaways = buildDeterministicTakeaways(matrix, params, slug);

      // Run Gemini Helium executive summarizer when matrix has sufficient sample size & AI summary requested
      if (!matrix.insufficientSample && parsed.data.useAiSummary !== false) {
        try {
          takeaways = await generateGeminiTakeaways(matrix, params, slug);
        } catch (aiErr) {
          const errMsg = aiErr instanceof Error ? aiErr.message : 'Gemini summary unavailable';
          console.error('Gemini takeaways generation failed:', aiErr);
          takeaways = buildDeterministicTakeaways(
            matrix,
            params,
            slug,
            `AI summary skipped: ${errMsg}`,
          );
        }
      }

      let dbUserId: number | null = null;
      if (req.user?.uid) {
        try {
          const u = await getOrCreateUser(req.user.uid, req.user.email ?? '');
          dbUserId = u?.id ?? null;
        } catch (userErr) {
          console.warn('User sync skipped:', userErr);
        }
      }

      const saved = await saveSnapshot({
        slug,
        querySignature,
        params,
        matrix,
        takeaways,
        sourceMode,
        sampleSize: matrix.totalSampleSize,
        userId: dbUserId,
        ownerUid: req.user?.uid,
      });

      res.json(saved);
    } catch (error) {
      console.error('POST /api/heatmaps/generate error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to generate hiring signal heatmap.',
      });
    }
  });

  // 2. GET /api/heatmaps/:id/png — Crisp server-side SVG-to-PNG Infographic Export
  app.get('/api/heatmaps/:id/png', async (req, res) => {
    try {
      const idOrSlug = String(req.params.id || '').trim();
      if (!idOrSlug || idOrSlug.length > 100) {
        res.status(400).json({ error: 'Invalid heatmap identifier.' });
        return;
      }

      const snapshot = await getSnapshotBySlugOrId(idOrSlug);
      if (!snapshot) {
        res.status(404).json({ error: 'Heatmap snapshot not found.' });
        return;
      }

      const svg = renderInfographicSvg({
        params: snapshot.params,
        matrix: snapshot.matrix,
        takeaways: snapshot.takeaways,
        slug: snapshot.slug,
      });

      const resvg = new Resvg(svg, {
        fitTo: {
          mode: 'width',
          value: snapshot.params.format === 'portrait' ? 1080 : 1200,
        },
        font: {
          loadSystemFonts: true,
        },
      });
      const pngData = resvg.render();
      const pngBuffer = pngData.asPng();

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=300');
      if (req.query['download'] === '1') {
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="applyos-${snapshot.slug}.png"`,
        );
      }
      res.send(pngBuffer);
    } catch (error) {
      console.error('GET /api/heatmaps/:id/png error:', error);
      res.status(500).json({ error: 'Failed to render PNG infographic.' });
    }
  });

  // 3. GET /api/heatmaps/:slugOrId
  app.get('/api/heatmaps/:slugOrId', async (req, res) => {
    try {
      const key = String(req.params.slugOrId || '').trim();
      const snapshot = await getSnapshotBySlugOrId(key);
      if (!snapshot) {
        res.status(404).json({ error: 'Heatmap snapshot not found.' });
        return;
      }
      res.json(snapshot);
    } catch (error) {
      console.error('GET /api/heatmaps/:slugOrId error:', error);
      res.status(500).json({ error: 'Failed to load heatmap snapshot.' });
    }
  });

  // 4. GET /api/snapshots (recent gallery) & /api/my-snapshots (authenticated user library)
  app.get('/api/snapshots', async (_req, res) => {
    try {
      const items = await listRecentSnapshots(10);
      res.json({ snapshots: items });
    } catch (error) {
      console.error('GET /api/snapshots error:', error);
      res.status(500).json({ error: 'Failed to load recent snapshots.' });
    }
  });

  app.get('/api/my-snapshots', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      await getOrCreateUser(uid, email);
      const items = await listUserSnapshots(uid, 20);
      res.json({ snapshots: items });
    } catch (error) {
      console.error('GET /api/my-snapshots error:', error);
      res.status(500).json({ error: 'Failed to load saved snapshots.' });
    }
  });

  app.delete('/api/my-snapshots/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const deleted = await deleteUserSnapshot(req.user!.uid, String(req.params.id));
      if (!deleted) {
        res.status(404).json({ error: 'Snapshot not found or not owned by user.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('DELETE /api/my-snapshots/:id error:', error);
      res.status(500).json({ error: 'Failed to delete snapshot.' });
    }
  });

  // 5. POST /api/decisions/evaluate — Gemini Decision 2 (`gemini-decision-2`) calibrated scorer
  app.post('/api/decisions/evaluate', aiLimiter, async (req, res) => {
    try {
      const parsed = decisionBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Provide a job title, company, ATS, and posting text (min 15 chars).' });
        return;
      }
      const evaluation = await evaluatePostingWithDecisions(parsed.data);
      res.json(evaluation);
    } catch (error) {
      console.error('POST /api/decisions/evaluate error:', error);
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Gemini Decision 2 evaluation failed.',
      });
    }
  });

  // 6. POST /api/research/start & GET /api/research/:id — Deep Research (`deep-research-preview-04-2026`)
  app.post('/api/research/start', aiLimiter, async (req, res) => {
    try {
      const parsed = researchStartSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid research parameters.' });
        return;
      }
      const started = await startDeepMarketResearch(parsed.data);
      activeResearchIds.add(started.interactionId);
      res.json(started);
    } catch (error) {
      console.error('POST /api/research/start error:', error);
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Failed to start Deep Research agent.',
      });
    }
  });

  app.get('/api/research/:id', async (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id || !activeResearchIds.has(id)) {
        res.status(404).json({ error: 'Research session not found.' });
        return;
      }
      const state = await pollDeepMarketResearch(id);
      res.json(state);
    } catch (error) {
      console.error('GET /api/research/:id error:', error);
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Failed to poll Deep Research progress.',
      });
    }
  });

  // 7. POST /api/layers/generate — Nano Banana 3 (`gemini-nano-banana-3`) Editable Layered SVG
  app.post('/api/layers/generate', aiLimiter, async (req, res) => {
    try {
      const parsed = layersGenerateSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid SVG layer generation request.' });
        return;
      }
      const generated = await generateEditableLayeredSvg(parsed.data);
      res.json(generated);
    } catch (error) {
      console.error('POST /api/layers/generate error:', error);
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Failed to generate layered SVG with Nano Banana 3.',
      });
    }
  });

  // Vite middleware (dev) or static production dist
  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ApplyOS Hiring Signal Heatmap server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
