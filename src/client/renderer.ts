// Canvas 2D renderer. Reads World state, never writes it. Unit positions are
// interpolated between the previous and current tick for smooth motion at any
// display refresh rate.

import { getDef, type RaceId } from "../data/factions.js";
import { SUB } from "../sim/fixed.js";
import { TERRAIN_ROCK } from "../sim/map.js";
import type { Entity, EntityId } from "../sim/types.js";
import type { World } from "../sim/world.js";
import { Camera, subToPx, TILE_PX } from "./camera.js";
import { COLORS, playerColor } from "./palette.js";

export interface RenderState {
  selected: ReadonlySet<EntityId>;
  /** Drag-selection box in screen pixels, or null. */
  dragBox: { x0: number; y0: number; x1: number; y1: number } | null;
  /** Previous-tick positions for interpolation. */
  prev: ReadonlyMap<EntityId, { x: number; y: number }>;
  /** 0..1, fraction of the way from the previous tick to the current one. */
  alpha: number;
  /** Short-lived command feedback markers (world pixels). */
  markers: { x: number; y: number; age: number; color: string }[];
  localPlayer: number;
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private terrainLayer: HTMLCanvasElement | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly world: World) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;
  }

  /** Interpolated pixel position of an entity. */
  entityPx(e: Entity, rs: RenderState): { x: number; y: number } {
    const p = rs.prev.get(e.id);
    const sx = p ? p.x + (e.x - p.x) * rs.alpha : e.x;
    const sy = p ? p.y + (e.y - p.y) * rs.alpha : e.y;
    return { x: subToPx(sx), y: subToPx(sy) };
  }

  draw(cam: Camera, rs: RenderState): void {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.drawImage(this.getTerrainLayer(), -Math.round(cam.x), -Math.round(cam.y));
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    // Structures first, then units on top.
    for (const e of this.world.entities.values()) if (getDef(e.kind).isBuilding) this.drawStructure(e, rs);
    for (const e of this.world.entities.values()) if (!getDef(e.kind).isBuilding) this.drawUnit(e, rs);

    for (const m of rs.markers) {
      const r = 4 + m.age * 0.6;
      ctx.globalAlpha = Math.max(0, 1 - m.age / 20);
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (rs.dragBox) {
      const b = rs.dragBox;
      const x = Math.min(b.x0, b.x1);
      const y = Math.min(b.y0, b.y1);
      ctx.fillStyle = COLORS.dragBox;
      ctx.strokeStyle = COLORS.dragBoxEdge;
      ctx.lineWidth = 1;
      ctx.fillRect(x, y, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
      ctx.strokeRect(x + 0.5, y + 0.5, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
    }
  }

  private getTerrainLayer(): HTMLCanvasElement {
    if (this.terrainLayer) return this.terrainLayer;
    const { map } = this.world;
    const c = document.createElement("canvas");
    c.width = map.width * TILE_PX;
    c.height = map.height * TILE_PX;
    const g = c.getContext("2d")!;
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const rock = map.terrainAt(x, y) === TERRAIN_ROCK;
        g.fillStyle = rock ? COLORS.rock : (x + y) % 2 ? COLORS.ground : COLORS.groundAlt;
        g.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
        if (rock) {
          g.fillStyle = COLORS.rockEdge;
          g.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, 3);
        }
      }
    }
    this.terrainLayer = c;
    return c;
  }

  private drawStructure(e: Entity, rs: RenderState): void {
    const { ctx } = this;
    const d = getDef(e.kind);
    const size = d.footprint * TILE_PX;
    const cx = subToPx(e.x);
    const cy = subToPx(e.y);
    const x = cx - size / 2;
    const y = cy - size / 2;

    if (d.role === "resource") {
      const frac = Math.max(0.35, Math.min(1, e.amount / 1500));
      const r = (TILE_PX / 2 - 2) * frac + 2;
      ctx.fillStyle = COLORS.oreDark;
      diamond(ctx, cx, cy + 2, r);
      ctx.fill();
      ctx.fillStyle = COLORS.ore;
      diamond(ctx, cx, cy, r);
      ctx.fill();
    } else {
      const color = playerColor(e.owner);
      ctx.fillStyle = "#1a1d18";
      ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      racePath(ctx, d.race as RaceId, cx, cy, size / 2 - 6);
      ctx.stroke();
      ctx.strokeRect(x + 2.5, y + 2.5, size - 5, size - 5);

      if (e.queue.length > 0) {
        const item = e.queue[0]!;
        const p = 1 - item.remaining / item.total;
        ctx.fillStyle = "#000";
        ctx.fillRect(x + 4, y + size - 9, size - 8, 5);
        ctx.fillStyle = color;
        ctx.fillRect(x + 4, y + size - 9, (size - 8) * p, 5);
      }
      if (rs.selected.has(e.id) && e.rally) {
        ctx.strokeStyle = COLORS.rally;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(subToPx(e.rally.x), subToPx(e.rally.y));
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (rs.selected.has(e.id)) {
      ctx.strokeStyle = COLORS.selection;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 1, y - 1, size + 2, size + 2);
      if (d.role !== "resource") this.hpBar(cx, y - 6, size - 4, e.hp / d.hp);
    }
  }

  private drawUnit(e: Entity, rs: RenderState): void {
    const { ctx } = this;
    const d = getDef(e.kind);
    const p = this.entityPx(e, rs);
    const r = Math.max(7, (d.radius / SUB) * TILE_PX * 1.3);

    if (rs.selected.has(e.id)) {
      ctx.strokeStyle = COLORS.selection;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + r * 0.6, r + 3, (r + 3) * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = playerColor(e.owner);
    racePath(ctx, d.race as RaceId, p.x, p.y, d.role === "worker" ? r * 0.85 : r);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();

    if (e.carry > 0) {
      ctx.fillStyle = COLORS.ore;
      diamond(ctx, p.x, p.y - r - 3, 3);
      ctx.fill();
    }
    if (rs.selected.has(e.id)) this.hpBar(p.x, p.y - r - 8, r * 2 + 4, e.hp / d.hp);
  }

  private hpBar(cx: number, y: number, w: number, frac: number): void {
    const { ctx } = this;
    ctx.fillStyle = "#000";
    ctx.fillRect(cx - w / 2, y, w, 3);
    ctx.fillStyle = frac > 0.6 ? COLORS.hpGood : frac > 0.3 ? COLORS.hpMid : COLORS.hpLow;
    ctx.fillRect(cx - w / 2, y, w * frac, 3);
  }

  /** Minimap: terrain, structures and units as dots, plus the camera rectangle. */
  drawMinimap(mini: HTMLCanvasElement, cam: Camera): void {
    const g = mini.getContext("2d")!;
    const { map } = this.world;
    const sx = mini.width / map.width;
    const sy = mini.height / map.height;
    g.drawImage(this.getTerrainLayer(), 0, 0, mini.width, mini.height);
    for (const e of this.world.entities.values()) {
      const d = getDef(e.kind);
      g.fillStyle = d.role === "resource" ? COLORS.ore : playerColor(e.owner);
      const s = d.isBuilding ? Math.max(2, d.footprint * sx) : 2;
      g.fillRect((e.x / SUB) * sx - s / 2, (e.y / SUB) * sy - s / 2, s, s);
    }
    g.strokeStyle = "#fff";
    g.lineWidth = 1;
    g.strokeRect(
      (cam.x / TILE_PX) * sx + 0.5,
      (cam.y / TILE_PX) * sy + 0.5,
      (cam.viewW / TILE_PX) * sx,
      (cam.viewH / TILE_PX) * sy,
    );
  }
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
}

/** Each race has its own silhouette so armies read at a glance. */
function racePath(ctx: CanvasRenderingContext2D, race: RaceId, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (race === "ironbound") {
    ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
  } else if (race === "loom") {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(x, y - r * 1.15);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r * 1.15);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  }
}
