// Emberfall Tactics — shared constants: board size, terrain rules, unit classes and the map.
// Every rule the other modules need lives here so balance changes happen in one place.

export const COLS = 12;
export const ROWS = 9;

// Terrain: moveCost = movement points to enter; def = damage shaved off attacks against a unit
// standing here; avoid = hit-chance penalty for attackers; rangeBonus extends ranged attacks.
export const TERRAIN = {
  '.': { name: 'Plain', moveCost: 1, def: 0, avoid: 0, rangeBonus: 0, heal: 0 },
  'F': { name: 'Forest', moveCost: 2, def: 2, avoid: 15, rangeBonus: 0, heal: 0 },
  'H': { name: 'Hill', moveCost: 2, def: 1, avoid: 10, rangeBonus: 1, heal: 0 },
  'W': { name: 'River', moveCost: 99, def: 0, avoid: 0, rangeBonus: 0, heal: 0 },
  '+': { name: 'Shrine', moveCost: 1, def: 1, avoid: 5, rangeBonus: 0, heal: 4 },
  'R': { name: 'Ruins', moveCost: 2, def: 3, avoid: 10, rangeBonus: 0, heal: 0 },
};

// The battlefield: a river splits the map, one bridge in the middle, forests and ruins to hold.
export const MAP_ROWS = [
  '....F..W..F.',
  '.R..F..W.R..',
  '....F..W....',
  '..H....W..H.',
  '.......W....',
  '....F.....F.',
  '.R..F..W.R..',
  '....+..W..+.',
  '....F..W..F.',
];

// Unit classes. range is [min, max] Manhattan distance. skill: name, cooldown in turns, blurb.
export const CLASSES = {
  blade: {
    name: 'Blade', hp: 32, atk: 12, def: 4, move: 5, range: [1, 1], hit: 90,
    skill: { name: 'Ember Slash', cooldown: 3, blurb: 'Strike for +6 damage and splash 4 to neighbours.' },
    glyph: 'sword',
  },
  lancer: {
    name: 'Lancer', hp: 26, atk: 10, def: 3, move: 6, range: [1, 2], hit: 85,
    skill: { name: 'Piercing Charge', cooldown: 3, blurb: 'Attack that ignores terrain defence.' },
    glyph: 'lance',
  },
  archer: {
    name: 'Archer', hp: 21, atk: 10, def: 1, move: 5, range: [2, 3], hit: 85,
    skill: { name: 'Volley', cooldown: 4, blurb: 'Hit every enemy in range for 6 damage.' },
    glyph: 'bow',
  },
  mage: {
    name: 'Mage', hp: 19, atk: 13, def: 1, move: 4, range: [1, 2], hit: 80,
    skill: { name: 'Cinder Nova', cooldown: 4, blurb: 'Blast a 3x3 area for 8 damage.' },
    glyph: 'orb',
  },
  cleric: {
    name: 'Cleric', hp: 24, atk: 6, def: 2, move: 5, range: [1, 1], hit: 85,
    skill: { name: 'Mend', cooldown: 2, blurb: 'Heal an ally in range 2 for 14 HP.' },
    glyph: 'cross',
  },
  raider: {
    name: 'Raider', hp: 22, atk: 8, def: 2, move: 5, range: [1, 1], hit: 80,
    skill: null, glyph: 'axe',
  },
  brute: {
    name: 'Brute', hp: 32, atk: 11, def: 3, move: 4, range: [1, 1], hit: 75,
    skill: null, glyph: 'maul',
  },
  hexer: {
    name: 'Hexer', hp: 17, atk: 9, def: 1, move: 4, range: [1, 2], hit: 75,
    skill: null, glyph: 'hex',
  },
  warden: {
    name: 'Ash Warden', hp: 44, atk: 12, def: 4, move: 4, range: [1, 2], hit: 80,
    skill: null, glyph: 'crown',
  },
};

// Starting rosters: [classKey, col, row, display name].
export const PLAYER_ROSTER = [
  ['blade', 1, 4, 'Sera'],
  ['lancer', 1, 2, 'Tomas'],
  ['archer', 0, 6, 'Wren'],
  ['mage', 0, 3, 'Ilya'],
  ['cleric', 1, 6, 'Maren'],
];

export const ENEMY_ROSTER = [
  ['raider', 9, 2, 'Raider'],
  ['raider', 10, 5, 'Raider'],
  ['brute', 9, 6, 'Brute'],
  ['hexer', 10, 3, 'Hexer'],
  ['raider', 8, 7, 'Raider'],
  ['warden', 11, 4, 'Ash Warden'],
];
