// Grid queries: movement range (Dijkstra over terrain costs), shortest paths and attack ranges.
// Units block tiles: allies can be passed through, enemies cannot; nobody may stop on a unit.

import { COLS, ROWS, TERRAIN } from './config.js';

export function key(x, y) {
  return `${x},${y}`;
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

export function terrainAt(state, x, y) {
  return TERRAIN[state.map[y][x]];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** Every tile `unit` can stop on this turn, with the cost and a path to it. */
export function movementRange(state, unit) {
  const dist = new Map();
  const prev = new Map();
  const start = key(unit.x, unit.y);
  dist.set(start, 0);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).moveCost;
      if (step >= 99) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (cost < (dist.get(k) ?? Infinity)) {
        dist.set(k, cost);
        prev.set(k, key(cur.x, cur.y));
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  const stops = new Map();
  for (const [k, cost] of dist) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(state, x, y);
    if (occupant && occupant !== unit) continue;
    const path = [];
    let cursor = k;
    while (cursor) {
      const [px, py] = cursor.split(',').map(Number);
      path.unshift({ x: px, y: py });
      cursor = prev.get(cursor);
    }
    stops.set(k, { x, y, cost, path });
  }
  return stops;
}

/** The unit's weapon reach from a tile, including a hill's range bonus for ranged classes. */
export function attackRangeFrom(state, unit, fromX, fromY) {
  const [min, max] = unit.range;
  const bonus = max > 1 ? terrainAt(state, fromX, fromY).rangeBonus : 0;
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - fromX) + Math.abs(y - fromY);
      if (d >= min && d <= max + bonus) tiles.push({ x, y });
    }
  }
  return tiles;
}

/** Every enemy `unit` could attack if it stood on (fromX, fromY). */
export function targetsFrom(state, unit, fromX, fromY) {
  const reach = new Set(attackRangeFrom(state, unit, fromX, fromY).map((t) => key(t.x, t.y)));
  return state.units.filter(
    (u) => u.alive && u.side !== unit.side && reach.has(key(u.x, u.y)),
  );
}

/** The full threat picture: every tile any living enemy could strike next enemy phase. */
export function enemyThreatTiles(state) {
  const threat = new Set();
  for (const enemy of state.units.filter((u) => u.alive && u.side === 'enemy')) {
    for (const stop of movementRange(state, enemy).values()) {
      for (const t of attackRangeFrom(state, enemy, stop.x, stop.y)) threat.add(key(t.x, t.y));
    }
  }
  return threat;
}
