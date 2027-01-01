import React, { useState } from 'react';
import { Check, Code2, Copy, Download, ExternalLink, Link2, X } from 'lucide-react';
import type { HeatmapSnapshotRecord } from '../lib/types';

interface ShareKitDrawerProps {
  open: boolean;
  onClose: () => void;
  snapshot: HeatmapSnapshotRecord | null;
  onDownloadPng: () => void;
  downloadingPng: boolean;
}

export const ShareKitDrawer: React.FC<ShareKitDrawerProps> = ({
  open,
  onClose,
  snapshot,
  onDownloadPng,
  downloadingPng,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open || !snapshot) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://applyos.me';
  const utmQuery = new URLSearchParams({
    utm_source: 'linkedin',
    utm_medium: 'organic_heatmap',
    utm_campaign: snapshot.params.utmCampaign || 'linkedin_hiring_signals',
    ...(snapshot.params.utmContent ? { utm_content: snapshot.params.utmContent } : {}),
  }).toString();

  const shareUrl = `${origin}/h/${snapshot.slug}?${utmQuery}`;
  const canonicalApplyOsUrl = `https://applyos.me/h/${snapshot.slug}?${utmQuery}`;

  const embedIframeSnippet = `<iframe src="${shareUrl}&embed=1" width="100%" height="${snapshot.params.format === 'portrait' ? '820' : '640'}" style="border:1px solid #e2e8f0;border-radius:12px;" loading="lazy" title="ApplyOS Hiring Signal Heatmap"></iframe>`;

  const embedBadgeSnippet = `<a href="${canonicalApplyOsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;font-family:sans-serif;font-size:13px;font-weight:600;color:#0f4c81;text-decoration:none;background:#ffffff;">ApplyOS Hiring Signal Benchmark (${snapshot.params.roleQuery || 'Market'}) &rarr;</a>`;

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-kit-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="share-kit-title" className="text-base font-semibold text-slate-900">
              LinkedIn Share Kit
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono">
              /h/{snapshot.slug}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Share Kit"
            className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* 1. One-click PNG Download */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">1. Infographic PNG</h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {snapshot.params.format === 'portrait' ? '1080×1350' : '1200×627'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Server-rendered crisp vector PNG with ApplyOS branding, zero clipped labels, and methodology footer.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onDownloadPng}
                disabled={downloadingPng}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-60 transition-colors"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                {downloadingPng ? 'Exporting PNG…' : 'Download PNG'}
              </button>
              <a
                href={`/api/heatmaps/${encodeURIComponent(snapshot.id)}/png`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                Raw PNG
              </a>
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* 2. Shareable Public URL */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">2. Shareable Landing Page</h3>
              <a
                href={`/h/${snapshot.slug}`}
                className="text-xs font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
              >
                Open Page
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                aria-label="Shareable public URL"
                value={shareUrl}
                className="flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800"
              />
              <button
                type="button"
                onClick={() => copyText('url', shareUrl)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedKey === 'url' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'url' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* 3. LinkedIn Caption */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">3. LinkedIn Post Caption</h3>
              <button
                type="button"
                onClick={() => copyText('caption', snapshot.takeaways.linkedinDraft)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
              >
                {copiedKey === 'caption' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Caption
                  </>
                )}
              </button>
            </div>
            <textarea
              readOnly
              rows={6}
              aria-label="LinkedIn post caption"
              value={snapshot.takeaways.linkedinDraft}
              className="w-full rounded-md border border-slate-300 bg-slate-50 p-3 text-xs text-slate-800 leading-relaxed"
            />
          </section>

          <hr className="border-slate-200" />

          {/* 4. Embeddable iframe & Badge */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">4. Embed & ApplyOS Backlink</h3>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">Responsive iframe</span>
                <button
                  type="button"
                  onClick={() => copyText('iframe', embedIframeSnippet)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                >
                  {copiedKey === 'iframe' ? <Check className="w-3 h-3 text-emerald-600" /> : <Code2 className="w-3 h-3" />}
                  {copiedKey === 'iframe' ? 'Copied' : 'Copy iframe'}
                </button>
              </div>
              <pre className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[11px] font-mono text-slate-700 overflow-x-auto">
                {embedIframeSnippet}
              </pre>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">ApplyOS Badge Link</span>
                <button
                  type="button"
                  onClick={() => copyText('badge', embedBadgeSnippet)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                >
                  {copiedKey === 'badge' ? <Check className="w-3 h-3 text-emerald-600" /> : <Code2 className="w-3 h-3" />}
                  {copiedKey === 'badge' ? 'Copied' : 'Copy Badge'}
                </button>
              </div>
              <pre className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[11px] font-mono text-slate-700 overflow-x-auto">
                {embedBadgeSnippet}
              </pre>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
