// Mouse and keyboard handling. Input never mutates the World directly: it only
// produces Commands, which go through World.schedule() like any other input.

import { getDef } from "../data/factions.js";
import { SUB } from "../sim/fixed.js";
import type { Command, Entity, EntityId } from "../sim/types.js";
import type { World } from "../sim/world.js";
import { Camera, pxToSub, subToPx, TILE_PX } from "./camera.js";

export interface InputContext {
  world: World;
  camera: Camera;
  localPlayer: number;
  selected: Set<EntityId>;
  markers: { x: number; y: number; age: number; color: string }[];
  issue(cmd: Command): void;
  onSelectionChanged(): void;
  togglePause(): void;
  changeSpeed(delta: number): void;
}

const DRAG_THRESHOLD = 5;
const PAN_SPEED = 900; // px per second

export class InputController {
  dragBox: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private dragging = false;
  private readonly keys = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly minimap: HTMLCanvasElement,
    private readonly ctx: InputContext,
  ) {
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("mousedown", (e) => this.onDown(e));
    window.addEventListener("mousemove", (e) => this.onMove(e));
    window.addEventListener("mouseup", (e) => this.onUp(e));
    window.addEventListener("keydown", (e) => this.onKey(e, true));
    window.addEventListener("keyup", (e) => this.onKey(e, false));
    minimap.addEventListener("mousedown", (e) => this.onMinimap(e));
    minimap.addEventListener("mousemove", (e) => {
      if (e.buttons & 1) this.onMinimap(e);
    });
    minimap.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /** Per-frame continuous input (keyboard panning). */
  update(dtSeconds: number): void {
    let dx = 0;
    let dy = 0;
    if (this.keys.has("ArrowLeft")) dx -= 1;
    if (this.keys.has("ArrowRight")) dx += 1;
    if (this.keys.has("ArrowUp")) dy -= 1;
    if (this.keys.has("ArrowDown")) dy += 1;
    if (dx || dy) this.ctx.camera.pan(dx * PAN_SPEED * dtSeconds, dy * PAN_SPEED * dtSeconds);
  }

  // ------------------------------------------------------------------ mouse

  private local(e: MouseEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onDown(e: MouseEvent): void {
    const p = this.local(e);
    if (e.button === 0) {
      this.dragging = true;
      this.dragBox = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    } else if (e.button === 2) {
      this.rightClick(p.x, p.y, e.shiftKey);
    }
  }

  private onMove(e: MouseEvent): void {
    if (!this.dragging || !this.dragBox) return;
    const p = this.local(e);
    this.dragBox.x1 = p.x;
    this.dragBox.y1 = p.y;
  }

  private onUp(e: MouseEvent): void {
    if (e.button !== 0 || !this.dragging || !this.dragBox) return;
    this.dragging = false;
    const b = this.dragBox;
    this.dragBox = null;
    const additive = e.shiftKey;
    if (Math.abs(b.x1 - b.x0) < DRAG_THRESHOLD && Math.abs(b.y1 - b.y0) < DRAG_THRESHOLD) {
      this.clickSelect(b.x1, b.y1, additive);
    } else {
      this.boxSelect(b, additive);
    }
  }

  private onMinimap(e: MouseEvent): void {
    const r = this.minimap.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    const fy = (e.clientY - r.top) / r.height;
    const { map } = this.ctx.world;
    const wx = fx * map.width * TILE_PX;
    const wy = fy * map.height * TILE_PX;
    if (e.button === 2) {
      this.commandAt(wx, wy);
    } else {
      this.ctx.camera.centerOn(wx, wy);
    }
  }

  // -------------------------------------------------------------- selection

  /** Entity under a world-pixel point; own units take priority. */
  pick(wx: number, wy: number): Entity | null {
    const { world, localPlayer } = this.ctx;
    let best: Entity | null = null;
    let bestScore = Infinity;
    for (const e of world.entities.values()) {
      const d = getDef(e.kind);
      const ex = subToPx(e.x);
      const ey = subToPx(e.y);
      let hit: boolean;
      let dist: number;
      if (d.isBuilding) {
        const half = (d.footprint * TILE_PX) / 2;
        hit = Math.abs(wx - ex) <= half && Math.abs(wy - ey) <= half;
        dist = 1000;
      } else {
        const r = Math.max(7, (d.radius / SUB) * TILE_PX * 1.3) + 3;
        dist = Math.hypot(wx - ex, wy - ey);
        hit = dist <= r;
      }
      if (!hit) continue;
      const score = dist + (e.owner === localPlayer ? 0 : 500);
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private clickSelect(sx: number, sy: number, additive: boolean): void {
    const w = this.ctx.camera.screenToWorldPx(sx, sy);
    const hit = this.pick(w.x, w.y);
    const sel = this.ctx.selected;
    if (!additive) sel.clear();
    if (hit) {
      if (additive && sel.has(hit.id)) sel.delete(hit.id);
      else sel.add(hit.id);
    }
    this.ctx.onSelectionChanged();
  }

  private boxSelect(b: { x0: number; y0: number; x1: number; y1: number }, additive: boolean): void {
    const { camera, world, localPlayer, selected } = this.ctx;
    const a = camera.screenToWorldPx(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1));
    const z = camera.screenToWorldPx(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1));
    if (!additive) selected.clear();
    for (const e of world.entities.values()) {
      if (e.owner !== localPlayer || getDef(e.kind).isBuilding) continue;
      const x = subToPx(e.x);
      const y = subToPx(e.y);
      if (x >= a.x && x <= z.x && y >= a.y && y <= z.y) selected.add(e.id);
    }
    this.ctx.onSelectionChanged();
  }

  // --------------------------------------------------------------- commands

  private rightClick(sx: number, sy: number, _queue: boolean): void {
    const w = this.ctx.camera.screenToWorldPx(sx, sy);
    this.commandAt(w.x, w.y);
  }

  /** Context command at a world-pixel point for the current selection. */
  private commandAt(wx: number, wy: number): void {
    const { world, localPlayer, selected } = this.ctx;
    const own = [...selected].map((id) => world.get(id)).filter((e): e is Entity => !!e && e.owner === localPlayer);
    if (own.length === 0) return;
    const target = this.pick(wx, wy);
    const x = pxToSub(wx);
    const y = pxToSub(wy);

    const buildings = own.filter((e) => getDef(e.kind).isBuilding);
    const units = own.filter((e) => !getDef(e.kind).isBuilding);

    for (const b of buildings) this.ctx.issue({ type: "rally", player: localPlayer, building: b.id, x, y });

    if (units.length === 0) {
      this.mark(wx, wy, "#ffffff");
      return;
    }
    if (target && getDef(target.kind).role === "resource") {
      const workers = units.filter((u) => getDef(u.kind).role === "worker");
      if (workers.length > 0) {
        this.ctx.issue({ type: "harvest", player: localPlayer, units: workers.map((u) => u.id), field: target.id });
        this.mark(wx, wy, "#5ce1e6");
      }
      const others = units.filter((u) => getDef(u.kind).role !== "worker");
      if (others.length > 0) this.ctx.issue({ type: "move", player: localPlayer, units: others.map((u) => u.id), x, y });
      return;
    }
    this.ctx.issue({ type: "move", player: localPlayer, units: units.map((u) => u.id), x, y });
    this.mark(wx, wy, "#7dff7d");
  }

  private mark(x: number, y: number, color: string): void {
    this.ctx.markers.push({ x, y, age: 0, color });
  }

  // --------------------------------------------------------------- keyboard

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (down) this.keys.add(e.key);
    else this.keys.delete(e.key);
    if (!down) return;

    const { world, localPlayer, selected } = this.ctx;
    switch (e.key.toLowerCase()) {
      case "s": {
        const units = [...selected].filter((id) => {
          const u = world.get(id);
          return u && u.owner === localPlayer && !getDef(u.kind).isBuilding;
        });
        if (units.length) this.ctx.issue({ type: "stop", player: localPlayer, units });
        break;
      }
      case "q":
      case "w":
        this.trainHotkey(e.key.toLowerCase() === "q" ? 0 : 1);
        break;
      case " ": {
        const hq = world.owned(localPlayer, "hq")[0];
        if (hq) this.ctx.camera.centerOn(subToPx(hq.x), subToPx(hq.y));
        e.preventDefault();
        break;
      }
      case "p":
        this.ctx.togglePause();
        break;
      case "+":
      case "=":
        this.ctx.changeSpeed(1);
        break;
      case "-":
        this.ctx.changeSpeed(-1);
        break;
    }
  }

  /** Train the n-th trainable unit of every selected own building. */
  trainHotkey(n: number): void {
    const { world, localPlayer, selected } = this.ctx;
    for (const id of selected) {
      const b = world.get(id);
      if (!b || b.owner !== localPlayer) continue;
      const unit = getDef(b.kind).trains[n];
      if (unit) this.ctx.issue({ type: "train", player: localPlayer, building: b.id, unit });
    }
  }
}
