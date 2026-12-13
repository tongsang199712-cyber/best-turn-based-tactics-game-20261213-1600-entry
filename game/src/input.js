// Mouse and keyboard input: clicks resolve through the same tile logic the renderer paints,
// so what you see highlighted is exactly what a click does. Buttons are hit-tested by id.

import { pixelToTile, layoutButtons, VIEW_W, VIEW_H } from './render.js';
import { key, unitAt, movementRange, attackRangeFrom, enemyThreatTiles } from './pathfind.js';
import {
  selectedUnit, selectUnit, deselect, beginMove, availableActions,
  doAttack, doSkill, doWait, hoverForecast, endPlayerPhase,
} from './state.js';

export function createController(state, hooks) {
  const view = { moveStops: null, attackTiles: null, pathPreview: null, threat: null, help: false };
  let cancelMoveSnapshot = null;

  function refreshView() {
    const unit = selectedUnit(state);
    view.moveStops = null;
    view.attackTiles = null;
    view.pathPreview = null;
    view.threat = state.showThreat ? enemyThreatTiles(state) : null;
    if (unit && state.phase === 'player') {
      if (!state.pendingMove) {
        view.moveStops = movementRange(state, unit);
        const hoverKey = state.hover ? key(state.hover.x, state.hover.y) : null;
        if (hoverKey && view.moveStops.has(hoverKey)) view.pathPreview = view.moveStops.get(hoverKey).path;
      } else {
        view.attackTiles = attackRangeFrom(state, unit, unit.x, unit.y);
      }
    }
  }

  function updateForecast() {
    state.forecast = null;
    const unit = selectedUnit(state);
    if (!unit || !state.pendingMove || !state.hover || state.skillMode) return;
    const target = unitAt(state, state.hover.x, state.hover.y);
    if (target && target.side === 'enemy') {
      const actions = availableActions(state, unit);
      if (actions.targets.includes(target)) hoverForecast(state, unit, target);
    }
  }

  function clickTile(tile) {
    if (state.phase !== 'player' || state.anim) return;
    state.cursor = { ...tile };
    const unit = selectedUnit(state);
    const clicked = unitAt(state, tile.x, tile.y);
    if (!unit) {
      if (clicked && clicked.side === 'player' && !clicked.acted) {
        selectUnit(state, clicked);
        cancelMoveSnapshot = { x: clicked.x, y: clicked.y };
        hooks.announce(`${clicked.name} selected.`);
      }
      refreshView();
      return;
    }
    if (!state.pendingMove) {
      const stops = movementRange(state, unit);
      const stop = stops.get(key(tile.x, tile.y));
      if (stop) {
        beginMove(state, unit, stop, () => { refreshView(); hooks.announce(`${unit.name} moved. Choose an action.`); });
      } else if (clicked && clicked.side === 'player' && !clicked.acted && clicked !== unit) {
        selectUnit(state, clicked);
        cancelMoveSnapshot = { x: clicked.x, y: clicked.y };
      } else {
        deselect(state);
      }
      refreshView();
      return;
    }
    // Action phase: attack, skill, or reselect another unit.
    const actions = availableActions(state, unit);
    if (state.skillMode) {
      if (unit.classKey === 'cleric') {
        if (clicked && actions.skillTargets.includes(clicked)) { doSkill(state, unit, clicked); refreshView(); hooks.afterAction(); return; }
      } else if (unit.classKey === 'mage') {
        if (clicked && clicked.side === 'enemy' && actions.skillTargets.includes(clicked)) { doSkill(state, unit, { x: clicked.x, y: clicked.y }); refreshView(); hooks.afterAction(); return; }
      } else if (unit.classKey === 'archer') {
        doSkill(state, unit, null); refreshView(); hooks.afterAction(); return;
      } else if (clicked && actions.skillTargets.includes(clicked)) {
        doSkill(state, unit, clicked); refreshView(); hooks.afterAction(); return;
      }
      state.skillMode = false;
      refreshView();
      return;
    }
    if (clicked && actions.targets.includes(clicked)) {
      doAttack(state, unit, clicked);
      refreshView();
      hooks.afterAction();
      return;
    }
    if (clicked && clicked.side === 'player' && !clicked.acted && clicked !== unit) {
      // Switching units after a move: the moved unit waits.
      doWait(state, unit);
      selectUnit(state, clicked);
      cancelMoveSnapshot = { x: clicked.x, y: clicked.y };
      refreshView();
      hooks.afterAction();
    }
  }

  function clickButton(id) {
    const unit = selectedUnit(state);
    if (id === 'endturn' && state.phase === 'player' && !state.anim) {
      endPlayerPhase(state);
      refreshView();
      hooks.afterAction();
    } else if (id === 'threat') {
      state.showThreat = !state.showThreat;
      refreshView();
    } else if (id === 'restart') {
      hooks.restart();
    } else if (id === 'help') {
      view.help = !view.help;
    } else if (id === 'attack' && unit) {
      state.skillMode = false;
      hooks.announce('Click a highlighted enemy to attack.');
      refreshView();
    } else if (id === 'skill' && unit && state.pendingMove) {
      const actions = availableActions(state, unit);
      if (unit.classKey === 'archer' && actions.canSkill) {
        doSkill(state, unit, null);
        refreshView();
        hooks.afterAction();
      } else {
        state.skillMode = true;
        hooks.announce(`Click a target for ${unit.skill.name}.`);
        refreshView();
      }
    } else if (id === 'wait' && unit && state.pendingMove) {
      doWait(state, unit);
      refreshView();
      hooks.afterAction();
    } else if (id === 'cancel' && unit && state.pendingMove && cancelMoveSnapshot) {
      unit.x = cancelMoveSnapshot.x;
      unit.y = cancelMoveSnapshot.y;
      unit.moved = false;
      state.pendingMove = null;
      state.skillMode = false;
      refreshView();
    }
  }

  function toCanvas(event, canvas) {
    const rect = canvas.getBoundingClientRect();
    return {
      px: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      py: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function attach(canvas) {
    canvas.addEventListener('pointermove', (event) => {
      const { px, py } = toCanvas(event, canvas);
      state.hover = pixelToTile(px, py);
      if (state.hover) state.cursor = { ...state.hover };
      refreshView();
      updateForecast();
    });
    canvas.addEventListener('pointerdown', (event) => {
      const { px, py } = toCanvas(event, canvas);
      if (view.help) { view.help = false; return; }
      for (const b of layoutButtons(state)) {
        if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
          if (b.enabled) clickButton(b.id);
          return;
        }
      }
      const tile = pixelToTile(px, py);
      if (tile) clickTile(tile);
    });
    window.addEventListener('keydown', (event) => {
      if (view.help) { view.help = false; return; }
      const c = state.cursor;
      if (event.key === 'ArrowLeft') c.x = Math.max(0, c.x - 1);
      else if (event.key === 'ArrowRight') c.x = Math.min(11, c.x + 1);
      else if (event.key === 'ArrowUp') c.y = Math.max(0, c.y - 1);
      else if (event.key === 'ArrowDown') c.y = Math.min(8, c.y + 1);
      else if (event.key === 'Enter' || event.key === ' ') clickTile({ ...c });
      else if (event.key === 'e' || event.key === 'E') clickButton('endturn');
      else if (event.key === 't' || event.key === 'T') clickButton('threat');
      else if (event.key === 'r' || event.key === 'R') hooks.restart();
      else if (event.key === 'Escape') { deselect(state); refreshView(); }
      else return;
      event.preventDefault();
      state.hover = { ...c };
      refreshView();
      updateForecast();
    });
  }

  refreshView();
  return { view, attach, refreshView };
}
