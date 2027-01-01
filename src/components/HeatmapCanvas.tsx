import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, Download, ExternalLink, Info, RefreshCw, Share2 } from 'lucide-react';
import { getCellColorHex } from '../lib/scoring';
import {
  INDICATOR_MAP,
  type HeatmapCell,
  type HeatmapSnapshotRecord,
} from '../lib/types';
import { cn } from '../lib/cn';

interface HeatmapCanvasProps {
  snapshot: HeatmapSnapshotRecord | null;
  loading: boolean;
  error: string | null;
  onBroadenFilters: () => void;
  onOpenShareKit: () => void;
  onDownloadPng: () => void;
  downloadingPng: boolean;
  onRegenerateAi?: () => void;
  isPublicView?: boolean;
}

export const HeatmapCanvas: React.FC<HeatmapCanvasProps> = ({
  snapshot,
  loading,
  error,
  onBroadenFilters,
  onOpenShareKit,
  onDownloadPng,
  downloadingPng,
  onRegenerateAi,
  isPublicView = false,
}) => {
  const [hoveredCell, setHoveredCell] = useState<{
    cell: HeatmapCell;
    rowLabel: string;
  } | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const handleCopyCaption = async () => {
    if (!snapshot) return;
    try {
      await navigator.clipboard.writeText(snapshot.takeaways.linkedinDraft);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading hiring signal heatmap">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 animate-pulse">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2 w-2/3">
              <div className="h-6 bg-slate-200 rounded w-3/4" />
              <div className="h-4 bg-slate-100 rounded w-1/2" />
            </div>
            <div className="h-10 w-36 bg-slate-100 rounded-md" />
          </div>
          <div className="space-y-2.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="grid grid-cols-7 gap-2">
                <div className="h-14 bg-slate-100 rounded-md col-span-1" />
                {[1, 2, 3, 4, 5, 6].map((c) => (
                  <div key={c} className="h-14 bg-slate-100 rounded-md" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50/70 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-red-900">Unable to generate heatmap</h3>
          <p className="text-sm text-red-800">{error}</p>
        </div>
        <button
          type="button"
          onClick={onBroadenFilters}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 text-white hover:bg-red-800 whitespace-nowrap shrink-0"
        >
          Reset Filters
        </button>
      </div>
    );
  }

  if (!snapshot) return null;

  const { params, matrix, takeaways, slug } = snapshot;

  // Empty / Low-sample Guardrail
  if (matrix.insufficientSample) {
    return (
      <div
        data-testid="insufficient-sample-state"
        className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-4 max-w-2xl mx-auto my-8"
      >
        <div className="w-11 h-11 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-lg font-semibold text-slate-900">
            Insufficient sample size—broaden filters
          </h3>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            {matrix.insufficientReason}
          </p>
        </div>
        <div className="text-xs font-mono text-slate-500 tabular-nums">
          Matched n={matrix.totalSampleSize} postings · Minimum threshold n=5 required for benchmark integrity
        </div>
        <div className="pt-2">
          <button
            type="button"
            onClick={onBroadenFilters}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c3d68] transition-colors"
          >
            Broaden Filters
          </button>
        </div>
      </div>
    );
  }

  const isDarkTheme = params.theme === 'obsidian_slate';
  const isPortrait = params.format === 'portrait';
  const utmPath = `applyos.me/h/${slug}?utm_campaign=${params.utmCampaign || 'linkedin'}`;

  return (
    <div className="space-y-6">
      {/* Toolbar above Infographic Preview */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-mono tabular-nums font-medium text-slate-900">
            n={matrix.totalSampleSize} postings
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {matrix.overallConfidence.charAt(0).toUpperCase() + matrix.overallConfidence.slice(1)} confidence
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {params.format === 'portrait' ? 'LinkedIn Portrait (1080×1350)' : 'LinkedIn Landscape (1200×627)'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {matrix.sourceMode === 'firecrawl_live'
              ? 'Live Firecrawl + Benchmark'
              : matrix.sourceMode === 'cached_snapshot'
                ? 'Cached Snapshot'
                : 'Public Benchmark Corpus'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onDownloadPng}
            disabled={downloadingPng}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {downloadingPng ? 'Rendering PNG…' : 'Export PNG'}
          </button>
          {!isPublicView && (
            <a
              href={`/h/${slug}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              Public Link
            </a>
          )}
          <button
            type="button"
            onClick={onOpenShareKit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68] transition-colors whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            Share Kit
          </button>
        </div>
      </div>

      {/* Main LinkedIn Infographic Preview Surface */}
      <div
        data-testid="heatmap-infographic-frame"
        className={cn(
          'rounded-xl border overflow-hidden transition-colors relative mx-auto',
          isPortrait ? 'max-w-[680px]' : 'w-full',
          isDarkTheme
            ? 'bg-[#0B1120] border-slate-800 text-slate-50'
            : 'bg-white border-slate-200 text-slate-900',
        )}
        style={{
          backgroundImage: isDarkTheme
            ? 'linear-gradient(to right, rgba(30,41,59,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,41,59,0.35) 1px, transparent 1px)'
            : 'linear-gradient(to right, rgba(226,232,240,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(226,232,240,0.45) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      >
        <div className={cn('p-6 sm:p-7 space-y-6', loading && 'opacity-70 transition-opacity')}>
          {/* Infographic Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h1
                className={cn(
                  'text-xl sm:text-2xl font-bold tracking-tight [text-wrap:balance]',
                  isDarkTheme ? 'text-white' : 'text-slate-900',
                )}
              >
                {takeaways.headline}
              </h1>
              <p
                className={cn(
                  'text-xs sm:text-sm font-mono tabular-nums',
                  isDarkTheme ? 'text-slate-300' : 'text-slate-600',
                )}
              >
                {takeaways.subheadline}
              </p>
            </div>

            <div
              className={cn(
                'shrink-0 rounded-lg border px-3.5 py-2 flex items-center gap-3',
                isDarkTheme
                  ? 'bg-slate-900/90 border-slate-700'
                  : 'bg-slate-50/95 border-slate-200',
              )}
            >
              <div>
                <div
                  className={cn(
                    'text-sm font-bold tracking-tight leading-none',
                    isDarkTheme ? 'text-blue-400' : 'text-[#0F4C81]',
                  )}
                >
                  ApplyOS
                </div>
                <div
                  className={cn(
                    'text-[11px] font-mono mt-0.5',
                    isDarkTheme ? 'text-slate-400' : 'text-slate-500',
                  )}
                >
                  applyos.me
                </div>
              </div>
              <div
                className={cn(
                  'h-6 w-px',
                  isDarkTheme ? 'bg-slate-700' : 'bg-slate-200',
                )}
                aria-hidden="true"
              />
              <div
                className={cn(
                  'text-[11px] font-mono font-medium',
                  isDarkTheme ? 'text-slate-300' : 'text-slate-600',
                )}
              >
                Signal Index
              </div>
            </div>
          </div>

          {/* Matrix Table */}
          <div className="overflow-x-auto -mx-2 px-2">
            <table
              className="w-full border-separate border-spacing-1.5 min-w-[620px]"
              aria-label="Hiring signal matrix heatmap"
            >
              <thead>
                <tr>
                  <th
                    scope="col"
                    className={cn(
                      'text-left text-[11px] font-mono font-semibold pb-1.5 pl-1 w-[170px]',
                      isDarkTheme ? 'text-slate-400' : 'text-slate-500',
                    )}
                  >
                    {matrix.rowDimensionLabel}
                  </th>
                  {matrix.indicators.map((indId) => {
                    const meta = INDICATOR_MAP[indId];
                    return (
                      <th key={indId} scope="col" className="text-center pb-1.5 px-1">
                        <div
                          className={cn(
                            'text-xs font-semibold leading-tight',
                            isDarkTheme ? 'text-slate-100' : 'text-slate-900',
                          )}
                        >
                          {meta.shortLabel}
                        </div>
                        <div
                          className={cn(
                            'text-[10px] font-mono mt-0.5',
                            isDarkTheme ? 'text-slate-400' : 'text-slate-500',
                          )}
                        >
                          {meta.polarity === 'higher_worse'
                            ? 'Lower better'
                            : meta.polarity === 'higher_better'
                              ? 'Higher better'
                              : 'Mid-wk %'}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((row) => (
                  <tr key={row.key}>
                    <th
                      scope="row"
                      className={cn(
                        'text-left rounded-lg border px-3 py-2.5 font-normal align-middle',
                        isDarkTheme
                          ? 'bg-slate-900/90 border-slate-800'
                          : 'bg-white border-slate-200',
                      )}
                    >
                      <div
                        className={cn(
                          'text-sm font-semibold leading-tight',
                          isDarkTheme ? 'text-white' : 'text-slate-900',
                        )}
                      >
                        {row.label}
                      </div>
                      <div
                        className={cn(
                          'text-[11px] font-mono tabular-nums mt-0.5 flex items-center gap-1.5',
                          isDarkTheme ? 'text-slate-400' : 'text-slate-500',
                        )}
                      >
                        <span>n={row.sampleSize}</span>
                        {row.sampleSize < 5 && (
                          <span
                            title="Low sample size (n < 5) — interpret cautiously"
                            className="text-amber-600 font-semibold"
                          >
                            ! low n
                          </span>
                        )}
                      </div>
                    </th>
                    {row.cells.map((cell) => {
                      const colors = getCellColorHex(cell.indicatorId, cell.intensity, params.theme);
                      const isSelected =
                        hoveredCell?.cell.rowKey === cell.rowKey &&
                        hoveredCell?.cell.indicatorId === cell.indicatorId;
                      return (
                        <td key={`${row.key}-${cell.indicatorId}`} className="p-0 align-middle">
                          <button
                            type="button"
                            onMouseEnter={() => setHoveredCell({ cell, rowLabel: row.label })}
                            onFocus={() => setHoveredCell({ cell, rowLabel: row.label })}
                            onClick={() => setHoveredCell({ cell, rowLabel: row.label })}
                            aria-label={`${row.label}, ${INDICATOR_MAP[cell.indicatorId].label}: ${cell.displayValue}, sample size ${cell.sampleSize}`}
                            className={cn(
                              'w-full h-14 rounded-lg border px-2 flex flex-col items-center justify-center relative transition-transform focus:outline-none focus:ring-2 focus:ring-blue-600',
                              isSelected && 'scale-[1.03] ring-2 ring-blue-600/70',
                            )}
                            style={{
                              backgroundColor: colors.bg,
                              color: colors.text,
                              borderColor: colors.border,
                            }}
                          >
                            <span className="font-mono text-base font-semibold tabular-nums leading-none">
                              {cell.displayValue}
                            </span>
                            {cell.lowSampleWarning && (
                              <span
                                aria-hidden="true"
                                className="absolute top-1 right-1.5 text-[10px] font-mono font-bold"
                              >
                                !
                              </span>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Interactive Inspector Bar + Legend */}
          <div
            className={cn(
              'rounded-lg border px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs',
              isDarkTheme
                ? 'bg-slate-900/80 border-slate-800 text-slate-300'
                : 'bg-slate-50/90 border-slate-200 text-slate-700',
            )}
          >
            <div className="flex items-start gap-2 min-w-0">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" aria-hidden="true" />
              {hoveredCell ? (
                <div className="min-w-0">
                  <span className="font-semibold">
                    {hoveredCell.rowLabel} · {INDICATOR_MAP[hoveredCell.cell.indicatorId].label}:
                  </span>{' '}
                  <span>{hoveredCell.cell.detailText}</span>{' '}
                  <span className="opacity-75">
                    ({INDICATOR_MAP[hoveredCell.cell.indicatorId].caveat})
                  </span>
                </div>
              ) : (
                <span>
                  Hover or select any matrix cell to inspect sample size (n), confidence tier, and signal caveats.
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#dcfce7] border border-[#86efac]" aria-hidden="true" />
                Strong Signal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#fef3c7] border border-[#fcd34d]" aria-hidden="true" />
                Elevated Caution
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#fde8e8] border border-[#f8b4b4]" aria-hidden="true" />
                High Friction/Risk
              </span>
            </div>
          </div>

          {/* Optional Day-of-Week Posting Cadence Strip */}
          {params.indicators.includes('posting_cadence') && (
            <div
              className={cn(
                'rounded-lg border px-4 py-3 space-y-2',
                isDarkTheme
                  ? 'bg-slate-900/75 border-slate-800'
                  : 'bg-white border-slate-200',
              )}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Posting Cadence by Day of Week</span>
                <span className="font-mono text-[11px] opacity-70 tabular-nums">
                  Peak Tue–Thu share: {matrix.averagesByIndicator.posting_cadence.displayValue}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-2 items-end pt-1">
                {matrix.cadenceByDay.map((d) => {
                  const barHeight = Math.max(6, Math.round((d.sharePct / 40) * 44));
                  return (
                    <div key={d.day} className="flex flex-col items-center gap-1">
                      <span className="text-[10px] font-mono tabular-nums opacity-75">
                        {d.sharePct}%
                      </span>
                      <div className="w-full h-11 flex items-end justify-center">
                        <div
                          className={cn(
                            'w-full max-w-[36px] rounded-t-sm',
                            d.day === 'Tue' || d.day === 'Wed' || d.day === 'Thu'
                              ? 'bg-[#0F4C81]'
                              : isDarkTheme
                                ? 'bg-slate-700'
                                : 'bg-slate-300',
                          )}
                          style={{ height: `${Math.min(44, barHeight)}px` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono">{d.day}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Portrait Mode Inline Takeaways */}
          {isPortrait && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold">Key Signal Takeaways</div>
              {takeaways.takeaways.map((item, idx) => (
                <div
                  key={idx}
                  className={cn(
                    'rounded-lg border px-3.5 py-2.5 flex items-start gap-3 text-xs leading-relaxed',
                    isDarkTheme
                      ? 'bg-slate-900/80 border-slate-800 text-slate-200'
                      : 'bg-white border-slate-200 text-slate-700',
                  )}
                >
                  <span className="font-mono font-semibold text-blue-600 tabular-nums shrink-0">
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          )}

          {/* Methodology Disclaimer & UTM Footer */}
          <footer
            className={cn(
              'pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono',
              isDarkTheme
                ? 'border-slate-800 text-slate-400'
                : 'border-slate-200 text-slate-500',
            )}
          >
            <span>
              Public Signal Estimates (! = n&lt;5 low-sample caution) · Not verified private ATS telemetry.
            </span>
            <span
              className={cn(
                'font-semibold shrink-0',
                isDarkTheme ? 'text-blue-400' : 'text-[#0F4C81]',
              )}
            >
              {utmPath}
            </span>
          </footer>
        </div>
      </div>

      {/* Executive Takeaways & Ready-to-Paste LinkedIn Draft */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                3 Headline Takeaways
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>
                  {takeaways.generatedBy === 'gemini-helium'
                    ? 'Gemini Helium Summary'
                    : 'Deterministic Summary'}
                </span>
                {onRegenerateAi && (
                  <button
                    type="button"
                    onClick={onRegenerateAi}
                    disabled={loading}
                    className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-medium whitespace-nowrap"
                  >
                    <RefreshCw className={cn('w-3 h-3', loading && 'animate-spin')} aria-hidden="true" />
                    Refresh
                  </button>
                )}
              </div>
            </div>

            {takeaways.aiWarning && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {takeaways.aiWarning}
              </div>
            )}

            <ol className="space-y-3">
              {takeaways.takeaways.map((line, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                  <span className="font-mono text-xs font-semibold text-[#0F4C81] mt-0.5 tabular-nums shrink-0">
                    0{i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>

          <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
            {matrix.methodologyNote}
          </p>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              LinkedIn Post Draft
            </h2>
            <button
              type="button"
              onClick={handleCopyCaption}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {copiedCaption ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy Draft
                </>
              )}
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50 rounded-lg border border-slate-200 p-3.5 flex-1 overflow-auto max-h-60">
            {takeaways.linkedinDraft}
          </pre>
        </section>
      </div>
    </div>
  );
};
