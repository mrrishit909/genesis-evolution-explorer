// Loads the fixtures (data/fixtures, from data/simulators/generate.ts) into Postgres as the owner. `--reset` truncates first.
// Demo tokens are local-only and listed in the README.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import pg from "pg";
import { sha256 } from "./db.ts";

/** Stable uuid from a string (so ids match across runs and databases). */
export const uuidOf = (s: string) => { const h = createHash("sha1").update(s).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
export const ORGS = [
  { id: uuidOf("org:natural-history"), slug: "natural-history", name: "Natural History Museum (demo)", plan: "institution" },
  { id: uuidOf("org:school"), slug: "school", name: "Lakeside School (demo)", plan: "classroom" },
] as const;
export const TOKENS = [
  { token: "museum-editor-demo", org: "natural-history", role: "editor" },
  { token: "museum-viewer-demo", org: "natural-history", role: "viewer" },
  { token: "school-editor-demo", org: "school", role: "editor" },
] as const;

export async function seed(url = process.env.OWNER_DATABASE_URL ?? "postgresql://genesis:owner-dev-only@127.0.0.1:55470/genesis", reset = false) {
  const fx = new URL("../../../data/fixtures/", import.meta.url);
  const g = JSON.parse(readFileSync(new URL("genesis.json", fx), "utf8"));
  const f = JSON.parse(readFileSync(new URL("fossils.json", fx), "utf8"));
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query("BEGIN");
  if (reset) await c.query("TRUNCATE tour_shares, tours, fossil_occurrences, phylogeny_edges, taxa, extinction_events, sources, api_tokens, idempotency_keys, audit_log, client_telemetry, organizations CASCADE");
  if ((await c.query("SELECT count(*)::int n FROM taxa")).rows[0].n > 0 && !reset) { await c.query("ROLLBACK"); await c.end(); console.log(JSON.stringify({ msg: "already seeded" })); return; }
  for (const o of ORGS) await c.query("INSERT INTO organizations (id, slug, name, plan) VALUES ($1,$2,$3,$4)", [o.id, o.slug, o.name, o.plan]);
  for (const t of TOKENS) await c.query("INSERT INTO api_tokens (token_sha256, organization_id, role, label) VALUES ($1,$2,$3,$4)", [sha256(t.token), ORGS.find((o) => o.slug === t.org)!.id, t.role, t.token]);
  for (const s of g.sources) await c.query("INSERT INTO sources VALUES ($1,$2)", [s.key, s.citation]);
  // parents before children
  const done = new Set<string>(), todo = [...g.taxa];
  while (todo.length) {
    const i = todo.findIndex((t) => t.parent === null || done.has(t.parent));
    const t = todo.splice(i, 1)[0];
    const m = (r: [number, number]) => (r[0] + r[1]) / 2;
    await c.query(`INSERT INTO taxa (id, slug, scientific_name, common_name, rank, parent_id, first_appearance_mya, last_appearance_mya, extinct, first_min_mya, first_max_mya, last_min_mya, last_max_mya, metadata)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`, [uuidOf(t.id), t.id, t.name, t.common, t.rank, t.parent ? uuidOf(t.parent) : null, m(t.first), t.last ? m(t.last) : null, !!t.last, t.first[0], t.first[1], t.last?.[0] ?? null, t.last?.[1] ?? null, { ref: t.ref, note: t.note ?? null }]);
    if (t.parent) await c.query("INSERT INTO phylogeny_edges VALUES ($1,$2,$3,$4)", [uuidOf(t.parent), uuidOf(t.id), 1, t.ref.join(",")]);
    done.add(t.id);
  }
  for (const e of g.extinctions) await c.query("INSERT INTO extinction_events VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    [uuidOf(`ext:${e.id}`), e.id, e.name, (e.age[0] + e.age[1]) / 2, null, e.estimatedLossPct, e.description, e.age[0], e.age[1], { ref: e.ref, durationNote: e.durationNote, lossOf: e.lossOf }]);
  const fs = f.fossils as { id: string; taxon: string; minAge: number; maxAge: number; lon: number; lat: number; formation: string }[];
  await c.query(`INSERT INTO fossil_occurrences SELECT u.id, u.taxon, u.mn, u.mx, u.lon, u.lat, u.fm, 'synthetic:fossils-v1'
    FROM unnest($1::uuid[], $2::uuid[], $3::float8[], $4::float8[], $5::float8[], $6::float8[], $7::text[]) AS u(id, taxon, mn, mx, lon, lat, fm)`,
    [fs.map((x) => uuidOf(`fossil:${x.id}`)), fs.map((x) => uuidOf(x.taxon)), fs.map((x) => x.minAge), fs.map((x) => x.maxAge), fs.map((x) => x.lon), fs.map((x) => x.lat), fs.map((x) => x.formation)]);
  // the museum ships with the built-in tour as its own tenant-owned copy
  await c.query("INSERT INTO tours (id, tenant_id, slug, script, created_by) VALUES ($1,$2,$3,$4,'seed')", [uuidOf("tour:natural-history:" + g.tours[0].slug), ORGS[0].id, g.tours[0].slug, g.tours[0]]);
  await c.query("COMMIT");
  await c.end();
  console.log(JSON.stringify({ msg: "seeded", taxa: g.taxa.length, fossils: fs.length }));
}

if (import.meta.url === `file://${process.argv[1]}`) await seed(undefined, process.argv.includes("--reset"));
