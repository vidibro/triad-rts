// Scripted economy bot. No machine learning: plain rules that read world state
// and emit Commands, exactly like a human player's input. Used as the
// placeholder opponent in the browser and by the headless tools.
//
// Later milestones extend this into build-order bots with army control, which
// the balance lab pits against each other.

import { getDef, workerFor } from "../data/factions.js";
import { leastBusyField } from "../sim/systems/harvest.js";
import type { Command, PlayerId } from "../sim/types.js";
import type { World } from "../sim/world.js";

export interface EconomyBotOptions {
  /** Stop training workers at this count. */
  targetWorkers: number;
  /** Think every N ticks (bots, like humans, do not act every tick). */
  interval: number;
}

export class EconomyBot {
  readonly player: PlayerId;
  readonly opts: EconomyBotOptions;

  constructor(player: PlayerId, opts: Partial<EconomyBotOptions> = {}) {
    this.player = player;
    this.opts = { targetWorkers: 16, interval: 10, ...opts };
  }

  /** Decide on commands for the current tick and schedule them on the world. */
  update(world: World): Command[] {
    if (world.tick % this.opts.interval !== 0) return [];
    const cmds = this.think(world);
    for (const c of cmds) world.schedule(c);
    return cmds;
  }

  think(world: World): Command[] {
    const cmds: Command[] = [];
    const p = world.player(this.player);
    const workers = world.owned(this.player, "worker");

    for (const w of workers) {
      if (w.order.type !== "idle") continue;
      const field = leastBusyField(world, w);
      if (field) cmds.push({ type: "harvest", player: this.player, units: [w.id], field: field.id });
    }

    const workerDef = workerFor(p.race);
    const queued = world
      .owned(this.player, "hq")
      .reduce((n, hq) => n + hq.queue.filter((q) => q.unit === workerDef.id).length, 0);
    if (workers.length + queued < this.opts.targetWorkers) {
      for (const hq of world.owned(this.player, "hq")) {
        if (hq.queue.length > 0) continue;
        if (p.ore < workerDef.cost) break;
        if (p.supplyUsed + getDef(workerDef.id).supply > p.supplyCap) break;
        cmds.push({ type: "train", player: this.player, building: hq.id, unit: workerDef.id });
        break;
      }
    }
    return cmds;
  }
}
