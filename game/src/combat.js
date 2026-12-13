// Combat maths: damage forecasts the player reads before committing, and the resolution that
// explains itself — every miss names its cause (forest cover, a hill, ruins) in the log.

import { terrainAt, manhattan } from './pathfind.js';

/** Forecast one attack: hit chance, damage, and whether the defender can counter. */
export function forecastAttack(state, attacker, defender, options = {}) {
  const ground = terrainAt(state, defender.x, defender.y);
  const pierce = options.pierceTerrain === true;
  const terrainDef = pierce ? 0 : ground.def;
  const damage = Math.max(1, attacker.atk + (options.bonusDamage || 0) - defender.def - terrainDef);
  const hitChance = Math.max(5, Math.min(100, attacker.hit - ground.avoid));
  const dist = manhattan(attacker, defender);
  const [dMin, dMax] = defender.range;
  const canCounter = defender.alive && dist >= dMin && dist <= dMax;
  const counterDamage = canCounter
    ? Math.max(1, defender.atk - attacker.def - terrainAt(state, attacker.x, attacker.y).def)
    : 0;
  return { damage, hitChance, terrainName: ground.name, terrainDef, avoid: ground.avoid, canCounter, counterDamage };
}

/** Resolve one strike; returns log lines and floating-text events for the renderer. */
export function resolveStrike(state, attacker, defender, options = {}) {
  const lines = [];
  const events = [];
  const fc = forecastAttack(state, attacker, defender, options);
  if (state.random.chance(fc.hitChance)) {
    defender.hp -= fc.damage;
    lines.push(`${attacker.name} hits ${defender.name} for ${fc.damage}.`);
    events.push({ x: defender.x, y: defender.y, text: `-${fc.damage}`, kind: 'damage' });
    if (defender.hp <= 0) {
      defender.hp = 0;
      defender.alive = false;
      lines.push(`${defender.name} falls!`);
      events.push({ x: defender.x, y: defender.y, text: 'DOWN', kind: 'down' });
    }
  } else {
    const why = fc.avoid > 0 ? ` — ${fc.terrainName.toLowerCase()} cover spoiled the aim` : '';
    lines.push(`${attacker.name} misses ${defender.name}${why} (${fc.hitChance}% to hit).`);
    events.push({ x: defender.x, y: defender.y, text: 'MISS', kind: 'miss' });
  }
  return { lines, events, forecast: fc };
}

/** A full exchange: attacker strikes, then a living defender in range counters once. */
export function resolveExchange(state, attacker, defender, options = {}) {
  const first = resolveStrike(state, attacker, defender, options);
  const lines = [...first.lines];
  const events = [...first.events];
  if (defender.alive && first.forecast.canCounter) {
    const counter = resolveStrike(state, defender, attacker, {});
    lines.push(...counter.lines.map((l) => `Counter: ${l}`));
    events.push(...counter.events);
  }
  return { lines, events };
}

/** Apply a class skill. `target` is a unit for single-target skills, a tile for area skills. */
export function resolveSkill(state, unit, target) {
  const lines = [];
  const events = [];
  const skillName = unit.skill.name;
  if (unit.classKey === 'blade') {
    const main = resolveStrike(state, unit, target, { bonusDamage: 6 });
    lines.push(...main.lines);
    events.push(...main.events);
    for (const other of state.units.filter((u) => u.alive && u.side !== unit.side && u !== target)) {
      if (Math.abs(other.x - target.x) + Math.abs(other.y - target.y) === 1) {
        other.hp -= 4;
        lines.push(`Ember splash scorches ${other.name} for 4.`);
        events.push({ x: other.x, y: other.y, text: '-4', kind: 'damage' });
        if (other.hp <= 0) { other.hp = 0; other.alive = false; lines.push(`${other.name} falls!`); }
      }
    }
  } else if (unit.classKey === 'lancer') {
    const hit = resolveStrike(state, unit, target, { pierceTerrain: true, bonusDamage: 2 });
    lines.push(...hit.lines);
    events.push(...hit.events);
  } else if (unit.classKey === 'archer') {
    lines.push(`${unit.name} looses a Volley!`);
    for (const enemy of state.units.filter((u) => u.alive && u.side !== unit.side)) {
      const d = manhattan(unit, enemy);
      if (d >= unit.range[0] && d <= unit.range[1] + 1) {
        enemy.hp -= 6;
        lines.push(`Volley arrows strike ${enemy.name} for 6.`);
        events.push({ x: enemy.x, y: enemy.y, text: '-6', kind: 'damage' });
        if (enemy.hp <= 0) { enemy.hp = 0; enemy.alive = false; lines.push(`${enemy.name} falls!`); }
      }
    }
  } else if (unit.classKey === 'mage') {
    lines.push(`${unit.name} ignites a Cinder Nova!`);
    for (const enemy of state.units.filter((u) => u.alive && u.side !== unit.side)) {
      if (Math.abs(enemy.x - target.x) <= 1 && Math.abs(enemy.y - target.y) <= 1) {
        enemy.hp -= 8;
        lines.push(`Cinder Nova burns ${enemy.name} for 8.`);
        events.push({ x: enemy.x, y: enemy.y, text: '-8', kind: 'damage' });
        if (enemy.hp <= 0) { enemy.hp = 0; enemy.alive = false; lines.push(`${enemy.name} falls!`); }
      }
    }
    events.push({ x: target.x, y: target.y, text: 'NOVA', kind: 'skill' });
  } else if (unit.classKey === 'cleric') {
    const healed = Math.min(14, target.maxHp - target.hp);
    target.hp += healed;
    lines.push(`${unit.name} mends ${target.name} for ${healed} HP.`);
    events.push({ x: target.x, y: target.y, text: `+${healed}`, kind: 'heal' });
  }
  lines.unshift(`${unit.name} uses ${skillName}.`);
  return { lines, events };
}
