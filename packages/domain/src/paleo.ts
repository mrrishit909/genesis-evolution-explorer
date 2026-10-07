// Simplified, ILLUSTRATIVE paleogeography: seven continental blocks drawn as ellipses whose centres move between a few keyframes
// (assembled Pangaea about 250 Ma, breakup, the K-Pg world, today). It shows the idea of drifting continents, not a plate model;
// before 300 Ma the blocks are shown as the Pangaea arrangement and the page says reconstructions are not shown that far back.

export interface Block { id: string; name: string; rx: number; ry: number; keys: [ma: number, lon: number, lat: number][] }
export const BLOCKS: Block[] = [
  { id: "na", name: "North America", rx: 32, ry: 20, keys: [[0, -100, 45], [66, -95, 48], [150, -60, 35], [250, -35, 25]] },
  { id: "sa", name: "South America", rx: 17, ry: 26, keys: [[0, -60, -15], [66, -45, -18], [150, -30, -15], [250, -20, -20]] },
  { id: "eu", name: "Eurasia", rx: 60, ry: 20, keys: [[0, 70, 50], [66, 50, 45], [150, 30, 42], [250, 25, 40]] },
  { id: "af", name: "Africa", rx: 22, ry: 28, keys: [[0, 20, 2], [66, 15, -2], [150, 10, -5], [250, 5, -10]] },
  { id: "in", name: "India", rx: 10, ry: 12, keys: [[0, 78, 22], [66, 70, -10], [150, 45, -35], [250, 40, -35]] },
  { id: "an", name: "Antarctica", rx: 30, ry: 12, keys: [[0, 30, -82], [66, 30, -75], [150, 25, -60], [250, 20, -55]] },
  { id: "au", name: "Australia", rx: 18, ry: 12, keys: [[0, 134, -25], [66, 125, -50], [150, 75, -55], [250, 65, -50]] },
];
export const RECON_LIMIT_MA = 300;

const lerpLon = (a: number, b: number, f: number) => { let d = b - a; if (d > 180) d -= 360; if (d < -180) d += 360; return ((a + d * f + 540) % 360) - 180; };

/** Centre of a block at time ma (linear between keyframes, clamped at the oldest). */
export function blockAt(b: Block, ma: number): [number, number] {
  const k = b.keys;
  if (ma <= k[0][0]) return [k[0][1], k[0][2]];
  for (let i = 1; i < k.length; i++) if (ma <= k[i][0]) { const f = (ma - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return [lerpLon(k[i - 1][1], k[i][1], f), k[i - 1][2] + (k[i][2] - k[i - 1][2]) * f]; }
  return [k.at(-1)![1], k.at(-1)![2]];
}

export function blockContaining(lon: number, lat: number, ma = 0): Block | null {
  for (const b of BLOCKS) { const [cx, cy] = blockAt(b, ma); let dx = lon - cx; if (dx > 180) dx -= 360; if (dx < -180) dx += 360; if ((dx / b.rx) ** 2 + ((lat - cy) / b.ry) ** 2 <= 1) return b; }
  return null;
}

/** Where a point fixed on a block today sat at time ma (the block's offset carried along). */
export function paleoPosition(lon: number, lat: number, ma: number): [number, number] {
  const b = blockContaining(lon, lat, 0);
  if (!b) return [lon, lat];
  const [c0x, c0y] = blockAt(b, 0), [cx, cy] = blockAt(b, ma);
  return [lerpLon(cx, cx + (lon - c0x), 1), Math.max(-89, Math.min(89, cy + (lat - c0y)))];
}

/** Earth's surface "look" at a time: molten, ocean world, or with continents (drives the globe material). */
export function surfaceStage(ma: number): { molten: number; ocean: number; land: number; life: number } {
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  return { molten: clamp((ma - 4100) / 400), ocean: clamp((4400 - ma) / 300), land: clamp((3200 - ma) / 2500), life: clamp((600 - ma) / 300) };
}
