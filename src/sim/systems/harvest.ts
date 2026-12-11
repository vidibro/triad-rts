// Worker economy loop: walk to an ore field, mine, carry the load to the
// nearest friendly headquarters, deposit, repeat.
//
// Known simplifications (tracked in docs/ROADMAP.md): several workers may mine
// the same field at once, and there is no worker "bounce" to a free field.

import { ECONOMY, getDef } from "../../data/factions.js";
import { distSq, SUB, toTile } from "../fixed.js";
import { rectOf, type TileRect } from "../pathfinding.js";
import type { Entity } from "../types.js";
import type { World } from "../world.js";
import { pathDone, pathTo } from "./movement.js";

export function nearestField(world: World, x: number, y: number): Entity | null {
  let best: Entity | null = null;
  let bestD = Infinity;
  for (const e of world.entities.values()) {
    if (getDef(e.kind).role !== "resource" || e.amount <= 0) continue;
    const d = distSq(x, y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/**
 * Field with the fewest workers assigned, ties broken by distance. Spreads
 * workers across a mineral line instead of stacking them on one field.
 * Only fields within `radiusTiles` of the worker are considered.
 */
export function leastBusyField(world: World, worker: Entity, radiusTiles = 12): Entity | null {
  const assigned = new Map<number, number>();
  for (const e of world.entities.values()) {
    if (e.id !== worker.id && e.order.type === "harvest") {
      assigned.set(e.order.fieldId, (assigned.get(e.order.fieldId) ?? 0) + 1);
    }
  }
  const maxD = (radiusTiles * SUB) ** 2;
  let best: Entity | null = null;
  let bestLoad = Infinity;
  let bestD = Infinity;
  for (const e of world.entities.values()) {
    if (getDef(e.kind).role !== "resource" || e.amount <= 0) continue;
    const d = distSq(worker.x, worker.y, e.x, e.y);
    if (d > maxD) continue;
    const load = assigned.get(e.id) ?? 0;
    if (load < bestLoad || (load === bestLoad && d < bestD)) {
      best = e;
      bestLoad = load;
      bestD = d;
    }
  }
  return best ?? nearestField(world, worker.x, worker.y);
}

export function nearestHq(world: World, worker: Entity): Entity | null {
  let best: Entity | null = null;
  let bestD = Infinity;
  for (const e of world.entities.values()) {
    if (e.owner !== worker.owner || getDef(e.kind).role !== "hq") continue;
    const d = distSq(worker.x, worker.y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function footprintRect(world: World, structure: Entity): TileRect {
  const tl = world.structureTopLeft(structure);
  return rectOf(tl.x, tl.y, getDef(structure.kind).footprint);
}

function touches(world: World, unit: Entity, structure: Entity): boolean {
  const r = footprintRect(world, structure);
  const ux = toTile(unit.x);
  const uy = toTile(unit.y);
  return ux >= r.x0 - 1 && ux <= r.x1 + 1 && uy >= r.y0 - 1 && uy <= r.y1 + 1;
}

/** Point a worker at a field (or the nearest one if it is gone). Returns false if no ore is left. */
export function sendToField(world: World, worker: Entity, fieldId: number): boolean {
  let field = world.get(fieldId);
  if (!field || field.amount <= 0) field = leastBusyField(world, worker) ?? undefined;
  if (!field) {
    worker.order = { type: "idle" };
    worker.path = [];
    return false;
  }
  worker.order = { type: "harvest", fieldId: field.id, phase: "toField", timer: 0 };
  pathTo(world, worker, footprintRect(world, field), "adjacent");
  return true;
}

export function harvestSystem(world: World): void {
  for (const w of world.entities.values()) {
    const o = w.order;
    if (o.type !== "harvest") continue;

    switch (o.phase) {
      case "toField": {
        const field = world.get(o.fieldId);
        if (!field || field.amount <= 0) {
          sendToField(world, w, o.fieldId);
          break;
        }
        if (!pathDone(w)) break;
        if (touches(world, w, field)) {
          o.phase = "mining";
          o.timer = ECONOMY.mineTime;
        } else {
          pathTo(world, w, footprintRect(world, field), "adjacent");
        }
        break;
      }

      case "mining": {
        if (--o.timer > 0) break;
        const field = world.get(o.fieldId);
        if (field && field.amount > 0) {
          const take = Math.min(ECONOMY.carryAmount, field.amount);
          field.amount -= take;
          w.carry += take;
          if (field.amount <= 0) world.remove(field.id);
        }
        if (w.carry === 0) {
          sendToField(world, w, o.fieldId);
          break;
        }
        returnToBase(world, w);
        break;
      }

      case "toBase": {
        const hq = nearestHq(world, w);
        if (!hq) {
          w.order = { type: "idle" };
          break;
        }
        if (!pathDone(w)) break;
        if (touches(world, w, hq)) {
          const p = world.player(w.owner);
          p.ore += w.carry;
          p.oreMined += w.carry;
          w.carry = 0;
          sendToField(world, w, o.fieldId);
        } else {
          pathTo(world, w, footprintRect(world, hq), "adjacent");
        }
        break;
      }
    }
  }
}

function returnToBase(world: World, w: Entity): void {
  if (w.order.type !== "harvest") return;
  w.order.phase = "toBase";
  const hq = nearestHq(world, w);
  if (!hq) {
    w.order = { type: "idle" };
    return;
  }
  pathTo(world, w, footprintRect(world, hq), "adjacent");
}
