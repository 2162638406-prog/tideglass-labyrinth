// Tideglass Labyrinth entry point: wires input, world, rendering and sound
// into one requestAnimationFrame loop, and routes clicks between buttons,
// flare throws and minimap waypoint pins.

import { VIEW } from "./config.js";
import { dailySeed } from "./random.js";
import { createInput } from "./input.js";
import {
  createRun, startDepth, updateWorld, throwFlare, dropChalk, tryDash, say,
} from "./world.js";
import { drawWorld, screenToWorld } from "./render.js";
import {
  buttons, buttonAt, drawPanel, drawTitle, drawHelp, drawPaused,
  drawDepthClear, drawWon, drawLost, minimapRect,
} from "./hud.js";
import { ensureAudio, setMuted, isMuted, sfx, startPad } from "./audio.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const input = createInput(canvas);
const params = new URLSearchParams(location.search);

let seedText = params.get("seed") || dailySeed();
let run = createRun(seedText);
startDepth(run, 0);
if (params.get("shot")) stageShot(run, params.get("shot"));

function loadBest() {
  try { return JSON.parse(localStorage.getItem("tideglass-best") || "null"); }
  catch { return null; }
}
function saveBest() {
  const best = loadBest();
  if (!best || run.totalTime < best.time) {
    const grade = run.totalTime <= 390 ? "S" : run.totalTime <= 480 ? "A" : "B";
    try {
      localStorage.setItem("tideglass-best", JSON.stringify({ time: run.totalTime, grade }));
    } catch { /* private mode: the run still counts on screen */ }
  }
}

function beginRun() {
  ensureAudio();
  const keepSeed = run.seedText;
  run = createRun(keepSeed);
  startDepth(run, 0);
  run.screen = "playing";
  startPad(0);
  say(run, "Find 3 tide shards to open the gate. Follow the compass.", 4);
  sfx.click();
}

function descend() {
  const next = run.depthIndex + 1;
  const hearts = Math.min(3, run.level.player.hearts + 1);
  const flares = run.level.player.flares + 1;
  startDepth(run, next, { hearts, flares });
  run.screen = "playing";
  startPad(next);
  say(run, `${run.level.spec.name}. Three more shards.`, 4);
  sfx.click();
}

function retryDepth() {
  startDepth(run, run.depthIndex);
  run.screen = "playing";
  say(run, "Again. The maze remembers; so do you.", 3);
  sfx.click();
}

function handleButton(id) {
  ensureAudio();
  if (id === "start" || id === "again") beginRun();
  else if (id === "help") { run.screen = "help"; sfx.click(); }
  else if (id === "back") { run.screen = "title"; sfx.click(); }
  else if (id === "newseed") {
    seedText = `tide-${Math.floor(Math.random() * 1e9).toString(36)}`;
    run = createRun(seedText);
    startDepth(run, 0);
    run.screen = "title";
    sfx.click();
  }
  else if (id === "resume") run.screen = "playing";
  else if (id === "restart" || id === "retry") retryDepth();
  else if (id === "descend") descend();
  else if (id === "quit") {
    run = createRun(run.seedText);
    startDepth(run, 0);
    run.screen = "title";
  }
}

function handleKeys() {
  for (const key of input.drainPressed()) {
    if (key === "m") { ensureAudio(); say(run, setMuted(!isMuted()) ? "Sound off." : "Sound on.", 1.6); }
    if (run.screen === "title") {
      if (key === "enter" || key === " ") beginRun();
      if (key === "h") run.screen = "help";
    } else if (run.screen === "help") {
      if (key === "escape" || key === "enter") run.screen = "title";
    } else if (run.screen === "playing") {
      if (key === "p" || key === "escape") run.screen = "paused";
      else if (key === " ") { ensureAudio(); tryDash(run, input); }
      else if (key === "f") {
        ensureAudio();
        throwFlare(run, screenToWorld(run.level, input.mouse));
      } else if (key === "c") dropChalk(run);
      else if (key === "r") retryDepth();
    } else if (run.screen === "paused") {
      if (key === "p" || key === "escape") run.screen = "playing";
      if (key === "r") retryDepth();
    } else if (run.screen === "depthclear") {
      if (key === "enter" || key === " ") descend();
    } else if (run.screen === "won") {
      if (key === "enter" || key === " ") beginRun();
    } else if (run.screen === "lost") {
      if (key === "enter" || key === "r") retryDepth();
    }
  }
}

function handleMouse() {
  const click = input.takeClick();
  const right = input.takeRightClick();
  if (right && run.screen === "playing" && right.x < VIEW.mazeWidth) {
    ensureAudio();
    dropChalk(run);
  }
  if (!click) return;
  ensureAudio();
  const button = buttonAt(click);
  if (button) { handleButton(button); return; }
  if (run.screen !== "playing") return;
  const rect = minimapRect(run.level);
  if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) {
    const cell = {
      x: Math.floor((click.x - rect.x) / rect.w * run.level.spec.cols),
      y: Math.floor((click.y - rect.y) / rect.h * run.level.spec.rows),
    };
    run.level.pin = (run.level.pin && run.level.pin.x === cell.x && run.level.pin.y === cell.y) ? null : cell;
    sfx.click();
    return;
  }
  if (click.x < VIEW.mazeWidth) throwFlare(run, screenToWorld(run.level, click));
}

let last = performance.now();
let wonSaved = false;
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const now = nowMs / 1000;

  handleKeys();
  handleMouse();
  if (run.screen === "playing") updateWorld(run, input, dt);
  if (run.screen === "won" && !wonSaved) { saveBest(); wonSaved = true; }
  if (run.screen !== "won") wonSaved = false;

  buttons.length = 0;
  drawWorld(ctx, run, now);
  drawPanel(ctx, run, now, input.mouse);
  if (run.screen === "title") drawTitle(ctx, run, input.mouse, loadBest());
  else if (run.screen === "help") drawHelp(ctx, input.mouse);
  else if (run.screen === "paused") drawPaused(ctx, input.mouse);
  else if (run.screen === "depthclear") drawDepthClear(ctx, run, input.mouse);
  else if (run.screen === "won") drawWon(ctx, run, input.mouse, loadBest());
  else if (run.screen === "lost") drawLost(ctx, run, input.mouse);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing in a browser console.
window.tideglass = { get run() { return run; }, beginRun, stageShot };
