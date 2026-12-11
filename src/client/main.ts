// Browser entry point: setup screen, fixed-timestep game loop, wiring.
//
// The simulation advances in fixed 50 ms ticks (TICK_RATE = 20) driven by an
// accumulator; rendering runs at display rate and interpolates between ticks.

import { EconomyBot } from "../ai/economyBot.js";
import { RACES, type RaceId } from "../data/factions.js";
import { TICK_RATE } from "../sim/fixed.js";
import type { Command, EntityId } from "../sim/types.js";
import { World } from "../sim/world.js";
import { Camera, subToPx, TILE_PX } from "./camera.js";
import { Hud } from "./hud.js";
import { InputController } from "./input.js";
import { RACE_LABEL } from "./palette.js";
import { Renderer, type RenderState } from "./renderer.js";

const LOCAL_PLAYER = 0;
const TICK_MS = 1000 / TICK_RATE;
const SPEEDS = [0.5, 1, 1.5, 2, 4];

interface GameOptions {
  race: RaceId;
  enemy: RaceId;
  seed: number;
}

function readOptions(): GameOptions {
  const q = new URLSearchParams(location.search);
  const race = (q.get("race") ?? "ironbound") as RaceId;
  const enemy = (q.get("enemy") ?? "loom") as RaceId;
  const seed = Number(q.get("seed") ?? 1) >>> 0;
  return {
    race: RACES.includes(race) ? race : "ironbound",
    enemy: RACES.includes(enemy) ? enemy : "loom",
    seed,
  };
}

function setupScreen(): void {
  const opts = readOptions();
  const raceSel = document.getElementById("setup-race") as HTMLSelectElement;
  const enemySel = document.getElementById("setup-enemy") as HTMLSelectElement;
  const seedInput = document.getElementById("setup-seed") as HTMLInputElement;
  for (const sel of [raceSel, enemySel]) {
    for (const r of RACES) {
      const o = document.createElement("option");
      o.value = r;
      o.textContent = RACE_LABEL[r];
      sel.appendChild(o);
    }
  }
  raceSel.value = opts.race;
  enemySel.value = opts.enemy;
  seedInput.value = String(opts.seed);

  document.getElementById("setup-start")!.addEventListener("click", () => {
    const chosen: GameOptions = {
      race: raceSel.value as RaceId,
      enemy: enemySel.value as RaceId,
      seed: Number(seedInput.value) >>> 0,
    };
    const url = new URL(location.href);
    url.searchParams.set("race", chosen.race);
    url.searchParams.set("enemy", chosen.enemy);
    url.searchParams.set("seed", String(chosen.seed));
    history.replaceState(null, "", url);
    document.getElementById("setup")!.hidden = true;
    document.getElementById("game")!.hidden = false;
    startGame(chosen);
  });

  if (new URLSearchParams(location.search).has("autostart")) {
    (document.getElementById("setup-start") as HTMLButtonElement).click();
  }
}

function startGame(opts: GameOptions): void {
  const world = new World({ seed: opts.seed, races: [opts.race, opts.enemy] });
  const enemyBot = new EconomyBot(1);

  const canvas = document.getElementById("view") as HTMLCanvasElement;
  const minimap = document.getElementById("minimap") as HTMLCanvasElement;
  const camera = new Camera(world.map.width * TILE_PX, world.map.height * TILE_PX);
  const renderer = new Renderer(canvas, world);

  const selected = new Set<EntityId>();
  const markers: RenderState["markers"] = [];
  let prev = new Map<EntityId, { x: number; y: number }>();
  let paused = false;
  let speedIdx = 1;

  const issue = (cmd: Command): void => world.schedule(cmd);
  const hud = new Hud(
    world,
    LOCAL_PLAYER,
    (building, unit) => issue({ type: "train", player: LOCAL_PLAYER, building, unit }),
    (building) => issue({ type: "cancel", player: LOCAL_PLAYER, building }),
  );

  const input = new InputController(canvas, minimap, {
    world,
    camera,
    localPlayer: LOCAL_PLAYER,
    selected,
    markers,
    issue,
    onSelectionChanged: () => {},
    togglePause: () => (paused = !paused),
    changeSpeed: (d) => (speedIdx = Math.max(0, Math.min(SPEEDS.length - 1, speedIdx + d))),
  });

  const resize = (): void => {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.floor(r.width);
    canvas.height = Math.floor(r.height);
    camera.resize(canvas.width, canvas.height);
  };
  window.addEventListener("resize", resize);
  resize();

  const hq = world.owned(LOCAL_PLAYER, "hq")[0];
  if (hq) camera.centerOn(subToPx(hq.x), subToPx(hq.y));

  // Expose for debugging and for Playwright end-to-end tests.
  (window as unknown as Record<string, unknown>).__triad = { world, selected, camera };

  let acc = 0;
  let last = performance.now();
  let fpsFrames = 0;
  let fpsTime = 0;
  let fps = 0;

  const frame = (now: number): void => {
    const dt = Math.min(250, now - last);
    last = now;
    input.update(dt / 1000);

    if (!paused) {
      acc += dt * (SPEEDS[speedIdx] ?? 1);
      while (acc >= TICK_MS) {
        prev = new Map();
        for (const e of world.entities.values()) prev.set(e.id, { x: e.x, y: e.y });
        enemyBot.update(world);
        world.step();
        acc -= TICK_MS;
        for (const m of markers) m.age++;
      }
    }
    for (let i = markers.length - 1; i >= 0; i--) if (markers[i]!.age > 20) markers.splice(i, 1);
    for (const id of [...selected]) if (!world.get(id)) selected.delete(id);

    const rs: RenderState = {
      selected,
      dragBox: input.dragBox,
      prev,
      alpha: paused ? 1 : acc / TICK_MS,
      markers,
      localPlayer: LOCAL_PLAYER,
    };
    renderer.draw(camera, rs);
    renderer.drawMinimap(minimap, camera);

    fpsFrames++;
    fpsTime += dt;
    if (fpsTime >= 500) {
      fps = Math.round((fpsFrames * 1000) / fpsTime);
      fpsFrames = 0;
      fpsTime = 0;
    }
    hud.update(selected, { paused, speed: SPEEDS[speedIdx] ?? 1, fps });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

setupScreen();
