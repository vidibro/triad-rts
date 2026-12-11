// Grid A* (8-directional, no corner cutting, integer octile costs).
//
// Deterministic: ties in the open set are broken by insertion order, never by
// object identity. This is the per-unit pathfinder; large group movement will
// move to flow fields in the pathfinding milestone (see docs/ROADMAP.md).

import type { GameMap } from "./map.js";
import type { TilePos } from "./types.js";

const STRAIGHT = 10;
const DIAGONAL = 14;

/** Inclusive tile rectangle. */
export interface TileRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PathRequest {
  start: TilePos;
  /** Target rectangle (a single tile for plain moves, a footprint for structures). */
  goal: TileRect;
  /**
   * "enter": the path ends on a passable tile inside the goal rect.
   * "adjacent": the path ends on a passable tile touching the goal rect
   * (used for ore fields and buildings, which are not walkable).
   */
  mode: "enter" | "adjacent";
  /** Safety cap on expanded nodes. */
  maxExpanded?: number;
}

export interface PathResult {
  /** Tiles to walk through, excluding the start tile. */
  path: TilePos[];
  /** False when the goal was unreachable and the path leads to the closest reachable tile. */
  complete: boolean;
  expanded: number;
}

const DIRS: readonly [number, number, number][] = [
  [1, 0, STRAIGHT], [-1, 0, STRAIGHT], [0, 1, STRAIGHT], [0, -1, STRAIGHT],
  [1, 1, DIAGONAL], [1, -1, DIAGONAL], [-1, 1, DIAGONAL], [-1, -1, DIAGONAL],
];

export function rectOf(x: number, y: number, size = 1): TileRect {
  return { x0: x, y0: y, x1: x + size - 1, y1: y + size - 1 };
}

function octile(dx: number, dy: number): number {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  return STRAIGHT * Math.max(ax, ay) + (DIAGONAL - STRAIGHT) * Math.min(ax, ay);
}

/** Octile distance from a tile to the nearest tile of a rect, inflated by `pad`. */
function heuristic(x: number, y: number, r: TileRect, pad: number): number {
  const dx = x < r.x0 - pad ? r.x0 - pad - x : x > r.x1 + pad ? x - (r.x1 + pad) : 0;
  const dy = y < r.y0 - pad ? r.y0 - pad - y : y > r.y1 + pad ? y - (r.y1 + pad) : 0;
  return octile(dx, dy);
}

function isGoal(x: number, y: number, req: PathRequest): boolean {
  const r = req.goal;
  if (req.mode === "enter") return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  const inside = x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  return !inside && x >= r.x0 - 1 && x <= r.x1 + 1 && y >= r.y0 - 1 && y <= r.y1 + 1;
}

/** Min-heap keyed on (f, seq). */
class OpenHeap {
  private f: number[] = [];
  private seq: number[] = [];
  private node: number[] = [];

  get size(): number {
    return this.node.length;
  }

  push(node: number, f: number, seq: number): void {
    this.node.push(node);
    this.f.push(f);
    this.seq.push(seq);
    let i = this.node.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }

  pop(): number {
    const top = this.node[0]!;
    const last = this.node.length - 1;
    this.swap(0, last);
    this.node.pop();
    this.f.pop();
    this.seq.pop();
    let i = 0;
    const n = this.node.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < n && this.less(l, m)) m = l;
      if (r < n && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m);
      i = m;
    }
    return top;
  }

  private less(a: number, b: number): boolean {
    const fa = this.f[a]!;
    const fb = this.f[b]!;
    return fa < fb || (fa === fb && this.seq[a]! < this.seq[b]!);
  }

  private swap(a: number, b: number): void {
    [this.node[a], this.node[b]] = [this.node[b]!, this.node[a]!];
    [this.f[a], this.f[b]] = [this.f[b]!, this.f[a]!];
    [this.seq[a], this.seq[b]] = [this.seq[b]!, this.seq[a]!];
  }
}

export function findPath(map: GameMap, req: PathRequest): PathResult {
  const { width, height } = map;
  const n = width * height;
  const g = new Int32Array(n).fill(-1);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new OpenHeap();
  const pad = req.mode === "adjacent" ? 1 : 0;
  const maxExpanded = req.maxExpanded ?? n;

  const startIdx = map.index(req.start.x, req.start.y);
  g[startIdx] = 0;
  let seq = 0;
  open.push(startIdx, heuristic(req.start.x, req.start.y, req.goal, pad), seq++);

  let best = startIdx;
  let bestH = heuristic(req.start.x, req.start.y, req.goal, pad);
  let expanded = 0;

  while (open.size > 0 && expanded < maxExpanded) {
    const cur = open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    expanded++;
    const cx = cur % width;
    const cy = (cur - cx) / width;

    if (isGoal(cx, cy, req)) {
      return { path: reconstruct(parent, cur, startIdx, width), complete: true, expanded };
    }
    const h = heuristic(cx, cy, req.goal, pad);
    if (h < bestH) {
      bestH = h;
      best = cur;
    }

    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!map.passable(nx, ny)) continue;
      // No corner cutting: both orthogonal neighbours must be free for a diagonal step.
      if (dx !== 0 && dy !== 0 && (!map.passable(cx + dx, cy) || !map.passable(cx, cy + dy))) continue;
      const ni = ny * width + nx;
      if (closed[ni]) continue;
      const ng = g[cur]! + cost;
      if (g[ni] !== -1 && ng >= g[ni]!) continue;
      g[ni] = ng;
      parent[ni] = cur;
      open.push(ni, ng + heuristic(nx, ny, req.goal, pad), seq++);
    }
  }

  return { path: reconstruct(parent, best, startIdx, width), complete: false, expanded };
}

function reconstruct(parent: Int32Array, end: number, start: number, width: number): TilePos[] {
  const out: TilePos[] = [];
  let cur = end;
  while (cur !== start && cur !== -1) {
    const x = cur % width;
    out.push({ x, y: (cur - x) / width });
    cur = parent[cur]!;
  }
  out.reverse();
  return out;
}
