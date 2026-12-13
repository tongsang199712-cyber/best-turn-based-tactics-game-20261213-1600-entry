// Headless balance sim: a greedy player (best expected-damage move+attack, heal when hurt)
// plays full battles against the real enemy AI through the real state module.
import { createRandom } from './game/src/random.js';
import { createState, selectUnit, availableActions, doAttack, doSkill, doWait, endPlayerPhase, stepEnemyPhase, living } from './game/src/state.js';
import { movementRange, targetsFrom } from './game/src/pathfind.js';
import { forecastAttack } from './game/src/combat.js';

function playBattle(seed) {
  const state = createState(createRandom(seed));
  let guard = 0;
  while (state.phase !== 'over' && guard < 200) {
    guard += 1;
    for (const unit of living(state, 'player')) {
      if (state.phase === 'over') break;
      if (unit.acted) continue;
      selectUnit(state, unit);
      // Cleric heals the most wounded ally in reach first.
      if (unit.classKey === 'cleric' && unit.cooldown <= 0) {
        const hurt = living(state, 'player').filter((u) => u.hp < u.maxHp - 6);
        if (hurt.length) {
          unit.x = unit.x; unit.moved = true; state.pendingMove = { unit, stop: { x: unit.x, y: unit.y } };
          const acts = availableActions(state, unit);
          if (acts.skillTargets.length) { doSkill(state, unit, acts.skillTargets[0]); continue; }
        }
      }
      // Best stop+target by expected damage, else advance toward nearest enemy.
      let best = null;
      for (const stop of movementRange(state, unit).values()) {
        for (const target of targetsFrom(state, unit, stop.x, stop.y)) {
          const fc = forecastAttack(state, { ...unit, x: stop.x, y: stop.y }, target);
          const score = (fc.damage * fc.hitChance) / 100 + (fc.damage >= target.hp ? 10 : 0);
          if (!best || score > best.score) best = { stop, target, score };
        }
      }
      if (best) {
        unit.x = best.stop.x; unit.y = best.stop.y; unit.moved = true;
        state.pendingMove = { unit, stop: best.stop };
        if (unit.skill && unit.cooldown <= 0 && (unit.classKey === 'mage' || unit.classKey === 'archer')) {
          doSkill(state, unit, unit.classKey === 'mage' ? { x: best.target.x, y: best.target.y } : null);
        } else {
          doAttack(state, unit, best.target);
        }
      } else {
        const foes = living(state, 'enemy');
        let bestStop = null; let bestDist = Infinity;
        for (const stop of movementRange(state, unit).values()) {
          const d = Math.min(...foes.map((f) => Math.abs(f.x - stop.x) + Math.abs(f.y - stop.y)));
          if (d < bestDist) { bestDist = d; bestStop = stop; }
        }
        unit.x = bestStop.x; unit.y = bestStop.y; unit.moved = true;
        state.pendingMove = { unit, stop: bestStop };
        doWait(state, unit);
      }
    }
    if (state.phase === 'over') break;
    endPlayerPhase(state);
    let steps = 0;
    while (state.phase === 'enemy' && steps < 30) {
      steps += 1;
      const progressed = stepEnemyPhase(state, null);
      if (state.anim) state.anim.onDone();
      if (!progressed) break;
    }
  }
  return { result: state.result, turn: state.turn, kills: state.kills, survivors: living(state, 'player').length };
}

let wins = 0;
for (const seed of [1, 7, 42, 99, 1234, 2026, 555, 31337]) {
  const r = playBattle(seed);
  console.log(`seed ${seed}: ${r.result} on turn ${r.turn}, kills ${r.kills}, survivors ${r.survivors}`);
  if (r.result === 'victory') wins += 1;
}
console.log(`greedy player wins ${wins}/8`);
if (wins === 0) process.exitCode = 1;
