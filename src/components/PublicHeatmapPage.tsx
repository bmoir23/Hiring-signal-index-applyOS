import React from 'react';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { HeatmapCanvas } from './HeatmapCanvas';
import type { HeatmapSnapshotRecord } from '../lib/types';

interface PublicHeatmapPageProps {
  slug: string;
  snapshot: HeatmapSnapshotRecord | null;
  loading: boolean;
  error: string | null;
  onCustomizeInStudio: (snap: HeatmapSnapshotRecord) => void;
  onBackToStudio: () => void;
  onOpenShareKit: () => void;
  onDownloadPng: () => void;
  downloadingPng: boolean;
}

export const PublicHeatmapPage: React.FC<PublicHeatmapPageProps> = ({
  slug,
  snapshot,
  loading,
  error,
  onCustomizeInStudio,
  onBackToStudio,
  onOpenShareKit,
  onDownloadPng,
  downloadingPng,
}) => {
  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToStudio}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Generator Studio
          </button>
          <p className="text-xs font-mono text-slate-500">
            Published Snapshot · applyos.me/h/{slug}
          </p>
        </div>

        {snapshot && (
          <button
            type="button"
            onClick={() => onCustomizeInStudio(snapshot)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3d68] transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            Customize in Studio
          </button>
        )}
      </div>

      <HeatmapCanvas
        snapshot={snapshot}
        loading={loading}
        error={error}
        onBroadenFilters={onBackToStudio}
        onOpenShareKit={onOpenShareKit}
        onDownloadPng={onDownloadPng}
        downloadingPng={downloadingPng}
        isPublicView
      />

      <section className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">
            Stop applying blindly to stale or ghost requisitions.
          </h2>
          <p className="text-sm text-slate-600">
            ApplyOS tracks public ATS responsiveness, pay transparency, and direct application paths across thousands of roles.
          </p>
        </div>
        <a
          href={`https://applyos.me/?utm_source=heatmap_landing&utm_campaign=${snapshot?.params.utmCampaign || 'organic'}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          Explore ApplyOS
        </a>
      </section>
    </main>
  );
};
