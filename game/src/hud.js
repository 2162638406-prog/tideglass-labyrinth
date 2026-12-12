// The side panel and overlays: timer, steps, hearts, shards, flares, stamina,
// the parchment minimap that fills as you explore, a compass strip pointing
// at the next objective, and the title / help / clear / win screens.

import { CONTROLS, DEPTHS, TUNING, VIEW } from "./config.js";
import { formatTime, gradeFor, scoreFor } from "./world.js";
import { cellCentre, cellOf } from "./maze.js";

export const buttons = [];

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = "rgba(10,28,42,0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(140,220,230,0.35)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function text(ctx, value, x, y, { size = 16, colour = "#dceef2", align = "left", bold = false } = {}) {
  ctx.fillStyle = colour;
  ctx.font = `${bold ? "bold " : ""}${size}px Georgia, serif`;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

export function drawButton(ctx, id, label, x, y, w, h, mouse, primary = false) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  buttons.push({ id, x, y, w, h });
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = primary ? (hover ? "#2a9db8" : "#1d7d94") : (hover ? "rgba(60,110,140,0.85)" : "rgba(24,52,74,0.9)");
  ctx.fill();
  ctx.strokeStyle = primary ? "#aeefff" : "rgba(140,220,230,0.5)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 6, { size: 18, align: "center", bold: true, colour: "#f2fbff" });
  return hover;
}

export function buttonAt(point) {
  const hit = buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  return hit ? hit.id : null;
}

// Minimap geometry is shared with main.js so map clicks set the waypoint pin.
export function minimapRect(level) {
  const w = 344;
  const h = Math.round(w * level.spec.rows / level.spec.cols);
  return { x: VIEW.panelX + 22, y: 336, w, h: Math.min(h, 228) };
}

export function drawMinimap(ctx, run, now) {
  const level = run.level;
  const rect = minimapRect(level);
  panel(ctx, rect.x - 8, rect.y - 30, rect.w + 16, rect.h + 42);
  const exploredCount = level.explored.size;
  const total = level.spec.cols * level.spec.rows;
  text(ctx, `MAP — ${Math.round(exploredCount / total * 100)}% charted`, rect.x, rect.y - 10,
    { size: 14, bold: true, colour: "#aeefff" });
  ctx.fillStyle = "#0a1a26";
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const cw = rect.w / level.spec.cols;
  const ch = rect.h / level.spec.rows;
  for (let y = 0; y < level.spec.rows; y++) for (let x = 0; x < level.spec.cols; x++) {
    if (!level.explored.has(`${x},${y}`)) continue;
    const cell = level.maze.cells[y * level.spec.cols + x];
    ctx.fillStyle = level.pools.has(`${x},${y}`) ? "#2c6d8a" : "#d8c9a3";
    ctx.fillRect(rect.x + x * cw + 0.5, rect.y + y * ch + 0.5, cw - 1, ch - 1);
    ctx.strokeStyle = "#6b5a38";
    ctx.lineWidth = Math.max(1.4, cw * 0.22);
    ctx.beginPath();
    if (cell.walls & 1) { ctx.moveTo(rect.x + x * cw, rect.y + y * ch); ctx.lineTo(rect.x + (x + 1) * cw, rect.y + y * ch); }
    if (cell.walls & 8) { ctx.moveTo(rect.x + x * cw, rect.y + y * ch); ctx.lineTo(rect.x + x * cw, rect.y + (y + 1) * ch); }
    if (cell.walls & 2) { ctx.moveTo(rect.x + (x + 1) * cw, rect.y + y * ch); ctx.lineTo(rect.x + (x + 1) * cw, rect.y + (y + 1) * ch); }
    if (cell.walls & 4) { ctx.moveTo(rect.x + x * cw, rect.y + (y + 1) * ch); ctx.lineTo(rect.x + (x + 1) * cw, rect.y + (y + 1) * ch); }
    ctx.stroke();
  }
  const dot = (cell, colour, r = 4) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(rect.x + (cell.x + 0.5) * cw, rect.y + (cell.y + 0.5) * ch, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const mark of level.chalk) dot(mark.cell, "#ffffff", 2.6);
  for (const shard of level.shards) {
    if (!shard.taken && level.explored.has(`${shard.cell.x},${shard.cell.y}`)) dot(shard.cell, "#29c7e8", 4.6);
  }
  // The way out is always marked; the gate icon turns green once it opens.
  dot(level.exit, level.gateOpen ? "#51e88a" : "#ffb35c", 5.4);
  ctx.strokeStyle = "#fff3d0";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(rect.x + (level.exit.x + 0.5) * cw, rect.y + (level.exit.y + 0.5) * ch,
    7 + Math.sin(now * 4) * 1.6, 0, Math.PI * 2);
  ctx.stroke();
  for (const warden of level.wardens) {
    const cell = cellOf(warden.pos);
    if (level.explored.has(`${cell.x},${cell.y}`)) dot(cell, "#ff6a5a", 3.6);
  }
  if (level.pin) {
    const px = rect.x + (level.pin.x + 0.5) * cw;
    const py = rect.y + (level.pin.y + 0.5) * ch;
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath();
    ctx.moveTo(px, py - 8); ctx.lineTo(px + 7, py - 3); ctx.lineTo(px, py + 1);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(px, py - 8); ctx.lineTo(px, py + 6); ctx.stroke();
  }
  const playerCell = cellOf(level.player.pos);
  dot(playerCell, "#ffffff", 4.8);
  ctx.strokeStyle = "#1d7d94"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(rect.x + (playerCell.x + 0.5) * cw, rect.y + (playerCell.y + 0.5) * ch, 6.4, 0, Math.PI * 2);
  ctx.stroke();
  return rect;
}

export function objectiveFor(run) {
  const level = run.level;
  const got = level.shards.filter((s) => s.taken).length;
  if (level.gateOpen) return { label: "Reach the EXIT gate!", target: cellCentre(level.exit), colour: "#51e88a" };
  const nearest = level.shards.filter((s) => !s.taken)
    .sort((a, b) => {
      const p = level.player.pos;
      return Math.hypot(a.pos.x - p.x, a.pos.y - p.y) - Math.hypot(b.pos.x - p.x, b.pos.y - p.y);
    })[0];
  return {
    label: `Find tide shards ${got}/${TUNING.shardsNeeded} to open the gate`,
    target: nearest ? nearest.pos : cellCentre(level.exit),
    colour: "#8fe8ff",
  };
}

function drawCompass(ctx, run) {
  const level = run.level;
  const objective = objectiveFor(run);
  const target = level.pin ? cellCentre(level.pin) : objective.target;
  const angle = Math.atan2(target.y - level.player.pos.y, target.x - level.player.pos.x);
  const cx = VIEW.mazeWidth / 2, cy = 40;
  panel(ctx, cx - 228, 12, 456, 56, 28);
  ctx.save();
  ctx.translate(cx - 188, cy);
  ctx.rotate(angle);
  ctx.fillStyle = level.pin ? "#ffd98a" : objective.colour;
  ctx.beginPath();
  ctx.moveTo(16, 0); ctx.lineTo(-8, -8); ctx.lineTo(-3, 0); ctx.lineTo(-8, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  const dist = Math.round(Math.hypot(target.x - level.player.pos.x, target.y - level.player.pos.y) / 2);
  text(ctx, level.pin ? `Waypoint pin · ${dist} cells` : `${objective.label} · ~${dist} cells`,
    cx - 160, cy + 6, { size: 16, bold: true, colour: "#f2fbff" });
}

export function drawPanel(ctx, run, now, mouse) {
  const level = run.level;
  const player = level.player;
  const x = VIEW.panelX;
  const grad = ctx.createLinearGradient(x, 0, VIEW.width, 0);
  grad.addColorStop(0, "#0c2233");
  grad.addColorStop(1, "#071623");
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, VIEW.width - x, VIEW.height);
  ctx.strokeStyle = "rgba(140,220,230,0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 1, 0); ctx.lineTo(x + 1, VIEW.height); ctx.stroke();

  text(ctx, "TIDEGLASS", x + 24, 44, { size: 30, bold: true, colour: "#aeefff" });
  text(ctx, "L A B Y R I N T H", x + 25, 70, { size: 16, colour: "#ffd98a" });
  text(ctx, level.spec.name, x + 24, 98, { size: 16, colour: level.spec.palette.name, bold: true });

  // The run, timed and counted.
  panel(ctx, x + 18, 112, 352, 96);
  text(ctx, "TIME", x + 36, 140, { size: 13, colour: "#8fb8c9", bold: true });
  text(ctx, formatTime(level.time), x + 36, 182, { size: 42, bold: true, colour: "#ffffff" });
  text(ctx, `par ${formatTime(level.spec.par)}`, x + 36, 200, { size: 13, colour: "#8fb8c9" });
  text(ctx, "STEPS", x + 196, 140, { size: 13, colour: "#8fb8c9", bold: true });
  text(ctx, String(Math.round(level.steps)), x + 196, 182, { size: 42, bold: true, colour: "#ffffff" });
  text(ctx, `coins ${level.coins} · score ${level.coins * 100 + level.shards.filter((s) => s.taken).length * 250}`, x + 196, 200, { size: 13, colour: "#ffd98a" });

  // Hearts, shards, flares.
  panel(ctx, x + 18, 220, 352, 78);
  for (let i = 0; i < Math.max(TUNING.hearts, player.hearts); i++) {
    ctx.fillStyle = i < player.hearts ? "#ff7d9c" : "rgba(255,125,156,0.22)";
    const hx = x + 48 + i * 34, hy = 252;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 11);
    ctx.bezierCurveTo(hx - 15, hy - 3, hx - 9, hy - 16, hx, hy - 7);
    ctx.bezierCurveTo(hx + 9, hy - 16, hx + 15, hy - 3, hx, hy + 11);
    ctx.fill();
  }
  for (let i = 0; i < TUNING.shardsNeeded; i++) {
    const taken = level.shards.filter((s) => s.taken).length > i;
    const sx = x + 196 + i * 38, sy = 248;
    ctx.fillStyle = taken ? "#8fe8ff" : "rgba(143,232,255,0.2)";
    ctx.beginPath();
    ctx.moveTo(sx, sy - 15); ctx.lineTo(sx + 9, sy - 2); ctx.lineTo(sx + 4, sy + 14);
    ctx.lineTo(sx - 5, sy + 11); ctx.lineTo(sx - 10, sy - 3);
    ctx.closePath(); ctx.fill();
  }
  text(ctx, `flares × ${player.flares}`, x + 36, 288, { size: 16, colour: "#ffca6a", bold: true });
  text(ctx, level.gateOpen ? "GATE OPEN" : "gate sealed", x + 196, 288,
    { size: 16, colour: level.gateOpen ? "#51e88a" : "#aebfd0", bold: true });
  // Stamina.
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(x + 132, 279, 52, 8);
  ctx.fillStyle = player.stamina > 0.25 ? "#7fe3a8" : "#ffb35c";
  ctx.fillRect(x + 132, 279, 52 * player.stamina, 8);

  drawMinimap(ctx, run, now);

  const controlsY = 622;
  text(ctx, "WASD move · Shift sprint · Space dash", x + 24, controlsY, { size: 14.5, colour: "#b9d6e2" });
  text(ctx, "Click throw flare · Right-click chalk", x + 24, controlsY + 22, { size: 14.5, colour: "#b9d6e2" });
  text(ctx, "Click map = waypoint · P pause · M mute", x + 24, controlsY + 44, { size: 14.5, colour: "#b9d6e2" });
  text(ctx, `seed ${run.seedText}`, x + 24, controlsY + 70, { size: 13, colour: "#6f93a6" });

  if (run.screen === "playing" || run.screen === "paused") drawCompass(ctx, run);

  if (run.message && performance.now() / 1000 < run.messageUntil) {
    ctx.font = "bold 19px Georgia, serif";
    const w = Math.min(820, ctx.measureText(run.message).width + 44);
    panel(ctx, (VIEW.mazeWidth - w) / 2, VIEW.height - 74, w, 48, 24);
    text(ctx, run.message, VIEW.mazeWidth / 2, VIEW.height - 43,
      { size: 19, align: "center", bold: true, colour: "#fff3d0" });
  }
}

function overlay(ctx, alpha = 0.55) {
  ctx.fillStyle = `rgba(3,12,20,${alpha})`;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
}

export function drawTitle(ctx, run, mouse, best) {
  overlay(ctx, 0.42);
  const cx = VIEW.mazeWidth / 2;
  text(ctx, "TIDEGLASS", cx, 168, { size: 84, align: "center", bold: true, colour: "#eaffff" });
  text(ctx, "L A B Y R I N T H", cx, 222, { size: 38, align: "center", colour: "#ffd98a" });
  text(ctx, "Three depths. Three tide shards a depth. One gate that only opens for all of them.",
    cx, 268, { size: 19, align: "center", colour: "#dceef2" });
  text(ctx, "Outrun the wardens, light the dark with flares, and chart every corridor you survive.",
    cx, 296, { size: 19, align: "center", colour: "#dceef2" });
  drawButton(ctx, "start", "▶  Begin the descent", cx - 170, 336, 340, 58, mouse, true);
  drawButton(ctx, "help", "How to play", cx - 170, 408, 164, 48, mouse);
  drawButton(ctx, "newseed", "New maze", cx + 6, 408, 164, 48, mouse);
  text(ctx, `seed ${run.seedText}${best ? `   ·   best ${formatTime(best.time)} (grade ${best.grade})` : ""}`,
    cx, 500, { size: 16, align: "center", colour: "#8fb8c9" });
  text(ctx, "WASD / arrows move · mouse throws flares · the map fills as you explore",
    cx, 700, { size: 17, align: "center", colour: "#b9d6e2" });
  text(ctx, "A warden's touch costs a heart and +10 seconds. Wrong turns cost the clock.",
    cx, 728, { size: 17, align: "center", colour: "#b9d6e2" });
}

export function drawHelp(ctx, mouse) {
  overlay(ctx, 0.72);
  const cx = VIEW.mazeWidth / 2;
  panel(ctx, cx - 330, 96, 660, 560);
  text(ctx, "HOW TO PLAY", cx, 152, { size: 36, align: "center", bold: true, colour: "#aeefff" });
  const lines = [
    "Each depth is a fresh maze. Three tide shards hide in its far",
    "dead ends; the exit gate opens only when you carry all three.",
    "The gate is marked on your map from the start — the shards are",
    "the journey. Your map fills in as you explore, and the compass",
    "points at the nearest shard, then at the gate.",
    "",
    "Wardens patrol the corridors and chase what they sense. A touch",
    "costs a heart and adds 10 seconds. Silt pools slow you down;",
    "dash through them, or sprint and watch your stamina.",
    "",
    "Flares light a patch of maze and chart it on the map. Chalk",
    "marks a junction you have tried. Click the map to pin a",
    "waypoint. Coins, hearts and hourglasses reward detours.",
  ];
  lines.forEach((line, i) => text(ctx, line, cx, 196 + i * 27, { size: 18, align: "center" }));
  let y = 196 + lines.length * 27 + 8;
  for (const [keys, what] of CONTROLS.slice(0, 4)) {
    text(ctx, `${keys} — ${what}`, cx, y, { size: 16, align: "center", colour: "#ffd98a" });
    y += 24;
  }
  drawButton(ctx, "back", "Back", cx - 90, 586, 180, 48, mouse, true);
}

export function drawPaused(ctx, mouse) {
  overlay(ctx, 0.6);
  const cx = VIEW.mazeWidth / 2;
  text(ctx, "PAUSED", cx, 300, { size: 56, align: "center", bold: true, colour: "#eaffff" });
  drawButton(ctx, "resume", "Resume", cx - 130, 344, 260, 54, mouse, true);
  drawButton(ctx, "restart", "Retry this depth", cx - 130, 412, 260, 48, mouse);
  drawButton(ctx, "quit", "Abandon run", cx - 130, 474, 260, 48, mouse);
}

export function drawDepthClear(ctx, run, mouse) {
  overlay(ctx, 0.5);
  const cx = VIEW.mazeWidth / 2;
  const level = run.level;
  text(ctx, `${level.spec.short} cleared!`, cx, 252, { size: 52, align: "center", bold: true, colour: "#eaffff" });
  text(ctx, `Time ${formatTime(level.time)}  ·  par ${formatTime(level.spec.par)}  ·  steps ${Math.round(level.steps)}  ·  coins ${level.coins}`,
    cx, 308, { size: 21, align: "center", colour: "#ffd98a" });
  const next = DEPTHS[run.depthIndex + 1];
  text(ctx, `Next: ${next.name} — ${next.cols}×${next.rows}, ${next.wardens} wardens.`,
    cx, 348, { size: 19, align: "center" });
  drawButton(ctx, "descend", "Descend ▼", cx - 150, 392, 300, 58, mouse, true);
}

export function drawWon(ctx, run, mouse, best) {
  overlay(ctx, 0.48);
  const cx = VIEW.mazeWidth / 2;
  text(ctx, "YOU ESCAPED THE TIDEGLASS", cx, 196, { size: 46, align: "center", bold: true, colour: "#eaffff" });
  text(ctx, `Grade ${gradeFor(run)}`, cx, 282, { size: 64, align: "center", bold: true, colour: "#ffd98a" });
  const rows = [
    ["Total time", formatTime(run.totalTime)],
    ["Depth times", run.depthTimes.map(formatTime).join("  ·  ")],
    ["Steps counted", String(run.totalSteps)],
    ["Coins", String(run.totalCoins)],
    ["Warden hits", String(run.hits)],
    ["Flares thrown", String(run.flaresThrown)],
    ["Score", String(scoreFor(run))],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 190, 348 + i * 34, { size: 19, colour: "#8fb8c9" });
    text(ctx, value, cx + 190, 348 + i * 34, { size: 19, align: "right", bold: true, colour: "#ffffff" });
  });
  if (best) text(ctx, `Best escape ${formatTime(best.time)} · grade ${best.grade}`, cx, 348 + rows.length * 34 + 6,
    { size: 16, align: "center", colour: "#8fb8c9" });
  drawButton(ctx, "again", "Run it again", cx - 150, 640, 300, 56, mouse, true);
}

export function drawLost(ctx, run, mouse) {
  overlay(ctx, 0.62);
  const cx = VIEW.mazeWidth / 2;
  text(ctx, "THE WARDENS KEEP YOU", cx, 280, { size: 48, align: "center", bold: true, colour: "#ffb0a0" });
  text(ctx, `${run.level.spec.name} · survived ${formatTime(run.level.time)} · ${Math.round(run.level.steps)} steps`,
    cx, 334, { size: 20, align: "center" });
  text(ctx, "The maze keeps your chalk marks. It does not keep your time.",
    cx, 368, { size: 18, align: "center", colour: "#b9d6e2" });
  drawButton(ctx, "retry", "Retry this depth", cx - 150, 416, 300, 56, mouse, true);
  drawButton(ctx, "quit", "Back to title", cx - 150, 486, 300, 48, mouse);
}
