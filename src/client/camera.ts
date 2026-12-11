import { SUB } from "../sim/fixed.js";

/** Screen pixels per tile. */
export const TILE_PX = 24;

/** Sub-units -> pixels (float; rendering only, never fed back into the sim). */
export function subToPx(s: number): number {
  return (s / SUB) * TILE_PX;
}

export function pxToSub(px: number): number {
  return Math.round((px / TILE_PX) * SUB);
}

export class Camera {
  /** World pixel at the top-left of the viewport. */
  x = 0;
  y = 0;
  viewW = 800;
  viewH = 600;

  constructor(private readonly worldPxW: number, private readonly worldPxH: number) {}

  resize(w: number, h: number): void {
    this.viewW = w;
    this.viewH = h;
    this.clamp();
  }

  pan(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    this.clamp();
  }

  centerOn(px: number, py: number): void {
    this.x = px - this.viewW / 2;
    this.y = py - this.viewH / 2;
    this.clamp();
  }

  screenToWorldPx(sx: number, sy: number): { x: number; y: number } {
    return { x: sx + this.x, y: sy + this.y };
  }

  private clamp(): void {
    this.x = Math.max(0, Math.min(this.x, Math.max(0, this.worldPxW - this.viewW)));
    this.y = Math.max(0, Math.min(this.y, Math.max(0, this.worldPxH - this.viewH)));
  }
}
