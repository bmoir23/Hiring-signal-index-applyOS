import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertTriangle, ShieldAlert, Play } from 'lucide-react';
import type { DecisionAuditResult, HeatmapSnapshotRecord } from '../lib/types';
import { cn } from '../lib/cn';

interface SignalAuditPanelProps {
  snapshot: HeatmapSnapshotRecord | null;
}

const DEFAULT_SAMPLE = {
  title: 'Staff Software Engineer (Platform Infrastructure)',
  company: 'OmniCompute Corp',
  ats: 'Workday',
  postingText:
    'OmniCompute Corp is accepting applications for Staff Software Engineer (Remote/Hybrid). Requisition reopened 3 times over the last 60 days; originally indexed 47 days ago without edits. Competitive compensation commensurate with experience. Apply via corporate portal login.',
};

export const SignalAuditPanel: React.FC<SignalAuditPanelProps> = ({ snapshot }) => {
  const samplePostings = snapshot?.matrix.samplePostings ?? [];
  const [title, setTitle] = useState(DEFAULT_SAMPLE.title);
  const [company, setCompany] = useState(DEFAULT_SAMPLE.company);
  const [ats, setAts] = useState(DEFAULT_SAMPLE.ats);
  const [postingText, setPostingText] = useState(DEFAULT_SAMPLE.postingText);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DecisionAuditResult | null>(null);

  useEffect(() => {
    if (samplePostings.length > 0 && title === DEFAULT_SAMPLE.title) {
      const first = samplePostings[0];
      setTitle(first.title);
      setCompany(first.company);
      setAts(first.ats);
      setPostingText(first.snippet);
    }
  }, [samplePostings.length]);

  const handleSelectSample = (idx: number) => {
    const item = samplePostings[idx];
    if (!item) return;
    setTitle(item.title);
    setCompany(item.company);
    setAts(item.ats);
    setPostingText(item.snippet);
    setError(null);
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !company.trim() || postingText.trim().length < 15) {
      setError('Enter a job title, company name, and at least 15 characters of posting text.');
      return;
    }

    setRunning(true);
    setError(null);
    try {
      const resp = await fetch('/api/decisions/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          company: company.trim(),
          ats: ats.trim() || 'Unknown',
          postingText: postingText.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Evaluation failed (HTTP ${resp.status})`);
      }
      setResult(data as DecisionAuditResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run signal audit.');
    } finally {
      setRunning(false);
    }
  };

  const intentLabels: Record<string, string> = {
    active_headcount: 'Active Funded Headcount',
    evergreen_pipeline: 'Evergreen Pipeline Collector',
    stale_repost: 'Stale / Reposted Requisition',
    other: 'Other / Unclear Intent',
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Job Posting Signal Audit
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl">
          Score any individual requisition for ghost-job risk, hiring intent category, and candidate transparency using calibrated rubric probabilities.
        </p>
      </div>

      {/* Quick pick from active heatmap postings */}
      {samplePostings.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-700">
            Load an indexed posting from your active heatmap cohort
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {samplePostings.slice(0, 4).map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectSample(idx)}
                className={cn(
                  'rounded-lg border px-3 py-2.5 text-left transition-colors',
                  title === p.title && company === p.company
                    ? 'border-blue-700 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300',
                )}
              >
                <div className="text-xs font-semibold text-slate-900 truncate">{p.title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {p.company} · {p.ats} · {p.postedDaysAgo}d ago
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Form */}
        <form
          onSubmit={handleEvaluate}
          className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="audit-title" className="block text-xs font-medium text-slate-700">
                Role Title
              </label>
              <input
                id="audit-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="audit-company" className="block text-xs font-medium text-slate-700">
                Company
              </label>
              <input
                id="audit-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                required
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-ats" className="block text-xs font-medium text-slate-700">
              ATS Platform
            </label>
            <select
              id="audit-ats"
              value={ats}
              onChange={(e) => setAts(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="Ashby">Ashby</option>
              <option value="Greenhouse">Greenhouse</option>
              <option value="Lever">Lever</option>
              <option value="Workday">Workday</option>
              <option value="SmartRecruiters">SmartRecruiters</option>
              <option value="Direct Career Portal">Direct Career Portal</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="audit-text" className="block text-xs font-medium text-slate-700">
              Job Posting Excerpt & Metadata
            </label>
            <textarea
              id="audit-text"
              rows={5}
              value={postingText}
              onChange={(e) => setPostingText(e.target.value)}
              placeholder="Paste the job posting text, repost cadence, age, and pay band details..."
              required
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 leading-relaxed focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-60 transition-colors"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            {running ? 'Scoring with Gemini Decision 2…' : 'Score Posting Signal'}
          </button>
        </form>

        {/* Calibrated Results Panel */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          {!result ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">
                Ready for calibrated signal scoring
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Evaluates three independent structured checks in one pass: Ghost Risk probability (yes/no), Hiring Intent classification, and Listing Quality rubric (0–3).
              </p>
            </div>
          ) : (
            <div className="space-y-5" data-testid="decision-audit-results">
              {/* Verdict Header */}
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 font-mono">Calibrated Recommendation</div>
                  <div className="flex items-center gap-2">
                    {result.verdict === 'Apply Directly' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                    ) : result.verdict === 'High Ghost Risk' ? (
                      <ShieldAlert className="w-5 h-5 text-red-700" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-700" aria-hidden="true" />
                    )}
                    <h2 className="text-lg font-bold text-slate-900">{result.verdict}</h2>
                  </div>
                </div>
                <div className="text-right font-mono text-xs text-slate-500">
                  {result.model}
                </div>
              </div>

              {/* 1. Ghost Risk (noul) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Ghost-Job Risk Probability</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {Math.round(result.ghostRiskProbability * 100)}% · confidence{' '}
                    {Math.round(result.ghostRiskConfidence * 100)}%
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      result.ghostRiskProbability >= 0.6
                        ? 'bg-red-600'
                        : result.ghostRiskProbability >= 0.35
                          ? 'bg-amber-500'
                          : 'bg-emerald-600',
                    )}
                    style={{ width: `${Math.round(result.ghostRiskProbability * 100)}%` }}
                  />
                </div>
              </div>

              {/* 2. Hiring Intent (choice) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Hiring Intent Classification</span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    Top: {intentLabels[result.hiringIntent] ?? result.hiringIntent} (
                    {Math.round(result.hiringIntentConfidence * 100)}%)
                  </span>
                </div>
                <div className="space-y-1.5">
                  {Object.entries(result.hiringIntentProbabilities)
                    .sort(([, a], [, b]) => b - a)
                    .map(([key, prob]) => (
                      <div key={key} className="grid grid-cols-12 items-center gap-2 text-xs">
                        <span className="col-span-5 text-slate-700 truncate">
                          {intentLabels[key] ?? key}
                        </span>
                        <div className="col-span-5 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0F4C81]"
                            style={{ width: `${Math.round(prob * 100)}%` }}
                          />
                        </div>
                        <span className="col-span-2 text-right font-mono tabular-nums text-slate-600">
                          {Math.round(prob * 100)}%
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              {/* 3. Listing Quality Rubric (score) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-800">
                    Listing Quality Rubric
                  </div>
                  <div className="text-xs text-slate-600">
                    Tier: <span className="font-semibold text-slate-900">{result.listingQualityLabel}</span> ·
                    Clustering confidence {Math.round(result.listingQualityConfidence * 100)}%
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xl font-bold text-[#0F4C81]">
                    {result.listingQualityScore.toFixed(2)}
                    <span className="text-xs font-normal text-slate-500"> / 3.00</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {Math.round(result.listingQualityNormalized * 100)}% normalized
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
