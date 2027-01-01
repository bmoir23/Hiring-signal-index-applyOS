import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, Search, StopCircle } from 'lucide-react';
import type { DeepResearchState, HeatmapParams } from '../lib/types';

interface DeepResearchPanelProps {
  params: HeatmapParams;
}

export const DeepResearchPanel: React.FC<DeepResearchPanelProps> = ({ params }) => {
  const [focusPrompt, setFocusPrompt] = useState(
    'Compare direct ATS application response rates vs. job board aggregators and recent salary transparency laws.',
  );
  const [starting, setStarting] = useState(false);
  const [state, setState] = useState<DeepResearchState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopPolling();
  }, []);

  const pollOnce = async (interactionId: string) => {
    try {
      const resp = await fetch(`/api/research/${encodeURIComponent(interactionId)}`);
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Research polling failed (HTTP ${resp.status})`);
      }
      const next = data as DeepResearchState;
      setState(next);
      if (next.status === 'completed' || next.status === 'failed' || next.status === 'cancelled') {
        stopPolling();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Polling Deep Research failed.');
      stopPolling();
    }
  };

  const handleStartResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    stopPolling();
    setStarting(true);
    setError(null);
    setState(null);

    try {
      const resp = await fetch('/api/research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleQuery: params.roleQuery || 'Software Engineer',
          industry: params.industry,
          workMode: params.workMode,
          focusPrompt: focusPrompt.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Could not start Deep Research (HTTP ${resp.status})`);
      }

      const initial: DeepResearchState = {
        interactionId: data.interactionId,
        status: data.status || 'in_progress',
        thoughts: [],
        searches: [],
        reportMarkdown: '',
        citations: [],
      };
      setState(initial);

      // Poll every 5 seconds for live search queries, thoughts, and cited findings
      pollTimerRef.current = window.setInterval(() => {
        void pollOnce(data.interactionId);
      }, 5000);
      window.setTimeout(() => {
        void pollOnce(data.interactionId);
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start Deep Research.');
    } finally {
      setStarting(false);
    }
  };

  const isRunning = state?.status === 'in_progress' || state?.status === 'pending';

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Autonomous Market Deep Research
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl">
          Launch multi-step web research tailored to your active heatmap scope ({params.roleQuery || 'All Roles'} · {params.industry} · {params.workMode}) with live search trace and cited sources.
        </p>
      </div>

      <form
        onSubmit={handleStartResearch}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-medium text-slate-900">Target Scope:</span>
          <span>{params.roleQuery || 'Software Engineer'}</span>
          <span aria-hidden="true">·</span>
          <span>{params.industry}</span>
          <span aria-hidden="true">·</span>
          <span>{params.workMode}</span>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="research-focus-input" className="block text-xs font-medium text-slate-700">
            Research Question / Editorial Angle
          </label>
          <textarea
            id="research-focus-input"
            rows={2}
            value={focusPrompt}
            onChange={(e) => setFocusPrompt(e.target.value)}
            placeholder="What hiring market question should the agent investigate?"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          />
        </div>

        {error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={starting || isRunning}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-60 transition-colors"
          >
            {starting || isRunning ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-4 h-4" aria-hidden="true" />
            )}
            {starting
              ? 'Launching Agent…'
              : isRunning
                ? 'Researching Web Sources…'
                : 'Run Deep Research'}
          </button>

          {isRunning && (
            <button
              type="button"
              onClick={stopPolling}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <StopCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Stop Polling
            </button>
          )}
        </div>
      </form>

      {state && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Progress & Search Trace */}
          <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Research Activity</h2>
              <span className="text-xs font-mono text-slate-600">{state.status}</span>
            </div>

            {state.searches.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-700">Queries Executed</div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {state.searches.map((q, idx) => (
                    <li key={idx} className="rounded bg-slate-50 border border-slate-200 px-2.5 py-1.5 font-mono text-[11px]">
                      {q}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {state.thoughts.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-700">Reasoning Steps</div>
                <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                  {state.thoughts.map((t, idx) => (
                    <li key={idx} className="border-b border-slate-100 pb-2 last:border-b-0">
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {isRunning && state.thoughts.length === 0 && state.searches.length === 0 && (
              <p className="text-xs text-slate-500">
                Agent is planning search queries and gathering labor market sources. Updates poll automatically every 5 seconds.
              </p>
            )}

            {state.citations.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="text-xs font-medium text-slate-700">
                  Cited Sources ({state.citations.length})
                </div>
                <ul className="space-y-1.5">
                  {state.citations.map((c, idx) => (
                    <li key={idx}>
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start gap-1.5 text-xs text-blue-700 hover:underline break-all"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{c.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Synthesized Findings */}
          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Cited Market Report</h2>
            {state.error ? (
              <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {state.error}
              </div>
            ) : state.reportMarkdown ? (
              <div className="prose prose-sm max-w-none text-slate-800 whitespace-pre-wrap leading-relaxed text-sm">
                {state.reportMarkdown}
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-500">
                Synthesized findings will appear here as soon as the Deep Research agent completes its synthesis pass.
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
