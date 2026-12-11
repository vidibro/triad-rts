import type { RaceId } from "../data/factions.js";

export type EntityId = number;
export type PlayerId = number;

/** Owner id used for neutral entities such as ore fields. */
export const NEUTRAL: PlayerId = -1;

export interface TilePos {
  x: number;
  y: number;
}

export type Order =
  | { type: "idle" }
  | { type: "move"; tx: number; ty: number }
  | {
      type: "harvest";
      fieldId: EntityId;
      phase: "toField" | "mining" | "toBase";
      timer: number;
    };

export interface ProductionItem {
  unit: string;
  remaining: number;
  total: number;
}

export interface Entity {
  id: EntityId;
  owner: PlayerId;
  /** Key into the unit/building definition table, e.g. "ironbound.rigger". */
  kind: string;
  /** Position in sub-units (see fixed.ts). For buildings: footprint centre. */
  x: number;
  y: number;
  hp: number;
  order: Order;
  /** Waypoints in tile coordinates. */
  path: TilePos[];
  pathIndex: number;
  /** Ore carried by a worker. */
  carry: number;
  /** Remaining ore in a resource field. */
  amount: number;
  /** Production queue (buildings only). */
  queue: ProductionItem[];
  /** Rally point in sub-units for produced units, or null. */
  rally: { x: number; y: number } | null;
}

export interface Player {
  id: PlayerId;
  race: RaceId;
  ore: number;
  supplyUsed: number;
  supplyCap: number;
  /** Total ore ever mined; used by the headless tools for income stats. */
  oreMined: number;
}

export type Command =
  | { type: "move"; player: PlayerId; units: EntityId[]; x: number; y: number }
  | { type: "stop"; player: PlayerId; units: EntityId[] }
  | { type: "harvest"; player: PlayerId; units: EntityId[]; field: EntityId }
  | { type: "train"; player: PlayerId; building: EntityId; unit: string }
  | { type: "cancel"; player: PlayerId; building: EntityId }
  | { type: "rally"; player: PlayerId; building: EntityId; x: number; y: number };

/** A command stamped with the tick on which it executes (lockstep input log). */
export interface ScheduledCommand {
  tick: number;
  cmd: Command;
}
