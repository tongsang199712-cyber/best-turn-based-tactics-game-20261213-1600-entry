// Boot and the main loop: input paints overlays every frame, movement animates along its path,
// and the enemy phase advances one action at a time so every strike is readable.
// ?seed=N fixes the dice. ?shot=cover|move|combat|victory stages a still for screenshots.

import { createRandom } from './random.js';
import { createState, stepEnemyPhase } from './state.js';
import { createRenderer } from './render.js';
import { createController } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function announce(text) {
  status.textContent = text;
}

function runShot(name) {
  const state = createState(createRandom(seed));
  const view = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, view, 1.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let state = createState(createRandom(seed));
  let controller = null;
  let enemyTimer = 0;

  function restart() {
    state = createState(createRandom(Math.floor(Math.random() * 4294967296)));
    controller = createController(state, { announce, restart, afterAction });
    controller.attach(canvas);
    announce('New battle. Select a blue unit.');
  }

  function afterAction() {
    if (state.phase === 'over') announce(state.result === 'victory' ? 'Victory!' : 'Defeat.');
  }

  restart();
  let last = performance.now();
  let time = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    state.bannerT += dt;
    // Movement animation: ~5 tiles per second along the path.
    if (state.anim) {
      state.anim.t += dt * 5;
      if (state.anim.t >= state.anim.path.length - 1) state.anim.onDone();
    }
    // Floating combat text rises and fades.
    for (const f of state.floats) f.t += dt;
    state.floats = state.floats.filter((f) => f.t < 1.4);
    // Enemy phase: one action every 0.55 s once the previous animation settles.
    if (state.phase === 'enemy' && !state.anim) {
      enemyTimer += dt;
      if (enemyTimer > 0.55) {
        enemyTimer = 0;
        stepEnemyPhase(state, afterAction);
        controller.refreshView();
      }
    } else {
      enemyTimer = 0;
    }
    renderer.draw(state, controller.view, time);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
