// GENESIS API: one Fastify process standing in for the blueprint's taxonomy, phylogeny, fossil, geotime, paleomap, search, content
// and education services (README "Not built" explains why one process). Tree queries are recursive SQL, checked against the domain.
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import swagger from "@fastify/swagger";
import { randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { BLOCKS, RECON_LIMIT_MA, blockAt, unitAt, validateScript, type SceneScript } from "../../../packages/domain/src/index.ts";
import { audit, canonical, pool, sha256, withTenant } from "./db.ts";
import { uuidOf } from "./seed.ts";

interface Auth { org: string; slug: string; role: "viewer" | "editor" | "admin"; label: string }
declare module "fastify" { interface FastifyRequest { auth?: Auth; traceId: string; t0: bigint } }

class ApiError extends Error {
  status: number; code: string; details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) { super(message); this.status = status; this.code = code; this.details = details; }
}

const Err = { type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" }, traceId: { type: "string" }, details: {} }, required: ["code", "message"] } }, required: ["error"] };
const Range = { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 };
const Taxon = { type: "object", required: ["id", "slug", "name", "rank", "first"], properties: { id: { type: "string", format: "uuid" }, slug: { type: "string" }, name: { type: "string" }, common: { type: ["string", "null"] }, rank: { type: "string" }, parent: { type: ["string", "null"] }, first: Range, last: { type: ["array", "null"], items: { type: "number" } }, firstAppearanceMya: { type: "number" }, lastAppearanceMya: { type: ["number", "null"] }, extinct: { type: "boolean" }, ref: { type: "array", items: { type: "string" } }, note: { type: ["string", "null"] } } };
const Fossil = { type: "object", required: ["id", "taxon", "minAge", "maxAge", "lon", "lat"], properties: { id: { type: "string" }, taxon: { type: "string" }, minAge: { type: "number" }, maxAge: { type: "number" }, lon: { type: "number" }, lat: { type: "number" }, formation: { type: "string" }, synthetic: { type: "boolean" } } };
const Extinction = { type: "object", required: ["id", "name", "age", "estimatedLossPct"], properties: { id: { type: "string" }, name: { type: "string" }, age: Range, estimatedLossPct: { type: "number" }, lossOf: { type: "string" }, durationNote: { type: "string" }, description: { type: "string" }, ref: { type: "array", items: { type: "string" } }, lost: { type: "array", items: { type: "string" } } } };
const Page = (item: object) => ({ type: "object", required: ["items"], properties: { items: { type: "array", items: item }, nextCursor: { type: ["string", "null"] } } });
const Script = { type: "object", additionalProperties: true, properties: { slug: { type: "string" }, title: { type: "string" }, steps: { type: "array", items: { type: "object", additionalProperties: true } } } };
const idem = { type: "object", properties: { "idempotency-key": { type: "string", minLength: 8, maxLength: 128 } }, required: ["idempotency-key"] };
const sec = [{ bearer: [] }];
const idParam = { type: "object", properties: { id: { type: "string", pattern: "^[a-z0-9_-]{2,40}$|^[0-9a-f-]{36}$" } } };

const TAXON_COLS = "t.id, t.slug, t.scientific_name, t.common_name, t.rank, p.slug AS parent_slug, t.first_min_mya, t.first_max_mya, t.last_min_mya, t.last_max_mya, t.first_appearance_mya, t.last_appearance_mya, t.extinct, t.metadata";
const taxonOut = (r: Record<string, unknown>) => ({
  id: r.id, slug: r.slug, name: r.scientific_name, common: r.common_name, rank: r.rank, parent: r.parent_slug ?? null,
  first: [Number(r.first_min_mya), Number(r.first_max_mya)], last: r.last_min_mya === null ? null : [Number(r.last_min_mya), Number(r.last_max_mya)],
  firstAppearanceMya: Number(r.first_appearance_mya), lastAppearanceMya: r.last_appearance_mya === null ? null : Number(r.last_appearance_mya), extinct: r.extinct,
  ref: (r.metadata as { ref: string[] }).ref, note: (r.metadata as { note: string | null }).note,
});
const fossilOut = (r: Record<string, unknown>) => ({ id: r.id, taxon: r.taxon_slug, minAge: Number(r.min_age_mya), maxAge: Number(r.max_age_mya), lon: Number(r.lon), lat: Number(r.lat), formation: r.formation, synthetic: true });
const extOut = (r: Record<string, unknown>, lost: string[]) => { const m = r.metadata as { ref: string[]; durationNote: string; lossOf: string }; return { id: r.slug, name: r.name, age: [Number(r.age_min_mya), Number(r.age_max_mya)], estimatedLossPct: Number(r.estimated_loss_pct), lossOf: m.lossOf, durationNote: m.durationNote, description: r.description, ref: m.ref, lost }; };

function limiter(capacity: number, perSec: number) {
  const b = new Map<string, { tokens: number; at: number }>();
  return (key: string) => {
    const now = Date.now(), s = b.get(key) ?? { tokens: capacity, at: now };
    s.tokens = Math.min(capacity, s.tokens + ((now - s.at) / 1000) * perSec); s.at = now;
    const ok = s.tokens >= 1;
    if (ok) s.tokens -= 1;
    b.set(key, s);
    return { ok, remaining: Math.floor(s.tokens), resetS: Math.ceil((capacity - s.tokens) / perSec) };
  };
}

export async function build(opts: { rateLimit?: number; mail?: { host: string; port: number } | null; logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? true, genReqId: () => randomBytes(8).toString("hex"), bodyLimit: 256 * 1024 });
  const cap = opts.rateLimit ?? 240;
  const limit = limiter(cap, cap / 60);
  const mailer = opts.mail === null ? null : nodemailer.createTransport({ host: opts.mail?.host ?? process.env.MAIL_HOST ?? "127.0.0.1", port: opts.mail?.port ?? Number(process.env.MAIL_PORT ?? 1025), secure: false });
  const metrics = new Map<string, { n: number; errors: number; lat: number[] }>();

  await app.register(swagger, {
    openapi: { openapi: "3.1.0", info: { title: "GENESIS API", version: "1.0.0", description: "Tree of life through time. Clades, dates and extinctions are cited (every entry names its sources); fossil occurrences are SYNTHETIC. Dates are ranges [youngest, oldest] in Ma. Mutations need an Idempotency-Key. Errors are {error:{code,message,traceId}}. Lists paginate with ?limit and ?cursor." },
      components: { securitySchemes: { bearer: { type: "http", scheme: "bearer" } } }, servers: [{ url: "http://localhost:8470" }] },
  });

  app.addHook("onRequest", async (req, reply) => {
    req.t0 = process.hrtime.bigint();
    const m = /^00-([0-9a-f]{32})-([0-9a-f]{16})-0[01]$/.exec(String(req.headers.traceparent ?? ""));
    req.traceId = m ? m[1] : randomBytes(16).toString("hex");
    reply.header("traceparent", `00-${req.traceId}-${randomBytes(8).toString("hex")}-01`).header("x-content-type-options", "nosniff").header("referrer-policy", "no-referrer").header("cache-control", "no-store");
    const origin = String(req.headers.origin ?? "");
    if ((process.env.CORS_ORIGINS ?? "http://localhost:8471,http://127.0.0.1:8471").split(",").includes(origin))
      reply.header("access-control-allow-origin", origin).header("vary", "origin").header("access-control-allow-headers", "authorization,content-type,idempotency-key,traceparent").header("access-control-expose-headers", "traceparent,ratelimit-limit,ratelimit-remaining,ratelimit-reset");
    if (req.method === "OPTIONS") return reply.code(204).send();
    const h = String(req.headers.authorization ?? "");
    if (h.startsWith("Bearer ")) {
      const r = await pool.query("SELECT t.role, t.label, o.id, o.slug FROM api_tokens t JOIN organizations o ON o.id = t.organization_id WHERE t.token_sha256 = $1", [sha256(h.slice(7))]);
      if (!r.rows[0]) throw new ApiError(401, "unauthenticated", "unknown token");
      req.auth = { org: r.rows[0].id, slug: r.rows[0].slug, role: r.rows[0].role, label: r.rows[0].label };
    }
    const rl = limit(req.auth?.label ?? req.ip);
    reply.header("ratelimit-limit", cap).header("ratelimit-remaining", rl.remaining).header("ratelimit-reset", rl.resetS);
    if (!rl.ok) { reply.header("retry-after", rl.resetS); throw new ApiError(429, "rate_limited", "too many requests"); }
  });
  app.addHook("onResponse", async (req, reply) => {
    const route = `${req.method} ${req.routeOptions.url ?? "unmatched"}`;
    const m = metrics.get(route) ?? { n: 0, errors: 0, lat: [] };
    m.n++; if (reply.statusCode >= 500) m.errors++;
    m.lat.push(Number(process.hrtime.bigint() - req.t0) / 1e6); if (m.lat.length > 2000) m.lat.shift();
    metrics.set(route, m);
    req.log.info({ traceId: req.traceId, route, status: reply.statusCode, tenant: req.auth?.slug }, "request");
  });
  app.setErrorHandler((e: Error & { statusCode?: number; validation?: unknown }, req, reply) => {
    if (e instanceof ApiError) return reply.code(e.status).send({ error: { code: e.code, message: e.message, traceId: req.traceId, details: e.details } });
    if (e.validation) return reply.code(400).send({ error: { code: "invalid_request", message: e.message, traceId: req.traceId } });
    req.log.error({ err: e, traceId: req.traceId }, "unhandled");
    return reply.code(e.statusCode && e.statusCode < 500 ? e.statusCode : 500).send({ error: { code: "internal", message: e.statusCode && e.statusCode < 500 ? e.message : "internal error", traceId: req.traceId } });
  });

  const need = (req: FastifyRequest, role?: "editor"): Auth => {
    if (!req.auth) throw new ApiError(401, "unauthenticated", "Bearer token required");
    if (role && req.auth.role === "viewer") throw new ApiError(403, "forbidden", "viewer tokens cannot change anything");
    return req.auth;
  };
  async function idempotent(req: FastifyRequest, reply: FastifyReply, run: () => Promise<{ status: number; body: unknown }>) {
    const a = need(req, "editor");
    const key = String(req.headers["idempotency-key"]), hash = sha256(JSON.stringify(req.body ?? null));
    const prior = await withTenant(a.org, (c) => c.query("SELECT request_sha256, status, response FROM idempotency_keys WHERE key = $1", [key]));
    if (prior.rows[0]) {
      if (prior.rows[0].request_sha256 !== hash) throw new ApiError(409, "idempotency_conflict", "this Idempotency-Key was used with a different request");
      return reply.code(prior.rows[0].status).header("idempotent-replayed", "true").send(prior.rows[0].response);
    }
    const out = await run();
    await withTenant(a.org, (c) => c.query("INSERT INTO idempotency_keys (tenant_id, key, method, path, request_sha256, status, response) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING", [a.org, key, req.method, req.url, hash, out.status, out.body]));
    return reply.code(out.status).send(out.body);
  }
  const taxonId = async (id: string) => {
    const r = await pool.query("SELECT id FROM taxa WHERE slug = $1 OR id::text = $1", [id]);
    if (!r.rows[0]) throw new ApiError(404, "not_found", `no taxon ${id}`);
    return r.rows[0].id as string;
  };
  const lostSql = `SELECT t.slug FROM taxa t WHERE t.last_min_mya IS NOT NULL AND t.last_min_mya <= $2 + 0.5 AND t.last_max_mya >= $1 - 0.5 ORDER BY t.slug`;

  app.get("/healthz", { schema: { hide: true } }, async () => { const r = await pool.query("SELECT count(*)::int n FROM taxa"); return { ok: true, taxa: r.rows[0].n }; });
  app.get("/openapi.json", { schema: { hide: true } }, async () => app.swagger());
  app.get("/metrics", { schema: { hide: true } }, async (_, reply) => {
    const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
    const lines = ["# TYPE genesis_requests_total counter", "# TYPE genesis_request_errors_total counter", "# TYPE genesis_request_latency_ms summary"];
    for (const [r, m] of metrics) { const l = `route="${r}"`; lines.push(`genesis_requests_total{${l}} ${m.n}`, `genesis_request_errors_total{${l}} ${m.errors}`); for (const p of [0.5, 0.95, 0.99]) lines.push(`genesis_request_latency_ms{${l},quantile="${p}"} ${q(m.lat, p).toFixed(2)}`); }
    lines.push(`genesis_db_pool_total ${pool.totalCount}`, `genesis_db_pool_waiting ${pool.waitingCount}`);
    return reply.type("text/plain; version=0.0.4").send(lines.join("\n") + "\n");
  });

  app.get("/v1/taxa/:id", { schema: { tags: ["taxonomy"], params: idParam, response: { 200: Taxon, 400: Err, 404: Err } } }, async (req) => {
    const id = await taxonId((req.params as { id: string }).id);
    return taxonOut((await pool.query(`SELECT ${TAXON_COLS} FROM taxa t LEFT JOIN taxa p ON p.id = t.parent_id WHERE t.id = $1`, [id])).rows[0]);
  });
  app.get("/v1/taxa/:id/lineage", { schema: { tags: ["phylogeny"], summary: "Root-to-taxon path (recursive SQL)", params: idParam, response: { 200: { type: "object", properties: { items: { type: "array", items: Taxon } } }, 404: Err } } }, async (req) => {
    const id = await taxonId((req.params as { id: string }).id);
    const r = await pool.query(`WITH RECURSIVE up AS (SELECT id, parent_id, 0 AS d FROM taxa WHERE id = $1 UNION ALL SELECT t.id, t.parent_id, up.d + 1 FROM taxa t JOIN up ON t.id = up.parent_id)
      SELECT ${TAXON_COLS}, up.d FROM up JOIN taxa t ON t.id = up.id LEFT JOIN taxa p ON p.id = t.parent_id ORDER BY up.d DESC`, [id]);
    return { items: r.rows.map(taxonOut) };
  });
  app.get("/v1/taxa/:id/descendants", { schema: { tags: ["phylogeny"], params: idParam, querystring: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 1000, default: 200 }, cursor: { type: "string" } } }, response: { 200: Page(Taxon), 404: Err } } }, async (req) => {
    const id = await taxonId((req.params as { id: string }).id);
    const q = req.query as { limit: number; cursor?: string };
    const after = q.cursor ? Buffer.from(q.cursor, "base64url").toString() : "";
    const r = await pool.query(`WITH RECURSIVE down AS (SELECT id FROM taxa WHERE parent_id = $1 UNION ALL SELECT t.id FROM taxa t JOIN down ON t.parent_id = down.id)
      SELECT ${TAXON_COLS} FROM down JOIN taxa t ON t.id = down.id LEFT JOIN taxa p ON p.id = t.parent_id WHERE t.slug > $2 ORDER BY t.slug LIMIT $3`, [id, after, q.limit + 1]);
    const items = r.rows.slice(0, q.limit).map(taxonOut);
    return { items, nextCursor: r.rows.length > q.limit ? Buffer.from(String(items.at(-1)!.slug)).toString("base64url") : null };
  });

  app.get("/v1/fossils", { schema: { tags: ["fossils"], summary: "SYNTHETIC occurrences overlapping an age window and inside a box (lon0,lat0,lon1,lat1; may cross 180°)",
    querystring: { type: "object", properties: { taxon: { type: "string" }, include_descendants: { type: "boolean", default: true }, age_min: { type: "number", minimum: 0 }, age_max: { type: "number", minimum: 0 }, bbox: { type: "string", pattern: "^-?[\\d.]+,-?[\\d.]+,-?[\\d.]+,-?[\\d.]+$" }, limit: { type: "integer", minimum: 1, maximum: 5000, default: 500 }, cursor: { type: "string" } } },
    response: { 200: Page(Fossil), 400: Err, 404: Err } } }, async (req) => {
    const q = req.query as { taxon?: string; include_descendants: boolean; age_min?: number; age_max?: number; bbox?: string; limit: number; cursor?: string };
    if (q.age_min !== undefined && q.age_max !== undefined && q.age_min > q.age_max) throw new ApiError(400, "invalid_request", "age_min must not exceed age_max");
    const root = q.taxon ? await taxonId(q.taxon) : null;
    const box = q.bbox?.split(",").map(Number) ?? null;
    const after = q.cursor ? Buffer.from(q.cursor, "base64url").toString() : "";
    const r = await pool.query(`WITH RECURSIVE sub AS (SELECT id FROM taxa WHERE id = $1 UNION ALL SELECT t.id FROM taxa t JOIN sub ON t.parent_id = sub.id WHERE $2)
      SELECT f.*, t.slug AS taxon_slug FROM fossil_occurrences f JOIN taxa t ON t.id = f.taxon_id
      WHERE ($1::uuid IS NULL OR f.taxon_id IN (SELECT id FROM sub))
        AND ($3::float8 IS NULL OR f.max_age_mya >= $3) AND ($4::float8 IS NULL OR f.min_age_mya <= $4)
        AND ($5::float8 IS NULL OR (CASE WHEN $5 <= $7 THEN f.lon BETWEEN $5 AND $7 ELSE f.lon >= $5 OR f.lon <= $7 END) AND f.lat BETWEEN $6 AND $8)
        AND f.id::text > $9
      ORDER BY f.id LIMIT $10`, [root, q.include_descendants, q.age_min ?? null, q.age_max ?? null, box?.[0] ?? null, box?.[1] ?? null, box?.[2] ?? null, box?.[3] ?? null, after, q.limit + 1]);
    const items = r.rows.slice(0, q.limit).map(fossilOut);
    return { items, nextCursor: r.rows.length > q.limit ? Buffer.from(String(items.at(-1)!.id)).toString("base64url") : null };
  });

  app.get("/v1/time/:mya/snapshot", { schema: { tags: ["geotime"], summary: "What the evidence says at a time: taxa possibly or certainly alive, the period, nearby extinctions, simplified continent positions",
    params: { type: "object", properties: { mya: { type: "number", minimum: 0, maximum: 4567 } } },
    response: { 200: { type: "object", properties: { mya: { type: "number" }, eon: { type: ["string", "null"] }, era: { type: ["string", "null"] }, period: { type: ["string", "null"] }, alive: { type: "array", items: { type: "object", properties: { slug: { type: "string" }, presence: { type: "string" } } } }, extinctions: { type: "array", items: { type: "string" } }, continents: { type: "array", items: { type: "object", properties: { id: { type: "string" }, name: { type: "string" }, lon: { type: "number" }, lat: { type: "number" } } } }, continentsNote: { type: "string" } } }, 400: Err } } }, async (req) => {
    const t = Number((req.params as { mya: string }).mya);
    const r = await pool.query(`SELECT slug, CASE WHEN $1 > first_min_mya THEN 'maybe-appearing' WHEN last_min_mya IS NULL OR $1 > last_max_mya THEN 'alive' ELSE 'maybe-gone' END AS presence
      FROM taxa WHERE $1 <= first_max_mya AND (last_min_mya IS NULL OR $1 >= last_min_mya) ORDER BY slug`, [t]);
    const ex = await pool.query("SELECT slug FROM extinction_events WHERE $1 BETWEEN age_min_mya - 1 AND age_max_mya + 1", [t]);
    return { mya: t, eon: unitAt(t, "eon")?.name ?? null, era: unitAt(t, "era")?.name ?? null, period: unitAt(t, "period")?.name ?? null, alive: r.rows, extinctions: ex.rows.map((x) => x.slug),
      continents: BLOCKS.map((b) => { const [lon, lat] = blockAt(b, Math.min(t, RECON_LIMIT_MA)); return { id: b.id, name: b.name, lon, lat }; }), continentsNote: "simplified, illustrative blocks; not a plate reconstruction" };
  });

  app.get("/v1/extinctions", { schema: { tags: ["extinctions"], response: { 200: { type: "object", properties: { items: { type: "array", items: Extinction } } } } } }, async () => {
    const r = await pool.query("SELECT * FROM extinction_events ORDER BY age_max_mya DESC");
    return { items: await Promise.all(r.rows.map(async (e) => extOut(e, (await pool.query(lostSql, [e.age_min_mya, e.age_max_mya])).rows.map((x) => x.slug)))) };
  });
  app.get("/v1/extinctions/:id", { schema: { tags: ["extinctions"], params: idParam, response: { 200: Extinction, 404: Err } } }, async (req) => {
    const r = await pool.query("SELECT * FROM extinction_events WHERE slug = $1 OR id::text = $1", [(req.params as { id: string }).id]);
    if (!r.rows[0]) throw new ApiError(404, "not_found", "no such extinction");
    return extOut(r.rows[0], (await pool.query(lostSql, [r.rows[0].age_min_mya, r.rows[0].age_max_mya])).rows.map((x) => x.slug));
  });

  app.get("/v1/search", { schema: { tags: ["search"], querystring: { type: "object", required: ["q"], properties: { q: { type: "string", minLength: 1, maxLength: 80 }, limit: { type: "integer", minimum: 1, maximum: 50, default: 10 } } }, response: { 200: { type: "object", properties: { items: { type: "array", items: Taxon } } }, 400: Err } } }, async (req) => {
    const { q, limit: n } = req.query as { q: string; limit: number };
    const r = await pool.query(`SELECT ${TAXON_COLS},
        GREATEST(CASE WHEN lower(t.scientific_name) = lower($1) OR lower(t.common_name) = lower($1) THEN 4 ELSE 0 END,
                 CASE WHEN t.scientific_name ILIKE $1 || '%' OR t.common_name ILIKE $1 || '%' THEN 3 ELSE 0 END,
                 CASE WHEN t.scientific_name ILIKE '% ' || $1 || '%' OR t.common_name ILIKE '% ' || $1 || '%' THEN 2 ELSE 0 END,
                 CASE WHEN t.scientific_name ILIKE '%' || $1 || '%' OR t.common_name ILIKE '%' || $1 || '%' THEN 1 ELSE 0 END) AS score
      FROM taxa t LEFT JOIN taxa p ON p.id = t.parent_id WHERE t.scientific_name ILIKE '%' || $1 || '%' OR t.common_name ILIKE '%' || $1 || '%'
      ORDER BY score DESC, t.scientific_name LIMIT $2`, [q.replace(/[%_\\]/g, ""), n]);
    return { items: r.rows.map(taxonOut) };
  });

  // everything the web app needs in one call (API mode of the static site); ?simulate=outage is the failure the kiosk must survive
  app.get("/v1/bundle", { schema: { tags: ["content"], querystring: { type: "object", properties: { simulate: { type: "string", enum: ["outage"] } } } } }, async (req) => {
    if ((req.query as { simulate?: string }).simulate === "outage" || process.env.FAIL_DATA === "1") throw new ApiError(503, "data_unavailable", "data service unavailable (simulated outage)");
    const [taxa, ext, src] = await Promise.all([pool.query(`SELECT ${TAXON_COLS} FROM taxa t LEFT JOIN taxa p ON p.id = t.parent_id ORDER BY t.first_max_mya DESC`), pool.query("SELECT * FROM extinction_events ORDER BY age_max_mya DESC"), pool.query("SELECT * FROM sources ORDER BY key")]);
    const tours = req.auth ? (await withTenant(req.auth.org, (c) => c.query("SELECT script FROM tours WHERE deleted_at IS NULL ORDER BY created_at"))).rows.map((x) => x.script) : [];
    return { version: "curated-v1", taxa: taxa.rows.map((r) => { const t = taxonOut(r); return { id: t.slug, name: t.name, common: t.common, rank: t.rank, parent: t.parent, first: t.first, last: t.last, ref: t.ref, note: t.note ?? undefined }; }),
      extinctions: ext.rows.map((e) => { const x = extOut(e, []); return { ...x, lost: undefined }; }), timescale: (await import("../../../packages/domain/src/data.ts")).TIMESCALE, sources: src.rows.map((s) => ({ key: s.key, citation: s.citation })), tours };
  });

  app.post("/v1/tours", { schema: { tags: ["education"], security: sec, summary: "Save a guided tour (a structured scene script) for this institution", headers: idem, body: Script, response: { 201: { type: "object", properties: { id: { type: "string" }, slug: { type: "string" }, steps: { type: "integer" } } }, 400: Err, 401: Err, 403: Err, 409: Err } } }, async (req, reply) =>
    idempotent(req, reply, async () => {
      const a = need(req, "editor");
      const s = req.body as SceneScript;
      const errors = validateScript(s);
      if (errors.length) throw new ApiError(400, "invalid_script", errors.join("; "), errors);
      const id = uuidOf(`tour:${a.slug}:${s.slug}`);
      await withTenant(a.org, async (c) => {
        const r = await c.query("INSERT INTO tours (id, tenant_id, slug, script, created_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (tenant_id, slug) DO NOTHING RETURNING id", [id, a.org, s.slug, s, a.label]);
        if (!r.rows[0]) throw new ApiError(409, "tour_exists", `a tour called ${s.slug} already exists`);
        await audit(c, a.org, a.label, "tour.create", s.slug, { steps: s.steps.length }, req.traceId);
      });
      return { status: 201, body: { id, slug: s.slug, steps: s.steps.length } };
    }));
  app.get("/v1/tours", { schema: { tags: ["education"], security: sec, response: { 200: { type: "object", properties: { items: { type: "array", items: Script } } }, 401: Err } } }, async (req) => {
    const a = need(req);
    return { items: (await withTenant(a.org, (c) => c.query("SELECT script FROM tours WHERE deleted_at IS NULL ORDER BY created_at"))).rows.map((x) => x.script) };
  });
  app.get("/v1/tours/:slug", { schema: { tags: ["education"], security: sec, params: { type: "object", properties: { slug: { type: "string" } } }, response: { 200: Script, 401: Err, 404: Err } } }, async (req) => {
    const a = need(req);
    const r = await withTenant(a.org, (c) => c.query("SELECT script FROM tours WHERE slug = $1 AND deleted_at IS NULL", [(req.params as { slug: string }).slug]));
    if (!r.rows[0]) throw new ApiError(404, "not_found", "no such tour"); // another institution's tours are invisible, so they 404 too
    return r.rows[0].script;
  });
  app.post("/v1/tours/:slug/share", { schema: { tags: ["education"], security: sec, summary: "E-mail a tour link (to the local mail sink in Docker)", headers: idem, params: { type: "object", properties: { slug: { type: "string" } } },
    body: { type: "object", required: ["email"], properties: { email: { type: "string", pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$" } } }, response: { 202: { type: "object", properties: { status: { type: "string" } } }, 400: Err, 401: Err, 403: Err, 404: Err, 409: Err } } }, async (req, reply) =>
    idempotent(req, reply, async () => {
      const a = need(req, "editor");
      const slug = (req.params as { slug: string }).slug, { email } = req.body as { email: string };
      let status = "queued";
      await withTenant(a.org, async (c) => {
        const t = await c.query("SELECT id, script FROM tours WHERE slug = $1", [slug]);
        if (!t.rows[0]) throw new ApiError(404, "not_found", "no such tour");
        if (mailer) { try { await mailer.sendMail({ from: "tours@genesis.local", to: email, subject: `Tour: ${t.rows[0].script.title}`, text: `${t.rows[0].script.title}\n${t.rows[0].script.steps.length} steps.\nOpen: http://localhost:8471/?kiosk=1\n(demo; synthetic fossils, cited science)` }); status = "smtp-sink"; } catch { status = "failed"; } }
        await c.query("INSERT INTO tour_shares (tenant_id, tour_id, email, status) VALUES ($1,$2,$3,$4)", [a.org, t.rows[0].id, email, status]);
        await audit(c, a.org, a.label, "tour.share", slug, { status }, req.traceId);
      });
      return { status: 202, body: { status } };
    }));

  app.get("/v1/audit", { schema: { tags: ["admin"], security: sec, response: { 200: { type: "object", properties: { items: { type: "array", items: { type: "object", additionalProperties: true } }, chainValid: { type: "boolean" } } }, 401: Err } } }, async (req) => {
    const a = need(req);
    const r = await withTenant(a.org, (c) => c.query("SELECT tenant_id, actor, action, target, detail, prev_hash, hash, at FROM audit_log ORDER BY id"));
    let prev = "genesis", ok = true;
    for (const x of r.rows) { if (x.prev_hash !== prev || sha256(prev + canonical({ tenant: x.tenant_id, actor: x.actor, action: x.action, target: x.target, detail: x.detail })) !== x.hash) ok = false; prev = x.hash; }
    return { items: r.rows.map((x) => ({ actor: x.actor, action: x.action, target: x.target, at: x.at })), chainValid: ok };
  });
  app.post("/v1/telemetry", { schema: { hide: true } }, async (req, reply) => {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== "object") throw new ApiError(400, "invalid_request", "telemetry sample must be an object");
    await pool.query("INSERT INTO client_telemetry (sample) VALUES ($1)", [body]);
    return reply.code(204).send();
  });
  return app;
}
