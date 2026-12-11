// Path following. Units walk tile-centre waypoints at their definition speed.
// Unit-unit collision and group steering are not implemented yet: units may
// overlap. That is the subject of the pathfinding/steering milestone.

import { getDef } from "../../data/factions.js";
import { dist, idiv, tileCenter } from "../fixed.js";
import { findPath, type TileRect } from "../pathfinding.js";
import type { Entity } from "../types.js";
import type { World } from "../world.js";

/** Compute and assign a path for `e`. Returns true if the goal is reachable. */
export function pathTo(world: World, e: Entity, goal: TileRect, mode: "enter" | "adjacent"): boolean {
  const res = findPath(world.map, { start: world.unitTile(e), goal, mode });
  e.path = res.path;
  e.pathIndex = 0;
  return res.complete;
}

export function pathDone(e: Entity): boolean {
  return e.pathIndex >= e.path.length;
}

export function movementSystem(world: World): void {
  for (const e of world.entities.values()) {
    const d = getDef(e.kind);
    if (d.isBuilding || d.speed <= 0) continue;
    if (e.order.type === "harvest" && e.order.phase === "mining") continue;

    let budget = d.speed;
    while (budget > 0 && !pathDone(e)) {
      const wp = e.path[e.pathIndex]!;
      const tx = tileCenter(wp.x);
      const ty = tileCenter(wp.y);
      const remaining = dist(e.x, e.y, tx, ty);
      if (remaining <= budget) {
        e.x = tx;
        e.y = ty;
        budget -= remaining;
        e.pathIndex++;
      } else {
        e.x += idiv((tx - e.x) * budget, remaining);
        e.y += idiv((ty - e.y) * budget, remaining);
        budget = 0;
      }
    }

    if (e.order.type === "move" && pathDone(e)) {
      e.order = { type: "idle" };
      e.path = [];
      e.pathIndex = 0;
    }
  }
}
