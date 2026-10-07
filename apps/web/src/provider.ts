// Data providers. The public sandbox reads the bundled fixtures (StaticProvider); the Docker build talks to the API (ApiProvider).
// Either can be told the data service is down, which is the failure the museum kiosk must survive.
import type { ExtinctionFact, Fossil, SceneScript, Source, TaxonFact, TimeUnit } from "@genesis/domain";
import { traceparent } from "@genesis/telemetry";

export class FeedError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }
export interface Bundle { version: string; taxa: TaxonFact[]; extinctions: ExtinctionFact[]; timescale: TimeUnit[]; sources: Source[]; tours: SceneScript[] }
export interface DataProvider { readonly kind: "static" | "api"; down: boolean; load(): Promise<{ bundle: Bundle; fossils: Fossil[] }> }

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const r = await fetch(url, { headers: { traceparent: traceparent(), ...headers } });
  if (!r.ok) { let m = `${r.status} ${r.statusText}`; try { m = (await r.json())?.error?.message ?? m; } catch { /* not json */ } throw new FeedError(r.status, m); }
  return r.json() as Promise<T>;
}

export class StaticProvider implements DataProvider {
  readonly kind = "static" as const;
  down = false;
  async load() {
    if (this.down) { await new Promise((r) => setTimeout(r, 300)); throw new FeedError(503, "data service unavailable (simulated outage)"); }
    const [bundle, f] = await Promise.all([getJson<Bundle>(`${base}/data/genesis.json`), getJson<{ fossils: Fossil[] }>(`${base}/data/fossils.json`)]);
    return { bundle, fossils: f.fossils };
  }
}

export class ApiProvider implements DataProvider {
  readonly kind = "api" as const;
  down = false;
  private url: string; private token: string;
  constructor(url: string, token: string) { this.url = url; this.token = token; }
  async load() {
    const q = this.down ? "?simulate=outage" : "";
    const h = { authorization: `Bearer ${this.token}` };
    const [bundle, f] = await Promise.all([getJson<Bundle>(`${this.url}/v1/bundle${q}`, h), getJson<{ items: Fossil[] }>(`${this.url}/v1/fossils?limit=5000`, h)]);
    return { bundle, fossils: f.items };
  }
}

export const makeProvider = (): DataProvider => (process.env.NEXT_PUBLIC_API_URL ? new ApiProvider(process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_DEMO_TOKEN ?? "museum-viewer-demo") : new StaticProvider());

export async function withRetry<T>(fn: () => Promise<T>, onWait: (attempt: number, ms: number, err: Error) => void, max = 6): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try { return await fn(); } catch (e) {
      if (attempt >= max) throw e;
      const ms = Math.min(16000, 1000 * 2 ** (attempt - 1));
      onWait(attempt, ms, e as Error);
      await new Promise((r) => setTimeout(r, ms));
    }
  }
}
