// Deep links: time, selection, extinction view, list view, reduced motion and museum mode live in the query string.
export interface LinkState { t?: number; sel?: string; x?: string; xf?: number; view?: "list"; rm?: boolean; kiosk?: boolean; idle?: number; enter?: boolean }

export function readLink(search: string): LinkState {
  const q = new URLSearchParams(search), s: LinkState = {};
  const t = Number(q.get("t"));
  if (q.has("t") && Number.isFinite(t) && t >= 0 && t <= 4567) s.t = t;
  const sel = q.get("sel"); if (sel && /^[a-z_]{2,40}$/.test(sel)) s.sel = sel;
  const x = q.get("x"); if (x && /^[a-z-]{3,30}$/.test(x)) s.x = x;
  const xf = Number(q.get("xf")); if (q.has("xf") && xf >= 0 && xf <= 1) s.xf = xf;
  if (q.get("view") === "list") s.view = "list";
  if (q.get("rm") === "1") s.rm = true;
  if (q.get("kiosk") === "1") s.kiosk = true;
  const idle = Number(q.get("idle")); if (Number.isFinite(idle) && idle >= 1000 && idle <= 600000) s.idle = idle;
  if (q.get("enter") === "1") s.enter = true;
  return s;
}

export function writeLink(s: LinkState): string {
  const q = new URLSearchParams();
  if (s.t !== undefined) q.set("t", String(+s.t.toFixed(s.t >= 100 ? 1 : 3)));
  if (s.sel) q.set("sel", s.sel);
  if (s.x) q.set("x", s.x);
  if (s.view) q.set("view", s.view);
  if (s.rm) q.set("rm", "1");
  if (s.kiosk) q.set("kiosk", "1");
  if (s.idle) q.set("idle", String(s.idle));
  const str = q.toString();
  return str ? `?${str}` : "";
}
