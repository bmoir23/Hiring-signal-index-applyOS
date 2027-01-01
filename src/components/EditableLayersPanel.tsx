import React, { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, Layers, Palette, Type, Wand2 } from 'lucide-react';
import type { HeatmapSnapshotRecord } from '../lib/types';

interface EditableLayersPanelProps {
  snapshot: HeatmapSnapshotRecord | null;
}

interface ParsedLayer {
  index: number;
  id: string;
  label: string;
  visible: boolean;
}

interface ParsedTextNode {
  index: number;
  value: string;
}

function parseSvgStructure(svgMarkup: string): {
  layers: ParsedLayer[];
  texts: ParsedTextNode[];
} {
  if (!svgMarkup || typeof window === 'undefined') {
    return { layers: [], texts: [] };
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return { layers: [], texts: [] };

  // Direct top-level <g> layers (or nested <g> if only one wrapper exists)
  let groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
  if (groups.length === 1) {
    const inner = Array.from(groups[0].children).filter((el) => el.tagName.toLowerCase() === 'g');
    if (inner.length > 1) groups = inner;
  }

  const layers: ParsedLayer[] = groups.map((g, idx) => ({
    index: idx,
    id: g.getAttribute('id') || `layer_${idx + 1}`,
    label: (g.getAttribute('id') || `Layer ${idx + 1}`).replace(/[_-]+/g, ' '),
    visible: g.getAttribute('display') !== 'none' && g.getAttribute('opacity') !== '0',
  }));

  const textEls = Array.from(svgEl.querySelectorAll('text'));
  const texts: ParsedTextNode[] = textEls
    .map((el, idx) => ({
      index: idx,
      value: el.textContent?.trim() ?? '',
    }))
    .filter((t) => t.value.length > 0);

  return { layers, texts };
}

function applySvgEdits(
  baseSvg: string,
  layerOrder: number[],
  hiddenLayerIds: Set<string>,
  textOverrides: Record<number, string>,
  accentColor: string | null,
): string {
  if (!baseSvg || typeof window === 'undefined') return '';
  const sanitizedBase = DOMPurify.sanitize(baseSvg, { USE_PROFILES: { svg: true } });
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitizedBase, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return sanitizedBase;

  svgEl.setAttribute('width', '100%');
  svgEl.removeAttribute('height');
  svgEl.style.maxHeight = '520px';

  // Apply layer visibility & order
  let container: Element = svgEl;
  let groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
  if (groups.length === 1) {
    const inner = Array.from(groups[0].children).filter((el) => el.tagName.toLowerCase() === 'g');
    if (inner.length > 1) {
      container = groups[0];
      groups = inner;
    }
  }

  if (groups.length > 0 && layerOrder.length === groups.length) {
    const ordered = layerOrder.map((origIdx) => groups[origIdx]).filter(Boolean);
    for (const g of ordered) {
      const id = g.getAttribute('id') || '';
      if (hiddenLayerIds.has(id)) {
        g.setAttribute('display', 'none');
      } else {
        g.removeAttribute('display');
      }
      container.appendChild(g);
    }
  } else {
    groups.forEach((g, idx) => {
      const id = g.getAttribute('id') || `layer_${idx + 1}`;
      if (hiddenLayerIds.has(id)) g.setAttribute('display', 'none');
      else g.removeAttribute('display');
    });
  }

  // Apply live text copy edits
  const textEls = Array.from(svgEl.querySelectorAll('text'));
  textEls.forEach((el, idx) => {
    if (typeof textOverrides[idx] === 'string') {
      el.textContent = textOverrides[idx];
    }
  });

  // Apply accent color override to primary non-neutral shapes if user selected a swatch
  if (accentColor) {
    const shapes = Array.from(svgEl.querySelectorAll('rect, circle, path, polygon'));
    shapes.forEach((shape) => {
      const fill = (shape.getAttribute('fill') || '').toLowerCase();
      if (
        fill &&
        fill !== 'none' &&
        !['#fff', '#ffffff', '#000', '#000000', '#f8fafc', '#f1f5f9', '#0f172a', '#0b1120'].includes(fill)
      ) {
        shape.setAttribute('fill', accentColor);
      }
    });
  }

  const serialized = new XMLSerializer().serializeToString(svgEl);
  return DOMPurify.sanitize(serialized, { USE_PROFILES: { svg: true } });
}

export const EditableLayersPanel: React.FC<EditableLayersPanelProps> = ({ snapshot }) => {
  const defaultHeadline = snapshot?.takeaways.headline || 'Remote Engineering Hiring Signals';
  const defaultScope = snapshot
    ? `${snapshot.params.industry} · ${snapshot.params.workMode} · n=${snapshot.sampleSize}`
    : 'AI & DevTools · Remote · Public Benchmark';
  const defaultMetric = snapshot
    ? `Avg Ghost Risk ${snapshot.matrix.averagesByIndicator.ghost_risk_index.displayValue}/100 · Pay Transparency ${snapshot.matrix.averagesByIndicator.comp_transparency.displayValue}`
    : 'Direct ATS funnels show 2.4x faster response velocity';

  const [headline, setHeadline] = useState(defaultHeadline);
  const [scopeSummary, setScopeSummary] = useState(defaultScope);
  const [topMetricText, setTopMetricText] = useState(defaultMetric);
  const [stylePrompt, setStylePrompt] = useState(
    'Swiss editorial infographic, clean architectural grid, deep cobalt accent (#0F4C81) on crisp off-white paper canvas',
  );
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:5' | '1:1'>('16:9');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rawSvg, setRawSvg] = useState<string>('');
  const [layerOrder, setLayerOrder] = useState<number[]>([]);
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(new Set());
  const [textOverrides, setTextOverrides] = useState<Record<number, string>>({});
  const [accentOverride, setAccentOverride] = useState<string | null>(null);

  const parsed = useMemo(() => parseSvgStructure(rawSvg), [rawSvg]);

  const renderedSvg = useMemo(
    () => applySvgEdits(rawSvg, layerOrder, hiddenLayers, textOverrides, accentOverride),
    [rawSvg, layerOrder, hiddenLayers, textOverrides, accentOverride],
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const resp = await fetch('/api/layers/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          headline: headline.trim(),
          scopeSummary: scopeSummary.trim(),
          topMetricText: topMetricText.trim(),
          stylePrompt: stylePrompt.trim(),
          aspectRatio,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `SVG generation failed (HTTP ${resp.status})`);
      }

      const safeSvg = DOMPurify.sanitize(String(data.svgMarkup || ''), {
        USE_PROFILES: { svg: true },
      });
      const struct = parseSvgStructure(safeSvg);
      setRawSvg(safeSvg);
      setLayerOrder(struct.layers.map((l) => l.index));
      setHiddenLayers(new Set());
      setTextOverrides({});
      setAccentOverride(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate editable SVG layers.');
    } finally {
      setGenerating(false);
    }
  };

  const toggleLayerVisibility = (layerId: string) => {
    setHiddenLayers((prev) => {
      const next = new Set(prev);
      if (next.has(layerId)) next.delete(layerId);
      else next.add(layerId);
      return next;
    });
  };

  const moveLayer = (pos: number, delta: -1 | 1) => {
    const target = pos + delta;
    if (target < 0 || target >= layerOrder.length) return;
    const copy = [...layerOrder];
    const [moved] = copy.splice(pos, 1);
    copy.splice(target, 0, moved);
    setLayerOrder(copy);
  };

  const handleExportSvg = () => {
    if (!renderedSvg) return;
    const blob = new Blob([renderedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `applyos-layered-graphic.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const SWATCHES = [
    { label: 'Original', hex: null },
    { label: 'Editorial Cobalt', hex: '#0f4c81' },
    { label: 'Signal Emerald', hex: '#047857' },
    { label: 'Warm Amber', hex: '#b45309' },
    { label: 'Crimson Alert', hex: '#b91c1c' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Editable SVG Layer Studio
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Generate a custom LinkedIn infographic companion visual with Nano Banana 3, then toggle and reorder vector layers, edit text live, restyle colors, and export crisp SVG.
          </p>
        </div>

        {renderedSvg && (
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export .SVG
          </button>
        )}
      </div>

      {/* Generation Controls */}
      <form
        onSubmit={handleGenerate}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="svg-headline" className="block text-xs font-medium text-slate-700">
              Visual Headline
            </label>
            <input
              id="svg-headline"
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              required
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="svg-scope" className="block text-xs font-medium text-slate-700">
              Scope Subheading
            </label>
            <input
              id="svg-scope"
              type="text"
              value={scopeSummary}
              onChange={(e) => setScopeSummary(e.target.value)}
              required
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="svg-aspect" className="block text-xs font-medium text-slate-700">
              Aspect Ratio
            </label>
            <select
              id="svg-aspect"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as '16:9' | '4:5' | '1:1')}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="16:9">16:9 LinkedIn Landscape</option>
              <option value="4:5">4:5 LinkedIn Portrait</option>
              <option value="1:1">1:1 Square Card</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="svg-metric" className="block text-xs font-medium text-slate-700">
              Highlight Stat Callout
            </label>
            <input
              id="svg-metric"
              type="text"
              value={topMetricText}
              onChange={(e) => setTopMetricText(e.target.value)}
              required
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="svg-style" className="block text-xs font-medium text-slate-700">
              Art Direction Prompt
            </label>
            <input
              id="svg-style"
              type="text"
              value={stylePrompt}
              onChange={(e) => setStylePrompt(e.target.value)}
              required
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={generating}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-60 transition-colors"
        >
          <Wand2 className="w-4 h-4" aria-hidden="true" />
          {generating ? 'Generating Layered SVG…' : 'Generate Editable SVG'}
        </button>
      </form>

      {/* Interactive Canvas + Layer/Text/Color Inspector */}
      {renderedSvg ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5">
            <div
              data-testid="editable-svg-canvas"
              className="w-full rounded-lg border border-slate-100 bg-slate-50 p-4 flex items-center justify-center overflow-hidden"
              dangerouslySetInnerHTML={{ __html: renderedSvg }}
            />
          </div>

          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
            {/* Layer visibility & reordering */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Layers className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                Vector Layers ({parsed.layers.length})
              </div>
              {parsed.layers.length === 0 ? (
                <p className="text-xs text-slate-500">No grouped &lt;g&gt; layers detected.</p>
              ) : (
                <ul className="space-y-1.5">
                  {layerOrder.map((origIdx, pos) => {
                    const layer = parsed.layers[origIdx];
                    if (!layer) return null;
                    const isHidden = hiddenLayers.has(layer.id);
                    return (
                      <li
                        key={layer.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => toggleLayerVisibility(layer.id)}
                          aria-label={`${isHidden ? 'Show' : 'Hide'} ${layer.label}`}
                          className="inline-flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          {isHidden ? (
                            <EyeOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 text-[#0F4C81] shrink-0" />
                          )}
                          <span className={isHidden ? 'text-slate-400 line-through truncate' : 'text-slate-800 truncate'}>
                            {layer.label}
                          </span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveLayer(pos, -1)}
                            disabled={pos === 0}
                            aria-label={`Move ${layer.label} up`}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveLayer(pos, 1)}
                            disabled={pos === layerOrder.length - 1}
                            aria-label={`Move ${layer.label} down`}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Accent Color Swatches */}
            <section className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Palette className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                Accent Palette Override
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SWATCHES.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setAccentOverride(s.hex)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${
                      accentOverride === s.hex
                        ? 'border-blue-700 bg-blue-50 text-blue-950'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {s.hex && (
                      <span
                        className="w-2.5 h-2.5 rounded-xs"
                        style={{ backgroundColor: s.hex }}
                        aria-hidden="true"
                      />
                    )}
                    {s.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Live <text> Editing */}
            {parsed.texts.length > 0 && (
              <section className="space-y-2 border-t border-slate-100 pt-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Type className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  Edit SVG Copy Live
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {parsed.texts.slice(0, 10).map((t) => (
                    <input
                      key={t.index}
                      type="text"
                      aria-label={`Edit text node ${t.index + 1}`}
                      value={textOverrides[t.index] ?? t.value}
                      onChange={(e) =>
                        setTextOverrides((prev) => ({ ...prev, [t.index]: e.target.value }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">No layered SVG generated yet</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click Generate Editable SVG above to create a sanitized, multi-layer vector graphic you can customize and download for LinkedIn carousels.
          </p>
        </div>
      )}
    </div>
  );
};
