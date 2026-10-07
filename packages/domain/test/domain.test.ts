import { describe, expect, it } from "vitest";
import {
  TAXA, EXTINCTIONS, SOURCES, TIMESCALE, buildTree, validate, lineage, descendants, presence, aliveAt, lostAt, survivorsOf, nearestExtinction, mid,
  layout, blend, timeToX, xToTime, unitAt, ago, rangeText, BLOCKS, blockAt, blockContaining, paleoPosition, surfaceStage, generateFossils, queryFossils,
  search, recommend, syntheticPhylogeny, TOUR_DINOSAURS_TO_BIRDS, validateScript, kioskStart, kioskTick, rng, type TaxonFact, type KioskState,
} from "../src/index.ts";

const tree = buildTree();

describe("curated data integrity", () => {
  it("has a valid tree: one root, every parent present, no cycles, known sources, possible dates", () => {
    expect(validate(tree)).toEqual([]);
    expect(tree.root.id).toBe("life");
    expect(TAXA.length).toBeGreaterThanOrEqual(55);
  });
  it("every fact carries a source, and every source is used", () => {
    const used = new Set([...TAXA.flatMap((t) => t.ref), ...EXTINCTIONS.flatMap((e) => e.ref), "ics2023"]);
    for (const s of SOURCES) expect(used.has(s.key), s.key).toBe(true);
    for (const t of TAXA) expect(t.ref.length, t.id).toBeGreaterThan(0);
  });
  it("no temporal paradoxes anywhere: no descendant can appear before its ancestor, no clade outlives its parent", () => {
    for (const t of TAXA) for (const a of lineage(tree, t.id).slice(0, -1)) {
      expect(t.first[1], `${t.id} vs ${a.id}`).toBeLessThanOrEqual(a.first[1]);
      if (a.last) expect(t.last && t.last[0] <= a.last[1]).toBe(true);
    }
  });
  it("catches broken trees", () => {
    const bad: TaxonFact[] = [
      { ...TAXA[0] }, { ...TAXA[1], id: "a", parent: "life", first: [100, 5000] }, { ...TAXA[1], id: "b", parent: "ghost" }, { ...TAXA[1], id: "c", parent: "d", ref: ["nope"] },
      { ...TAXA[1], id: "d", parent: "c" }, { ...TAXA[1], id: "e", parent: "f", last: null }, { ...TAXA[1], id: "f", parent: "life", last: [10, 20] }, { ...TAXA[1], id: "g", parent: "life", first: [5, 1], last: [3, 1] },
      { ...TAXA[1], id: "h", parent: "life", first: [100, 110], last: [200, 300] }, { ...TAXA[1], id: "i", parent: null, ref: [] },
    ];
    const errs = validate(buildTree(bad), SOURCES, [{ ...EXTINCTIONS[0], age: [5, 1], estimatedLossPct: 120, ref: ["nope"] }]);
    for (const m of ["appear (5000 Ma) before its parent", "parent ghost missing", "unknown source nope", "cycle", "outlives its parent", "first-appearance range reversed", "last-appearance range reversed", "disappears before it can appear", "expected one root", "no source", "age range reversed", "loss estimate"])
      expect(errs.some((e) => e.includes(m)), m).toBe(true);
    expect(validate(buildTree([TAXA[0], { ...TAXA[1] }, { ...TAXA[1] }])).some((e) => e.includes("duplicate"))).toBe(true);
  });
  it("time scale is contiguous and the Big Five are in order", () => {
    for (const level of ["eon", "era", "period"] as const) {
      const u = TIMESCALE.filter((x) => x.level === level);
      for (let i = 1; i < u.length; i++) expect(u[i].start).toBe(u[i - 1].end);
      expect(u.at(-1)!.end).toBe(0);
    }
    expect(EXTINCTIONS.map((e) => e.id)).toEqual(["end-ordovician", "late-devonian", "end-permian", "end-triassic", "k-pg"]);
    for (let i = 1; i < EXTINCTIONS.length; i++) expect(EXTINCTIONS[i].age[1]).toBeLessThan(EXTINCTIONS[i - 1].age[0]);
  });
});

describe("graph queries", () => {
  it("lineage of a modern bird runs back through theropods to the first life", () => {
    const l = lineage(tree, "passer_domesticus").map((t) => t.id);
    expect(l[0]).toBe("life");
    for (const k of ["dinosauria", "theropoda", "avialae", "aves"]) expect(l).toContain(k);
    expect(l.indexOf("theropoda")).toBeLessThan(l.indexOf("aves"));
    expect(lineage(tree, "nope")).toEqual([]);
  });
  it("descendants and presence at a time keep ranges honest", () => {
    const d = descendants(tree, "theropoda").map((t) => t.id);
    expect(d).toContain("passer_domesticus");
    expect(d).not.toContain("triceratops");
    const tr = tree.byId.get("trilobita")!;
    expect(presence(tr, 530)).toBe("not-yet");
    expect(presence(tr, 521)).toBe("maybe-appearing");
    expect(presence(tr, 400)).toBe("alive");
    expect(presence(tr, 252.0)).toBe("maybe-gone");
    expect(presence(tr, 100)).toBe("gone");
    expect(presence(tree.byId.get("aves")!, 0)).toBe("alive");
    expect(aliveAt(tree, 150).map((t) => t.id)).toContain("archaeopteryx");
    expect(mid([1, 3])).toBe(2);
  });
  it("extinctions remove exactly the lineages that end on them; birds survive the K-Pg", () => {
    const kpg = EXTINCTIONS.find((e) => e.id === "k-pg")!;
    const lost = lostAt(tree, kpg).map((t) => t.id);
    for (const k of ["tyrannosaurus", "triceratops", "pterosauria", "ammonoidea", "enantiornithes"]) expect(lost).toContain(k);
    for (const k of ["aves", "theropoda", "mammalia", "ichthyosauria"]) expect(lost).not.toContain(k); // ichthyosaurs were already gone
    expect(survivorsOf(tree, kpg).map((t) => t.id)).toContain("aves");
    expect(lostAt(tree, EXTINCTIONS.find((e) => e.id === "end-permian")!).map((t) => t.id)).toEqual(["trilobita", "gorgonopsia"]);
    expect(nearestExtinction(66.2, 1)!.id).toBe("k-pg");
    expect(nearestExtinction(120, 1)).toBeNull();
  });
});

describe("layout and time", () => {
  it("deep-time scale is monotonic and invertible (property test)", () => {
    const r = rng(3);
    let prev = -1;
    for (let ma = 4567; ma >= 0; ma -= 37) { const x = timeToX(ma); expect(x).toBeGreaterThan(prev); prev = x; }
    for (let i = 0; i < 300; i++) { const ma = r.range(0, 4567); expect(xToTime(timeToX(ma))).toBeCloseTo(ma, 6); }
    expect(timeToX(0)).toBe(1);
    expect(timeToX(4567)).toBeCloseTo(0, 9);
  });
  it("lays out leaves and single-branch clades on distinct rows, parents between their children, branches after their parents", () => {
    const L = layout(tree);
    const rows = [...L.nodes.values()].filter((n) => (tree.children.get(n.id) ?? []).length < 2);
    expect(new Set(rows.map((n) => n.y)).size).toBe(rows.length);
    expect(L.nodes.get("mammalia")!.y).not.toBe(L.nodes.get("primates")!.y);
    for (const n of L.nodes.values()) {
      const kids = tree.children.get(n.id) ?? [];
      if (kids.length >= 2) { const ys = kids.map((k) => L.nodes.get(k.id)!.y); expect(n.y).toBeGreaterThanOrEqual(Math.min(...ys)); expect(n.y).toBeLessThanOrEqual(Math.max(...ys)); }
      if (n.parent) expect(n.xFirstOld).toBeGreaterThanOrEqual(L.nodes.get(n.parent)!.xFirstOld);
      expect(n.x1).toBeGreaterThanOrEqual(n.x0 - 1e-9);
    }
  });
  it("the extinction collapse blends the before and after layouts and fades the lost", () => {
    const kpg = EXTINCTIONS.find((e) => e.id === "k-pg")!;
    const lost = new Set(lostAt(tree, kpg).map((t) => t.id));
    const a = layout(tree), b = layout(tree, { exclude: lost });
    expect(b.leaves).toBeLessThan(a.leaves);
    const half = blend(a, b, 0.5), done = blend(a, b, 1);
    expect(half.get("tyrannosaurus")!.alpha).toBeCloseTo(0.5);
    expect(done.get("tyrannosaurus")!.alpha).toBe(0);
    expect(done.get("aves")!.y).toBeCloseTo(b.nodes.get("aves")!.y);
    expect(blend(a, b, 0).get("aves")!.y).toBeCloseTo(a.nodes.get("aves")!.y);
  });
  it("lays out a 20,000-leaf synthetic phylogeny that also validates", () => {
    const big = buildTree(syntheticPhylogeny(20000));
    expect(validate(big, SOURCES, [])).toEqual([]);
    const t0 = performance.now();
    const L = layout(big);
    expect(L.leaves).toBe(20000);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
  it("names times and units", () => {
    expect(unitAt(66.5, "period")!.name).toBe("Cretaceous");
    expect(unitAt(150, "era")!.name).toBe("Mesozoic");
    expect(unitAt(5000, "eon")).toBeNull();
    expect(ago(4500)).toBe("4.50 billion years ago");
    expect(ago(66)).toBe("66.0 million years ago");
    expect(ago(150)).toBe("150 million years ago");
    expect(ago(0.315)).toBe("315,000 years ago");
    expect(ago(0)).toBe("today");
    expect(rangeText([66, 66])).toBe("66.0 million years ago");
    expect(rangeText([148.5, 150.8])).toBe("151 million years to 149 million years ago");
  });
});

describe("paleogeography and fossils (both synthetic or simplified)", () => {
  it("blocks move between keyframes and hold at the ends", () => {
    for (const b of BLOCKS) {
      expect(blockAt(b, 0)).toEqual([b.keys[0][1], b.keys[0][2]]);
      expect(blockAt(b, 999)).toEqual([b.keys.at(-1)![1], b.keys.at(-1)![2]]);
      const m = blockAt(b, 33);
      expect(m[1]).toBeGreaterThanOrEqual(Math.min(b.keys[0][2], b.keys[1][2]) - 1e-9);
    }
    expect(blockContaining(-100, 45)!.id).toBe("na");
    expect(blockContaining(-30, 0)).toBeNull();
    const p = paleoPosition(-100, 45, 250);
    expect(p[0]).toBeGreaterThan(-60);
    expect(paleoPosition(-30, 0, 100)).toEqual([-30, 0]);
    expect(surfaceStage(4500).molten).toBeGreaterThan(0.9);
    expect(surfaceStage(0)).toEqual({ molten: 0, ocean: 1, land: 1, life: 1 });
  });
  it("fossils lie inside their taxon's range; queries filter by taxon, age overlap and box (also across 180°)", () => {
    const f = generateFossils(tree);
    expect(generateFossils(tree)).toEqual(f);
    for (const o of f) {
      const t = tree.byId.get(o.taxon)!;
      expect(o.minAge).toBeGreaterThanOrEqual((t.last?.[0] ?? 0) - 1e-9);
      expect(o.maxAge).toBeLessThanOrEqual(t.first[1] + 1e-9);
      expect(o.minAge).toBeLessThanOrEqual(o.maxAge);
      expect(Math.abs(o.lat)).toBeLessThanOrEqual(90); // the database CHECK caught -91.8 on the Antarctic block once
      expect(Math.abs(o.lon)).toBeLessThanOrEqual(180);
    }
    const all = queryFossils(f, tree, { taxon: "theropoda" });
    expect(all.every((o) => ["theropoda", ...descendants(tree, "theropoda").map((t) => t.id)].includes(o.taxon))).toBe(true);
    expect(queryFossils(f, tree, { taxon: "theropoda", includeDescendants: false }).every((o) => o.taxon === "theropoda")).toBe(true);
    const window = queryFossils(f, tree, { ageMin: 60, ageMax: 70 });
    expect(window.every((o) => o.maxAge >= 60 && o.minAge <= 70)).toBe(true);
    const box = queryFossils(f, tree, { bbox: [-130, 20, -60, 70] });
    expect(box.length).toBeGreaterThan(0);
    expect(box.every((o) => o.lon >= -130 && o.lon <= -60 && o.lat >= 20 && o.lat <= 70)).toBe(true);
    const wrap = queryFossils(f, tree, { bbox: [170, -90, -170, 90] });
    expect(wrap.every((o) => o.lon >= 170 || o.lon <= -170)).toBe(true);
    expect(f.some((o) => o.taxon === "life")).toBe(false); // no point occurrences for microbial life
  });
});

describe("search, recommendations, museum mode", () => {
  it("ranks exact and prefix matches first", () => {
    expect(search(tree, "Tyrannosaurus")[0].id).toBe("tyrannosaurus");
    expect(search(tree, "sparrow")[0].id).toBe("passer_domesticus");
    expect(search(tree, "  ")).toEqual([]);
    expect(search(tree, "saur").length).toBeGreaterThan(3);
  });
  it("recommends nearby unseen taxa, nudged to other eras", () => {
    expect(recommend(tree, [])).toEqual([]);
    const r = recommend(tree, ["passer_domesticus"]).map((t) => t.id);
    expect(r).not.toContain("passer_domesticus");
    expect(r.length).toBe(3);
  });
  it("the built-in tour is a valid script; bad scripts are refused", () => {
    expect(validateScript(TOUR_DINOSAURS_TO_BIRDS)).toEqual([]);
    expect(validateScript(null)).toEqual(["script must be an object"]);
    expect(validateScript({ slug: "X", title: "", steps: [] }).length).toBe(3);
    expect(validateScript({ slug: "ok-tour", title: "t", steps: [{ id: "a", at: -1, focus: "unicorn", caption: "", holdMs: 10 }] }).length).toBe(4);
  });
  it("kiosk autoplay advances, pauses on touch, resumes when idle, and skips a failing step", () => {
    const s = TOUR_DINOSAURS_TO_BIRDS;
    let k: KioskState = kioskStart();
    const ok = () => true;
    k = kioskTick(k, s, s.steps[0].holdMs, false, 5000, ok);
    expect(k.step).toBe(1);
    k = kioskTick(k, s, 100, true, 5000, ok);
    expect(k.playing).toBe(false);
    k = kioskTick(k, s, 4000, false, 5000, ok);
    expect(k.playing).toBe(false);
    k = kioskTick(k, s, 1500, false, 5000, ok);
    expect(k.playing).toBe(true);
    expect(k.log.at(-1)).toBe("resumed at life");
    k = kioskTick(k, s, 10, false, 5000, (st) => st.id !== "life");
    expect(k.step).toBe(2);
    expect(k.errors).toBe(1);
    // a full loop always returns to the start
    let j = kioskStart();
    for (let i = 0; i < s.steps.length; i++) j = kioskTick(j, s, 60000, false, 5000, ok);
    expect(j.step).toBe(0);
  });
});
