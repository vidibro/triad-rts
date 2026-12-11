// Tile map: terrain plus an occupancy layer for buildings and resource fields.
// Map generation is seeded and point-symmetric, so both start positions are
// exactly equivalent, which matters for fair balance-lab results.

import { Rng } from "./rng.js";
import type { TilePos } from "./types.js";

export const TERRAIN_GROUND = 0;
export const TERRAIN_ROCK = 1;

export class GameMap {
  readonly width: number;
  readonly height: number;
  readonly terrain: Uint8Array;
  /** Entity id occupying each tile (buildings/resources), or -1. */
  readonly occupant: Int32Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.terrain = new Uint8Array(width * height);
    this.occupant = new Int32Array(width * height).fill(-1);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  index(x: number, y: number): number {
    return y * this.width + x;
  }

  terrainAt(x: number, y: number): number {
    return this.inBounds(x, y) ? this.terrain[this.index(x, y)]! : TERRAIN_ROCK;
  }

  setTerrain(x: number, y: number, t: number): void {
    if (this.inBounds(x, y)) this.terrain[this.index(x, y)] = t;
  }

  occupantAt(x: number, y: number): number {
    return this.inBounds(x, y) ? this.occupant[this.index(x, y)]! : -1;
  }

  /** Walkable by ground units. */
  passable(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.index(x, y);
    return this.terrain[i] === TERRAIN_GROUND && this.occupant[i] === -1;
  }

  /** Can a footprint×footprint structure be placed with top-left at (x, y)? */
  canPlace(x: number, y: number, footprint: number): boolean {
    for (let dy = 0; dy < footprint; dy++)
      for (let dx = 0; dx < footprint; dx++) if (!this.passable(x + dx, y + dy)) return false;
    return true;
  }

  occupy(x: number, y: number, footprint: number, id: number): void {
    for (let dy = 0; dy < footprint; dy++)
      for (let dx = 0; dx < footprint; dx++)
        if (this.inBounds(x + dx, y + dy)) this.occupant[this.index(x + dx, y + dy)] = id;
  }

  release(x: number, y: number, footprint: number): void {
    this.occupy(x, y, footprint, -1);
  }
}

export interface MapLayout {
  map: GameMap;
  /** Top-left tile of each player's starting headquarters (3×3). */
  starts: TilePos[];
  /** Ore field tiles belonging to each start, same order as starts. */
  oreFields: TilePos[][];
}

const HQ_FOOTPRINT = 3;

/** Ore field offsets relative to the HQ top-left, for the top-left base. */
const ORE_OFFSETS: TilePos[] = [
  { x: -4, y: -2 }, { x: -4, y: 0 }, { x: -4, y: 2 }, { x: -4, y: 4 },
  { x: -2, y: -4 }, { x: 0, y: -4 }, { x: 2, y: -4 }, { x: 4, y: -4 },
];

/**
 * Generate a two-player, point-symmetric map. Rock clusters are random but
 * mirrored; generation retries until both bases are connected by ground.
 */
export function generateMap(seed: number, size = 64): MapLayout {
  const rng = new Rng(seed ^ 0x9e3779b9);
  for (let attempt = 0; attempt < 50; attempt++) {
    const layout = tryGenerate(rng, size);
    if (layout) return layout;
  }
  throw new Error(`generateMap: could not produce a connected map for seed ${seed}`);
}

function tryGenerate(rng: Rng, size: number): MapLayout | null {
  const map = new GameMap(size, size);
  const mirror = (p: TilePos, f = 1): TilePos => ({ x: size - p.x - f, y: size - p.y - f });

  // Border.
  for (let i = 0; i < size; i++) {
    map.setTerrain(i, 0, TERRAIN_ROCK);
    map.setTerrain(i, size - 1, TERRAIN_ROCK);
    map.setTerrain(0, i, TERRAIN_ROCK);
    map.setTerrain(size - 1, i, TERRAIN_ROCK);
  }

  const startA: TilePos = { x: 9, y: 9 };
  const startB = mirror(startA, HQ_FOOTPRINT);
  const keepClear = (x: number, y: number): boolean => {
    const near = (s: TilePos) => Math.abs(x - (s.x + 1)) <= 9 && Math.abs(y - (s.y + 1)) <= 9;
    return near(startA) || near(startB);
  };

  // Mirrored rock clusters.
  const clusters = rng.range(10, 16);
  for (let c = 0; c < clusters; c++) {
    let cx = rng.range(2, size - 3);
    let cy = rng.range(2, size - 3);
    const steps = rng.range(6, 20);
    for (let s = 0; s < steps; s++) {
      if (!keepClear(cx, cy)) {
        map.setTerrain(cx, cy, TERRAIN_ROCK);
        const m = mirror({ x: cx, y: cy });
        map.setTerrain(m.x, m.y, TERRAIN_ROCK);
      }
      cx = Math.min(size - 2, Math.max(1, cx + rng.range(-1, 1)));
      cy = Math.min(size - 2, Math.max(1, cy + rng.range(-1, 1)));
    }
  }

  const oreA = ORE_OFFSETS.map((o) => ({ x: startA.x + o.x, y: startA.y + o.y }));
  const oreB = oreA.map((p) => mirror(p));

  if (!connected(map, { x: startA.x + 1, y: startA.y + 3 }, { x: startB.x + 1, y: startB.y - 1 })) return null;

  return { map, starts: [startA, startB], oreFields: [oreA, oreB] };
}

/** 4-connected flood fill over ground terrain. */
export function connected(map: GameMap, a: TilePos, b: TilePos): boolean {
  if (map.terrainAt(a.x, a.y) !== TERRAIN_GROUND || map.terrainAt(b.x, b.y) !== TERRAIN_GROUND) return false;
  const seen = new Uint8Array(map.width * map.height);
  const stack: number[] = [map.index(a.x, a.y)];
  seen[stack[0]!] = 1;
  const target = map.index(b.x, b.y);
  while (stack.length) {
    const i = stack.pop()!;
    if (i === target) return true;
    const x = i % map.width;
    const y = (i - x) / map.width;
    const nbrs: [number, number][] = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of nbrs) {
      if (map.terrainAt(nx, ny) !== TERRAIN_GROUND) continue;
      const j = map.index(nx, ny);
      if (seen[j]) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return false;
}
