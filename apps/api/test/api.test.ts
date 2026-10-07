// API contract (every body validated against the published OpenAPI 3.1), SQL tree queries checked against the domain functions,
// authorization matrix, tenant isolation, idempotency, rate limits and the simulated outage, against a real Postgres.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Ajv } from "ajv";
import pg from "pg";
import { EXTINCTIONS, TOUR_DINOSAURS_TO_BIRDS, buildTree, descendants, generateFossils, lineage, lostAt, presence, queryFossils } from "../../../packages/domain/src/index.ts";
import { migrate } from "../src/migrate.ts";
import { seed } from "../src/seed.ts";
import { build } from "../src/server.ts";
import { pool } from "../src/db.ts";

type App = Awaited<ReturnType<typeof build>>;
let app: App;
let spec: { paths: Record<string, Record<string, { responses: Record<string, { content?: { "application/json"?: { schema: object } } }> }>> };
const ajv = new Ajv({ strict: false, allErrors: true });
ajv.addFormat("uuid", /^[0-9a-f-]{36}$/).addFormat("date-time", (s: string) => !Number.isNaN(Date.parse(s)));
const ED = { authorization: "Bearer museum-editor-demo" }, VIEW = { authorization: "Bearer museum-viewer-demo" }, OTHER = { authorization: "Bearer school-editor-demo" };
const tree = buildTree();
const fossils = generateFossils(tree);

async function call(method: "GET" | "POST", url: string, headers: Record<string, string> = {}, body?: unknown, route?: string) {
  const r = await app.inject({ method, url, headers: body ? { "content-type": "application/json", ...headers } : headers, payload: body ? JSON.stringify(body) : undefined });
  const path = route ?? url.split("?")[0];
  const schema = spec.paths[path]?.[method.toLowerCase()]?.responses?.[String(r.statusCode)]?.content?.["application/json"]?.schema;
  if (schema && r.headers["content-type"]?.toString().includes("json") && !ajv.validate(schema, r.json())) throw new Error(`${method} ${url} ${r.statusCode} does not match its OpenAPI schema: ${ajv.errorsText()}`);
  return r;
}

beforeAll(async () => {
  await migrate();
  await seed(undefined, true);
  app = await build({ logger: false, rateLimit: 400, mail: null });
  await app.ready();
  spec = app.swagger() as unknown as typeof spec;
}, 120_000);
afterAll(async () => { await app.close(); await pool.end(); });

describe("contract", () => {
  it("OpenAPI 3.1 covers the blueprint's endpoints", () => {
    const s = app.swagger() as { openapi: string; paths: Record<string, unknown> };
    expect(s.openapi).toBe("3.1.0");
    for (const p of ["/v1/taxa/{id}", "/v1/taxa/{id}/lineage", "/v1/taxa/{id}/descendants", "/v1/fossils", "/v1/time/{mya}/snapshot", "/v1/extinctions/{id}", "/v1/search"]) expect(Object.keys(s.paths)).toContain(p);
  });
});

describe("tree queries in SQL agree with the domain", () => {
  it("lineage (recursive CTE) matches lineage()", async () => {
    for (const id of ["passer_domesticus", "tyrannosaurus", "homo_sapiens", "life"]) {
      const r = await call("GET", `/v1/taxa/${id}/lineage`, {}, undefined, "/v1/taxa/{id}/lineage");
      expect(r.json().items.map((t: { slug: string }) => t.slug)).toEqual(lineage(tree, id).map((t) => t.id));
    }
  });
  it("descendants with pagination match descendants()", async () => {
    const got: string[] = [];
    let cursor = "";
    for (let i = 0; i < 20; i++) {
      const r = await call("GET", `/v1/taxa/theropoda/descendants?limit=4${cursor ? `&cursor=${cursor}` : ""}`, {}, undefined, "/v1/taxa/{id}/descendants");
      got.push(...r.json().items.map((t: { slug: string }) => t.slug));
      if (!r.json().nextCursor) break;
      cursor = r.json().nextCursor;
    }
    expect(got.sort()).toEqual(descendants(tree, "theropoda").map((t) => t.id).sort());
  });
  it("fossil queries (taxon subtree, age overlap, box, across 180°) match queryFossils()", async () => {
    const cases = [
      ["taxon=theropoda&age_min=66&age_max=70", { taxon: "theropoda", ageMin: 66, ageMax: 70 }],
      ["taxon=theropoda&include_descendants=false", { taxon: "theropoda", includeDescendants: false }],
      ["bbox=-130,20,-60,70", { bbox: [-130, 20, -60, 70] }],
      ["bbox=170,-90,-170,90&age_max=300", { bbox: [170, -90, -170, 90], ageMax: 300 }],
    ] as const;
    for (const [q, dq] of cases) {
      const r = await call("GET", `/v1/fossils?${q}&limit=5000`);
      const expected = queryFossils(fossils, tree, dq as never).map((f) => `${f.taxon}:${f.minAge}:${f.lon}`).sort();
      expect(r.json().items.map((f: { taxon: string; minAge: number; lon: number }) => `${f.taxon}:${f.minAge}:${f.lon}`).sort()).toEqual(expected);
      expect(r.json().items.every((f: { synthetic: boolean }) => f.synthetic)).toBe(true);
    }
    expect((await call("GET", "/v1/fossils?age_min=10&age_max=5")).statusCode).toBe(400);
    expect((await call("GET", "/v1/fossils?taxon=unicorn")).statusCode).toBe(404);
    const page = await call("GET", "/v1/fossils?limit=100");
    const p2 = await call("GET", `/v1/fossils?limit=100&cursor=${page.json().nextCursor}`);
    expect(new Set([...page.json().items, ...p2.json().items].map((f: { id: string }) => f.id)).size).toBe(200);
  });
  it("time snapshot matches presence(); extinction losses match lostAt()", async () => {
    for (const t of [3000, 520, 252, 150, 66.02, 0]) {
      const r = await call("GET", `/v1/time/${t}/snapshot`, {}, undefined, "/v1/time/{mya}/snapshot");
      const expected = tree.taxa.map((x) => [x.id, presence(x, t)] as const).filter(([, p]) => p !== "not-yet" && p !== "gone").map(([id, p]) => `${id}:${p}`).sort();
      expect(r.json().alive.map((a: { slug: string; presence: string }) => `${a.slug}:${a.presence}`).sort()).toEqual(expected);
    }
    expect((await call("GET", "/v1/time/66.02/snapshot", {}, undefined, "/v1/time/{mya}/snapshot")).json().period).toBe("Cretaceous");
    for (const e of EXTINCTIONS) {
      const r = await call("GET", `/v1/extinctions/${e.id}`, {}, undefined, "/v1/extinctions/{id}");
      expect(r.json().lost).toEqual(lostAt(tree, e).map((t) => t.id).sort());
      expect(r.json().estimatedLossPct).toBe(e.estimatedLossPct);
    }
    expect((await call("GET", "/v1/extinctions")).json().items).toHaveLength(5);
    expect((await call("GET", "/v1/extinctions/nope", {}, undefined, "/v1/extinctions/{id}")).statusCode).toBe(404);
  });
  it("search ranks exact matches first and ignores LIKE wildcards", async () => {
    expect((await call("GET", "/v1/search?q=Tyrannosaurus")).json().items[0].slug).toBe("tyrannosaurus");
    expect((await call("GET", "/v1/search?q=house%20sparrow")).json().items[0].slug).toBe("passer_domesticus");
    expect((await call("GET", "/v1/search?q=%25")).json().items.length).toBeLessThan(56);
    const t = (await call("GET", "/v1/taxa/archaeopteryx", {}, undefined, "/v1/taxa/{id}")).json();
    expect(t.first).toEqual([148.5, 152]);
    expect(t.ref).toContain("rauhut2018");
    expect((await call("GET", `/v1/taxa/${t.id}`, {}, undefined, "/v1/taxa/{id}")).json().slug).toBe("archaeopteryx");
    expect((await call("GET", "/v1/taxa/NOT%20VALID", {}, undefined, "/v1/taxa/{id}")).statusCode).toBe(400);
  });
});

describe("tours: authz, tenant isolation, idempotency, audit", () => {
  const tour = { ...TOUR_DINOSAURS_TO_BIRDS, slug: "school-trip", title: "School trip" };
  it("authorization matrix", async () => {
    expect((await call("GET", "/v1/tours")).statusCode).toBe(401);
    expect((await call("GET", "/v1/tours", { authorization: "Bearer nope" })).statusCode).toBe(401);
    expect((await call("POST", "/v1/tours", { ...VIEW, "idempotency-key": "viewer-0001" }, tour)).statusCode).toBe(403);
    expect((await call("GET", "/v1/tours", VIEW)).json().items.map((x: { slug: string }) => x.slug)).toEqual(["dinosaurs-to-birds"]);
  });
  it("creates once, replays the same key, refuses a reused key with another body, validates scripts", async () => {
    expect((await call("POST", "/v1/tours", ED, tour)).statusCode).toBe(400); // no Idempotency-Key
    const a = await call("POST", "/v1/tours", { ...ED, "idempotency-key": "tour-key-0001" }, tour);
    expect(a.statusCode).toBe(201);
    expect(a.json().steps).toBe(7);
    const b = await call("POST", "/v1/tours", { ...ED, "idempotency-key": "tour-key-0001" }, tour);
    expect(b.headers["idempotent-replayed"]).toBe("true");
    expect(b.json().id).toBe(a.json().id);
    expect((await call("POST", "/v1/tours", { ...ED, "idempotency-key": "tour-key-0001" }, { ...tour, title: "x" })).statusCode).toBe(409);
    expect((await call("POST", "/v1/tours", { ...ED, "idempotency-key": "tour-key-0002" }, tour)).json().error.code).toBe("tour_exists");
    expect((await call("POST", "/v1/tours", { ...ED, "idempotency-key": "tour-key-0003" }, { ...tour, slug: "bad", steps: [{ ...tour.steps[0], focus: "unicorn" }] })).json().error.code).toBe("invalid_script");
    expect((await call("GET", "/v1/tours/school-trip", ED, undefined, "/v1/tours/{slug}")).json().title).toBe("School trip");
  });
  it("another institution cannot see or share this museum's tours; RLS holds without a WHERE clause", async () => {
    expect((await call("GET", "/v1/tours", OTHER)).json().items).toEqual([]);
    expect((await call("GET", "/v1/tours/school-trip", OTHER, undefined, "/v1/tours/{slug}")).statusCode).toBe(404);
    expect((await call("POST", "/v1/tours/school-trip/share", { ...OTHER, "idempotency-key": "share-escape-1" }, { email: "x@example.com" }, "/v1/tours/{slug}/share")).statusCode).toBe(404);
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgresql://genesis_app:app-dev-only@127.0.0.1:55470/genesis" });
    await c.connect();
    expect((await c.query("SELECT count(*)::int n FROM tours")).rows[0].n).toBe(0);
    await expect(c.query("INSERT INTO taxa (id, slug, scientific_name, first_min_mya, first_max_mya) VALUES (gen_random_uuid(), 'x', 'x', 1, 2)")).rejects.toThrow(/permission denied/);
    const school = (await c.query("SELECT id FROM organizations WHERE slug = 'school'")).rows[0].id;
    await c.query("BEGIN"); await c.query("SELECT set_config('app.tenant', $1, true)", [school]);
    expect((await c.query("SELECT count(*)::int n FROM tours")).rows[0].n).toBe(0);
    await expect(c.query("INSERT INTO tours (id, tenant_id, slug, script) SELECT gen_random_uuid(), id, 'evil', '{}' FROM organizations WHERE slug = 'natural-history'")).rejects.toThrow(/row-level security/);
    await c.query("ROLLBACK"); await c.end();
  });
  it("shares a tour and keeps a valid hash-chained audit log", async () => {
    const r = await call("POST", "/v1/tours/school-trip/share", { ...ED, "idempotency-key": "share-key-0001" }, { email: "teacher@example.com" }, "/v1/tours/{slug}/share");
    expect(r.statusCode).toBe(202);
    expect(r.json().status).toBe("queued"); // no mail sink in tests
    expect((await call("POST", "/v1/tours/school-trip/share", { ...ED, "idempotency-key": "share-key-0002" }, { email: "not-an-email" }, "/v1/tours/{slug}/share")).statusCode).toBe(400);
    const a = await call("GET", "/v1/audit", ED);
    expect(a.json().items.map((x: { action: string }) => x.action)).toEqual(["tour.create", "tour.share"]);
    expect(a.json().chainValid).toBe(true);
    expect((await call("GET", "/v1/audit", OTHER)).json().items).toEqual([]);
  });
});

describe("operations", () => {
  it("bundle for the web app; the simulated outage is a structured 503", async () => {
    const b = await call("GET", "/v1/bundle", ED);
    expect(b.json().taxa).toHaveLength(56);
    expect(b.json().tours.map((t: { slug: string }) => t.slug)).toContain("school-trip");
    expect((await call("GET", "/v1/bundle")).json().tours).toEqual([]);
    const o = await call("GET", "/v1/bundle?simulate=outage");
    expect(o.statusCode).toBe(503);
    expect(o.json().error.code).toBe("data_unavailable");
    expect(o.json().error.traceId).toMatch(/^[0-9a-f]{32}$/);
  });
  it("propagates trace context, exposes RED metrics, rate-limits with headers", async () => {
    const tp = "00-0123456789abcdef0123456789abcdef-0123456789abcdef-01";
    expect(String((await app.inject({ method: "GET", url: "/v1/extinctions", headers: { traceparent: tp } })).headers.traceparent)).toContain("0123456789abcdef0123456789abcdef");
    expect((await app.inject({ method: "GET", url: "/metrics" })).body).toMatch(/genesis_request_latency_ms\{route="GET \/v1\/fossils",quantile="0.95"\}/);
    const small = await build({ logger: false, rateLimit: 5, mail: null });
    let last = 200;
    for (let i = 0; i < 10 && last !== 429; i++) last = (await small.inject({ method: "GET", url: "/v1/extinctions" })).statusCode;
    expect(last).toBe(429);
    const r = await small.inject({ method: "GET", url: "/v1/extinctions" });
    expect(r.headers["retry-after"]).toBeDefined();
    expect(r.headers["ratelimit-remaining"]).toBe("0");
    await small.close();
    expect((await app.inject({ method: "POST", url: "/v1/telemetry", headers: { "content-type": "application/json" }, payload: JSON.stringify({ fps: 60 }) })).statusCode).toBe(204);
  });
});
