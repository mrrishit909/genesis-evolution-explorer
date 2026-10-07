// Seeded randomness for the synthetic fossils and the stress phylogeny.
export function rng(seed: number) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { u, range: (x: number, y: number) => x + (y - x) * u(), int: (x: number, y: number) => Math.floor(x + (y - x + 1) * u()), pick: <T>(xs: readonly T[]) => xs[Math.floor(u() * xs.length)] };
}
