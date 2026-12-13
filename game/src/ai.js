// Enemy planning: each enemy scores every (stop tile, target) pair it can reach — expected
// damage dealt, a kill bonus, a preference for weak targets and for ground that defends it —
// then takes the best. With nothing in reach it advances toward the nearest player unit.

import { movementRange, targetsFrom, terrainAt, manhattan, key } from './pathfind.js';
import { forecastAttack } from './combat.js';

function scoreStop(state, enemy, stop) {
  const ground = terrainAt(state, stop.x, stop.y);
  return ground.def * 1.2 + ground.avoid * 0.05;
}

function scoreAttack(state, enemy, stop, target) {
  const ghost = { ...enemy, x: stop.x, y: stop.y };
  const fc = forecastAttack(state, ghost, target);
  const expected = (fc.damage * fc.hitChance) / 100;
  let score = expected * 2;
  if (fc.damage >= target.hp) score += 14; // finish a unit
  score += (1 - target.hp / target.maxHp) * 4; // focus the wounded
  if (fc.canCounter) score -= (fc.counterDamage * 0.8) / 2; // fear the counter
  score += scoreStop(state, enemy, stop);
  return score;
}

/** One enemy's plan: where to stand and whom to hit (target null = just reposition). */
export function planEnemy(state, enemy) {
  const stops = [...movementRange(state, enemy).values()];
  let best = null;
  for (const stop of stops) {
    for (const target of targetsFrom(state, enemy, stop.x, stop.y)) {
      const score = scoreAttack(state, enemy, stop, target);
      if (!best || score > best.score) best = { stop, target, score };
    }
  }
  if (best) return best;
  // Nothing in reach: close on the nearest living player unit, preferring defended ground.
  const players = state.units.filter((u) => u.alive && u.side === 'player');
  let bestStop = stops[0];
  let bestScore = -Infinity;
  for (const stop of stops) {
    const nearest = Math.min(...players.map((p) => Math.abs(p.x - stop.x) + Math.abs(p.y - stop.y)));
    const score = -nearest * 2 + scoreStop(state, enemy, stop);
    if (score > bestScore) { bestScore = score; bestStop = stop; }
  }
  return { stop: bestStop, target: null, score: bestScore };
}

/** Plans for the whole enemy phase, computed one enemy at a time as the phase unfolds. */
export function nextEnemyAction(state) {
  const enemy = state.units.find((u) => u.alive && u.side === 'enemy' && !u.acted);
  if (!enemy) return null;
  const plan = planEnemy(state, enemy);
  return { enemy, stop: plan.stop, target: plan.target, pathKey: key(plan.stop.x, plan.stop.y) };
}

export { manhattan };
