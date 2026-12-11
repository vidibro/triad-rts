// Command validation and application. Commands are the only way input reaches
// the simulation; invalid commands are dropped (and not logged), so a replay
// of the command log reproduces the game exactly.

import { getDef } from "../data/factions.js";
import { SUB, toTile } from "./fixed.js";
import { rectOf } from "./pathfinding.js";
import { sendToField } from "./systems/harvest.js";
import { pathTo } from "./systems/movement.js";
import { MAX_QUEUE } from "./systems/production.js";
import type { Command, Entity, EntityId, PlayerId } from "./types.js";
import type { World } from "./world.js";

function ownedMobile(world: World, player: PlayerId, ids: EntityId[]): Entity[] {
  const out: Entity[] = [];
  const seen = new Set<EntityId>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const e = world.get(id);
    if (e && e.owner === player && !getDef(e.kind).isBuilding) out.push(e);
  }
  // Deterministic processing order regardless of selection order.
  return out.sort((a, b) => a.id - b.id);
}

function clampToMap(world: World, v: number, size: number): number {
  return Math.max(0, Math.min(size * SUB - 1, Math.trunc(v)));
}

/** Returns true if the command was valid and applied. */
export function applyCommand(world: World, cmd: Command): boolean {
  if (!world.players[cmd.player]) return false;

  switch (cmd.type) {
    case "move": {
      const units = ownedMobile(world, cmd.player, cmd.units);
      if (units.length === 0) return false;
      const x = clampToMap(world, cmd.x, world.map.width);
      const y = clampToMap(world, cmd.y, world.map.height);
      for (const u of units) {
        u.order = { type: "move", tx: x, ty: y };
        pathTo(world, u, rectOf(toTile(x), toTile(y)), "enter");
      }
      return true;
    }

    case "stop": {
      const units = ownedMobile(world, cmd.player, cmd.units);
      if (units.length === 0) return false;
      for (const u of units) {
        u.order = { type: "idle" };
        u.path = [];
        u.pathIndex = 0;
      }
      return true;
    }

    case "harvest": {
      const field = world.get(cmd.field);
      if (!field || getDef(field.kind).role !== "resource") return false;
      const workers = ownedMobile(world, cmd.player, cmd.units).filter((u) => getDef(u.kind).role === "worker");
      if (workers.length === 0) return false;
      for (const w of workers) sendToField(world, w, field.id);
      return true;
    }

    case "train": {
      const b = world.get(cmd.building);
      if (!b || b.owner !== cmd.player) return false;
      const bd = getDef(b.kind);
      if (!bd.trains.includes(cmd.unit)) return false;
      if (b.queue.length >= MAX_QUEUE) return false;
      const ud = getDef(cmd.unit);
      const p = world.player(cmd.player);
      if (p.ore < ud.cost) return false;
      if (p.supplyUsed + ud.supply > p.supplyCap) return false;
      p.ore -= ud.cost;
      p.supplyUsed += ud.supply;
      b.queue.push({ unit: ud.id, remaining: ud.buildTime, total: ud.buildTime });
      return true;
    }

    case "cancel": {
      const b = world.get(cmd.building);
      if (!b || b.owner !== cmd.player || b.queue.length === 0) return false;
      const item = b.queue.pop()!;
      const ud = getDef(item.unit);
      const p = world.player(cmd.player);
      p.ore += ud.cost;
      p.supplyUsed -= ud.supply;
      return true;
    }

    case "rally": {
      const b = world.get(cmd.building);
      if (!b || b.owner !== cmd.player || !getDef(b.kind).isBuilding) return false;
      b.rally = {
        x: clampToMap(world, cmd.x, world.map.width),
        y: clampToMap(world, cmd.y, world.map.height),
      };
      return true;
    }
  }
}
