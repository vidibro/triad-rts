// Building production queues. Cost is paid when an item is queued (see
// commands.ts); this system only counts down and spawns.

import { getDef } from "../../data/factions.js";
import { toTile } from "../fixed.js";
import { rectOf } from "../pathfinding.js";
import type { Entity } from "../types.js";
import type { World } from "../world.js";
import { sendToField } from "./harvest.js";
import { pathTo } from "./movement.js";

export const MAX_QUEUE = 5;

export function productionSystem(world: World): void {
  // Snapshot: spawning inserts into the entity map during iteration.
  const producers: Entity[] = [];
  for (const e of world.entities.values()) if (e.queue.length > 0) producers.push(e);

  for (const b of producers) {
    const item = b.queue[0]!;
    if (item.remaining > 1) {
      item.remaining--;
      continue;
    }
    const spot = world.findSpawnTile(b);
    if (!spot) continue; // blocked: hold at the last tick until space frees up
    b.queue.shift();
    const unit = world.spawnUnit(item.unit, b.owner, spot);
    applyRally(world, b, unit);
  }
}

function applyRally(world: World, building: Entity, unit: Entity): void {
  if (!building.rally) return;
  const rx = toTile(building.rally.x);
  const ry = toTile(building.rally.y);
  const target = world.get(world.map.occupantAt(rx, ry));
  if (target && getDef(target.kind).role === "resource" && getDef(unit.kind).role === "worker") {
    sendToField(world, unit, target.id);
    return;
  }
  unit.order = { type: "move", tx: building.rally.x, ty: building.rally.y };
  pathTo(world, unit, rectOf(rx, ry), "enter");
}
