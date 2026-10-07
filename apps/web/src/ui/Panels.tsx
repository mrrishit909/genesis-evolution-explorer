"use client";
// Intro chapters, top bar, inspector, extinction panel, geological timeline and banners.
import { useEffect, useMemo, useRef, useState } from "react";
import { EXTINCTIONS, TIMESCALE, ago, rangeText, lineage, descendants, lostAt, queryFossils, recommend, survivorsOf, timeToX, xToTime, unitAt, type TaxonFact } from "@genesis/domain";
import { get, jump, loadData, provider, select, send, set, setStress, triggerExtinction, useApp, extinctionElapsed } from "../store.ts";
import { extinctionPhase, isIntro } from "../journey.ts";
import { orchestrator } from "../runtime.ts";
import { n } from "./fmt.ts";

const CHAPTER_TIME = [4500, 3400, 540, 0];
/** Scroll position of the intro as a fractional chapter (0..3); the time follows it on the deep-time axis. */
export const introScroll = { f: 0 };

export function Intro() {
  const ref = useRef<HTMLDivElement>(null);
  const view = useApp((s) => s.view);
  const bundle = useApp((s) => s.bundle);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const secs = [...el.querySelectorAll<HTMLElement>("[data-chapter]")];
      const mid = el.scrollTop + el.clientHeight * 0.5;
      let f = 0;
      secs.forEach((s, i) => { if (mid >= s.offsetTop) f = Math.min(3, i + Math.min(1, (mid - s.offsetTop) / s.offsetHeight)); });
      introScroll.f = Math.max(0, f - 0.5);
      const ch = Math.min(3, Math.round(introScroll.f));
      // time follows the scroll: interpolated on the deep-time axis between chapter times (reduced motion: whole chapters)
      const i = Math.floor(introScroll.f), fr = get().reduced ? Math.round(introScroll.f - i) : introScroll.f - i;
      const a = timeToX(CHAPTER_TIME[Math.min(3, i)]), b = timeToX(CHAPTER_TIME[Math.min(3, i + 1)]);
      jump(xToTime(a + (b - a) * fr));
      if (get().view !== `intro${ch}`) send({ type: "CHAPTER", n: ch });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener("scroll", onScroll);
  }, []);
  const k = bundle?.extinctions.find((e) => e.id === "k-pg");
  return (
    <div className="intro" ref={ref} aria-label="Introduction" hidden={!isIntro(view)}>
      <section data-chapter="0" className="chapter">
        <p className="kicker">GENESIS · the tree of life through time</p>
        <h1>4.5 billion years ago, nothing lived here.</h1>
        <p>Scroll to move forward in time. The globe, the tree and the clock all follow the same timeline.</p>
        <p className="badge-line"><span className="badge">CITED SCIENCE + SYNTHETIC FOSSILS</span> Clades, dates and extinctions come from published sources (named on every entry). Fossil finds and the drifting continents are simplified stand-ins.</p>
      </section>
      <section data-chapter="1" className="chapter">
        <h2>Oceans, then microbes.</h2>
        <p>The oldest widely accepted fossils are microbial mats about 3.48 billion years old. For most of Earth&apos;s history, that was all of life.</p>
      </section>
      <section data-chapter="2" className="chapter">
        <h2>Animals, then everything else.</h2>
        <p>The tree grows as you scroll: each branch starts where its first-appearance range begins, and the faded part of a branch is that range, not a single date.</p>
      </section>
      <section data-chapter="3" className="chapter">
        <h2>{bundle ? n(bundle.taxa.length) : "56"} lineages, five mass extinctions.</h2>
        <p>The worst, the end-Permian, took an estimated 96% of species. The most famous, the K-Pg{ k ? ` ${ago(k.age[1])}` : ""}, ended every dinosaur lineage but one.</p>
        <div className="cta">
          <button className="primary" onClick={() => send({ type: "ENTER" })}>Explore the tree</button>
          <button className="ghost" onClick={() => { send({ type: "ENTER" }); select("theropoda"); }}>Follow theropods to birds</button>
          <button className="ghost" onClick={() => set((s) => ({ kiosk: { ...s.kiosk, on: true } }))}>Museum mode</button>
        </div>
      </section>
    </div>
  );
}

export function TopBar() {
  const list = useApp((s) => s.listView), reduced = useApp((s) => s.reduced), paused = useApp((s) => s.motionPaused), hud = useApp((s) => s.hud), stress = useApp((s) => !!s.stress);
  const renderer = useApp((s) => s.renderer);
  const [ops, setOps] = useState(false);
  return (
    <header className="topbar">
      <div className="brand"><b>GENESIS</b><span className="badge" title="Clades and dates are cited; fossils and continents are synthetic or simplified">CITED + SYNTHETIC</span></div>
      <FeedPill />
      <nav aria-label="View controls">
        <button onClick={() => set({ palette: true })} aria-keyshortcuts="Control+K Meta+K">Search <kbd>⌘K</kbd></button>
        <button aria-pressed={list} onClick={() => set({ listView: !list })} aria-keyshortcuts="L">Text timeline</button>
        <button aria-pressed={reduced} onClick={() => set({ reduced: !reduced })} aria-keyshortcuts="M">Reduced motion</button>
        <button aria-pressed={paused} onClick={() => set({ motionPaused: !paused, playing: false })}>{paused ? "Resume motion" : "Pause motion"}</button>
        <button onClick={() => set((s) => ({ kiosk: { ...s.kiosk, on: true } }))}>Museum mode</button>
        <button aria-pressed={hud} onClick={() => set({ hud: !hud })}>Telemetry <small>({renderer})</small></button>
        <button onClick={() => set({ help: true })} aria-keyshortcuts="?">Keys</button>
        <div className="menu">
          <button aria-expanded={ops} onClick={() => setOps(!ops)}>Failure lab ▾</button>
          {ops ? (
            <div className="menu-pop" role="menu">
              <button role="menuitem" onClick={() => { setOps(false); provider.down = true; set((x) => ({ feed: { ...x.feed, status: "down", message: "simulated outage" } })); loadData(); }}>Take the data service down</button>
              <button role="menuitem" onClick={() => { setOps(false); provider.down = false; set((x) => ({ feed: { ...x.feed, message: "service restored, waiting for the next retry" } })); }}>Bring the data service back</button>
              <button role="menuitem" onClick={() => { setOps(false); set((s) => ({ kiosk: { ...s.kiosk, breakNext: true } })); }}>Break the next museum step</button>
              <button role="menuitem" onClick={() => { setOps(false); document.querySelector<HTMLCanvasElement>(".globe canvas")?.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); }}>Lose the GPU context</button>
              <button role="menuitem" aria-checked={stress} onClick={() => { setOps(false); setStress(!stress); }}>{stress ? "Back to the curated tree" : "Stress test: 20,000-leaf synthetic tree"}</button>
            </div>
          ) : null}
        </div>
      </nav>
    </header>
  );
}

function FeedPill() {
  const f = useApp((s) => s.feed);
  const text = f.status === "ok" ? "Data live" : f.status === "recovered" ? "Data recovered" : f.status === "retrying" ? `Data service down · retry ${f.attempt} in ${Math.round(f.waitMs / 1000)} s` : "Data service down";
  return <span className={`pill feed-${f.status}`} role="status">{f.status === "ok" || f.status === "recovered" ? "●" : "▲"} {text}</span>;
}

export function Banner() {
  const f = useApp((s) => s.feed);
  if (f.status === "ok") return null;
  if (f.status === "recovered") return <div className="banner ok" role="status">Data service recovered; tree and occurrences reloaded. <button onClick={() => set((s) => ({ feed: { ...s.feed, status: "ok" } }))}>Dismiss</button></div>;
  return <div className="banner warn" role="alert"><b>Data service unavailable</b> ({f.message}). Everything already loaded keeps working, and the museum tour runs from the offline cache. {f.status === "retrying" ? <>Retrying with backoff (attempt {f.attempt}).</> : <button onClick={() => loadData()}>Retry now</button>}</div>;
}

function Breadcrumb({ t }: { t: TaxonFact }) {
  const tree = useApp((s) => s.tree)!;
  const path = lineage(tree, t.id);
  return (
    <ol className="crumbs" aria-label="Lineage, oldest first" key={t.id}>
      {path.map((x, i) => <li key={x.id} style={{ animationDelay: `${i * 60}ms` }}><button onClick={() => select(x.id)} aria-current={x.id === t.id ? "true" : undefined}>{x.common}</button></li>)}
    </ol>
  );
}

function TaxonCard({ t }: { t: TaxonFact }) {
  const tree = useApp((s) => s.tree)!;
  const fossils = useApp((s) => s.fossils);
  const bundle = useApp((s) => s.bundle)!;
  const viewed = useApp((s) => s.viewed);
  const occ = useMemo(() => queryFossils(fossils, tree, { taxon: t.id }), [fossils, tree, t.id]);
  const rec = useMemo(() => recommend(tree, viewed), [tree, viewed]);
  const kids = tree.children.get(t.id) ?? [];
  const src = new Map(bundle.sources.map((s) => [s.key, s.citation]));
  return (
    <section aria-label={`${t.name}`}>
      <p className="rank">{t.rank}</p>
      <h2>{t.common} <i>{t.name}</i></h2>
      <Breadcrumb t={t} />
      <dl className="kv">
        <dt>First appears</dt><dd>{rangeText(t.first)}</dd>
        <dt>Last appears</dt><dd>{t.last ? rangeText(t.last) : "still living"}</dd>
        <dt>Period</dt><dd>{unitAt((t.first[0] + t.first[1]) / 2, "period")?.name ?? unitAt((t.first[0] + t.first[1]) / 2, "eon")?.name}</dd>
        <dt>Descendant lineages here</dt><dd>{descendants(tree, t.id).length}</dd>
        <dt>Occurrences on the map</dt><dd>{occ.length} <small>(synthetic)</small></dd>
      </dl>
      {t.note ? <p className="note">{t.note}</p> : null}
      {kids.length ? <><h3>Branches</h3><ul className="mini">{kids.map((k) => <li key={k.id}><button onClick={() => select(k.id)}>{k.common}{k.last ? " †" : ""}</button></li>)}</ul></> : null}
      <h3>Sources</h3>
      <ul className="sources">{t.ref.map((r) => <li key={r}>{src.get(r)}</li>)}</ul>
      {rec.length ? <><h3>Explore next</h3><ul className="mini">{rec.map((k) => <li key={k.id}><button onClick={() => select(k.id)}>{k.common}</button></li>)}</ul></> : null}
      <div className="row"><button onClick={() => jump((t.first[0] + t.first[1]) / 2)}>Go to its first appearance</button><button className="ghost" onClick={() => select(null)}>Close</button></div>
    </section>
  );
}

export function ExtinctionCard() {
  const ext = useApp((s) => s.extinction);
  const tree = useApp((s) => s.tree);
  const reduced = useApp((s) => s.reduced);
  const [, tick] = useState(0);
  useEffect(() => { const iv = setInterval(() => tick((k) => k + 1), 200); return () => clearInterval(iv); }, []);
  if (!ext || !tree) return null;
  const e = EXTINCTIONS.find((x) => x.id === ext.id)!;
  const lost = lostAt(tree, e), surv = survivorsOf(tree, e);
  const { phase } = extinctionPhase(extinctionElapsed(ext), reduced);
  return (
    <section aria-label={`${e.name} extinction`}>
      <p className="rank">mass extinction</p>
      <h2>{e.name}</h2>
      <p className="phase" aria-live="polite">{phase === "impact" ? "Impact" : phase === "collapse" ? "Lineages collapsing…" : phase === "aftermath" ? "Aftermath" : "Before"}</p>
      <dl className="kv">
        <dt>When</dt><dd>{rangeText(e.age)}</dd>
        <dt>Species lost (estimate)</dt><dd>about {e.estimatedLossPct}%</dd>
        <dt>Duration</dt><dd>{e.durationNote}</dd>
      </dl>
      <p>{e.description}</p>
      <h3>Lineages in this tree that end here ({lost.length})</h3>
      {lost.length ? <ul className="mini lost">{lost.map((t) => <li key={t.id}><button onClick={() => select(t.id)}>† {t.common}</button></li>)}</ul> : <p className="muted">None of the curated lineages end here: this event cut genera and species inside groups that survived.</p>}
      <h3>Lineages that cross it ({surv.length})</h3>
      <p className="muted small">{surv.slice(0, 14).map((t) => t.common).join(", ")}{surv.length > 14 ? ", …" : ""}</p>
      <h3>Sources</h3>
      <ul className="sources">{e.ref.map((r) => <li key={r}>{get().bundle?.sources.find((s) => s.key === r)?.citation}</li>)}</ul>
      <div className="row"><button onClick={() => triggerExtinction(e.id)}>Replay</button><button className="ghost" onClick={() => { set({ extinction: null }); send({ type: "CLEAR" }); }}>Close</button></div>
    </section>
  );
}

export function Inspector() {
  const view = useApp((s) => s.view);
  const sel = useApp((s) => (s.selected ? s.tree?.byId.get(s.selected) ?? null : null));
  if (view === "extinction") return <aside className="panel right" aria-label="Inspector"><ExtinctionCard /></aside>;
  if (view === "focus" && sel) return <aside className="panel right" aria-label="Inspector"><TaxonCard t={sel} /></aside>;
  return (
    <aside className="panel right hint" aria-label="Inspector">
      <h2>Explore</h2>
      <p>Play time forward, click a branch, or search with <kbd>⌘K</kbd>. The faded start of each branch is its first-appearance range; † marks extinct lineages.</p>
      <h3>The Big Five</h3>
      <ul className="mini">{EXTINCTIONS.map((e) => <li key={e.id}><button onClick={() => triggerExtinction(e.id)}>▲ {e.name} · {ago(e.age[1]).replace(" ago", "")} · ~{e.estimatedLossPct}%</button></li>)}</ul>
      <p className="legend"><span className="sw extant" /> living lineage <span className="sw extinct" /> extinct <span className="sw lost" /> lost in the event shown</p>
    </aside>
  );
}

export function Timeline() {
  const t = useApp((s) => s.time), playing = useApp((s) => s.playing), rate = useApp((s) => s.rate);
  const x = timeToX(t);
  const slider = Math.round(x * 10000);
  const eras = TIMESCALE.filter((u) => u.level === "eon" || u.level === "era");
  return (
    <footer className="timeline" aria-label="Time">
      <div className="transport">
        <button onClick={() => set({ playing: !playing, motionPaused: false })} aria-keyshortcuts="Space">{playing ? "Pause" : "Play"}</button>
        <label>Speed <select value={rate} onChange={(e) => set({ rate: +e.target.value })}>{[0.005, 0.01, 0.02, 0.05].map((v) => <option key={v} value={v}>{v === 0.02 ? "normal" : v < 0.02 ? (v === 0.005 ? "slowest" : "slow") : "fast"}</option>)}</select></label>
        <button onClick={() => jump(4500)}>4.5 Ga</button>
        <button onClick={() => jump(150)}>Jump to the dinosaurs</button>
        <button onClick={() => jump(0)}>Today</button>
        <output className="clock">{ago(t)} · {unitAt(t, "period")?.name ?? unitAt(t, "eon")?.name ?? "Hadean"}</output>
      </div>
      <div className="track">
        <svg viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden>
          {eras.map((u) => <rect key={u.name} x={timeToX(u.start) * 1000} width={(timeToX(u.end) - timeToX(u.start)) * 1000} y={u.level === "eon" ? 0 : 14} height={u.level === "eon" ? 13 : 13} className={`band band-${u.name}`} />)}
          {EXTINCTIONS.map((e) => <line key={e.id} x1={timeToX(e.age[1]) * 1000} x2={timeToX(e.age[1]) * 1000} y1={0} y2={30} className="tick-ext" />)}
          <line x1={x * 1000} x2={x * 1000} y1={0} y2={30} className="cursor" />
        </svg>
        <input type="range" min={0} max={10000} step={1} value={slider} aria-label="Geological time" aria-valuetext={ago(t)} onChange={(e) => { set({ playing: false }); jump(xToTime(+e.target.value / 10000)); }} />
        <div className="hours" aria-hidden>{[4000, 2500, 1000, 539, 252, 66, 10, 1].map((m) => <span key={m} style={{ left: `${timeToX(m) * 100}%` }}>{m >= 1000 ? `${m / 1000} Ga` : `${m} Ma`}</span>)}</div>
      </div>
      <p className="tl-legend">Deep-time scale (logarithmic): the last 539 million years (the Phanerozoic) take the right three quarters. Red marks: the Big Five extinctions.</p>
    </footer>
  );
}
