// Game state and turn flow: deployment, player phase (move then act, per unit), enemy phase
// driven one action at a time so the renderer can animate it, and the win/lose settlement.

import { CLASSES, MAP_ROWS, PLAYER_ROSTER, ENEMY_ROSTER } from './config.js';
import { movementRange, targetsFrom, terrainAt, key } from './pathfind.js';
import { resolveExchange, resolveSkill, forecastAttack } from './combat.js';
import { nextEnemyAction } from './ai.js';

let nextId = 1;

function makeUnit(classKey, x, y, name, side) {
  const c = CLASSES[classKey];
  return {
    id: nextId++, classKey, name, side, x, y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    range: c.range, hit: c.hit, skill: c.skill, glyph: c.glyph,
    alive: true, moved: false, acted: false, cooldown: 0,
  };
}

export function createState(random) {
  nextId = 1;
  const units = [
    ...PLAYER_ROSTER.map(([k, x, y, n]) => makeUnit(k, x, y, n, 'player')),
    ...ENEMY_ROSTER.map(([k, x, y, n]) => makeUnit(k, x, y, n, 'enemy')),
  ];
  return {
    random,
    map: MAP_ROWS.map((row) => row.split('')),
    units,
    turn: 1,
    phase: 'player', // 'player' | 'enemy' | 'over'
    selectedId: null,
    cursor: { x: 1, y: 4 },
    hover: null,
    pendingMove: null, // { unit, stop } while choosing an action after moving
    forecast: null, // { attacker, defender, ... } while hovering a target
    skillMode: false,
    showThreat: false,
    log: ['Turn 1 — your move. Select a blue unit.'],
    floats: [], // floating combat text {x,y,text,kind,t}
    anim: null, // { unit, path, t, onDone } movement animation
    banner: 'PLAYER PHASE',
    bannerT: 0,
    result: null, // 'victory' | 'defeat'
    kills: 0,
    startedAt: Date.now(),
  };
}

export function selectedUnit(state) {
  return state.units.find((u) => u.id === state.selectedId) || null;
}

export function living(state, side) {
  return state.units.filter((u) => u.alive && u.side === side);
}

function pushLog(state, lines) {
  for (const line of lines) state.log.push(line);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

function pushFloats(state, events) {
  for (const e of events) state.floats.push({ ...e, t: 0 });
}

function checkEnd(state) {
  if (living(state, 'enemy').length === 0) {
    state.phase = 'over';
    state.result = 'victory';
    state.banner = 'VICTORY';
    state.bannerT = 0;
    pushLog(state, ['The Ash Warden falls. The valley is yours!']);
    return true;
  }
  if (living(state, 'player').length === 0) {
    state.phase = 'over';
    state.result = 'defeat';
    state.banner = 'DEFEAT';
    state.bannerT = 0;
    pushLog(state, ['Your squad has fallen. The embers fade…']);
    return true;
  }
  return false;
}

function finishUnit(state, unit) {
  unit.acted = true;
  unit.moved = true;
  state.selectedId = null;
  state.pendingMove = null;
  state.forecast = null;
  state.skillMode = false;
  checkEnd(state);
}

/** Select a player unit that can still act; returns its movement stops for the overlay. */
export function selectUnit(state, unit) {
  state.selectedId = unit.id;
  state.pendingMove = null;
  state.skillMode = false;
  state.forecast = null;
  return movementRange(state, unit);
}

export function deselect(state) {
  state.selectedId = null;
  state.pendingMove = null;
  state.forecast = null;
  state.skillMode = false;
}

/** Begin moving the selected unit along a path; the renderer animates, then actions open. */
export function beginMove(state, unit, stop, onArrive) {
  state.anim = { unit, path: stop.path, t: 0, onDone: () => {
    unit.x = stop.x;
    unit.y = stop.y;
    unit.moved = true;
    state.pendingMove = { unit, stop };
    state.anim = null;
    if (onArrive) onArrive();
  } };
}

/** Actions open to a unit standing on its pending tile: attacks, skill, heal targets, wait. */
export function availableActions(state, unit) {
  const targets = targetsFrom(state, unit, unit.x, unit.y);
  const canSkill = unit.skill && unit.cooldown <= 0;
  let skillTargets = [];
  if (canSkill) {
    if (unit.classKey === 'cleric') {
      skillTargets = living(state, 'player').filter(
        (u) => u.hp < u.maxHp && Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y) <= 2,
      );
    } else if (unit.classKey === 'mage') {
      skillTargets = targets; // area centre chosen on an enemy tile
    } else {
      skillTargets = targets;
    }
  }
  return { targets, canSkill, skillTargets };
}

export function doAttack(state, attacker, defender) {
  const { lines, events } = resolveExchange(state, attacker, defender);
  pushLog(state, lines);
  pushFloats(state, events);
  if (!defender.alive) state.kills += 1;
  finishUnit(state, attacker);
}

export function doSkill(state, unit, target) {
  const before = living(state, 'enemy').length;
  const { lines, events } = resolveSkill(state, unit, target);
  pushLog(state, lines);
  pushFloats(state, events);
  state.kills += before - living(state, 'enemy').length;
  unit.cooldown = unit.skill.cooldown;
  finishUnit(state, unit);
}

export function doWait(state, unit) {
  pushLog(state, [`${unit.name} holds position.`]);
  finishUnit(state, unit);
}

/** Forecast shown while the cursor rests on a targetable enemy. */
export function hoverForecast(state, attacker, defender) {
  state.forecast = { attacker, defender, ...forecastAttack(state, attacker, defender) };
  return state.forecast;
}

/** End the player phase: shrine healing, cooldowns tick, then the enemy phase begins. */
export function endPlayerPhase(state) {
  deselect(state);
  for (const unit of living(state, 'player')) {
    const heal = terrainAt(state, unit.x, unit.y).heal;
    if (heal > 0 && unit.hp < unit.maxHp) {
      unit.hp = Math.min(unit.maxHp, unit.hp + heal);
      pushLog(state, [`${unit.name} rests at the shrine (+${heal} HP).`]);
      pushFloats(state, [{ x: unit.x, y: unit.y, text: `+${heal}`, kind: 'heal' }]);
    }
    if (unit.cooldown > 0) unit.cooldown -= 1;
  }
  for (const unit of state.units) { unit.moved = false; unit.acted = false; }
  state.phase = 'enemy';
  state.banner = 'ENEMY PHASE';
  state.bannerT = 0;
  pushLog(state, [`— Enemy phase, turn ${state.turn} —`]);
}

/** Advance the enemy phase by one animated action; returns false when the phase is done. */
export function stepEnemyPhase(state, onActionDone) {
  if (checkEnd(state)) return false;
  const action = nextEnemyAction(state);
  if (!action) {
    state.turn += 1;
    state.phase = 'player';
    state.banner = 'PLAYER PHASE';
    state.bannerT = 0;
    for (const unit of state.units) { unit.moved = false; unit.acted = false; }
    pushLog(state, [`— Turn ${state.turn} — your move.`]);
    return false;
  }
  const { enemy, stop, target } = action;
  state.anim = { unit: enemy, path: stop.path, t: 0, onDone: () => {
    enemy.x = stop.x;
    enemy.y = stop.y;
    enemy.moved = true;
    state.anim = null;
    if (target && target.alive) {
      const { lines, events } = resolveExchange(state, enemy, target);
      pushLog(state, lines);
      pushFloats(state, events);
    } else {
      pushLog(state, [`${enemy.name} advances.`]);
    }
    enemy.acted = true;
    checkEnd(state);
    if (onActionDone) onActionDone();
  } };
  return true;
}

export { key };
