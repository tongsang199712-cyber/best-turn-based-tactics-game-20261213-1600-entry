// Deterministic screenshot scenes (?shot=cover|move|combat|victory&seed=N): each stages a real
// mid-battle state through the same rules the player uses, so the dossier shows the game itself.

import { movementRange, attackRangeFrom, enemyThreatTiles, key } from './pathfind.js';
import { selectUnit, hoverForecast } from './state.js';

function byName(state, name) {
  return state.units.find((u) => u.name === name);
}

function place(state, name, x, y, hp) {
  const unit = byName(state, name);
  unit.x = x;
  unit.y = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

/** A battle in progress: squads met at the bridge, damage on both sides, turn 4. */
function stageMidBattle(state) {
  state.turn = 4;
  place(state, 'Sera', 7, 5, 24);
  place(state, 'Tomas', 6, 4, 26);
  place(state, 'Wren', 4, 6, 20);
  place(state, 'Ilya', 5, 5, 18);
  place(state, 'Maren', 5, 4, 22);
  const raiders = state.units.filter((u) => u.name === 'Raider');
  raiders[0].x = 8; raiders[0].y = 5; raiders[0].hp = 15;
  raiders[1].x = 9; raiders[1].y = 6; raiders[1].hp = 24;
  raiders[2].x = 8; raiders[2].y = 2; raiders[2].hp = 24;
  place(state, 'Brute', 9, 4, 30);
  place(state, 'Hexer', 10, 3, 18);
  place(state, 'Ash Warden', 11, 4, 44);
  state.kills = 0;
  state.log = [
    '— Turn 4 — your move.',
    'Sera hits Raider for 9.',
    'Counter: Raider misses Sera — forest cover spoiled the aim (70% to hit).',
    'Ilya uses Cinder Nova.',
    'Cinder Nova burns Brute for 8.',
    'Maren mends Sera for 6 HP.',
  ];
}

export function stageShot(name, state) {
  const view = { moveStops: null, attackTiles: null, pathPreview: null, threat: null, help: false };
  stageMidBattle(state);
  state.bannerT = 99; // no banner in stills
  if (name === 'cover' || name === 'move') {
    const sera = byName(state, 'Sera');
    selectUnit(state, sera);
    view.moveStops = movementRange(state, sera);
    const stop = view.moveStops.get(key(6, 3)) || view.moveStops.get(key(8, 6)) || [...view.moveStops.values()].sort((a, b) => b.cost - a.cost)[0];
    if (stop) {
      view.pathPreview = stop.path;
      state.cursor = { x: stop.x, y: stop.y };
      state.hover = { x: stop.x, y: stop.y };
    }
    state.showThreat = name === 'cover';
    if (state.showThreat) view.threat = enemyThreatTiles(state);
  } else if (name === 'combat') {
    const sera = byName(state, 'Sera');
    const raider = state.units.find((u) => u.name === 'Raider' && u.x === 8 && u.y === 5);
    selectUnit(state, sera);
    state.pendingMove = { unit: sera, stop: { x: sera.x, y: sera.y } };
    sera.moved = true;
    view.attackTiles = attackRangeFrom(state, sera, sera.x, sera.y);
    hoverForecast(state, sera, raider);
    state.cursor = { x: raider.x, y: raider.y };
    state.hover = { x: raider.x, y: raider.y };
    state.floats = [
      { x: raider.x, y: raider.y, text: '-9', kind: 'damage', t: 0.3 },
      { x: 9, y: 4, text: '-8', kind: 'damage', t: 0.5 },
    ];
  } else if (name === 'victory') {
    for (const enemy of state.units.filter((u) => u.side === 'enemy')) {
      enemy.alive = false;
      enemy.hp = 0;
      if (enemy.classKey === 'warden') { enemy.x = 9; enemy.y = 4; }
    }
    const sera = byName(state, 'Sera');
    sera.x = 8; sera.y = 4; sera.hp = 17;
    place(state, 'Tomas', 8, 5, 19);
    place(state, 'Wren', 6, 6, 20);
    place(state, 'Ilya', 7, 3, 12);
    place(state, 'Maren', 6, 4, 22);
    state.turn = 9;
    state.kills = 6;
    state.phase = 'over';
    state.result = 'victory';
    state.banner = 'VICTORY';
    state.bannerT = 0;
    state.log = [
      'Sera hits Ash Warden for 9.',
      'Ash Warden falls!',
      'The Ash Warden falls. The valley is yours!',
    ];
  }
  return view;
}
