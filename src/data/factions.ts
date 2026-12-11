// Data-driven definitions for the three races and neutral objects.
//
// Balance lives here, not in code: systems read these tables, and the planned
// balance lab will sweep these numbers. Speeds are in sub-units per tick
// (256 sub-units = 1 tile, 20 ticks = 1 second), times are in ticks.
//
// Current state: every race has a headquarters, a worker and one basic combat
// unit, all sharing the same production model. The asymmetric mechanics
// described in docs/RACES.md (lift-off, the Loom lattice and spindle spawning,
// Aetheri shields and beacon warp-in) are not implemented yet.

import { seconds, SUB, TICK_RATE } from "../sim/fixed.js";

export type RaceId = "ironbound" | "loom" | "aetheri";
export const RACES: readonly RaceId[] = ["ironbound", "loom", "aetheri"];

export type Role = "hq" | "worker" | "combat" | "resource";

export interface UnitDef {
  id: string;
  race: RaceId | "neutral";
  name: string;
  role: Role;
  isBuilding: boolean;
  /** Footprint in tiles (buildings and resources); 0 for mobile units. */
  footprint: number;
  /** Collision/selection radius in sub-units (mobile units). */
  radius: number;
  hp: number;
  /** Sub-units per tick. */
  speed: number;
  cost: number;
  buildTime: number;
  supply: number;
  supplyProvided: number;
  trains: string[];
  /** Combat stats — read by the combat milestone, unused for now. */
  damage: number;
  /** Ticks between attacks. */
  cooldown: number;
  /** Range in sub-units. */
  range: number;
}

/** tiles per second -> sub-units per tick */
function tps(tilesPerSecond: number): number {
  return Math.round((tilesPerSecond * SUB) / TICK_RATE);
}

function def(d: Partial<UnitDef> & Pick<UnitDef, "id" | "race" | "name" | "role">): UnitDef {
  return {
    isBuilding: false,
    footprint: 0,
    radius: 80,
    hp: 1,
    speed: 0,
    cost: 0,
    buildTime: 0,
    supply: 0,
    supplyProvided: 0,
    trains: [],
    damage: 0,
    cooldown: 0,
    range: 0,
    ...d,
  };
}

export const ECONOMY = {
  /** Ore carried per trip. */
  carryAmount: 5,
  /** Ticks a worker spends mining one load. */
  mineTime: seconds(2.5),
  /** Ore in each field at map start. */
  fieldAmount: 1500,
  startingOre: 50,
  startingWorkers: 6,
  /** Hard cap on supply regardless of supply providers. */
  maxSupply: 200,
} as const;

const UNITS: UnitDef[] = [
  // ---------------------------------------------------------------- neutral
  def({ id: "neutral.ore", race: "neutral", name: "Ore Field", role: "resource", isBuilding: true, footprint: 1, hp: 1 }),

  // -------------------------------------------------------------- Ironbound
  // Industrial and adaptable. Sturdy, mid-cost units; later: lift-off buildings, repair.
  def({
    id: "ironbound.foundry", race: "ironbound", name: "Foundry Core", role: "hq",
    isBuilding: true, footprint: 3, hp: 1500, supplyProvided: 15, trains: ["ironbound.rigger", "ironbound.trooper"],
  }),
  def({
    id: "ironbound.rigger", race: "ironbound", name: "Rigger", role: "worker",
    hp: 45, speed: tps(2.8), cost: 50, buildTime: seconds(12), supply: 1, radius: 70,
    damage: 5, cooldown: seconds(1.1), range: 40,
  }),
  def({
    id: "ironbound.trooper", race: "ironbound", name: "Trooper", role: "combat",
    hp: 55, speed: tps(2.25), cost: 50, buildTime: seconds(18), supply: 1, radius: 70,
    damage: 6, cooldown: seconds(0.6), range: 5 * SUB,
  }),

  // ------------------------------------------------------------------- Loom
  // Self-replicating constructs. Cheap, fast, fragile; later: lattice network, spindle spawning.
  def({
    id: "loom.spindle", race: "loom", name: "Spindle", role: "hq",
    isBuilding: true, footprint: 3, hp: 1250, supplyProvided: 12, trains: ["loom.weaver", "loom.lancer"],
  }),
  def({
    id: "loom.weaver", race: "loom", name: "Weaver", role: "worker",
    hp: 35, speed: tps(3.0), cost: 50, buildTime: seconds(10), supply: 1, radius: 65,
    damage: 5, cooldown: seconds(1.0), range: 40,
  }),
  def({
    id: "loom.lancer", race: "loom", name: "Lancer", role: "combat",
    hp: 40, speed: tps(3.0), cost: 50, buildTime: seconds(14), supply: 1, radius: 60,
    damage: 5, cooldown: seconds(0.5), range: 40,
  }),

  // ---------------------------------------------------------------- Aetheri
  // Crystal-bound. Few, expensive, durable; later: regenerating shields, beacon warp-in.
  def({
    id: "aetheri.sanctum", race: "aetheri", name: "Sanctum", role: "hq",
    isBuilding: true, footprint: 3, hp: 1000, supplyProvided: 15, trains: ["aetheri.acolyte", "aetheri.warden"],
  }),
  def({
    id: "aetheri.acolyte", race: "aetheri", name: "Acolyte", role: "worker",
    hp: 40, speed: tps(2.8), cost: 50, buildTime: seconds(12), supply: 1, radius: 70,
    damage: 5, cooldown: seconds(1.1), range: 40,
  }),
  def({
    id: "aetheri.warden", race: "aetheri", name: "Warden", role: "combat",
    hp: 120, speed: tps(2.25), cost: 100, buildTime: seconds(27), supply: 2, radius: 95,
    damage: 16, cooldown: seconds(1.2), range: 40,
  }),
];

export const UNIT_DEFS: ReadonlyMap<string, UnitDef> = new Map(UNITS.map((u) => [u.id, u]));

export function getDef(id: string): UnitDef {
  const d = UNIT_DEFS.get(id);
  if (!d) throw new Error(`Unknown unit definition: ${id}`);
  return d;
}

export function hqFor(race: RaceId): UnitDef {
  return findRole(race, "hq");
}

export function workerFor(race: RaceId): UnitDef {
  return findRole(race, "worker");
}

function findRole(race: RaceId, role: Role): UnitDef {
  for (const d of UNITS) if (d.race === race && d.role === role) return d;
  throw new Error(`No ${role} defined for race ${race}`);
}
