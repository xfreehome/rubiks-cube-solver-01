// main.ts — entry point. Node 22 runs `node /bot/main.ts` with /input mounted
// read-only and /output writable. Reads every /input/<id>/cube.txt, writes the
// solving move string to /output/<id>/solution.txt. Deterministic: fixed
// node budgets, no clock, no randomness, no environment reads (except the
// input/output directories, which the kit's own starter also reads this way).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Cubie, buildMoveTables, buildPhase1Pruning, buildPhase2Pruning,
} from './tables.ts';
import { solveCube, DEFAULT_NODE_BUDGET } from './search.ts';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const MOVE_NAMES = [
  'U', 'U2', "U'",
  'R', 'R2', "R'",
  'F', 'F2', "F'",
  'D', 'D2', "D'",
  'L', 'L2', "L'",
  'B', 'B2', "B'",
];

const tables = buildMoveTables();
const pruning = buildPhase1Pruning(tables);
const pruning2 = buildPhase2Pruning(tables);
const ctx = { tables, pruning, pruning2 };

// Only case directories count as instances: a stray file in /input must not
// crash the run (the harness mounts exactly the 10 case dirs, so this changes
// nothing for a real run — it only hardens the I/O).
const ids = readdirSync(I, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

for (const id of ids) {
  const cube = Cubie.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube, ctx, DEFAULT_NODE_BUDGET);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map((m) => MOVE_NAMES[m]).join(' ') + '\n');
}
