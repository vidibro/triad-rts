import type { RaceId } from "../data/factions.js";

/** Player colours (index = player id). */
export const PLAYER_COLORS = ["#4aa3ff", "#ff5a4a", "#5fd35f", "#f2c94c"] as const;

export const RACE_LABEL: Record<RaceId, string> = {
  ironbound: "Ironbound",
  loom: "The Loom",
  aetheri: "Aetheri",
};

export const COLORS = {
  ground: "#2a2f26",
  groundAlt: "#2d3229",
  rock: "#4a4238",
  rockEdge: "#5b5145",
  ore: "#5ce1e6",
  oreDark: "#2a8f93",
  selection: "#7dff7d",
  dragBox: "rgba(125,255,125,0.15)",
  dragBoxEdge: "rgba(125,255,125,0.8)",
  hpGood: "#5fd35f",
  hpMid: "#f2c94c",
  hpLow: "#ff5a4a",
  rally: "#ffffff",
} as const;

export function playerColor(owner: number): string {
  return PLAYER_COLORS[owner] ?? "#cccccc";
}
