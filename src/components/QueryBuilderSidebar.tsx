import React from 'react';
import { RefreshCw, RotateCcw, LogIn, LogOut, Trash2, ExternalLink } from 'lucide-react';
import {
  ATS_FILTER_OPTIONS,
  INDICATORS,
  INDUSTRY_OPTIONS,
  ROLE_PRESETS,
  type HeatmapParams,
  type HeatmapSnapshotRecord,
  type HeatmapThemeId,
  type IndicatorId,
  type InfographicFormat,
  type WorkMode,
} from '../lib/types';
import { cn } from '../lib/cn';

interface QueryBuilderSidebarProps {
  params: HeatmapParams;
  onChange: (next: HeatmapParams) => void;
  onGenerate: (opts?: { useAiSummary?: boolean; bypassCache?: boolean }) => void;
  onBroaden: () => void;
  loading: boolean;
  user: { uid: string; email: string | null; displayName: string | null } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  savedSnapshots: HeatmapSnapshotRecord[];
  onLoadSnapshot: (snap: HeatmapSnapshotRecord) => void;
  onDeleteSnapshot?: (id: string) => void;
  canDeleteSaved: boolean;
}

const WORK_MODES: Array<{ value: WorkMode; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'Onsite' },
];

const THEMES: Array<{ value: HeatmapThemeId; label: string; swatch: string }> = [
  { value: 'paper_editorial', label: 'Paper', swatch: 'bg-white border-slate-300' },
  { value: 'obsidian_slate', label: 'Obsidian', swatch: 'bg-slate-900 border-slate-700' },
  { value: 'cobalt_ledger', label: 'Cobalt', swatch: 'bg-blue-700 border-blue-800' },
];

export const QueryBuilderSidebar: React.FC<QueryBuilderSidebarProps> = ({
  params,
  onChange,
  onGenerate,
  onBroaden,
  loading,
  user,
  onSignIn,
  onSignOut,
  savedSnapshots,
  onLoadSnapshot,
  onDeleteSnapshot,
  canDeleteSaved,
}) => {
  const toggleIndicator = (id: IndicatorId) => {
    const exists = params.indicators.includes(id);
    if (exists && params.indicators.length === 1) return; // keep at least 1 indicator
    const next = exists
      ? params.indicators.filter((x) => x !== id)
      : [...params.indicators, id];
    onChange({ ...params, indicators: next });
  };

  return (
    <aside
      aria-label="Heatmap query builder"
      className="w-full lg:w-[320px] xl:w-[340px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col lg:sticky lg:top-[61px] lg:h-[calc(100vh-61px)]"
    >
      <div className="p-5 space-y-6 flex-1 overflow-y-auto">
        {/* Section 1: Scope */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">1. Market Scope</h2>
            <button
              type="button"
              onClick={onBroaden}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="role-query-input" className="block text-xs font-medium text-slate-700">
              Role Query
            </label>
            <input
              id="role-query-input"
              type="text"
              value={params.roleQuery}
              onChange={(e) => onChange({ ...params, roleQuery: e.target.value })}
              placeholder="e.g. Software Engineer, Product Manager"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {ROLE_PRESETS.slice(0, 4).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChange({ ...params, roleQuery: preset })}
                  className={cn(
                    'text-[11px] px-2 py-1 rounded border transition-colors whitespace-nowrap',
                    params.roleQuery === preset
                      ? 'border-blue-700 bg-blue-50 text-blue-900 font-medium'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900',
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="industry-select" className="block text-xs font-medium text-slate-700">
              Industry Segment
            </label>
            <select
              id="industry-select"
              value={params.industry}
              onChange={(e) => onChange({ ...params, industry: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              {INDUSTRY_OPTIONS.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Work Mode</span>
            <div
              role="group"
              aria-label="Work Mode"
              className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-100"
            >
              {WORK_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => onChange({ ...params, workMode: m.value })}
                  aria-pressed={params.workMode === m.value}
                  className={cn(
                    'py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap',
                    params.workMode === m.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ats-filter-input" className="block text-xs font-medium text-slate-700">
              Company or ATS Filter <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="ats-filter-input"
              type="text"
              value={params.companyAtsFilter}
              onChange={(e) => onChange({ ...params, companyAtsFilter: e.target.value })}
              placeholder="e.g. Ashby, Greenhouse, Workday"
              list="ats-options-datalist"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
            <datalist id="ats-options-datalist">
              {ATS_FILTER_OPTIONS.filter(Boolean).map((ats) => (
                <option key={ats} value={ats} />
              ))}
            </datalist>
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* Section 2: Signal Indicators */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">2. Hiring Indicators</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {params.indicators.length}/{INDICATORS.length}
            </span>
          </div>

          <div className="space-y-1.5">
            {INDICATORS.map((ind) => {
              const checked = params.indicators.includes(ind.id);
              return (
                <label
                  key={ind.id}
                  className={cn(
                    'flex items-start gap-2.5 rounded-md border px-2.5 py-2 cursor-pointer transition-colors',
                    checked
                      ? 'border-blue-200 bg-blue-50/60'
                      : 'border-slate-200 bg-white hover:border-slate-300',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleIndicator(ind.id)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 leading-snug">
                      {ind.label}
                    </div>
                    <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      {ind.description}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* Section 3: LinkedIn Export Format, Theme & UTM */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">3. Infographic Format & UTM</h2>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">LinkedIn Canvas Size</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'landscape', title: 'Landscape', dims: '1200×627' },
                  { id: 'portrait', title: 'Portrait', dims: '1080×1350' },
                ] as Array<{ id: InfographicFormat; title: string; dims: string }>
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => onChange({ ...params, format: fmt.id })}
                  aria-pressed={params.format === fmt.id}
                  className={cn(
                    'rounded-md border px-3 py-2 text-left transition-colors',
                    params.format === fmt.id
                      ? 'border-blue-700 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                  )}
                >
                  <div className="text-xs font-semibold">{fmt.title}</div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">{fmt.dims}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Color Theme</span>
            <div className="grid grid-cols-3 gap-1.5">
              {THEMES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => onChange({ ...params, theme: t.value })}
                  aria-pressed={params.theme === t.value}
                  className={cn(
                    'flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap',
                    params.theme === t.value
                      ? 'border-blue-700 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                  )}
                >
                  <span className={cn('w-3 h-3 rounded-xs border shrink-0', t.swatch)} aria-hidden="true" />
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor="utm-campaign-input" className="block text-[11px] font-medium text-slate-600">
                utm_campaign
              </label>
              <input
                id="utm-campaign-input"
                type="text"
                value={params.utmCampaign}
                onChange={(e) => onChange({ ...params, utmCampaign: e.target.value })}
                placeholder="linkedin_signals"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="utm-content-input" className="block text-[11px] font-medium text-slate-600">
                utm_content
              </label>
              <input
                id="utm-content-input"
                type="text"
                value={params.utmContent}
                onChange={(e) => onChange({ ...params, utmContent: e.target.value })}
                placeholder="q4_benchmark"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>
          </div>
        </section>

        {/* Primary Action */}
        <div className="pt-1">
          <button
            type="button"
            disabled={loading}
            onClick={() => onGenerate({ useAiSummary: true, bypassCache: true })}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} aria-hidden="true" />
            {loading ? 'Generating Heatmap…' : 'Generate Heatmap'}
          </button>
        </div>

        <hr className="border-slate-200" />

        {/* Saved Snapshots & Auth */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-slate-800">
              {user ? 'Your Saved Snapshots' : 'Recent Snapshots'}
            </h2>
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                Sign In
              </button>
            )}
          </div>

          {user && (
            <p className="text-[11px] text-slate-500 truncate">
              Signed in as {user.email || user.displayName}
            </p>
          )}

          {savedSnapshots.length === 0 ? (
            <p className="text-xs text-slate-500">
              Generated snapshots are stored in PostgreSQL and appear here for instant reload.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {savedSnapshots.slice(0, 5).map((snap) => (
                <li
                  key={snap.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onLoadSnapshot(snap)}
                    className="min-w-0 flex-1 text-left hover:text-blue-800 transition-colors"
                  >
                    <div className="font-medium text-slate-900 truncate">
                      {snap.params.roleQuery || 'All Roles'} · {snap.params.industry}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      n={snap.sampleSize} · {snap.params.format}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={`/h/${snap.slug}`}
                      aria-label={`Open public page for ${snap.slug}`}
                      className="p-1 text-slate-500 hover:text-slate-900"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    {canDeleteSaved && onDeleteSnapshot && (
                      <button
                        type="button"
                        onClick={() => onDeleteSnapshot(snap.id)}
                        aria-label={`Delete snapshot ${snap.slug}`}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
};
