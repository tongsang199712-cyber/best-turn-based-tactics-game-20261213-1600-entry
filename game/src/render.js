// Canvas renderer: terrain, overlays, unit silhouettes, forecast card, combat log and banners.
// The board stays readable at a glance — overlays are translucent washes with bright rims, and
// every unit class has its own silhouette and weapon glyph so sides read instantly.

import { COLS, ROWS, TERRAIN } from './config.js';
import { key, terrainAt, unitAt } from './pathfind.js';
import { selectedUnit, living, availableActions } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const TILE = 58;
const OX = 24;
const OY = 96;
const PANEL_X = 744;

const TERRAIN_COLORS = {
  '.': ['#7a8f4f', '#71864a'],
  F: ['#4a6b3a', '#436334'],
  H: ['#9c8a5e', '#937f55'],
  W: ['#3d6e8f', '#376582'],
  '+': ['#8f9a6a', '#85915f'],
  R: ['#8a7f72', '#7f7466'],
};

export function tileCenter(x, y) {
  return { px: OX + x * TILE + TILE / 2, py: OY + y * TILE + TILE / 2 };
}

export function pixelToTile(px, py) {
  const x = Math.floor((px - OX) / TILE);
  const y = Math.floor((py - OY) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function drawTerrain(ctx, state) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const code = state.map[y][x];
      const [a, b] = TERRAIN_COLORS[code];
      ctx.fillStyle = (x + y) % 2 === 0 ? a : b;
      ctx.fillRect(OX + x * TILE, OY + y * TILE, TILE, TILE);
      const { px, py } = tileCenter(x, y);
      ctx.save();
      ctx.translate(px, py);
      if (code === 'F') {
        ctx.fillStyle = '#2f4d24';
        for (const [tx, ty, s] of [[-10, 6, 13], [9, 8, 11], [0, -6, 15]]) {
          ctx.beginPath();
          ctx.moveTo(tx, ty - s);
          ctx.lineTo(tx - s * 0.7, ty + s * 0.6);
          ctx.lineTo(tx + s * 0.7, ty + s * 0.6);
          ctx.closePath();
          ctx.fill();
        }
      } else if (code === 'H') {
        ctx.fillStyle = '#6e5d3a';
        ctx.beginPath();
        ctx.moveTo(-16, 12); ctx.lineTo(0, -14); ctx.lineTo(16, 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e8e0c8';
        ctx.beginPath();
        ctx.moveTo(-5, -6); ctx.lineTo(0, -14); ctx.lineTo(5, -6); ctx.closePath(); ctx.fill();
      } else if (code === 'W') {
        ctx.strokeStyle = 'rgba(200,230,250,0.55)';
        ctx.lineWidth = 2;
        for (const wy of [-8, 4]) {
          ctx.beginPath();
          ctx.moveTo(-18, wy);
          ctx.quadraticCurveTo(-9, wy - 5, 0, wy);
          ctx.quadraticCurveTo(9, wy + 5, 18, wy);
          ctx.stroke();
        }
      } else if (code === '+') {
        ctx.fillStyle = '#e9e2c0';
        ctx.fillRect(-3, -14, 6, 28);
        ctx.fillRect(-11, -6, 22, 6);
        ctx.strokeStyle = '#a89a5e';
        ctx.strokeRect(-16, -18, 32, 36);
      } else if (code === 'R') {
        ctx.fillStyle = '#5d554b';
        ctx.fillRect(-16, 2, 12, 14);
        ctx.fillRect(4, -6, 13, 22);
        ctx.fillRect(-6, -14, 10, 12);
      }
      ctx.restore();
    }
  }
  ctx.strokeStyle = 'rgba(20,16,10,0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath(); ctx.moveTo(OX + x * TILE, OY); ctx.lineTo(OX + x * TILE, OY + ROWS * TILE); ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(OX, OY + y * TILE); ctx.lineTo(OX + COLS * TILE, OY + y * TILE); ctx.stroke();
  }
}

function washTile(ctx, x, y, fill, rim) {
  ctx.fillStyle = fill;
  ctx.fillRect(OX + x * TILE + 1, OY + y * TILE + 1, TILE - 2, TILE - 2);
  if (rim) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.strokeRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
  }
}

function drawOverlays(ctx, state, view) {
  if (state.showThreat && view.threat) {
    for (const k of view.threat) {
      const [x, y] = k.split(',').map(Number);
      washTile(ctx, x, y, 'rgba(160,60,200,0.18)', null);
    }
  }
  if (view.moveStops) {
    for (const stop of view.moveStops.values()) washTile(ctx, stop.x, stop.y, 'rgba(70,150,255,0.35)', 'rgba(140,200,255,0.8)');
  }
  if (view.attackTiles) {
    for (const t of view.attackTiles) washTile(ctx, t.x, t.y, 'rgba(255,70,60,0.28)', 'rgba(255,120,110,0.9)');
  }
  if (view.pathPreview && view.pathPreview.length > 1) {
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    view.pathPreview.forEach((p, i) => {
      const { px, py } = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    const last = view.pathPreview[view.pathPreview.length - 1];
    const { px, py } = tileCenter(last.x, last.y);
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
  }
  if (state.cursor && state.phase !== 'over') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(OX + state.cursor.x * TILE + 3, OY + state.cursor.y * TILE + 3, TILE - 6, TILE - 6);
  }
}

function drawGlyph(ctx, glyph, color) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  if (glyph === 'sword') {
    ctx.beginPath(); ctx.moveTo(-2, 8); ctx.lineTo(9, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, 3); ctx.lineTo(8, 7); ctx.stroke();
  } else if (glyph === 'lance') {
    ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(10, -10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(4, -9); ctx.lineTo(9, -4); ctx.closePath(); ctx.fill();
  } else if (glyph === 'bow') {
    ctx.beginPath(); ctx.arc(2, 0, 11, -1.2, 1.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -10); ctx.lineTo(6, 10); ctx.stroke();
  } else if (glyph === 'orb') {
    ctx.beginPath(); ctx.arc(4, -4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(2, 1); ctx.stroke();
  } else if (glyph === 'cross') {
    ctx.fillRect(2, -11, 5, 16);
    ctx.fillRect(-3, -6, 15, 5);
  } else if (glyph === 'axe') {
    ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(6, -8); ctx.stroke();
    ctx.beginPath(); ctx.arc(8, -6, 6, -1.4, 1.2); ctx.fill();
  } else if (glyph === 'maul') {
    ctx.beginPath(); ctx.moveTo(-6, 10); ctx.lineTo(4, -4); ctx.stroke();
    ctx.fillRect(1, -12, 12, 9);
  } else if (glyph === 'hex') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const hx = 3 + Math.cos(a) * 8;
      const hy = -2 + Math.sin(a) * 8;
      if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
    }
    ctx.closePath(); ctx.stroke();
  } else if (glyph === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-9, 4); ctx.lineTo(-9, -6); ctx.lineTo(-3, 0); ctx.lineTo(2, -9); ctx.lineTo(7, 0); ctx.lineTo(12, -6); ctx.lineTo(12, 4);
    ctx.closePath(); ctx.fill();
  }
}

function drawUnit(ctx, state, unit, time) {
  let { px, py } = tileCenter(unit.x, unit.y);
  if (state.anim && state.anim.unit === unit) {
    const path = state.anim.path;
    const seg = Math.min(path.length - 2, Math.floor(state.anim.t));
    const frac = state.anim.t - seg;
    if (path.length > 1 && seg >= 0) {
      const a = tileCenter(path[seg].x, path[seg].y);
      const b = tileCenter(path[seg + 1].x, path[seg + 1].y);
      px = a.px + (b.px - a.px) * frac;
      py = a.py + (b.py - a.py) * frac;
    }
  }
  const isPlayer = unit.side === 'player';
  const spent = isPlayer && unit.acted;
  ctx.save();
  ctx.translate(px, py);
  if (spent) ctx.globalAlpha = 0.55;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 16, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = isPlayer ? '#57b6ff' : '#ff6a5e';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 15, 18, 7, 0, 0, Math.PI * 2); ctx.stroke();
  // body silhouette: cloak trapezoid, shoulders, head
  ctx.fillStyle = isPlayer ? '#2e5f9e' : '#8e3328';
  if (unit.classKey === 'warden') ctx.fillStyle = '#5a2d6e';
  ctx.beginPath();
  ctx.moveTo(-11, 14); ctx.lineTo(-8, -4); ctx.lineTo(8, -4); ctx.lineTo(11, 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = isPlayer ? '#3f7cc4' : '#b04a3a';
  if (unit.classKey === 'warden') ctx.fillStyle = '#7a4391';
  ctx.fillRect(-9, -7, 18, 6);
  ctx.fillStyle = '#f0d0a8';
  ctx.beginPath(); ctx.arc(0, -12, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = isPlayer ? '#274b78' : '#6e241b';
  ctx.beginPath(); ctx.arc(0, -14, 6.5, Math.PI, Math.PI * 2); ctx.fill();
  drawGlyph(ctx, unit.glyph, '#ffe9a8');
  ctx.restore();
  // HP bar
  const bw = 44;
  const bx = px - bw / 2;
  const by = py - 30;
  ctx.fillStyle = 'rgba(10,8,6,0.75)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#6fe07a' : frac > 0.25 ? '#ffc857' : '#ff6a5e';
  ctx.fillRect(bx, by, bw * frac, 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}`, px, by + 6);
  if (state.selectedId === unit.id) {
    const pulse = 2 + Math.sin(time * 6) * 1.2;
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 3;
    ctx.strokeRect(px - 26 - pulse, py - 26 - pulse, 52 + pulse * 2, 52 + pulse * 2);
  }
}

function panelBox(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(24,19,14,0.92)';
  ctx.strokeStyle = '#5a4a33';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  if (title) {
    ctx.fillStyle = '#e8c87a';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 12, y + 20);
  }
}

export function layoutButtons(state) {
  const buttons = [];
  const unit = selectedUnit(state);
  const baseY = 470;
  if (state.phase === 'player' && unit && state.pendingMove) {
    const actions = availableActions(state, unit);
    buttons.push({ id: 'attack', label: actions.targets.length ? `Attack (${actions.targets.length})` : 'Attack — none in range', x: PANEL_X + 12, y: baseY, w: 232, h: 38, enabled: actions.targets.length > 0, active: !state.skillMode });
    buttons.push({ id: 'skill', label: unit.skill ? (unit.cooldown > 0 ? `${unit.skill.name} (${unit.cooldown})` : unit.skill.name) : 'No skill', x: PANEL_X + 256, y: baseY, w: 232, h: 38, enabled: actions.canSkill && actions.skillTargets.length > 0, active: state.skillMode });
    buttons.push({ id: 'wait', label: 'Wait', x: PANEL_X + 12, y: baseY + 46, w: 232, h: 38, enabled: true });
    buttons.push({ id: 'cancel', label: 'Cancel move', x: PANEL_X + 256, y: baseY + 46, w: 232, h: 38, enabled: true });
  }
  buttons.push({ id: 'endturn', label: state.phase === 'player' ? 'End Turn ▶' : 'Enemy phase…', x: PANEL_X + 12, y: 570, w: 232, h: 44, enabled: state.phase === 'player' });
  buttons.push({ id: 'threat', label: state.showThreat ? 'Threat: ON' : 'Threat: OFF', x: PANEL_X + 256, y: 570, w: 232, h: 44, enabled: true, active: state.showThreat });
  buttons.push({ id: 'restart', label: 'Restart map', x: PANEL_X + 12, y: 622, w: 232, h: 36, enabled: true });
  buttons.push({ id: 'help', label: 'How to play', x: PANEL_X + 256, y: 622, w: 232, h: 36, enabled: true });
  return buttons;
}

function drawPanel(ctx, state, view) {
  const x = PANEL_X;
  const w = VIEW_W - PANEL_X - 16;
  // Turn order strip
  panelBox(ctx, x, 84, w, 86, `TURN ${state.turn} — ${state.phase === 'player' ? 'YOUR MOVE' : state.phase === 'enemy' ? 'ENEMY PHASE' : 'BATTLE OVER'}`);
  const order = [...living(state, 'player'), ...living(state, 'enemy')];
  order.slice(0, 11).forEach((u, i) => {
    const cx = x + 30 + i * 44;
    const cy = 140;
    ctx.fillStyle = u.side === 'player' ? '#2e5f9e' : '#8e3328';
    if (u.acted && state.phase === 'player' && u.side === 'player') ctx.fillStyle = '#4a4a4a';
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = state.selectedId === u.id ? '#ffe27a' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = state.selectedId === u.id ? 3 : 1.5;
    ctx.stroke();
    ctx.save();
    ctx.translate(cx - 3, cy + 2);
    ctx.scale(0.75, 0.75);
    drawGlyph(ctx, u.glyph, '#ffe9a8');
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${u.hp}`, cx, cy + 26);
  });
  // Selected / hovered unit card
  const focus = state.forecast ? state.forecast.defender : (selectedUnit(state) || (state.hover ? unitAt(state, state.hover.x, state.hover.y) : null));
  panelBox(ctx, x, 182, w, 168, 'UNIT');
  ctx.textAlign = 'left';
  if (focus) {
    const ground = terrainAt(state, focus.x, focus.y);
    const className = focus.classKey === 'warden' ? 'Ash Warden' : focus.classKey[0].toUpperCase() + focus.classKey.slice(1);
    ctx.fillStyle = focus.side === 'player' ? '#8fd0ff' : '#ffb3a8';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(focus.side === 'player' ? `${focus.name} — ${className}` : className, x + 12, 226);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = '#f2ead8';
    ctx.fillText(`HP ${focus.hp}/${focus.maxHp} · ATK ${focus.atk} · DEF ${focus.def} · ${focus.side === 'player' ? 'Your squad' : 'Enemy'}`, x + 12, 248);
    ctx.fillText(`Move ${focus.move} · Range ${focus.range[0]}–${focus.range[1]} · Hit ${focus.hit}%`, x + 12, 270);
    ctx.fillText(`Standing on ${ground.name}: DEF +${ground.def}, avoid ${ground.avoid}%${ground.rangeBonus ? ', range +1' : ''}${ground.heal ? `, heals ${ground.heal}` : ''}`, x + 12, 292);
    if (focus.skill) {
      ctx.fillStyle = focus.cooldown > 0 ? '#9a8f7a' : '#ffe27a';
      ctx.fillText(`${focus.skill.name}${focus.cooldown > 0 ? ` (ready in ${focus.cooldown})` : ' — READY'}`, x + 12, 316);
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = '#cfc4a8';
      ctx.fillText(focus.skill.blurb, x + 12, 336);
    }
  } else {
    ctx.fillStyle = '#cfc4a8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Click a blue unit to move it.', x + 12, 220);
    ctx.fillText('Blue wash = movement range.', x + 12, 242);
    ctx.fillText('Red rim = attack range.', x + 12, 264);
    ctx.fillText('Hold position in forest, ruins', x + 12, 286);
    ctx.fillText('and on hills — terrain defends you.', x + 12, 306);
    ctx.fillText('Defeat all 6 enemies to win.', x + 12, 328);
  }
  // Forecast card
  panelBox(ctx, x, 360, w, 98, 'COMBAT FORECAST');
  ctx.textAlign = 'left';
  if (state.forecast) {
    const f = state.forecast;
    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`${f.attacker.name} → ${f.defender.name}: ${f.damage} dmg · ${f.hitChance}% hit`, x + 12, 402);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#cfc4a8';
    ctx.fillText(`${f.defender.name} on ${f.terrainName} (DEF +${f.terrainDef}, avoid ${f.avoid}%)`, x + 12, 424);
    ctx.fillText(f.canCounter ? `Counter: ${f.counterDamage} dmg back` : 'No counter — out of their range', x + 12, 446);
  } else {
    ctx.fillStyle = '#cfc4a8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Move a unit, then hover an enemy in', x + 12, 402);
    ctx.fillText('red range to preview damage and', x + 12, 422);
    ctx.fillText('hit chance before you commit.', x + 12, 442);
  }
  // Buttons
  for (const b of layoutButtons(state)) {
    ctx.fillStyle = b.active ? '#7a5a22' : b.enabled ? '#3d3423' : '#2a251c';
    ctx.strokeStyle = b.active ? '#ffe27a' : '#6a5a3d';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = b.enabled ? '#f7efda' : '#8a7f68';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 5);
  }
  // Objective line
  ctx.fillStyle = '#e8c87a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Enemies left: ${living(state, 'enemy').length} · Your squad: ${living(state, 'player').length} · Kills: ${state.kills}`, x + 12, 690);
  ctx.fillStyle = '#9a8f7a';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Keys: arrows move cursor · Enter select · E end turn · T threat · Esc cancel', x + 12, 712);
}

function drawLog(ctx, state) {
  panelBox(ctx, OX, OY + ROWS * TILE + 10, COLS * TILE, 150, 'BATTLE LOG');
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = state.log.slice(-6);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#f7efda' : '#b8ab8d';
    ctx.fillText(line, OX + 12, OY + ROWS * TILE + 44 + i * 18);
  });
}

function drawFloats(ctx, state) {
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    const { px, py } = tileCenter(f.x, f.y);
    const rise = f.t * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.4);
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillStyle = f.kind === 'heal' ? '#7dff8a' : f.kind === 'miss' ? '#d8d8d8' : f.kind === 'skill' ? '#ffb84d' : '#ff7a6a';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, px, py - 38 - rise);
    ctx.fillText(f.text, px, py - 38 - rise);
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, state) {
  if (state.bannerT > 1.6 && state.phase !== 'over') return;
  const alpha = state.phase === 'over' ? 1 : Math.min(1, state.bannerT * 3) * Math.max(0, 1.6 - state.bannerT);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = 'rgba(10,8,6,0.55)';
  ctx.fillRect(0, 300, VIEW_W, 110);
  ctx.fillStyle = state.banner === 'VICTORY' ? '#ffe27a' : state.banner === 'DEFEAT' ? '#ff8a7a' : '#f7efda';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.banner, VIEW_W / 2, 368);
  ctx.restore();
}

function drawEndScreen(ctx, state) {
  ctx.fillStyle = 'rgba(10,8,6,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.result === 'victory' ? '#ffe27a' : '#ff8a7a';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText(state.result === 'victory' ? 'VICTORY' : 'DEFEAT', VIEW_W / 2, 300);
  ctx.fillStyle = '#f7efda';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(
    state.result === 'victory'
      ? `The Ash Warden falls on turn ${state.turn}. Squad survivors: ${living(state, 'player').length} · Kills: ${state.kills}`
      : `Your squad fell on turn ${state.turn}. Kills: ${state.kills}`,
    VIEW_W / 2, 344,
  );
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#cfc4a8';
  ctx.fillText('Press R or click Restart map to play again.', VIEW_W / 2, 380);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,8,6,0.8)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelBox(ctx, 340, 150, 600, 500, 'HOW TO PLAY — EMBERFALL TACTICS');
  ctx.fillStyle = '#f2ead8';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = [
    'Goal: defeat all 6 enemies, including the Ash Warden.',
    '',
    '1. Click a blue unit — blue wash shows where it can move.',
    '2. Click a blue tile to move (the yellow line previews the path).',
    '3. Hover an enemy in red range to read the combat forecast,',
    '   then click it to attack — or use a skill, or Wait.',
    '4. End Turn: the enemy force moves and attacks.',
    '',
    'Terrain matters: forest and ruins shave damage and spoil aim,',
    'hills extend ranged attacks, shrines heal, the river blocks',
    'everyone except at the bridge row.',
    '',
    'Skills recharge over turns: Ember Slash splashes, Volley hits',
    'everyone in range, Cinder Nova blasts 3x3, Mend heals allies.',
    '',
    'Keys: arrows + Enter, E end turn, T threat overlay, Esc cancel.',
    'Click anywhere to close.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 372, 196 + i * 22));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  function resize() {
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
  }
  resize();
  return {
    draw(state, view, time) {
      ctx.fillStyle = '#14100d';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      // Title bar
      ctx.fillStyle = '#1e1812';
      ctx.fillRect(0, 0, VIEW_W, 72);
      ctx.fillStyle = '#ffb84d';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('EMBERFALL TACTICS', 24, 44);
      ctx.fillStyle = '#cfc4a8';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText('Turn-based squad tactics · hold the bridge, break the Warden', 24, 64);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f7efda';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(state.phase === 'over' ? state.banner : `Turn ${state.turn} — ${state.phase === 'player' ? 'Player phase' : 'Enemy phase'}`, VIEW_W - 24, 44);
      drawTerrain(ctx, state);
      drawOverlays(ctx, state, view);
      const sorted = [...state.units.filter((u) => u.alive)].sort((a, b) => a.y - b.y);
      for (const unit of sorted) drawUnit(ctx, state, unit, time);
      drawFloats(ctx, state);
      drawPanel(ctx, state, view);
      drawLog(ctx, state);
      if (state.phase === 'over') drawEndScreen(ctx, state);
      else drawBanner(ctx, state);
      if (view.help) drawHelp(ctx);
    },
  };
}

export { TERRAIN, key };
