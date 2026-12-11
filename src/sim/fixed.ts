// Fixed-point helpers. All simulation positions are integers measured in
// "sub-units": one map tile is SUB sub-units wide. Using integers only keeps the
// simulation bit-for-bit deterministic across machines and JS engines, which
// is required for lockstep replays and reproducible balance-lab runs.

export const SUB = 256;
export const HALF_SUB = SUB >> 1;

/** Simulation ticks per real-time second. */
export const TICK_RATE = 20;

/** Centre of a tile, in sub-units. */
export function tileCenter(t: number): number {
  return t * SUB + HALF_SUB;
}

/** Tile index containing a sub-unit coordinate. */
export function toTile(s: number): number {
  return Math.floor(s / SUB);
}

/**
 * Integer square root (floor). Math.sqrt is correctly rounded by IEEE-754 for
 * all integers below 2^53, so flooring it is deterministic everywhere; the
 * correction loop guards against any edge rounding.
 */
export function isqrt(n: number): number {
  if (n <= 0) return 0;
  let r = Math.floor(Math.sqrt(n));
  while (r * r > n) r--;
  while ((r + 1) * (r + 1) <= n) r++;
  return r;
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return isqrt(distSq(ax, ay, bx, by));
}

/** Integer division rounding toward zero, used for velocity components. */
export function idiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

/** Convert seconds to ticks (rounded). */
export function seconds(s: number): number {
  return Math.round(s * TICK_RATE);
}
