import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import {
  decodeParamsFromSearchParams,
  encodeParamsToSearchParams,
} from './lib/scoring';
import {
  DEFAULT_HEATMAP_PARAMS,
  type HeatmapParams,
  type HeatmapSnapshotRecord,
} from './lib/types';
import { QueryBuilderSidebar } from './components/QueryBuilderSidebar';
import { HeatmapCanvas } from './components/HeatmapCanvas';
import { ShareKitDrawer } from './components/ShareKitDrawer';
import { PublicHeatmapPage } from './components/PublicHeatmapPage';
import { SignalAuditPanel } from './components/SignalAuditPanel';
import { DeepResearchPanel } from './components/DeepResearchPanel';
import { EditableLayersPanel } from './components/EditableLayersPanel';
import { cn } from './lib/cn';

type WorkspaceTab = 'studio' | 'audit' | 'research' | 'layers';

function extractPublicSlug(pathname: string): string | null {
  const match = pathname.match(/^\/h\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export default function App() {
  const [publicSlug, setPublicSlug] = useState<string | null>(() =>
    extractPublicSlug(window.location.pathname),
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [params, setParams] = useState<HeatmapParams>(() => {
    const sp = new URLSearchParams(window.location.search);
    return sp.toString().length > 0 ? decodeParamsFromSearchParams(sp) : DEFAULT_HEATMAP_PARAMS;
  });

  const [snapshot, setSnapshot] = useState<HeatmapSnapshotRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState<boolean>(false);
  const [downloadingPng, setDownloadingPng] = useState<boolean>(false);

  const [user, setUser] = useState<User | null>(null);
  const [savedSnapshots, setSavedSnapshots] = useState<HeatmapSnapshotRecord[]>([]);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const isEmbed = new URLSearchParams(window.location.search).get('embed') === '1';

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPop = () => {
      const slug = extractPublicSlug(window.location.pathname);
      setPublicSlug(slug);
      if (!slug) {
        const sp = new URLSearchParams(window.location.search);
        if (sp.toString().length > 0) {
          setParams(decodeParamsFromSearchParams(sp));
        }
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Load saved / recent snapshots
  const fetchSnapshotsList = useCallback(async (currentUser: User | null) => {
    try {
      const resp = currentUser
        ? await authFetch('/api/my-snapshots')
        : await fetch('/api/snapshots');
      if (resp.ok) {
        const data = (await resp.json()) as { snapshots?: HeatmapSnapshotRecord[] };
        setSavedSnapshots(Array.isArray(data.snapshots) ? data.snapshots : []);
      }
    } catch {
      // keep existing list
    }
  }, []);

  // Firebase Auth subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      void fetchSnapshotsList(nextUser);
    });
    return () => unsub();
  }, [fetchSnapshotsList]);

  // Generate heatmap snapshot via POST /api/heatmaps/generate
  const generateHeatmap = useCallback(
    async (
      nextParams: HeatmapParams,
      opts?: { useAiSummary?: boolean; bypassCache?: boolean; syncUrl?: boolean },
    ) => {
      setLoading(true);
      setError(null);

      if (opts?.syncUrl !== false && !publicSlug) {
        const sp = encodeParamsToSearchParams(nextParams);
        const nextUrl = `${window.location.pathname}?${sp.toString()}`;
        window.history.replaceState(null, '', nextUrl);
      }

      try {
        const resp = await authFetch('/api/heatmaps/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...nextParams,
            useAiSummary: opts?.useAiSummary ?? false,
            bypassCache: opts?.bypassCache ?? false,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || `Request failed (HTTP ${resp.status})`);
        }
        setSnapshot(data as HeatmapSnapshotRecord);
        void fetchSnapshotsList(auth.currentUser);
        if (opts?.bypassCache && typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate hiring signal heatmap.');
      } finally {
        setLoading(false);
      }
    },
    [publicSlug, fetchSnapshotsList],
  );

  // Initial load: either fetch /h/:slug or generate initial studio heatmap
  useEffect(() => {
    if (publicSlug) {
      let cancelled = false;
      setLoading(true);
      setError(null);
      fetch(`/api/heatmaps/${encodeURIComponent(publicSlug)}`)
        .then(async (resp) => {
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Snapshot not found.');
          if (!cancelled) {
            setSnapshot(data as HeatmapSnapshotRecord);
            setParams((data as HeatmapSnapshotRecord).params);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Failed to load published heatmap.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    // Studio entry: fast initial generation (uses TTL cache / deterministic benchmark; user can click Generate Heatmap or Refresh for live Gemini Helium copy)
    void generateHeatmap(params, { useAiSummary: false, bypassCache: false, syncUrl: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicSlug]);

  const handleParamsChange = (next: HeatmapParams) => {
    setParams(next);
    const sp = encodeParamsToSearchParams(next);
    window.history.replaceState(null, '', `/?${sp.toString()}`);
  };

  const handleBroadenFilters = () => {
    const broadened: HeatmapParams = {
      ...DEFAULT_HEATMAP_PARAMS,
      roleQuery: 'Software Engineer',
      industry: 'All Industries',
      workMode: 'all',
      companyAtsFilter: '',
    };
    setParams(broadened);
    if (publicSlug) {
      window.history.pushState(null, '', '/');
      setPublicSlug(null);
    }
    void generateHeatmap(broadened, { useAiSummary: false, bypassCache: false, syncUrl: true });
  };

  const handleDownloadPng = async () => {
    if (!snapshot) return;
    setDownloadingPng(true);
    try {
      const resp = await fetch(`/api/heatmaps/${encodeURIComponent(snapshot.id)}/png?download=1`);
      if (!resp.ok) {
        throw new Error(`PNG render failed (HTTP ${resp.status})`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `applyos-${snapshot.slug}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download PNG.');
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleSignIn = async () => {
    setAuthMessage(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthMessage(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setAuthMessage(null);
  };

  const handleLoadSnapshot = (snap: HeatmapSnapshotRecord) => {
    setParams(snap.params);
    setSnapshot(snap);
    setActiveTab('studio');
    if (publicSlug) {
      window.history.pushState(null, '', '/');
      setPublicSlug(null);
    }
    const sp = encodeParamsToSearchParams(snap.params);
    window.history.replaceState(null, '', `/?${sp.toString()}`);
  };

  const handleDeleteSnapshot = async (id: string) => {
    try {
      const resp = await authFetch(`/api/my-snapshots/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (resp.ok) {
        setSavedSnapshots((prev) => prev.filter((s) => s.id !== id));
      }
    } catch {
      // ignore
    }
  };

  const navigateToTab = (tab: WorkspaceTab) => {
    if (publicSlug) {
      window.history.pushState(null, '', '/');
      setPublicSlug(null);
    }
    setActiveTab(tab);
  };

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'studio', label: 'Studio' },
    { id: 'audit', label: 'Signal Audit' },
    { id: 'research', label: 'Deep Research' },
    { id: 'layers', label: 'SVG Layers' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract (hidden only in ?embed=1 mode) */}
      {!isEmbed && (
        <>
          <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
            {/* Zone 1: Single-line Brand Wordmark */}
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigateToTab('studio');
              }}
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              ApplyOS
            </a>

            {/* Zone 2: 4 concise single-line text nav links (desktop) */}
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
              {navItems.map((item) => {
                const isActive = !publicSlug && activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2',
                      isActive
                        ? 'text-[#0F4C81] border-[#0F4C81]'
                        : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 primary CTA */}
            <div className="shrink-0">
              <button
                type="button"
                disabled={!snapshot || snapshot.matrix.insufficientSample}
                onClick={() => setShareOpen(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                Share Kit
              </button>
            </div>
          </header>

          {/* Non-sticky mobile tab bar so all 4 workbench tabs stay fully legible on 390px viewports */}
          <nav
            aria-label="Mobile workspace navigation"
            className="md:hidden bg-white border-b border-slate-200 px-3 py-2 grid grid-cols-4 gap-1"
          >
            {navItems.map((item) => {
              const isActive = !publicSlug && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'py-2 px-1 text-[11px] font-semibold rounded-md text-center transition-colors whitespace-nowrap truncate',
                    isActive
                      ? 'bg-[#0F4C81] text-white'
                      : 'text-slate-600 bg-slate-50 hover:text-slate-900',
                  )}
                >
                  {item.id === 'research' ? 'Research' : item.label}
                </button>
              );
            })}
          </nav>
        </>
      )}

      {authMessage && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-xs text-amber-900 flex items-center justify-between">
          <span>{authMessage}</span>
          <button
            type="button"
            onClick={() => setAuthMessage(null)}
            className="font-semibold underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content */}
      {publicSlug ? (
        <PublicHeatmapPage
          slug={publicSlug}
          snapshot={snapshot}
          loading={loading}
          error={error}
          onCustomizeInStudio={(snap) => handleLoadSnapshot(snap)}
          onBackToStudio={() => {
            window.history.pushState(null, '', '/');
            setPublicSlug(null);
          }}
          onOpenShareKit={() => setShareOpen(true)}
          onDownloadPng={handleDownloadPng}
          downloadingPng={downloadingPng}
        />
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          <QueryBuilderSidebar
            params={params}
            onChange={handleParamsChange}
            onGenerate={(opts) => void generateHeatmap(params, opts)}
            onBroaden={handleBroadenFilters}
            loading={loading}
            user={user ? { uid: user.uid, email: user.email, displayName: user.displayName } : null}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            savedSnapshots={savedSnapshots}
            onLoadSnapshot={handleLoadSnapshot}
            onDeleteSnapshot={handleDeleteSnapshot}
            canDeleteSaved={Boolean(user)}
          />

          <main className="flex-1 min-w-0 p-5 sm:p-7 lg:p-8 max-w-[1140px]">
            {activeTab === 'studio' && (
              <HeatmapCanvas
                snapshot={snapshot}
                loading={loading}
                error={error}
                onBroadenFilters={handleBroadenFilters}
                onOpenShareKit={() => setShareOpen(true)}
                onDownloadPng={handleDownloadPng}
                downloadingPng={downloadingPng}
                onRegenerateAi={() =>
                  void generateHeatmap(params, { useAiSummary: true, bypassCache: true })
                }
              />
            )}

            {activeTab === 'audit' && <SignalAuditPanel snapshot={snapshot} />}
            {activeTab === 'research' && <DeepResearchPanel params={params} />}
            {activeTab === 'layers' && <EditableLayersPanel snapshot={snapshot} />}
          </main>
        </div>
      )}

      {/* Share Kit Drawer */}
      <ShareKitDrawer
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        snapshot={snapshot}
        onDownloadPng={handleDownloadPng}
        downloadingPng={downloadingPng}
      />
    </div>
  );
}
