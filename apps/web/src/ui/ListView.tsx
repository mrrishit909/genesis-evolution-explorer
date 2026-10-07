"use client";
// Non-motion timeline mode and text alternative: the whole tree as a nested list and every event in time order, with ranges and
// sources. Nothing here depends on WebGL or animation.
import { EXTINCTIONS, rangeText, type TaxonFact, type Tree } from "@genesis/domain";
import { select, triggerExtinction, useApp } from "../store.ts";

function Node({ t, tree }: { t: TaxonFact; tree: Tree }) {
  const kids = tree.children.get(t.id) ?? [];
  return (
    <li>
      <button className="linklike" onClick={() => select(t.id)}>{t.common}</button> <i>{t.name}</i> <span className="muted small">— first {rangeText(t.first)}{t.last ? `; last ${rangeText(t.last)} †` : "; living"}</span>
      {kids.length ? <ul>{kids.map((k) => <Node key={k.id} t={k} tree={tree} />)}</ul> : null}
    </li>
  );
}

export default function ListView() {
  const tree = useApp((s) => s.tree);
  const bundle = useApp((s) => s.bundle);
  const webgl = useApp((s) => s.webgl);
  if (!tree || !bundle) return <main className="listview" aria-label="Text timeline"><p>Loading…</p></main>;
  const events = [
    ...tree.taxa.map((t) => ({ at: t.first[1], text: `${t.common} (${t.name}) first appears`, range: rangeText(t.first), ref: t.ref, id: t.id, kind: "taxon" as const })),
    ...tree.taxa.filter((t) => t.last).map((t) => ({ at: t.last![1], text: `last ${t.common}`, range: rangeText(t.last!), ref: t.ref, id: t.id, kind: "taxon" as const })),
    ...EXTINCTIONS.map((e) => ({ at: e.age[1], text: `${e.name} mass extinction, about ${e.estimatedLossPct}% of species`, range: rangeText(e.age), ref: e.ref, id: e.id, kind: "event" as const })),
  ].sort((a, b) => b.at - a.at);
  return (
    <main className="listview" aria-label="Text timeline">
      {webgl !== "ok" ? <p className="banner warn" role="status">{webgl === "lost" ? "The GPU context was lost; the globe comes back when the browser restores it. Everything is here meanwhile." : "No WebGL in this browser, so the explorer runs as text."}</p> : null}
      <h2>Timeline, oldest first</h2>
      <div className="table-wrap">
        <table>
          <caption>{events.length} dated events. Ranges are the evidence, not rounding.</caption>
          <thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Sources</th></tr></thead>
          <tbody>{events.map((e, i) => (
            <tr key={i} className={e.kind === "event" ? "ev" : ""}><td>{e.range}</td>
              <td><button className="linklike" onClick={() => (e.kind === "event" ? triggerExtinction(e.id) : select(e.id))}>{e.text}</button></td><td className="small">{e.ref.join(", ")}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <h2>The tree as a list</h2>
      <ul className="textree"><Node t={tree.root} tree={tree} /></ul>
      <h2>Sources</h2>
      <ol className="sources">{bundle.sources.map((s) => <li key={s.key} id={`src-${s.key}`}><code>{s.key}</code> {s.citation}</li>)}</ol>
    </main>
  );
}
