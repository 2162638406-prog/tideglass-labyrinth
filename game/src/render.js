// Canvas rendering of the maze world: bevelled stone walls, patterned floors,
// silt pools, torch glow, fog of war, and every actor. The camera follows the
// player; explored-but-unseen cells stay dim so the maze reads as a place you
// have been, while the minimap (hud.js) fills in as you go.

import { TILE, TUNING, VIEW } from "./config.js";
import { cellCentre } from "./maze.js";

function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function worldToScreen(level, pos, shake = 0) {
  const cam = level.camera;
  const sx = VIEW.mazeWidth / 2 + (pos.x - cam.x) * TILE;
  const sy = VIEW.height / 2 + (pos.y - cam.y) * TILE;
  if (shake > 0) {
    return {
      x: sx + (Math.random() - 0.5) * shake * 22,
      y: sy + (Math.random() - 0.5) * shake * 22,
    };
  }
  return { x: sx, y: sy };
}

export function screenToWorld(level, point) {
  const cam = level.camera;
  return {
    x: cam.x + (point.x - VIEW.mazeWidth / 2) / TILE,
    y: cam.y + (point.y - VIEW.height / 2) / TILE,
  };
}

function visibility(level, cellX, cellY, now) {
  const centre = cellCentre({ x: cellX, y: cellY });
  const player = level.player;
  const d = Math.hypot(centre.x - player.pos.x, centre.y - player.pos.y);
  let light = Math.max(0, 1 - d / (TUNING.sightRadius + 2.2));
  for (const flare of level.flaresLit) {
    if (!flare.landed) continue;
    const fd = Math.hypot(centre.x - flare.pos.x, centre.y - flare.pos.y);
    light = Math.max(light, Math.max(0, 1 - fd / (TUNING.flareRadius + 1.6)) * 0.95);
  }
  for (const torch of level.torches) {
    const td = Math.hypot(centre.x - torch.pos.x, centre.y - torch.pos.y);
    if (td < 3.4) light = Math.max(light, (1 - td / 3.4) * (0.5 + 0.1 * Math.sin(now * 9 + torch.phase)));
  }
  const explored = level.explored.has(`${cellX},${cellY}`);
  return { light, explored, centre };
}

function drawFloorTile(ctx, level, tx, ty, sx, sy, light, now) {
  const pal = level.spec.palette;
  const cellX = Math.floor((tx - 1) / 2), cellY = Math.floor((ty - 1) / 2);
  const inPool = level.pools.has(`${cellX},${cellY}`) && tx % 2 === 1 && ty % 2 === 1;
  ctx.fillStyle = (tx + ty) % 2 === 0 ? pal.floor : pal.floorAlt;
  ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
  const speck = hash2(tx, ty, level.decorSeed);
  if (speck > 0.55) {
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(sx + 6 + speck * 26, sy + 8 + ((speck * 37) % 1) * 26, 5, 3);
  }
  if (inPool) {
    const shimmer = 0.55 + 0.2 * Math.sin(now * 2.4 + tx * 1.7 + ty);
    ctx.fillStyle = pal.water;
    ctx.globalAlpha = 0.5 * shimmer + 0.25;
    ctx.beginPath();
    ctx.ellipse(sx + TILE / 2, sy + TILE / 2, TILE * 0.42, TILE * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(sx + TILE / 2, sy + TILE / 2, TILE * (0.2 + 0.05 * Math.sin(now * 3 + tx)), TILE * 0.15, 0, 0.3, 2.4);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (light < 1) {
    ctx.fillStyle = pal.fog;
    ctx.globalAlpha = (1 - light) * 0.66;
    ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
    ctx.globalAlpha = 1;
  }
}

function drawWallTile(ctx, level, tx, ty, sx, sy, light) {
  const pal = level.spec.palette;
  const below = ty + 1 < level.grid.h && level.grid.tiles[(ty + 1) * level.grid.w + tx] === 0;
  const above = ty > 0 && level.grid.tiles[(ty - 1) * level.grid.w + tx] === 0;
  ctx.fillStyle = pal.wallDark;
  ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
  ctx.fillStyle = pal.wall;
  ctx.fillRect(sx + 2, sy + 2, TILE - 3, TILE - 8);
  if (above) {
    ctx.fillStyle = pal.wallTop;
    ctx.fillRect(sx + 2, sy + 2, TILE - 3, 7);
  }
  // Stone courses and a per-tile tint so walls never look like flat blocks.
  const tint = hash2(tx, ty, level.decorSeed + 7);
  ctx.fillStyle = `rgba(0,0,0,${0.05 + tint * 0.13})`;
  ctx.fillRect(sx + 2, sy + 2, TILE - 3, TILE - 8);
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sx + 3, sy + TILE * 0.48); ctx.lineTo(sx + TILE - 3, sy + TILE * 0.48);
  ctx.moveTo(sx + TILE * (0.3 + tint * 0.4), sy + 9); ctx.lineTo(sx + TILE * (0.3 + tint * 0.4), sy + TILE * 0.48);
  ctx.stroke();
  if (tint > 0.72) { // moss / ember flecks on some stones
    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(sx + 10 + tint * 24, sy + 14 + ((tint * 53) % 1) * 18, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (below) { // lit face where the wall meets a corridor
    ctx.fillStyle = "rgba(255,240,200,0.16)";
    ctx.fillRect(sx + 2, sy + TILE - 8, TILE - 3, 6);
  }
  if (light < 1) {
    ctx.fillStyle = pal.fog;
    ctx.globalAlpha = (1 - light) * 0.7;
    ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
    ctx.globalAlpha = 1;
  }
}

function drawGate(ctx, level, now, shake) {
  const pos = cellCentre(level.exit);
  const s = worldToScreen(level, pos, shake);
  if (s.x < -90 || s.y < -90 || s.x > VIEW.mazeWidth + 90 || s.y > VIEW.height + 90) return;
  const pal = level.spec.palette;
  const open = level.gateOpen;
  const pulse = 0.5 + 0.5 * Math.sin(now * 3);
  // Beacon of light so the way out is worth finding and easy to spot nearby.
  const beam = ctx.createLinearGradient(s.x, s.y - 190, s.x, s.y + 30);
  beam.addColorStop(0, "rgba(160,240,255,0)");
  beam.addColorStop(1, open ? `rgba(160,240,255,${0.32 + pulse * 0.18})` : "rgba(160,180,200,0.13)");
  ctx.fillStyle = beam;
  ctx.fillRect(s.x - 17, s.y - 190, 34, 220);
  // Stone arch.
  ctx.fillStyle = pal.wallDark;
  ctx.fillRect(s.x - 34, s.y - 44, 13, 74);
  ctx.fillRect(s.x + 21, s.y - 44, 13, 74);
  ctx.fillRect(s.x - 38, s.y - 56, 76, 15);
  ctx.fillStyle = pal.wallTop;
  ctx.fillRect(s.x - 38, s.y - 56, 76, 5);
  // Portal / sealed door.
  const portal = ctx.createRadialGradient(s.x, s.y - 6, 4, s.x, s.y - 6, 34);
  if (open) {
    portal.addColorStop(0, "#eaffff");
    portal.addColorStop(0.55, "#7fe3ff");
    portal.addColorStop(1, "rgba(40,140,200,0.15)");
  } else {
    portal.addColorStop(0, "#5a6b7d");
    portal.addColorStop(1, "#2c3a48");
  }
  ctx.fillStyle = portal;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - 6, 21, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!open) {
    const got = level.shards.filter((sh) => sh.taken).length;
    ctx.strokeStyle = "#ffd98a";
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const y = s.y - 26 + i * 20;
      ctx.globalAlpha = i < got ? 0.25 : 1;
      ctx.beginPath(); ctx.moveTo(s.x - 20, y); ctx.lineTo(s.x + 20, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = open ? "#dffaff" : "#aebfd0";
  ctx.font = "bold 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(open ? "EXIT — GO!" : "SEALED GATE", s.x, s.y + 48);
}

function drawShard(ctx, shard, s, now) {
  const bob = Math.sin(now * 2.6 + shard.bob) * 5;
  const glow = ctx.createRadialGradient(s.x, s.y + bob, 2, s.x, s.y + bob, 34);
  glow.addColorStop(0, "rgba(140,240,255,0.75)");
  glow.addColorStop(1, "rgba(140,240,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(s.x, s.y + bob, 34, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(s.x, s.y + bob);
  ctx.rotate(Math.sin(now * 1.8 + shard.bob) * 0.25);
  ctx.fillStyle = "#aeefff";
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(10, -3); ctx.lineTo(5, 16); ctx.lineTo(-6, 12); ctx.lineTo(-11, -4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#eaffff";
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(5, -2); ctx.lineTo(-2, 8); ctx.lineTo(-6, -3);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPickup(ctx, pickup, s, now) {
  const bob = Math.sin(now * 3 + pickup.bob) * 3.5;
  ctx.save();
  ctx.translate(s.x, s.y + bob);
  if (pickup.kind === "coin") {
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c9962e";
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffeec0";
    ctx.font = "bold 9px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText("✦", 0, 3.5);
  } else if (pickup.kind === "flare") {
    ctx.rotate(-0.5);
    ctx.fillStyle = "#e86a3a"; ctx.fillRect(-4, -11, 8, 20);
    ctx.fillStyle = "#ffd98a"; ctx.fillRect(-4, -11, 8, 5);
    ctx.fillStyle = "#fff3d0";
    ctx.beginPath(); ctx.arc(0, -14, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (pickup.kind === "heart") {
    ctx.fillStyle = "#ff7d9c";
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.bezierCurveTo(-13, -2, -8, -13, 0, -6);
    ctx.bezierCurveTo(8, -13, 13, -2, 0, 9);
    ctx.fill();
  } else if (pickup.kind === "hourglass") {
    ctx.strokeStyle = "#c8f4ff"; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-7, -11); ctx.lineTo(7, -11); ctx.lineTo(-5, 0); ctx.lineTo(7, 11); ctx.lineTo(-7, 11); ctx.lineTo(5, 0);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = "#8fe8ff";
    ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(4, 10); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawWarden(ctx, warden, s, now) {
  const hover = Math.sin(warden.phase) * 3.5;
  const chasing = warden.state === "chase";
  ctx.save();
  ctx.translate(s.x, s.y + hover);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
  glow.addColorStop(0, chasing ? "rgba(255,90,80,0.5)" : "rgba(150,130,255,0.42)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.fill();
  // Tattered cloak.
  ctx.fillStyle = chasing ? "#4a2438" : "#33294f";
  ctx.beginPath();
  ctx.moveTo(0, -21);
  ctx.bezierCurveTo(15, -14, 17, 6, 13, 20);
  ctx.lineTo(7, 13); ctx.lineTo(2, 21); ctx.lineTo(-3, 13); ctx.lineTo(-8, 20); ctx.lineTo(-13, 12);
  ctx.bezierCurveTo(-17, 4, -14, -15, 0, -21);
  ctx.fill();
  ctx.fillStyle = chasing ? "#6e3350" : "#4b3d73";
  ctx.beginPath(); ctx.arc(0, -11, 10.5, Math.PI, 0); ctx.fill();
  // Eyes: the dead-end you can feel coming.
  ctx.fillStyle = chasing ? "#ff5a4a" : "#c9b8ff";
  const look = Math.sin(now * 2 + warden.phase) * 1.6;
  ctx.beginPath(); ctx.arc(-4 + look, -9, 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(4 + look, -9, 2.3, 0, Math.PI * 2); ctx.fill();
  if (chasing) {
    ctx.fillStyle = "#ffb0a0";
    ctx.font = "bold 15px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText("!", 0, -27);
  }
  ctx.restore();
}

function drawPlayer(ctx, level, s, now) {
  const player = level.player;
  if (player.invulnerable > 0 && Math.floor(now * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.save();
  ctx.translate(s.x, s.y);
  // Lantern light pool.
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 120);
  glow.addColorStop(0, "rgba(255,232,170,0.34)");
  glow.addColorStop(1, "rgba(255,232,170,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 120, 0, Math.PI * 2); ctx.fill();
  // Shadow and cloak.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(0, 15, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  const stride = Math.sin(player.stepPhase) * (Math.hypot(player.vel.x, player.vel.y) > 0.2 ? 3 : 0);
  ctx.fillStyle = "#14586b";
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.bezierCurveTo(12, -12, 14, 6, 11 + stride * 0.4, 17);
  ctx.lineTo(-11 - stride * 0.4, 17);
  ctx.bezierCurveTo(-14, 5, -12, -12, 0, -17);
  ctx.fill();
  ctx.fillStyle = "#1d7d94";
  ctx.beginPath(); ctx.arc(0, -10, 9.5, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#f2d5b8";
  ctx.beginPath(); ctx.arc(0, -7, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#24303a";
  const fx = Math.cos(player.facing) * 2.2, fy = Math.sin(player.facing) * 1.4;
  ctx.beginPath(); ctx.arc(-2.4 + fx, -7.5 + fy, 1.25, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(2.4 + fx, -7.5 + fy, 1.25, 0, Math.PI * 2); ctx.fill();
  // Scarf in the shard colour, and the lantern swung toward facing.
  ctx.fillStyle = "#ffb35c";
  ctx.fillRect(-7, -2.5, 14, 4.5);
  const lx = Math.cos(player.facing) * 15, ly = 4 + Math.sin(player.facing) * 9;
  ctx.strokeStyle = "#8a6a3a"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(6, 2); ctx.lineTo(lx, ly - 6); ctx.stroke();
  ctx.fillStyle = "#3a2c18"; ctx.fillRect(lx - 5, ly - 6, 10, 13);
  ctx.fillStyle = "#ffe9a0"; ctx.fillRect(lx - 3, ly - 4, 6, 9);
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawWorld(ctx, run, now) {
  const level = run.level;
  const pal = level.spec.palette;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW.mazeWidth, VIEW.height);
  ctx.clip();
  ctx.fillStyle = pal.fog;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);

  const cam = level.camera;
  const minTx = Math.max(0, Math.floor(cam.x - VIEW.mazeWidth / TILE / 2) - 1);
  const maxTx = Math.min(level.grid.w - 1, Math.ceil(cam.x + VIEW.mazeWidth / TILE / 2) + 1);
  const minTy = Math.max(0, Math.floor(cam.y - VIEW.height / TILE / 2) - 1);
  const maxTy = Math.min(level.grid.h - 1, Math.ceil(cam.y + VIEW.height / TILE / 2) + 1);

  // Floors first, then walls, so wall faces overlap the corridor below them.
  for (const pass of [0, 1]) {
    for (let ty = minTy; ty <= maxTy; ty++) for (let tx = minTx; tx <= maxTx; tx++) {
      const wall = level.grid.tiles[ty * level.grid.w + tx] === 1;
      if ((pass === 1) !== wall) continue;
      const cellX = Math.max(0, Math.min(level.spec.cols - 1, Math.floor((tx - 1) / 2)));
      const cellY = Math.max(0, Math.min(level.spec.rows - 1, Math.floor((ty - 1) / 2)));
      const vis = visibility(level, cellX, cellY, now);
      if (!vis.explored && vis.light <= 0.02) continue;
      const light = Math.max(vis.light, vis.explored ? 0.6 : 0);
      const s = worldToScreen(level, { x: tx, y: ty }, run.shake);
      if (wall) drawWallTile(ctx, level, tx, ty, s.x, s.y, light);
      else drawFloorTile(ctx, level, tx, ty, s.x, s.y, light, now);
    }
  }

  // Chalk marks the player left at junctions.
  for (const mark of level.chalk) {
    const s = worldToScreen(level, mark.pos, run.shake);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x - 8, s.y - 8); ctx.lineTo(s.x + 8, s.y + 8);
    ctx.moveTo(s.x + 8, s.y - 8); ctx.lineTo(s.x - 8, s.y + 8);
    ctx.stroke();
  }

  // Torches.
  for (const torch of level.torches) {
    const s = worldToScreen(level, torch.pos, run.shake);
    if (s.x < -40 || s.y < -40 || s.x > VIEW.mazeWidth + 40 || s.y > VIEW.height + 40) continue;
    const flicker = 0.8 + 0.25 * Math.sin(now * 11 + torch.phase * 3);
    ctx.fillStyle = "#5a4028";
    ctx.fillRect(s.x - 2, s.y - 2, 4, 13);
    const flame = ctx.createRadialGradient(s.x, s.y - 8, 1, s.x, s.y - 8, 17 * flicker);
    flame.addColorStop(0, "rgba(255,240,190,0.95)");
    flame.addColorStop(0.45, "rgba(255,170,80,0.75)");
    flame.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = flame;
    ctx.beginPath(); ctx.arc(s.x, s.y - 8, 17 * flicker, 0, Math.PI * 2); ctx.fill();
  }

  drawGate(ctx, level, now, run.shake);

  for (const pickup of level.pickups) {
    if (pickup.taken || !level.explored.has(`${pickup.cell.x},${pickup.cell.y}`)) continue;
    drawPickup(ctx, pickup, worldToScreen(level, pickup.pos, run.shake), now);
  }
  for (const shard of level.shards) {
    if (shard.taken) continue;
    const s = worldToScreen(level, shard.pos, run.shake);
    // A faint glint through the dark: shards are worth hunting.
    if (!level.explored.has(`${shard.cell.x},${shard.cell.y}`)) {
      ctx.fillStyle = `rgba(140,240,255,${0.25 + 0.2 * Math.sin(now * 3 + shard.bob)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, 3.4, 0, Math.PI * 2); ctx.fill();
    } else drawShard(ctx, shard, s, now);
  }

  for (const flare of level.flaresLit) {
    const s = worldToScreen(level, flare.pos, run.shake);
    const arc = flare.landed ? 0 : Math.sin(Math.min(1, flare.t) * Math.PI) * 46;
    const glow = ctx.createRadialGradient(s.x, s.y - arc, 2, s.x, s.y - arc, 62);
    glow.addColorStop(0, "rgba(255,240,190,0.9)");
    glow.addColorStop(0.4, "rgba(255,180,90,0.45)");
    glow.addColorStop(1, "rgba(255,140,60,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(s.x, s.y - arc, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff6da";
    ctx.beginPath(); ctx.arc(s.x, s.y - arc, 5, 0, Math.PI * 2); ctx.fill();
  }

  for (const warden of level.wardens) {
    drawWarden(ctx, warden, worldToScreen(level, warden.pos, run.shake), now);
  }
  drawPlayer(ctx, level, worldToScreen(level, level.player.pos, run.shake), now);

  for (const p of level.particles) {
    const s = worldToScreen(level, p, run.shake);
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(s.x, s.y, p.size * TILE, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.font = "bold 16px Georgia, serif";
  ctx.textAlign = "center";
  for (const f of level.floaters) {
    const s = worldToScreen(level, f, run.shake);
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.6);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, s.x, s.y);
  }
  ctx.globalAlpha = 1;

  // Lantern vignette: the edges of sight fall away.
  const centre = worldToScreen(level, level.player.pos, 0);
  const vignette = ctx.createRadialGradient(centre.x, centre.y, 190, centre.x, centre.y, 560);
  vignette.addColorStop(0, "rgba(2,8,14,0)");
  vignette.addColorStop(1, "rgba(2,8,14,0.42)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);

  if (run.flash > 0) {
    ctx.fillStyle = `rgba(255,70,55,${run.flash * 0.32})`;
    ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  }
  ctx.restore();
}
