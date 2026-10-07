// Fixture builder: the curated tree, extinctions, time scale and sources (real science, cited) plus SYNTHETIC fossil occurrences,
// with provenance and quality checks. Run: node data/simulators/generate.ts   (deterministic)
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { EXTINCTIONS, SOURCES, TAXA, TIMESCALE, TOUR_DINOSAURS_TO_BIRDS, buildTree, generateFossils, lostAt, validate, validateScript } from "../../packages/domain/src/index.ts";

const out = new URL("../fixtures/", import.meta.url);
mkdirSync(out, { recursive: true });
const tree = buildTree();
const errors = validate(tree);
const tourErrors = validateScript(TOUR_DINOSAURS_TO_BIRDS);
const fossils = generateFossils(tree, Number(process.env.SEED ?? 5));
if (errors.length || tourErrors.length) throw new Error("quality checks failed: " + JSON.stringify({ errors, tourErrors }));
const files: Record<string, unknown> = {
  "genesis.json": { version: "curated-v1", taxa: TAXA, extinctions: EXTINCTIONS, timescale: TIMESCALE, sources: SOURCES, tours: [TOUR_DINOSAURS_TO_BIRDS] },
  "fossils.json": { version: "synthetic-v1", note: "SYNTHETIC occurrences generated from each taxon's range; not real finds", fossils },
};
const sha: Record<string, string> = {};
for (const [name, body] of Object.entries(files)) { const s = JSON.stringify(body); writeFileSync(new URL(name, out), s); sha[name] = createHash("sha256").update(s).digest("hex"); }
writeFileSync(new URL("provenance.json", out), JSON.stringify({
  datasets: [
    { name: "tree of life backbone, Big Five extinctions, time scale", provider: "curated in packages/domain/src/data.ts from the published sources listed with each fact", license: "facts from the cited literature; compilation MIT", version: "curated-v1", sha256: sha["genesis.json"] },
    { name: "fossil occurrences", provider: "SYNTHETIC: packages/domain/src/fossils.ts", license: "MIT (generated)", version: "synthetic-v1", seed: Number(process.env.SEED ?? 5), sha256: sha["fossils.json"] },
    { name: "paleogeography", provider: "SIMPLIFIED: seven ellipse blocks between four keyframes (packages/domain/src/paleo.ts)", license: "MIT", note: "illustrative, not a plate reconstruction" },
  ],
  qualityChecks: { taxa: TAXA.length, sources: SOURCES.length, extinctions: EXTINCTIONS.length, treeErrors: errors.length, tourErrors: tourErrors.length, fossils: fossils.length,
    lostAtKpg: lostAt(tree, EXTINCTIONS.at(-1)!).length, everyFactSourced: TAXA.every((t) => t.ref.length > 0) },
}, null, 1));
console.log(JSON.stringify({ taxa: TAXA.length, fossils: fossils.length, sources: SOURCES.length }));
