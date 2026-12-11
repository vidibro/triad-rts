// DOM heads-up display: resources bar, selection panel and command card.

import { getDef } from "../data/factions.js";
import { TICK_RATE } from "../sim/fixed.js";
import { hashHex } from "../sim/hash.js";
import type { Entity, EntityId } from "../sim/types.js";
import type { World } from "../sim/world.js";
import { playerColor, RACE_LABEL } from "./palette.js";

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing element #${id}`);
  return e as T;
}

export class Hud {
  private readonly ore = el("hud-ore");
  private readonly supply = el("hud-supply");
  private readonly clock = el("hud-clock");
  private readonly race = el("hud-race");
  private readonly debug = el("hud-debug");
  private readonly selection = el("hud-selection");
  private readonly card = el("hud-card");
  private cardKey = "";

  constructor(
    private readonly world: World,
    private readonly localPlayer: number,
    private readonly onTrain: (building: EntityId, unit: string) => void,
    private readonly onCancel: (building: EntityId) => void,
  ) {
    const p = world.player(localPlayer);
    this.race.textContent = RACE_LABEL[p.race];
    this.race.style.color = playerColor(localPlayer);
  }

  update(selected: ReadonlySet<EntityId>, status: { paused: boolean; speed: number; fps: number }): void {
    const p = this.world.player(this.localPlayer);
    this.ore.textContent = String(p.ore);
    this.supply.textContent = `${p.supplyUsed}/${p.supplyCap}`;
    this.supply.classList.toggle("blocked", p.supplyUsed >= p.supplyCap);
    const secs = Math.floor(this.world.tick / TICK_RATE);
    this.clock.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    this.debug.textContent =
      `tick ${this.world.tick} · hash ${hashHex(this.world)} · ${status.speed}x` +
      `${status.paused ? " · PAUSED" : ""} · ${status.fps} fps`;

    const ents = [...selected].map((id) => this.world.get(id)).filter((e): e is Entity => !!e);
    this.renderSelection(ents);
    this.renderCard(ents);
  }

  private renderSelection(ents: Entity[]): void {
    if (ents.length === 0) {
      this.selection.innerHTML = `<div class="muted">Nothing selected</div>`;
      return;
    }
    if (ents.length === 1) {
      const e = ents[0]!;
      const d = getDef(e.kind);
      const lines = [`<div class="sel-name">${d.name}</div>`];
      if (d.role === "resource") {
        lines.push(`<div>Ore remaining: ${e.amount}</div>`);
      } else {
        lines.push(`<div>HP ${e.hp}/${d.hp}</div>`);
        if (d.role === "worker") lines.push(`<div>${describeOrder(e)}${e.carry ? ` · carrying ${e.carry}` : ""}</div>`);
        else if (!d.isBuilding) lines.push(`<div>${describeOrder(e)}</div>`);
        if (e.queue.length) {
          const q = e.queue
            .map((item, i) => {
              const pct = Math.round((1 - item.remaining / item.total) * 100);
              return `<span class="q-item">${getDef(item.unit).name}${i === 0 ? ` ${pct}%` : ""}</span>`;
            })
            .join("");
          lines.push(`<div class="queue">${q}</div>`);
        }
      }
      this.selection.innerHTML = lines.join("");
      return;
    }
    const counts = new Map<string, number>();
    for (const e of ents) counts.set(getDef(e.kind).name, (counts.get(getDef(e.kind).name) ?? 0) + 1);
    this.selection.innerHTML =
      `<div class="sel-name">${ents.length} selected</div>` +
      [...counts].map(([n, c]) => `<div>${c} × ${n}</div>`).join("");
  }

  private renderCard(ents: Entity[]): void {
    const buildings = ents.filter((e) => e.owner === this.localPlayer && getDef(e.kind).trains.length > 0);
    const first = buildings[0];
    const p = this.world.player(this.localPlayer);
    const key = buildings.map((b) => b.id).join(",");
    if (!first) {
      if (this.cardKey !== "") {
        this.card.innerHTML = "";
        this.cardKey = "";
      }
      return;
    }
    if (key !== this.cardKey) {
      this.cardKey = key;
      this.card.innerHTML = "";
      getDef(first.kind).trains.forEach((unitId, i) => {
        const u = getDef(unitId);
        const btn = document.createElement("button");
        btn.dataset.unit = unitId;
        btn.innerHTML = `<b>${u.name}</b><small>${u.cost} ore · ${u.supply} supply</small><kbd>${"QW"[i] ?? ""}</kbd>`;
        btn.addEventListener("click", () => {
          for (const b of buildings) this.onTrain(b.id, unitId);
        });
        this.card.appendChild(btn);
      });
      const cancel = document.createElement("button");
      cancel.className = "cancel";
      cancel.innerHTML = `<b>Cancel</b><small>last in queue</small>`;
      cancel.addEventListener("click", () => this.onCancel(first.id));
      this.card.appendChild(cancel);
    }
    for (const btn of this.card.querySelectorAll<HTMLButtonElement>("button[data-unit]")) {
      const u = getDef(btn.dataset.unit!);
      btn.disabled = p.ore < u.cost || p.supplyUsed + u.supply > p.supplyCap;
    }
  }
}

function describeOrder(e: Entity): string {
  const o = e.order;
  switch (o.type) {
    case "idle":
      return "Idle";
    case "move":
      return "Moving";
    case "harvest":
      return o.phase === "mining" ? "Mining" : o.phase === "toBase" ? "Returning ore" : "Going to ore";
  }
}
