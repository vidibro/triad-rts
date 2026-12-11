// State hashing (32-bit FNV-1a) for determinism tests, replay verification and
// — later — lockstep desync detection. Every field that affects future
// simulation must be fed in here; render-only data must not be.

import type { World } from "./world.js";

export class Hasher {
  private h = 0x811c9dc5;

  int(v: number): this {
    // Feed 32-bit chunks so values beyond 2^31 are still covered.
    const x = Math.trunc(v);
    const hi = Math.floor(x / 0x100000000);
    this.word(x >>> 0);
    this.word(hi >>> 0);
    return this;
  }

  str(s: string): this {
    for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i) & 0xff);
    this.byte(0);
    return this;
  }

  digest(): number {
    return this.h >>> 0;
  }

  private word(w: number): void {
    this.byte(w & 0xff);
    this.byte((w >>> 8) & 0xff);
    this.byte((w >>> 16) & 0xff);
    this.byte((w >>> 24) & 0xff);
  }

  private byte(b: number): void {
    this.h ^= b;
    this.h = Math.imul(this.h, 0x01000193);
  }
}

export function hashWorld(world: World): number {
  const h = new Hasher();
  h.int(world.tick).int(world.rng.getState());
  for (const p of world.players) {
    h.int(p.id).str(p.race).int(p.ore).int(p.supplyUsed).int(p.supplyCap).int(p.oreMined);
  }
  for (const e of world.entities.values()) {
    h.int(e.id).int(e.owner).str(e.kind).int(e.x).int(e.y).int(e.hp).int(e.carry).int(e.amount);
    h.str(e.order.type);
    if (e.order.type === "move") h.int(e.order.tx).int(e.order.ty);
    if (e.order.type === "harvest") h.int(e.order.fieldId).str(e.order.phase).int(e.order.timer);
    h.int(e.pathIndex).int(e.path.length);
    for (const wp of e.path) h.int(wp.x).int(wp.y);
    h.int(e.queue.length);
    for (const q of e.queue) h.str(q.unit).int(q.remaining);
    if (e.rally) h.int(e.rally.x).int(e.rally.y);
  }
  return h.digest();
}

export function hashHex(world: World): string {
  return hashWorld(world).toString(16).padStart(8, "0");
}
