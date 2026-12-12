// Game state and rules: one run is three depths. Each depth hides three tide
// shards in its far corners; the exit gate opens only with all three, so the
// maze must be explored, not just crossed. Wardens patrol and give chase,
// silt pools slow you, flares light what the lantern cannot, and every hit
// costs a heart and ten seconds on the clock.

import { DEPTHS, TUNING } from "./config.js";
import { makeRng } from "./random.js";
import {
  generateMaze, tileGrid, distanceField, findPath, deadEnds,
  farthestCell, cellCentre, cellOf, neighbours,
} from "./maze.js";
import { sfx } from "./audio.js";

export function createRun(seedText) {
  return {
    seedText,
    screen: "title",           // title | help | playing | paused | depthclear | won | lost
    depthIndex: 0,
    totalTime: 0,
    totalSteps: 0,
    totalCoins: 0,
    hits: 0,
    flaresThrown: 0,
    depthTimes: [],
    message: "",
    messageUntil: 0,
    shake: 0,
    flash: 0,
    level: null,
  };
}

export function startDepth(run, depthIndex, keep = {}) {
  const spec = DEPTHS[depthIndex];
  const rng = makeRng(`${run.seedText}-depth-${depthIndex}`);
  const maze = generateMaze(spec.cols, spec.rows, rng, spec.braid);
  const grid = tileGrid(maze);
  const start = { x: 0, y: spec.rows - 1 };
  const exit = farthestCell(maze, start, rng);
  const dist = distanceField(maze, start);

  // Shards go to well-separated dead ends, far from the start and each other,
  // so collecting them is a tour of the maze rather than a straight line.
  const ends = rng.shuffle(deadEnds(maze).filter((c) =>
    dist[c.y * spec.cols + c.x] > spec.cols * 0.45 &&
    !(c.x === exit.x && c.y === exit.y)));
  const shards = [];
  for (const cell of ends) {
    if (shards.length >= TUNING.shardsNeeded) break;
    if (shards.every((s) => Math.abs(s.cell.x - cell.x) + Math.abs(s.cell.y - cell.y) > spec.cols * 0.4)) {
      shards.push({ cell, pos: cellCentre(cell), taken: false, bob: rng.range(0, 6) });
    }
  }
  while (shards.length < TUNING.shardsNeeded) {
    const cell = farthestCell(maze, start, rng, [exit, ...shards.map((s) => s.cell)]);
    shards.push({ cell, pos: cellCentre(cell), taken: false, bob: rng.range(0, 6) });
  }

  const occupied = new Set([start, exit, ...shards.map((s) => s.cell)].map((c) => `${c.x},${c.y}`));
  const freeCell = (minDist) => {
    for (let tries = 0; tries < 300; tries++) {
      const cell = { x: rng.int(0, spec.cols - 1), y: rng.int(0, spec.rows - 1) };
      const key = `${cell.x},${cell.y}`;
      if (!occupied.has(key) && dist[cell.y * spec.cols + cell.x] >= minDist) {
        occupied.add(key); return cell;
      }
    }
    return { x: spec.cols - 1, y: 0 };
  };

  const pickups = [];
  const kinds = ["coin", "coin", "coin", "coin", "coin", "coin", "flare", "flare", "heart", "hourglass", "coin", "coin"];
  for (const kind of kinds) {
    const cell = freeCell(4);
    pickups.push({ kind, cell, pos: cellCentre(cell), taken: false, bob: rng.range(0, 6) });
  }

  const pools = new Set();
  for (let i = 0; i < spec.pools; i++) {
    const cell = { x: rng.int(0, spec.cols - 1), y: rng.int(0, spec.rows - 1) };
    if (!(cell.x === start.x && cell.y === start.y)) pools.add(`${cell.x},${cell.y}`);
  }

  const wardens = [];
  for (let i = 0; i < spec.wardens; i++) {
    const cell = freeCell(Math.floor(spec.cols * 0.7));
    wardens.push({
      pos: cellCentre(cell), home: cell, path: [], pathIndex: 0,
      repath: rng.range(0, 0.6), state: "patrol", phase: rng.range(0, 6),
      target: null, warnCooldown: 0,
    });
  }

  const torches = [];
  for (let i = 0; i < spec.cols * spec.rows / 14; i++) {
    const cell = { x: rng.int(0, spec.cols - 1), y: rng.int(0, spec.rows - 1) };
    torches.push({ pos: cellCentre(cell), phase: rng.range(0, 6) });
  }

  run.depthIndex = depthIndex;
  run.level = {
    spec, rng, maze, grid, start, exit, shards, pickups, pools, wardens, torches,
    player: {
      pos: cellCentre(start), vel: { x: 0, y: 0 }, facing: -Math.PI / 2,
      hearts: keep.hearts ?? TUNING.hearts,
      flares: keep.flares ?? 3,
      stamina: 1, dashCooldown: 0, dashTime: 0, dashDir: { x: 0, y: -1 },
      invulnerable: 0, stepPhase: 0, inPool: false,
    },
    explored: new Set(),
    chalk: [],
    pin: null,
    flaresLit: [],
    particles: [],
    floaters: [],
    time: 0,
    steps: 0,
    coins: 0,
    gateOpen: false,
    finished: false,
    camera: { x: cellCentre(start).x, y: cellCentre(start).y },
    decorSeed: rng.int(1, 1e9),
  };
  revealAround(run, run.level.player.pos, TUNING.sightRadius);
  return run.level;
}

export function say(run, text, seconds = 3.2) {
  run.message = text;
  run.messageUntil = performance.now() / 1000 + seconds;
}

export function revealAround(run, pos, radiusTiles) {
  const level = run.level;
  const centre = cellOf(pos);
  const r = Math.ceil(radiusTiles / 2) + 1;
  for (let y = centre.y - r; y <= centre.y + r; y++) {
    for (let x = centre.x - r; x <= centre.x + r; x++) {
      if (x < 0 || y < 0 || x >= level.spec.cols || y >= level.spec.rows) continue;
      const c = cellCentre({ x, y });
      if (Math.hypot(c.x - pos.x, c.y - pos.y) <= radiusTiles + 0.7) {
        level.explored.add(`${x},${y}`);
      }
    }
  }
}

function isWall(level, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= level.grid.w || ty >= level.grid.h) return true;
  return level.grid.tiles[ty * level.grid.w + tx] === 1;
}

// Circle-versus-tile movement, axis separated so the player slides along walls.
export function moveWithCollision(level, pos, dx, dy, radius = 0.32) {
  const tryAxis = (nx, ny) => {
    const corners = [
      [nx - radius, ny - radius], [nx + radius, ny - radius],
      [nx - radius, ny + radius], [nx + radius, ny + radius],
    ];
    return corners.every(([cx, cy]) => !isWall(level, Math.floor(cx), Math.floor(cy)));
  };
  let bumped = false;
  if (tryAxis(pos.x + dx, pos.y)) pos.x += dx; else bumped = dx !== 0;
  if (tryAxis(pos.x, pos.y + dy)) pos.y += dy; else bumped = bumped || dy !== 0;
  return bumped;
}

export function burst(level, pos, colour, count = 16, speed = 3.2, life = 0.7) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    level.particles.push({
      x: pos.x, y: pos.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.8,
      life: life * (0.6 + Math.random() * 0.7), age: 0, colour,
      size: 0.05 + Math.random() * 0.09,
    });
  }
}

export function floater(level, pos, text, colour = "#ffe9b0") {
  level.floaters.push({ x: pos.x, y: pos.y - 0.7, text, colour, age: 0 });
}

export function throwFlare(run, targetPos) {
  const level = run.level;
  const player = level.player;
  if (player.flares <= 0) { say(run, "No flares left — find a flare bundle."); return false; }
  player.flares -= 1;
  run.flaresThrown += 1;
  const from = { ...player.pos };
  const to = {
    x: Math.max(1, Math.min(level.grid.w - 1, targetPos.x)),
    y: Math.max(1, Math.min(level.grid.h - 1, targetPos.y)),
  };
  level.flaresLit.push({ from, to, pos: { ...from }, t: 0, age: 0, landed: false });
  sfx.flare();
  return true;
}

export function dropChalk(run) {
  const level = run.level;
  const cell = cellOf(level.player.pos);
  const key = `${cell.x},${cell.y}`;
  const existing = level.chalk.findIndex((c) => c.key === key);
  if (existing >= 0) level.chalk.splice(existing, 1);
  else level.chalk.push({ key, cell, pos: cellCentre(cell) });
  sfx.chalk();
}

function updateWarden(run, warden, dt) {
  const level = run.level;
  const player = level.player;
  const myCell = cellOf(warden.pos);
  const playerCell = cellOf(player.pos);
  const distToPlayer = Math.hypot(player.pos.x - warden.pos.x, player.pos.y - warden.pos.y);
  const chasing = distToPlayer < 11;
  warden.state = chasing ? "chase" : "patrol";
  warden.warnCooldown -= dt;
  if (chasing && distToPlayer < 6 && warden.warnCooldown <= 0) {
    sfx.wardenNear();
    warden.warnCooldown = 4;
  }

  warden.repath -= dt;
  if (warden.repath <= 0 || warden.pathIndex >= warden.path.length) {
    warden.repath = chasing ? 0.45 : 1.4;
    let goal;
    if (chasing) goal = playerCell;
    else if (warden.target && (myCell.x !== warden.target.x || myCell.y !== warden.target.y)) goal = warden.target;
    else {
      const options = neighbours(level.maze, myCell.x, myCell.y);
      goal = options.length ? level.rng.pick(options) : warden.home;
      // Patrol targets wander a few cells out, not just next door.
      for (let i = 0; i < 5; i++) {
        const next = neighbours(level.maze, goal.x, goal.y);
        if (next.length) goal = level.rng.pick(next);
      }
      warden.target = goal;
    }
    warden.path = findPath(level.maze, myCell, goal).slice(1);
    warden.pathIndex = 0;
  }

  const speed = chasing ? TUNING.wardenChaseSpeed : TUNING.wardenSpeed;
  let remaining = speed * dt;
  while (remaining > 0 && warden.pathIndex < warden.path.length) {
    const target = cellCentre(warden.path[warden.pathIndex]);
    const dx = target.x - warden.pos.x, dy = target.y - warden.pos.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.05) { warden.pathIndex += 1; continue; }
    const step = Math.min(d, remaining);
    warden.pos.x += (dx / d) * step;
    warden.pos.y += (dy / d) * step;
    remaining -= step;
    if (step >= d) warden.pathIndex += 1;
  }
  warden.phase += dt * (chasing ? 7 : 4);

  if (distToPlayer < 0.72 && player.invulnerable <= 0 && !level.finished) {
    player.hearts -= 1;
    run.hits += 1;
    level.time += TUNING.hitPenaltySeconds;
    player.invulnerable = 1.6;
    run.shake = 0.45;
    run.flash = 0.5;
    const away = Math.atan2(player.pos.y - warden.pos.y, player.pos.x - warden.pos.x);
    moveWithCollision(level, player.pos, Math.cos(away) * 1.1, Math.sin(away) * 1.1);
    burst(level, player.pos, "#ff8a7a", 22, 4, 0.8);
    floater(level, player.pos, `-${TUNING.hitPenaltySeconds}s`, "#ff9d8a");
    sfx.hurt();
    if (player.hearts <= 0) {
      run.screen = "lost";
      sfx.lose();
    } else {
      say(run, `A warden catches you! ${player.hearts} heart${player.hearts === 1 ? "" : "s"} left, +${TUNING.hitPenaltySeconds}s.`);
    }
  }
}

// Keep the viewport inside the maze so edges never show a void.
export function clampCamera(run) {
  const level = run.level;
  const halfW = 892 / 46 / 2, halfH = 800 / 46 / 2;
  level.camera.x = Math.max(halfW - 1, Math.min(level.grid.w - halfW + 1, level.camera.x));
  level.camera.y = Math.max(halfH - 1, Math.min(level.grid.h - halfH + 1, level.camera.y));
  if (level.grid.w < halfW * 2) level.camera.x = level.grid.w / 2;
  if (level.grid.h < halfH * 2) level.camera.y = level.grid.h / 2;
}

export function updateWorld(run, input, dt) {
  const level = run.level;
  const player = level.player;
  level.time += dt;
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  player.dashCooldown = Math.max(0, player.dashCooldown - dt);

  const axis = input.axis();
  const sprinting = (input.held.has("shift")) && player.stamina > 0.02 && axis.moving;
  if (sprinting) player.stamina = Math.max(0, player.stamina - dt * 0.34);
  else player.stamina = Math.min(1, player.stamina + dt * 0.22);

  const cell = cellOf(player.pos);
  player.inPool = level.pools.has(`${cell.x},${cell.y}`);
  let speed = sprinting ? TUNING.sprintSpeed : TUNING.playerSpeed;
  if (player.inPool) speed *= 0.58;

  let vx = 0, vy = 0;
  if (player.dashTime > 0) {
    player.dashTime -= dt;
    vx = player.dashDir.x * TUNING.dashSpeed;
    vy = player.dashDir.y * TUNING.dashSpeed;
    burst(level, player.pos, "#bfe8ff", 2, 0.6, 0.35);
  } else if (axis.moving) {
    vx = axis.x * speed;
    vy = axis.y * speed;
    player.facing = Math.atan2(axis.y, axis.x);
  }
  const before = { ...player.pos };
  const bumped = moveWithCollision(level, player.pos, vx * dt, vy * dt);
  const moved = Math.hypot(player.pos.x - before.x, player.pos.y - before.y);
  if (moved > 0.001) {
    level.steps += moved / 1.6;
    player.stepPhase += moved * 5.2;
    if (player.inPool && Math.random() < dt * 7) {
      burst(level, player.pos, level.spec.palette.water, 3, 1.4, 0.45);
      if (Math.random() < 0.4) sfx.splash();
    }
  } else if (bumped && axis.moving && Math.random() < dt * 3) {
    sfx.bump();
  }
  player.vel = { x: vx, y: vy };

  revealAround(run, player.pos, TUNING.sightRadius);

  // Flares arc to their target, then burn where they land, revealing the map.
  for (const flare of level.flaresLit) {
    flare.age += dt;
    if (!flare.landed) {
      flare.t += dt * 2.1;
      flare.pos.x = flare.from.x + (flare.to.x - flare.from.x) * Math.min(1, flare.t);
      flare.pos.y = flare.from.y + (flare.to.y - flare.from.y) * Math.min(1, flare.t);
      burst(level, flare.pos, "#ffd98a", 2, 0.5, 0.4);
      if (flare.t >= 1) {
        flare.landed = true;
        revealAround(run, flare.pos, TUNING.flareRadius);
        burst(level, flare.pos, "#ffe9b0", 26, 3.6, 0.8);
      }
    } else if (Math.random() < dt * 9) {
      burst(level, flare.pos, "#ffca6a", 1, 0.9, 0.55);
    }
  }
  level.flaresLit = level.flaresLit.filter((f) => f.age < TUNING.flareTime);

  for (const warden of level.wardens) updateWarden(run, warden, dt);

  // Pickups and shards.
  for (const shard of level.shards) {
    if (shard.taken) continue;
    if (Math.hypot(player.pos.x - shard.pos.x, player.pos.y - shard.pos.y) < 0.85) {
      shard.taken = true;
      const got = level.shards.filter((s) => s.taken).length;
      burst(level, shard.pos, "#8fe8ff", 30, 4.2, 0.9);
      floater(level, shard.pos, `Tide shard ${got}/${TUNING.shardsNeeded}`, "#aeefff");
      sfx.shard();
      if (got >= TUNING.shardsNeeded) {
        level.gateOpen = true;
        say(run, "The exit gate grinds open — follow the beacon!", 4.5);
        sfx.gateOpen();
      } else {
        say(run, `Tide shard ${got} of ${TUNING.shardsNeeded}. The gate still sleeps.`);
      }
    }
  }
  for (const pickup of level.pickups) {
    if (pickup.taken) continue;
    if (Math.hypot(player.pos.x - pickup.pos.x, player.pos.y - pickup.pos.y) > 0.8) continue;
    pickup.taken = true;
    if (pickup.kind === "coin") {
      level.coins += 1; run.totalCoins += 1;
      floater(level, pickup.pos, "+100", "#ffd98a"); sfx.coin();
    } else if (pickup.kind === "flare") {
      player.flares += 2; floater(level, pickup.pos, "+2 flares", "#ffca6a"); sfx.flare();
    } else if (pickup.kind === "heart") {
      player.hearts = Math.min(TUNING.hearts + 1, player.hearts + 1);
      floater(level, pickup.pos, "+1 heart", "#ff9db0"); sfx.heart();
    } else if (pickup.kind === "hourglass") {
      level.time = Math.max(0, level.time - 10);
      floater(level, pickup.pos, "-10s", "#c8f4ff"); sfx.shard();
    }
    burst(level, pickup.pos, "#ffe9b0", 12, 2.6, 0.6);
  }

  // The exit gate.
  const exitPos = cellCentre(level.exit);
  if (Math.hypot(player.pos.x - exitPos.x, player.pos.y - exitPos.y) < 0.9 && !level.finished) {
    if (level.gateOpen) {
      level.finished = true;
      run.depthTimes[run.depthIndex] = level.time;
      run.totalTime += level.time;
      run.totalSteps += Math.round(level.steps);
      burst(level, exitPos, "#aeefff", 60, 5, 1.2);
      if (run.depthIndex >= DEPTHS.length - 1) {
        run.screen = "won";
        sfx.win();
      } else {
        run.screen = "depthclear";
        sfx.gateOpen();
      }
    } else if (Math.random() < dt * 2) {
      const left = TUNING.shardsNeeded - level.shards.filter((s) => s.taken).length;
      say(run, `The gate is sealed. ${left} tide shard${left === 1 ? "" : "s"} still hidden.`);
      sfx.bump();
    }
  }

  // Particles, floaters, camera.
  for (const p of level.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt;
    p.vx *= 0.96; p.vy *= 0.98;
  }
  level.particles = level.particles.filter((p) => p.age < p.life);
  for (const f of level.floaters) { f.age += dt; f.y -= dt * 0.9; }
  level.floaters = level.floaters.filter((f) => f.age < 1.6);

  const cam = level.camera;
  const lookX = player.pos.x + player.vel.x * 0.16;
  const lookY = player.pos.y + player.vel.y * 0.16;
  cam.x += (lookX - cam.x) * Math.min(1, dt * 5.5);
  cam.y += (lookY - cam.y) * Math.min(1, dt * 5.5);
  clampCamera(run);

  run.shake = Math.max(0, run.shake - dt);
  run.flash = Math.max(0, run.flash - dt);
}

export function tryDash(run, input) {
  const player = run.level.player;
  if (player.dashCooldown > 0 || player.dashTime > 0) return;
  const axis = input.axis();
  player.dashDir = axis.moving
    ? { x: axis.x, y: axis.y }
    : { x: Math.cos(player.facing), y: Math.sin(player.facing) };
  player.dashTime = TUNING.dashTime;
  player.dashCooldown = TUNING.dashCooldown;
  sfx.dash();
}

export function scoreFor(run) {
  const parTotal = DEPTHS.reduce((sum, d) => sum + d.par, 0);
  const timeBonus = Math.max(0, Math.round((parTotal - run.totalTime) * 12));
  return run.totalCoins * 100 + timeBonus + run.depthTimes.length * 500 - run.hits * 150;
}

export function gradeFor(run) {
  const parTotal = DEPTHS.reduce((sum, d) => sum + d.par, 0);
  const ratio = run.totalTime / parTotal;
  if (ratio <= 0.85 && run.hits === 0) return "S";
  if (ratio <= 1.05) return "A";
  if (ratio <= 1.35) return "B";
  if (ratio <= 1.8) return "C";
  return "D";
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
