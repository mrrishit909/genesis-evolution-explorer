// Typed client for the GENESIS API (shapes match docs/openapi.json): bearer token, a W3C traceparent per call, an Idempotency-Key on
// every mutation, cursor pagination, and ApiError for error bodies.
import type { ExtinctionFact, Range, SceneScript } from "@genesis/domain";

export class ApiError extends Error {
  status: number; code: string; traceId?: string;
  constructor(status: number, code: string, message: string, traceId?: string) { super(message); this.status = status; this.code = code; this.traceId = traceId; }
}
export interface ApiTaxon { id: string; slug: string; name: string; common: string | null; rank: string; parent: string | null; first: Range; last: Range | null; extinct: boolean; ref: string[]; note: string | null }
export interface ApiFossil { id: string; taxon: string; minAge: number; maxAge: number; lon: number; lat: number; formation: string; synthetic: true }
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");

export class GenesisClient {
  private base: string; private token?: string;
  constructor(base: string, token?: string) { this.base = base.replace(/\/$/, ""); this.token = token; }
  private async req<T>(method: string, path: string, body?: unknown, key?: string): Promise<T> {
    const headers: Record<string, string> = { traceparent: `00-${hex(16)}-${hex(8)}-01` };
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    if (method !== "GET") headers["idempotency-key"] = key ?? crypto.randomUUID();
    const r = await fetch(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw new ApiError(r.status, j?.error?.code ?? "http_error", j?.error?.message ?? r.statusText, j?.error?.traceId);
    return j as T;
  }
  taxon(id: string) { return this.req<ApiTaxon>("GET", `/v1/taxa/${id}`); }
  lineage(id: string) { return this.req<{ items: ApiTaxon[] }>("GET", `/v1/taxa/${id}/lineage`); }
  async *descendants(id: string) { let c: string | null = null; do { const p: { items: ApiTaxon[]; nextCursor: string | null } = await this.req("GET", `/v1/taxa/${id}/descendants?limit=200${c ? `&cursor=${c}` : ""}`); yield* p.items; c = p.nextCursor; } while (c); }
  fossils(q: { taxon?: string; age_min?: number; age_max?: number; bbox?: [number, number, number, number]; limit?: number; cursor?: string } = {}) {
    const p = new URLSearchParams(Object.entries({ ...q, bbox: q.bbox?.join(",") }).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
    return this.req<{ items: ApiFossil[]; nextCursor: string | null }>("GET", `/v1/fossils?${p}`);
  }
  snapshot(mya: number) { return this.req<{ mya: number; period: string | null; alive: { slug: string; presence: string }[]; extinctions: string[] }>("GET", `/v1/time/${mya}/snapshot`); }
  extinction(id: string) { return this.req<ExtinctionFact & { lost: string[] }>("GET", `/v1/extinctions/${id}`); }
  search(q: string) { return this.req<{ items: ApiTaxon[] }>("GET", `/v1/search?q=${encodeURIComponent(q)}`); }
  createTour(script: SceneScript, key?: string) { return this.req<{ id: string; slug: string; steps: number }>("POST", "/v1/tours", script, key); }
  shareTour(slug: string, email: string, key?: string) { return this.req<{ status: string }>("POST", `/v1/tours/${slug}/share`, { email }, key); }
}
