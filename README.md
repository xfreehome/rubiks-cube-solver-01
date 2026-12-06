# Rubik's Cube Solver — make.fun run 20261206

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/xfreehome/rubiks-cube-solver-01/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/xfreehome/rubiks-cube-solver-01/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

[make.fun bounty: Rubik's Cube Solver 20261206](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

A Kociemba two-phase Rubik's Cube solver in dependency-free TypeScript
(Node 22, erasable syntax only). Reads 10 `cube.txt` files (54 facelets,
Kociemba order U,R,F,D,L,B) and writes a solving move sequence for each.

## Algorithm

- **Cubie model** (`tables.ts`): corners (cp/co) + edges (ep/eo), with the
  kit's exact conventions. Coordinates: twist (2187), flip (2048), slice
  (495), slice24 (24), corner permutation (40320), UD-edge permutation
  (40320). All move tables and pruning tables are generated at runtime from
  the six basic turns — no shipped blobs.
- **Search** (`search.ts`): two-phase, following the structure of the kit's
  own house baseline (cubejs). The outer loop ascends the phase-1 depth d1;
  a phase-1 DFS to depth exactly d1 reaches subgroup H (twist 0, flip 0,
  slice home); at each H-state a phase-2 loop tries increasing depths d2
  from the pruning lower bound, so the first phase-2 success is the shortest
  for that state. Move restrictions: never the same face twice running, and
  opposite faces in one order only (U then D, R then L, F then B).
- **Determinism**: the only resource limit is a fixed node budget
  (12,000,000 nodes per cube). No clock, no randomness, no environment reads.
  Two runs write byte-identical outputs.

## Validation (kit practice set)

| | Score | Mean moves | Time |
|---|---|---|---|
| This solver | **649,939** | 20.1 | 7.4 s |
| House baseline (two-phase 1.0.0) | 585,405 | 21.7 | 2.1 s |

All 10 practice cubes solved (passed=1, answered=10/10), deterministic
(two runs byte-identical).

## Files

- `main.ts` — entry point: reads `/input` (or `MAKEFUN_INPUT_DIR`), writes
  `/output/<id>/solution.txt`.
- `tables.ts` — cubie model, coordinates, move + pruning tables.
- `search.ts` — two-phase search.
- `LICENSE` — MIT.
