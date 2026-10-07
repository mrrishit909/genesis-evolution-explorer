"use client";
// Command palette and keyboard help (native <dialog> for focus trap and Escape).
import { useEffect, useMemo, useRef, useState } from "react";
import { EXTINCTIONS, search } from "@genesis/domain";
import { jump, select, set, triggerExtinction, useApp } from "../store.ts";

function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    const c = () => onClose();
    d.addEventListener("close", c);
    return () => d.removeEventListener("close", c);
  }, [open, onClose]);
  return ref;
}

export function Palette() {
  const open = useApp((s) => s.palette);
  const close = useMemo(() => () => set({ palette: false }), []);
  const ref = useDialog(open, close);
  const [q, setQ] = useState(""), [k, setK] = useState(0);
  const tree = useApp((s) => s.tree);
  const items = useMemo(() => {
    const t = q.trim().toLowerCase();
    const taxa = tree ? search(tree, q, 8).map((x) => ({ label: `${x.common} · ${x.name}`, run: () => select(x.id) })) : [];
    const ev = EXTINCTIONS.filter((e) => !t || e.name.toLowerCase().includes(t) || e.id.includes(t)).map((e) => ({ label: `▲ ${e.name} extinction`, run: () => triggerExtinction(e.id) }));
    const acts = [
      { label: "Go to 4.5 billion years ago", run: () => jump(4500) }, { label: "Jump to the dinosaurs (150 Ma)", run: () => jump(150) }, { label: "Go to today", run: () => jump(0) },
      { label: "Toggle text timeline", run: () => set((s) => ({ listView: !s.listView })) }, { label: "Toggle reduced motion", run: () => set((s) => ({ reduced: !s.reduced })) },
      { label: "Museum mode", run: () => set((s) => ({ kiosk: { ...s.kiosk, on: true } })) },
    ].filter((a) => !t || a.label.toLowerCase().includes(t));
    return [...taxa, ...(t ? ev : []), ...acts];
  }, [q, tree]);
  const run = (i: number) => { items[i]?.run(); set({ palette: false }); setQ(""); };
  return (
    <dialog ref={ref} className="dialog palette" aria-label="Search">
      <input autoFocus placeholder="Search taxa by name, extinctions, actions…" value={q} role="combobox" aria-expanded aria-controls="palette-list" aria-activedescendant={`pi-${k}`}
        onChange={(e) => { setQ(e.target.value); setK(0); }}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setK(Math.min(items.length - 1, k + 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setK(Math.max(0, k - 1)); } if (e.key === "Enter") { e.preventDefault(); run(k); } }} />
      <ul id="palette-list" role="listbox">{items.map((it, i) => <li key={i} id={`pi-${i}`} role="option" aria-selected={i === k}><button onClick={() => run(i)}>{it.label}</button></li>)}</ul>
    </dialog>
  );
}

export function Help() {
  const open = useApp((s) => s.help);
  const close = useMemo(() => () => set({ help: false }), []);
  const ref = useDialog(open, close);
  const keys = [["⌘K / Ctrl K / /", "search"], ["Space", "play / pause time"], ["← →", "step through time (Shift: bigger steps)"], ["↑ ↓", "previous / next branch in the tree"], ["Enter", "open the focused branch"], ["Backspace", "go to the parent lineage"], ["E", "next extinction"], ["L", "text timeline"], ["M", "reduced motion"], ["P", "pause all motion"], ["Esc", "back"]];
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="help-title">
      <h2 id="help-title">Keyboard</h2>
      <table><tbody>{keys.map(([a, b]) => <tr key={a}><th scope="row"><kbd>{a}</kbd></th><td>{b}</td></tr>)}</tbody></table>
      <button onClick={close}>Close</button>
      <p className="muted small">Tree branches are buttons in the page order: Tab moves between them.</p>
    </dialog>
  );
}
