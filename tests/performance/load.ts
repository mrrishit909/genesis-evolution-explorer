// Load test: concurrent clients on the read paths (tree queries are recursive SQL, fossils are filtered SQL).
// node tests/performance/load.ts [base] [clients] [seconds]
const [base = "http://127.0.0.1:8470", clients = "32", secs = "10"] = process.argv.slice(2);
const paths = ["/v1/taxa/passer_domesticus/lineage", "/v1/taxa/theropoda/descendants", "/v1/fossils?taxon=dinosauria&age_min=66&age_max=150", "/v1/fossils?bbox=-130,20,-60,70", "/v1/time/66.02/snapshot", "/v1/extinctions/k-pg", "/v1/search?q=saur"];
const q = (a: number[], p: number) => a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))];
const lat: number[] = []; let errors = 0;
const end = Date.now() + +secs * 1000;
await Promise.all(Array.from({ length: +clients }, async (_, c) => {
  for (let i = c; Date.now() < end; i++) {
    const t = performance.now();
    const r = await fetch(base + paths[i % paths.length]).catch(() => null);
    lat.push(performance.now() - t);
    if (!r || r.status >= 400) errors++;
    await r?.arrayBuffer();
  }
}));
console.log(JSON.stringify({ base, clients: +clients, seconds: +secs, requests: lat.length, rps: Math.round(lat.length / +secs), p50: +q(lat, 0.5).toFixed(1), p95: +q(lat, 0.95).toFixed(1), p99: +q(lat, 0.99).toFixed(1), errors }, null, 1));
