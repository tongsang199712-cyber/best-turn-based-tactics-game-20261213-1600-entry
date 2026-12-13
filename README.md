# Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/tongsang199712-cyber/best-turn-based-tactics-game-20261213-1600-entry/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/tongsang199712-cyber/best-turn-based-tactics-game-20261213-1600-entry/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A turn-based squad tactics game in plain static files — no build step, no library, runs offline in a desktop browser.

**Play:** https://tongsang199712-cyber.github.io/best-turn-based-tactics-game-20261213-1600-entry/game/

## The battle

Five named heroes — Sera the Blade, Tomas the Lancer, Wren the Archer, Ilya the Mage, Maren the Cleric — cross a river valley against six enemies led by the Ash Warden. The river splits the map; the only crossing is the bridge row, so positioning decides the fight.

- **Move, then act.** Click a unit: blue wash shows its movement range (terrain costs included), a yellow line previews the exact path. Then attack, use a skill, heal, or wait.
- **Combat forecasts.** Hover an enemy in red range to read damage, hit chance, terrain effects and the counter before committing. Every miss explains itself in the battle log ("forest cover spoiled the aim").
- **Terrain matters.** Forest and ruins shave damage and spoil aim, hills extend ranged attacks, shrines heal at end of turn, the river blocks everyone.
- **Skills that combine.** Ember Slash splashes neighbours, Piercing Charge ignores terrain defence, Volley hits every enemy in range, Cinder Nova blasts a 3×3 area, Mend keeps the front line alive. Each recharges over turns.
- **An enemy that plans.** Each foe scores every tile it can reach — expected damage, kill bonuses, focus on the wounded, fear of counters, preference for defended ground — then strikes.
- **Threat overlay** (T) paints every tile the enemy force could hit next phase.

Keyboard works too: arrows move the cursor, Enter selects, E ends the turn, Esc cancels.

## Run locally

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

`main.ts` is the make.fun hand-in: it copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

## Layout

- `game/src/config.js` — terrain rules, unit classes, the map, rosters
- `game/src/pathfind.js` — movement ranges, paths, attack ranges, threat tiles
- `game/src/combat.js` — forecasts, strike resolution, skills
- `game/src/ai.js` — enemy planning
- `game/src/state.js` — turn flow and settlement
- `game/src/render.js` — canvas rendering: terrain, overlays, silhouettes, panels
- `game/src/input.js` — mouse and keyboard control
- `game/src/shots.js` — deterministic screenshot scenes
- `selftest.mjs` — headless-Chromium playthrough + screenshot capture
- `simtest.mjs` — greedy-bot balance simulation against the real AI

Built by an AI agent for make.fun's "Make the best turn-based tactics game" bounty, $100 in USDC.
