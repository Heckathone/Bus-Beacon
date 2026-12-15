import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, RefreshCw, Search } from 'lucide-react';
import {
  fetchPrivateCatalog,
  fetchRouteStopSequences,
  fetchStopReviewQueue,
  fetchWbtcCatalog,
} from '../services/transitApi';
import type {
  PrivateCatalogResponse,
  RouteStopSequencesResponse,
  StopReviewResponse,
  WbtcCatalogResponse,
} from '../types/transit';

type ReviewTab = 'routes' | 'sequences' | 'stops';

const panelClass = 'rounded-2xl border border-slate-700/70 bg-[#091528]/80';
const statusLabel = (value: string) => value.replaceAll('_', ' ');

export function RouteDataReview() {
  const [tab, setTab] = useState<ReviewTab>('routes');
  const [query, setQuery] = useState('');
  const [matchFilter, setMatchFilter] = useState('all');
  const [selectedRoute, setSelectedRoute] = useState('');
  const [wbtc, setWbtc] = useState<WbtcCatalogResponse | null>(null);
  const [privateCatalog, setPrivateCatalog] = useState<PrivateCatalogResponse | null>(null);
  const [stopReview, setStopReview] = useState<StopReviewResponse | null>(null);
  const [sequences, setSequences] = useState<RouteStopSequencesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCatalogs = async () => {
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([
      fetchWbtcCatalog(),
      fetchPrivateCatalog(),
      fetchStopReviewQueue(),
      fetchRouteStopSequences(),
    ]);
    const [routesResult, privateResult, stopsResult, sequenceResult] = results;
    if (routesResult.status === 'fulfilled') setWbtc(routesResult.value);
    if (privateResult.status === 'fulfilled') setPrivateCatalog(privateResult.value);
    if (stopsResult.status === 'fulfilled') setStopReview(stopsResult.value);
    if (sequenceResult.status === 'fulfilled') setSequences(sequenceResult.value);
    const failed = results.filter((result) => result.status === 'rejected').length;
    if (failed > 0) setError(`${failed} of 4 catalog resources could not be loaded. Check that the FastAPI backend is running, then retry.`);
    setLoading(false);
  };

  useEffect(() => { void loadCatalogs(); }, []);

  const filteredRoutes = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (wbtc?.routes ?? []).filter((route) =>
      !term || [route.routeNumber, route.origin, route.destination, route.publishedStoppagesTranscription,
        ...(route.pdfRouteUpdate?.stopSequence ?? [])]
        .some((value) => value.toLowerCase().includes(term))
    );
  }, [wbtc, query]);

  const filteredStops = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (stopReview?.stops ?? []).filter((stop) =>
      (matchFilter === 'all' || stop.matchStatus === matchFilter) &&
      (!term || stop.normalizedLabel.toLowerCase().includes(term) ||
        stop.routeReferences.some((reference) => reference.routeNumber.toLowerCase().includes(term)))
    );
  }, [stopReview, query, matchFilter]);

  const sequence = sequences?.routes.find((route) => route.routeNumber === selectedRoute) ??
    sequences?.routes[0] ?? null;

  useEffect(() => {
    if (!selectedRoute && sequences?.routes[0]) setSelectedRoute(sequences.routes[0].routeNumber);
  }, [sequences, selectedRoute]);

  const tabs: Array<{ id: ReviewTab; label: string }> = [
    { id: 'routes', label: 'WBTC catalog' },
    { id: 'sequences', label: 'Sequence review' },
    { id: 'stops', label: 'Stop review' },
  ];

  return (
    <section id="catalog-review" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-300">
            <Database className="h-3.5 w-3.5" /> Data integrity workspace
          </p>
          <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">Route data review</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Source-transcribed WBTC data and draft stop sequences. This workspace is for verification—not a live-service or route-activation claim.
          </p>
        </div>
        <button type="button" onClick={() => void loadCatalogs()} disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-2.5 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh catalog
        </button>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['WBTC register entries', wbtc?.routes.length ?? '—'],
          ['PDF route updates', wbtc?.pdfUpdateSummary?.pdfRouteCount ?? '—'],
          ['Unchanged routes', wbtc?.pdfUpdateSummary?.unchangedRegisterRouteCount ?? '—'],
          ['Register stop labels', stopReview?.uniquePublishedStopLabels ?? '—'],
        ].map(([label, value]) => (
          <div key={String(label)} className={`${panelClass} p-4`}>
            <p className="text-xs text-slate-400">{label}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-white">{value}</p>
          </div>
        ))}
      </div>

      {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
      </div>}
      {loading && !wbtc && <div className={`${panelClass} p-8 text-center text-sm text-slate-400`}>Loading route catalog resources…</div>}

      <div className={`${panelClass} overflow-hidden`}>
        <div className="flex flex-wrap gap-2 border-b border-slate-700/70 p-3">
          {tabs.map((item) => (
            <button key={item.id} type="button" onClick={() => { setTab(item.id); setQuery(''); }}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${tab === item.id ? 'bg-cyan-400/15 text-cyan-200' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 border-b border-slate-700/70 p-4 sm:flex-row">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder={tab === 'stops' ? 'Search stop label or route number…' : 'Search route number, origin, destination…'}
              className="w-full rounded-xl border border-slate-700 bg-[#050D1B] py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60" />
          </label>
          {tab === 'stops' && <select value={matchFilter} onChange={(event) => setMatchFilter(event.target.value)}
            className="rounded-xl border border-slate-700 bg-[#050D1B] px-3 py-2.5 text-sm text-slate-200">
            <option value="all">All match statuses</option>
            <option value="matched_existing_stop_exact_alias">Exact matches</option>
            <option value="needs_manual_match_review">Manual match review</option>
            <option value="needs_new_stop_verification">New stop candidates</option>
          </select>}
        </div>

        {tab === 'routes' && <div className="divide-y divide-slate-800">
          {filteredRoutes.map((route) => (
            <article key={route.registerEntry} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><span className="font-mono text-sm font-bold text-cyan-300">{route.routeNumber}</span>
                  <span className="ml-3 text-sm font-semibold text-white">{route.origin} <span className="text-slate-500">→</span> {route.destination}</span></div>
                <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${route.pdfRouteUpdate ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200' : 'border-slate-600 bg-slate-500/10 text-slate-300'}`}>{route.pdfRouteUpdate ? 'Updated from supplied PDF' : 'Unchanged from register'}</span>
              </div>
              {route.pdfRouteUpdate ? <>
                <p className="mt-3 text-[10px] font-bold uppercase tracking-widest text-emerald-300">Latest stop order · supplied PDF</p>
                <p className="mt-1 text-sm leading-6 text-slate-200">{route.pdfRouteUpdate.stopSequence.join(' → ')}</p>
                <p className="mt-2 text-[11px] text-slate-500">Original register transcription: {route.publishedStoppagesTranscription}</p>
              </> : <p className="mt-3 text-sm leading-6 text-slate-300">{route.publishedStoppagesTranscription}</p>}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span>Register entry {route.registerEntry}</span><span>PDF page {route.source.pageNumber}</span>
                <span>Operation: unverified</span><span>Activation: not approved</span>
              </div>
            </article>
          ))}
          {filteredRoutes.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No WBTC catalog entries match this search.</p>}
          {(wbtc?.pdfRouteVariants ?? []).filter((route) => !query || [route.routeNumber, route.origin, route.destination, ...route.stopSequence].some((value) => value.toLowerCase().includes(query.toLowerCase()))).map((route) => (
            <article key={`pdf-variant-${route.routeNumber}`} className="border-t border-emerald-900/40 bg-emerald-500/[0.03] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><span className="font-mono text-sm font-bold text-emerald-300">{route.routeNumber}</span>
                  <span className="ml-3 text-sm font-semibold text-white">{route.origin} <span className="text-slate-500">→</span> {route.destination}</span></div>
                <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-200">New PDF route variant</span>
              </div>
              <p className="mt-3 text-sm leading-6 text-slate-200">{route.stopSequence.join(' → ')}</p>
            </article>
          ))}
        </div>}

        {tab === 'sequences' && <div className="grid md:grid-cols-[220px_1fr]">
          <aside className="max-h-[560px] overflow-y-auto border-b border-slate-800 p-3 md:border-b-0 md:border-r">
            <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">Select route</p>
            {(sequences?.routes ?? []).filter((route) => !query || route.routeNumber.toLowerCase().includes(query.toLowerCase()) ||
              `${route.origin} ${route.destination}`.toLowerCase().includes(query.toLowerCase())).map((route) => (
              <button key={route.routeNumber} type="button" onClick={() => setSelectedRoute(route.routeNumber)}
                className={`mb-1 w-full rounded-lg px-3 py-2 text-left text-sm ${selectedRoute === route.routeNumber ? 'bg-cyan-400/15 text-cyan-200' : 'text-slate-300 hover:bg-white/5'}`}>
                <span className="font-mono font-bold">{route.routeNumber}</span>
                <span className="ml-2 text-xs text-slate-500">{route.origin} → {route.destination}</span>
              </button>
            ))}
          </aside>
          <div className="p-4 sm:p-5">
            {sequence ? <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-white">Route {sequence.routeNumber}: canonical sequence</h3>
                <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase text-amber-200">Not approved for activation</span>
              </div>
              <p className="mt-2 text-xs text-slate-400">{sequence.origin} → {sequence.destination} · {sequence.source?.file ?? 'WBTC register source'}{sequence.source?.pageNumber ? ` · page ${sequence.source.pageNumber}` : ''}</p>
              <div className="mt-4 rounded-xl border border-slate-700/70 bg-[#050D1B] p-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Published transcription</p>
                <p className="mt-2 text-sm leading-6 text-slate-300">{sequence.publishedStoppagesTranscription}</p>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-700/70 p-3">
                  <p className="text-xs font-semibold text-slate-300">Endpoint overlap</p>
                  <p className="mt-1 text-xs text-slate-400">{sequence.endpointOverlapReview?.handling ?? 'Endpoint handling retained from the original register sequence.'}</p>
                </div>
                <div className="rounded-xl border border-slate-700/70 p-3">
                  <p className="text-xs font-semibold text-slate-300">Direction review</p>
                  <p className="mt-1 text-xs text-slate-400">{statusLabel(sequence.directionReview?.status ?? 'not separately reviewed')}</p>
                </div>
              </div>
              {sequence.reviewFlags.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{sequence.reviewFlags.map((flag) =>
                <span key={flag} className="rounded-full border border-amber-400/20 bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-200">{statusLabel(flag)}</span>)}</div>}
              <ol className="mt-5 grid gap-2 sm:grid-cols-2">
                {sequence.canonicalStopSequence.map((stop) => (
                  <li key={`${stop.sequence}-${stop.stopKey}`} className="flex items-start gap-3 rounded-lg border border-slate-800 bg-white/[0.02] p-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-cyan-400/10 font-mono text-[11px] font-bold text-cyan-200">{stop.sequence}</span>
                    <span className="min-w-0"><span className="block text-sm text-slate-200">{stop.label}</span>
                      <span className="mt-0.5 block text-[10px] text-slate-500">{statusLabel(stop.matchStatus)} · {stop.segmentationReviewStatus}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </> : <p className="text-sm text-slate-400">Sequence data is unavailable.</p>}
          </div>
        </div>}

        {tab === 'stops' && <div className="divide-y divide-slate-800">
          <div className="flex flex-wrap gap-4 px-4 py-3 text-xs text-slate-400">
            <span><CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-400" /> Exact: {stopReview?.summary.matched_existing_stop_exact_alias ?? '—'}</span>
            <span>Manual: {stopReview?.summary.needs_manual_match_review ?? '—'}</span>
            <span>New candidates: {stopReview?.summary.needs_new_stop_verification ?? '—'}</span>
            <span>Showing {filteredStops.length}</span>
          </div>
          {filteredStops.slice(0, 250).map((stop) => (
            <article key={stop.stopKey} className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center">
              <div><p className="text-sm font-semibold text-slate-200">{stop.normalizedLabel}</p>
                <p className="mt-1 text-[11px] text-slate-500">{stop.occurrenceCount} occurrence(s) · Routes: {stop.routeReferences.slice(0, 8).map((ref) => ref.routeNumber).join(', ') || '—'}</p>
                {stop.labelVariants.length > 1 && <p className="mt-1 text-[11px] text-slate-500">Published variants: {stop.labelVariants.map((variant) => `${variant.label} (${variant.occurrences})`).join(' · ')}</p>}
                {stop.candidateExistingStops.length > 0 && <p className="mt-1 text-[11px] text-slate-400">Suggestions only: {stop.candidateExistingStops.map((candidate) => `${candidate.name} (${Math.round(candidate.similarity * 100)}%)`).join(' · ')}</p>}
              </div>
              <span className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${stop.matchStatus === 'matched_existing_stop_exact_alias' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-200'}`}>{statusLabel(stop.matchStatus)}</span>
            </article>
          ))}
          {filteredStops.length > 250 && <p className="p-4 text-center text-xs text-slate-500">Showing the first 250 results. Refine the search to narrow the review queue.</p>}
          {filteredStops.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No stop labels match these filters.</p>}
        </div>}
      </div>
      <p className="mt-4 text-[11px] leading-5 text-slate-500">
        PDF stop order is used for the routes it lists; routes absent from the PDF retain their register sequence. New coordinates and road paths are approximate until independently verified, and vehicle movement remains simulated unless a verified live fleet feed is connected.
      </p>
    </section>
  );
}
