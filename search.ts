// search.ts — Kociemba two-phase search, following the structure of the kit's
// own house baseline (cubejs 1.3.2, baselines/two-phase/twophase.mjs), but with
// this solver's own coordinates and pruning tables. Deterministic: fixed node
// budgets only, no clock, no randomness.
//
// Structure:
//   Outer loop: phase-1 depth d1 ascending from its lower bound, while
//     d1 < bestLen (bestLen shrinks as shorter solutions are found).
//   Phase-1 DFS to depth exactly d1 (tracks twist/flip/slice via move tables;
//     no Cubie is mutated). At a leaf in H (twist 0, flip 0, slice 494) whose
//     last move is not a phase-2 move (else the same solution was already
//     found at d1-1), compute the phase-2 coordinates by replaying the
//     phase-1 path on a clone of the input cube, then:
//   Phase-2 loop: d2 from its lower bound (bound2 at the H-state) upward while
//     d1 + d2 < bestLen; for each d2 run a phase-2 DFS to depth d2. The first
//     d2 that works IS the shortest phase-2 length for that H-state.
//   The first solution found is therefore short, and the search keeps
//     improving it until the node budget is spent.
// Move restrictions (both phases): never the same face twice running, and
// opposite faces only in one order (U then D, R then L, F then B) — the two
// orders commute to the same cube, so one suffices. No shortest solution
// contains a same-face pair (it merges into one move), so nothing is lost.
// Phase 1 reaches H (twist 0, flip 0, slice 494); phase 2 solves within H.
// (ud/slice24 transitions are only self-contained inside H, so they are
// computed fresh from a replayed clone at each H-state, never tracked
// through phase 1.)
import {
  Cubie,
  PHASE2_MOVES,
  twistCoord,
  flipCoord,
  sliceCoord,
  slice24Coord,
  cornerPermCoord,
  udEdgePermCoord,
} from './tables.ts';
import type { Tables, Pruning, Pruning2 } from './tables.ts';

export interface SearchContext {
  tables: Tables;
  pruning: Pruning;
  pruning2: Pruning2;
}

export const DEFAULT_NODE_BUDGET = 12000000;

const SOLVED_SLICE = 494;

export class BudgetOut extends Error {}

export interface Counter {
  count: number;
  limit: number;
}

export function makeCounter(limit: number): Counter {
  return { count: 0, limit };
}

function faceOf(m: number): number {
  return Math.floor(m / 3);
}

// True when move m may not follow a move of face prevFace: same face, or the
// opposite face in the order that is skipped (U after D, R after L, F after B).
function blockedAfter(prevFace: number, m: number): boolean {
  if (prevFace < 0) return false;
  const face = faceOf(m);
  return face === prevFace || face === prevFace - 3;
}

function bound1(ctx: SearchContext, slice: number, flip: number, twist: number): number {
  const a = ctx.pruning.sliceFlip[slice * 2048 + flip];
  const b = ctx.pruning.sliceTwist[slice * 2187 + twist];
  return a > b ? a : b;
}

function bound2(ctx: SearchContext, slice24: number, corner: number, ud: number): number {
  const a = ctx.pruning2.sliceCorner[slice24 * 40320 + corner];
  const b = ctx.pruning2.sliceUDEdge[slice24 * 40320 + ud];
  return a > b ? a : b;
}

// Phase-2 DFS to depth `depth` (remaining). `path` accumulates the phase-2
// moves (push/pop). Returns true on the first solution found (length <= depth).
function dfs2(
  slice24: number,
  corner: number,
  ud: number,
  depth: number,
  prevFace: number,
  ctx: SearchContext,
  counter: Counter,
  path: number[],
): boolean {
  counter.count++;
  if (counter.count > counter.limit) throw new BudgetOut();
  if (bound2(ctx, slice24, corner, ud) > depth) return false;
  if (slice24 === 0 && corner === 0 && ud === 0) return true;
  if (depth === 0) return false;
  for (let i = 0; i < PHASE2_MOVES.length; i++) {
    const m = PHASE2_MOVES[i];
    if (blockedAfter(prevFace, m)) continue;
    const nSlice24 = ctx.tables.sliceEdgeMove[slice24 * 18 + m];
    const nCorner = ctx.tables.cornerMove[corner * 18 + m];
    const nUd = ctx.tables.udEdgeMove[ud * 18 + m];
    path.push(m);
    if (dfs2(nSlice24, nCorner, nUd, depth - 1, faceOf(m), ctx, counter, path)) return true;
    path.pop();
  }
  return false;
}

export interface SolveStats {
  moves: number[];
  nodes: number;
  budgetOut: boolean;
}

// Solve as short as possible within nodeBudget. Returns [] only if no solution
// <= 22 could be found at all (should not happen for a valid cube).
export function solveCube(cube: Cubie, ctx: SearchContext, nodeBudget: number): number[] {
  return solveCubeWithStats(cube, ctx, nodeBudget).moves;
}

export function solveCubeWithStats(cube: Cubie, ctx: SearchContext, nodeBudget: number): SolveStats {
  const counter = makeCounter(nodeBudget);
  const twist0 = twistCoord(cube);
  const flip0 = flipCoord(cube);
  const slice0 = sliceCoord(cube);
  const t0 = bound1(ctx, slice0, flip0, twist0);

  // Edge case (DeepSeek ronde 2): a cube that is already solved needs no
  // search — return the empty solution at once, so main.ts writes an empty
  // solution.txt. The checker accepts it as 0 moves: its parseMoves('') is []
  // and an empty move list on a solved cube earns full points (share = 1).
  if (twist0 === 0 && flip0 === 0 && slice0 === SOLVED_SLICE
    && slice24Coord(cube) === 0 && cornerPermCoord(cube) === 0 && udEdgePermCoord(cube) === 0) {
    return { moves: [], nodes: 0, budgetOut: false };
  }

  let best: number[] | null = null;
  let bestLen = 23; // maxLength 22 + 1
  const path1: number[] = [];

  // Try phase 2 from the H-state reached by path1 (length d1). Updates best/bestLen.
  function tryPhase2(d1: number): void {
    // Replay the phase-1 path on a clone to get the phase-2 coordinates.
    const c = cube.clone();
    for (const m of path1) c.applyMove(m);
    const s24 = slice24Coord(c);
    const crn = cornerPermCoord(c);
    const ud = udEdgePermCoord(c);
    const d2min = bound2(ctx, s24, crn, ud);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      const path2: number[] = [];
      if (dfs2(s24, crn, ud, d2, -1, ctx, counter, path2)) {
        best = [...path1, ...path2];
        bestLen = d1 + path2.length;
        return;
      }
    }
  }

  // Phase-1 DFS to depth exactly `depth` (counts down). Tracks twist/flip/slice.
  function dfs1(
    twist: number,
    flip: number,
    slice: number,
    depth: number,
    prevFace: number,
  ): void {
    counter.count++;
    if (counter.count > counter.limit) throw new BudgetOut();
    if (bound1(ctx, slice, flip, twist) > depth) return;
    if (depth === 0) {
      if (twist !== 0 || flip !== 0 || slice !== SOLVED_SLICE) return;
      const d1 = path1.length;
      // If the last phase-1 move is itself a phase-2 move, the state before
      // it was already in H (phase-2 moves preserve H), so this solution was
      // already found at d1-1; skip the duplicate.
      if (d1 > 0 && PHASE2_MOVES.includes(path1[d1 - 1])) return;
      tryPhase2(d1);
      return;
    }
    for (let m = 0; m < 18; m++) {
      if (blockedAfter(prevFace, m)) continue;
      const nTwist = ctx.tables.twistMove[twist * 18 + m];
      const nFlip = ctx.tables.flipMove[flip * 18 + m];
      const nSlice = ctx.tables.sliceMove[slice * 18 + m];
      path1.push(m);
      dfs1(nTwist, nFlip, nSlice, depth - 1, faceOf(m));
      path1.pop();
    }
  }

  let budgetOut = false;
  try {
    for (let d1 = t0; d1 < bestLen; d1++) {
      path1.length = 0;
      dfs1(twist0, flip0, slice0, d1, -1);
    }
  } catch (e) {
    if (e instanceof BudgetOut) budgetOut = true;
    else throw e;
  }
  return { moves: best ?? [], nodes: counter.count, budgetOut };
}
