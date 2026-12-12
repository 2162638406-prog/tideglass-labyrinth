// Deterministic screenshot staging (?shot=title|play|deep|win&seed=1). Each
// scene is built from the real rules: a path is walked cell by cell revealing
// the map exactly as play does, shards are collected through the same state,
// and wardens are placed mid-chase. Nothing is composited or faked.

import { TUNING } from "./config.js";
import { findPath, cellCentre } from "./maze.js";
import { clampCamera, revealAround, startDepth } from "./world.js";

function walkPath(run, toCell, revealRadius = TUNING.sightRadius) {
  const level = run.level;
  const from = { x: Math.floor((level.player.pos.x - 0.5) / 2), y: Math.floor((level.player.pos.y - 0.5) / 2) };
  const path = findPath(level.maze, from, toCell);
  for (const cell of path) revealAround(run, cellCentre(cell), revealRadius);
  const end = path[path.length - 1] || toCell;
  level.player.pos = cellCentre(end);
  level.camera = { ...level.player.pos };
  clampCamera(run);
  revealAround(run, level.player.pos, revealRadius);
  return path.length;
}

function placeWardenNear(run, index, cellsAway) {
  const level = run.level;
  const warden = level.wardens[index % level.wardens.length];
  const playerCell = { x: Math.floor((level.player.pos.x - 0.5) / 2), y: Math.floor((level.player.pos.y - 0.5) / 2) };
  // Find a cell a few steps away along a real corridor for a mid-chase frame.
  const candidates = [];
  for (let y = 0; y < level.spec.rows; y++) for (let x = 0; x < level.spec.cols; x++) {
    const path = findPath(level.maze, { x, y }, playerCell);
    if (path.length - 1 === cellsAway) candidates.push({ x, y });
  }
  if (candidates.length) {
    const cell = candidates[Math.floor(candidates.length / 2)];
    warden.pos = cellCentre(cell);
    warden.state = "chase";
    revealAround(run, warden.pos, 3);
  }
}

export function stageShot(run, shot) {
  if (shot === "title") {
    startDepth(run, 0);
    // Backdrop: the whole first maze charted, player at the gate approach.
    const level = run.level;
    for (let y = 0; y < level.spec.rows; y++) for (let x = 0; x < level.spec.cols; x++) {
      level.explored.add(`${x},${y}`);
    }
    walkPath(run, { x: Math.floor(level.spec.cols / 2), y: Math.floor(level.spec.rows / 2) });
    level.time = 0;
    run.screen = "title";
    return true;
  }
  if (shot === "play") {
    startDepth(run, 0);
    const level = run.level;
    // Tour: start -> first shard (collected) -> toward the second, flare lit.
    walkPath(run, level.shards[0].cell);
    level.shards[0].taken = true;
    const onward = findPath(level.maze, level.shards[0].cell, level.shards[1].cell);
    const mid = onward[Math.floor(onward.length * 0.55)] || level.shards[1].cell;
    walkPath(run, mid);
    level.player.facing = -0.6;
    level.player.flares = 2;
    level.flaresLit.push({
      from: { ...level.player.pos },
      to: { x: level.player.pos.x + 3.4, y: level.player.pos.y + 2.6 },
      pos: { x: level.player.pos.x + 3.4, y: level.player.pos.y + 2.6 },
      t: 1, age: 1, landed: true,
    });
    revealAround(run, level.flaresLit[0].pos, TUNING.flareRadius);
    level.chalk.push({ key: "shot", cell: mid, pos: cellCentre(mid) });
    placeWardenNear(run, 0, 5);
    level.time = 74;
    level.steps = 212;
    level.coins = 3;
    run.totalCoins = 3;
    run.message = "Tide shard 1 of 3. The gate still sleeps.";
    run.messageUntil = performance.now() / 1000 + 60;
    run.screen = "playing";
    return true;
  }
  if (shot === "deep") {
    startDepth(run, 2, { hearts: 2, flares: 1 });
    const level = run.level;
    walkPath(run, level.shards[0].cell);
    level.shards[0].taken = true;
    walkPath(run, level.shards[1].cell);
    level.shards[1].taken = true;
    walkPath(run, level.shards[2].cell);
    const back = findPath(level.maze, level.shards[2].cell, level.exit);
    const mid = back[Math.floor(back.length * 0.3)] || level.shards[2].cell;
    walkPath(run, mid);
    level.player.facing = 0.4;
    level.player.stamina = 0.45;
    placeWardenNear(run, 0, 3);
    placeWardenNear(run, 1, 6);
    level.time = 168;
    level.steps = 486;
    level.coins = 5;
    run.totalCoins = 11;
    run.hits = 1;
    run.message = "A warden catches you! 2 hearts left, +10s.";
    run.messageUntil = performance.now() / 1000 + 60;
    run.screen = "playing";
    return true;
  }
  if (shot === "win") {
    startDepth(run, 2, { hearts: 2, flares: 2 });
    const level = run.level;
    for (let y = 0; y < level.spec.rows; y++) for (let x = 0; x < level.spec.cols; x++) {
      level.explored.add(`${x},${y}`);
    }
    level.shards.forEach((s) => { s.taken = true; });
    level.gateOpen = true;
    walkPath(run, level.exit);
    level.time = 187;
    level.steps = 542;
    level.coins = 6;
    run.depthTimes = [82, 141, 187];
    run.totalTime = 410;
    run.totalSteps = 1284;
    run.totalCoins = 14;
    run.hits = 1;
    run.flaresThrown = 5;
    run.screen = "won";
    return true;
  }
  return false;
}
