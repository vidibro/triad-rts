// The World owns the complete simulation state and advances it one fixed tick
// at a time. It has no knowledge of rendering, the DOM or wall-clock time.
//
// Determinism contract:
//   * all state changes happen inside step();
//   * input arrives only as Commands scheduled for a tick;
//   * iteration is always in ascending entity id order (Map insertion order);
//   * no floats in state, no Math.random(), no Date.

import { ECONOMY, getDef, hqFor, workerFor, type RaceId, type UnitDef } from "../data/factions.js";
import { SUB, tileCenter, toTile } from "./fixed.js";
import { generateMap, type GameMap } from "./map.js";
import { Rng } from "./rng.js";
import { applyCommand } from "./commands.js";
import { movementSystem } from "./systems/movement.js";
import { harvestSystem, leastBusyField, sendToField } from "./systems/harvest.js";
import { productionSystem } from "./systems/production.js";
import {
  NEUTRAL,
  type Command,
  type Entity,
  type EntityId,
  type Player,
  type PlayerId,
  type ScheduledCommand,
  type TilePos,
} from "./types.js";

export interface WorldConfig {
  seed: number;
  races: RaceId[];
  mapSize?: number;
}

export class World {
  readonly config: WorldConfig;
  readonly map: GameMap;
  readonly rng: Rng;
  readonly players: Player[] = [];
  readonly entities = new Map<EntityId, Entity>();
  /** Every command ever executed, stamped with its tick: the replay log. */
  readonly commandLog: ScheduledCommand[] = [];

  tick = 0;
  private nextId = 1;
  private pending: ScheduledCommand[] = [];

  constructor(config: WorldConfig) {
    if (config.races.length !== 2) throw new Error("Only 1v1 maps are supported for now");
    this.config = config;
    this.rng = new Rng(config.seed);
    const layout = generateMap(config.seed, config.mapSize ?? 64);
    this.map = layout.map;

    config.races.forEach((race, pid) => {
      this.players.push({ id: pid, race, ore: ECONOMY.startingOre, supplyUsed: 0, supplyCap: 0, oreMined: 0 });
    });

    layout.oreFields.forEach((fields) => {
      for (const f of fields) {
        const e = this.spawnStructure("neutral.ore", NEUTRAL, f);
        e.amount = ECONOMY.fieldAmount;
      }
    });

    layout.starts.forEach((start, pid) => {
      const race = config.races[pid]!;
      const hq = this.spawnStructure(hqFor(race).id, pid, start);
      for (let i = 0; i < ECONOMY.startingWorkers; i++) {
        const spot = this.findSpawnTile(hq) ?? start;
        const w = this.spawnUnit(workerFor(race).id, pid, spot);
        // Starting workers go straight to mining, as in modern RTS games.
        const field = leastBusyField(this, w);
        if (field) sendToField(this, w, field.id);
      }
    });

    this.recomputeSupply();
  }

  // ------------------------------------------------------------------ input

  /** Queue a command to execute at the start of the given tick (default: next tick). */
  schedule(cmd: Command, atTick: number = this.tick): void {
    if (atTick < this.tick) throw new Error(`Cannot schedule command in the past (${atTick} < ${this.tick})`);
    this.pending.push({ tick: atTick, cmd });
  }

  // ------------------------------------------------------------------- step

  step(): void {
    // Commands for this tick, in the order they were scheduled.
    const due: ScheduledCommand[] = [];
    const later: ScheduledCommand[] = [];
    for (const sc of this.pending) (sc.tick <= this.tick ? due : later).push(sc);
    this.pending = later;
    for (const sc of due) {
      const stamped = { tick: this.tick, cmd: sc.cmd };
      if (applyCommand(this, sc.cmd)) this.commandLog.push(stamped);
    }

    productionSystem(this);
    harvestSystem(this);
    movementSystem(this);
    this.recomputeSupply();

    this.tick++;
  }

  run(ticks: number): void {
    for (let i = 0; i < ticks; i++) this.step();
  }

  // -------------------------------------------------------------- entities

  get(id: EntityId): Entity | undefined {
    return this.entities.get(id);
  }

  def(e: Entity): UnitDef {
    return getDef(e.kind);
  }

  player(id: PlayerId): Player {
    const p = this.players[id];
    if (!p) throw new Error(`Unknown player ${id}`);
    return p;
  }

  private blank(kind: string, owner: PlayerId, x: number, y: number): Entity {
    const d = getDef(kind);
    return {
      id: this.nextId++,
      owner,
      kind,
      x,
      y,
      hp: d.hp,
      order: { type: "idle" },
      path: [],
      pathIndex: 0,
      carry: 0,
      amount: 0,
      queue: [],
      rally: null,
    };
  }

  /** Place a building/resource with its top-left corner on `tile`. */
  spawnStructure(kind: string, owner: PlayerId, tile: TilePos): Entity {
    const d = getDef(kind);
    if (!this.map.canPlace(tile.x, tile.y, d.footprint)) {
      throw new Error(`Cannot place ${kind} at ${tile.x},${tile.y}`);
    }
    const half = (d.footprint * SUB) >> 1;
    const e = this.blank(kind, owner, tile.x * SUB + half, tile.y * SUB + half);
    this.map.occupy(tile.x, tile.y, d.footprint, e.id);
    this.entities.set(e.id, e);
    return e;
  }

  spawnUnit(kind: string, owner: PlayerId, tile: TilePos): Entity {
    const e = this.blank(kind, owner, tileCenter(tile.x), tileCenter(tile.y));
    this.entities.set(e.id, e);
    return e;
  }

  remove(id: EntityId): void {
    const e = this.entities.get(id);
    if (!e) return;
    const d = getDef(e.kind);
    if (d.isBuilding) {
      const tl = this.structureTopLeft(e);
      this.map.release(tl.x, tl.y, d.footprint);
    }
    this.entities.delete(id);
  }

  /** Top-left tile of a structure's footprint. */
  structureTopLeft(e: Entity): TilePos {
    const d = getDef(e.kind);
    const half = (d.footprint * SUB) >> 1;
    return { x: toTile(e.x - half), y: toTile(e.y - half) };
  }

  /** Tile a mobile unit currently stands on. */
  unitTile(e: Entity): TilePos {
    return { x: toTile(e.x), y: toTile(e.y) };
  }

  /**
   * First free tile around a structure, scanning rings outward in a fixed
   * order. Mobile units do not block tiles yet, so this only avoids terrain
   * and structures.
   */
  findSpawnTile(structure: Entity): TilePos | null {
    const d = getDef(structure.kind);
    const tl = this.structureTopLeft(structure);
    const taken = new Set<number>();
    for (const u of this.entities.values()) {
      if (!getDef(u.kind).isBuilding) taken.add(this.map.index(toTile(u.x), toTile(u.y)));
    }
    for (let ring = 1; ring <= 6; ring++) {
      const x0 = tl.x - ring;
      const y0 = tl.y - ring;
      const x1 = tl.x + d.footprint - 1 + ring;
      const y1 = tl.y + d.footprint - 1 + ring;
      // Bottom edge first (units emerge "in front"), then right, left, top.
      const candidates: TilePos[] = [];
      for (let x = x0; x <= x1; x++) candidates.push({ x, y: y1 });
      for (let y = y1 - 1; y >= y0; y--) candidates.push({ x: x1, y });
      for (let y = y1 - 1; y >= y0; y--) candidates.push({ x: x0, y });
      for (let x = x0 + 1; x < x1; x++) candidates.push({ x, y: y0 });
      for (const c of candidates) {
        if (this.map.passable(c.x, c.y) && !taken.has(this.map.index(c.x, c.y))) return c;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- supply

  recomputeSupply(): void {
    for (const p of this.players) {
      p.supplyUsed = 0;
      p.supplyCap = 0;
    }
    for (const e of this.entities.values()) {
      if (e.owner === NEUTRAL) continue;
      const p = this.players[e.owner];
      if (!p) continue;
      const d = getDef(e.kind);
      p.supplyUsed += d.supply;
      p.supplyCap += d.supplyProvided;
      for (const item of e.queue) p.supplyUsed += getDef(item.unit).supply;
    }
    for (const p of this.players) p.supplyCap = Math.min(p.supplyCap, ECONOMY.maxSupply);
  }

  // --------------------------------------------------------------- queries

  /** Entities owned by `owner`, optionally filtered by role. */
  owned(owner: PlayerId, role?: UnitDef["role"]): Entity[] {
    const out: Entity[] = [];
    for (const e of this.entities.values()) {
      if (e.owner === owner && (!role || getDef(e.kind).role === role)) out.push(e);
    }
    return out;
  }
}
