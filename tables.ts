// tables.ts — cubie model, coordinates, move tables and pruning tables for the
// Kociemba two-phase solver. All tables are generated at runtime from the six
// basic face turns; no precomputed data is shipped. Deterministic, no clock,
// no randomness. Conventions match the kit's generator/subject/cube.mjs exactly
// (corners URF,UFL,ULB,UBR,DFR,DLF,DBL,DRB; edges UR,UF,UL,UB,DR,DF,DL,DB,
// FR,FL,BL,BR; facelet string Kociemba U,R,F,D,L,B).

export const N_TWIST = 2187; // 3^7
export const N_FLIP = 2048; // 2^11
export const N_SLICE = 495; // C(12,4)
export const N_CORNERS = 40320; // 8!
export const N_SLICE24 = 24; // 4!

export const MOVE_NAMES: string[] = [
  'U', 'U2', "U'",
  'R', 'R2', "R'",
  'F', 'F2', "F'",
  'D', 'D2', "D'",
  'L', 'L2', "L'",
  'B', 'B2', "B'",
];

// The six clockwise face turns, in face order U,R,F,D,L,B. After the move, the
// cubie now at position i came from old position cp[i], its orientation changed
// by co[i] (corners, mod 3) / eo[i] (edges, mod 2). Same data as the kit's
// cube.mjs BASIC (the subject's move definitions).
const BASIC: Array<{ cp: number[]; co: number[]; ep: number[]; eo: number[] }> = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

// Facelet indices (0-based) of each corner / edge, in the order above.
// Face offsets: U=0, R=9, F=18, D=27, L=36, B=45; facelet n is offset+n-1.
const CORNER_FACELETS: number[][] = [
  [8, 9, 20], // URF: U9, R1, F3
  [6, 18, 38], // UFL: U7, F1, L3
  [0, 36, 47], // ULB: U1, L1, B3
  [2, 45, 11], // UBR: U3, B1, R3
  [29, 26, 15], // DFR: D3, F9, R7
  [27, 44, 24], // DLF: D1, L9, F7
  [33, 53, 42], // DBL: D7, B9, L7
  [35, 17, 51], // DRB: D9, R9, B7
];
const EDGE_FACELETS: number[][] = [
  [5, 10], // UR: U6, R2
  [7, 19], // UF: U8, F2
  [3, 37], // UL: U4, L2
  [1, 46], // UB: U2, B2
  [32, 16], // DR: D6, R8
  [28, 25], // DF: D2, F8
  [30, 43], // DL: D4, L8
  [34, 52], // DB: D8, B8
  [23, 12], // FR: F6, R4
  [21, 41], // FL: F4, L6
  [50, 39], // BL: B6, L4
  [48, 14], // BR: B4, R6
];
const CORNER_COLORS: string[][] = [
  ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
  ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B'],
];
const EDGE_COLORS: string[][] = [
  ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'],
  ['D', 'R'], ['D', 'F'], ['D', 'L'], ['D', 'B'],
  ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
];

export class Cubie {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
  constructor(cp?: number[], co?: number[], ep?: number[], eo?: number[]) {
    this.cp = cp ? cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = co ? co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = ep ? ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = eo ? eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  static solved(): Cubie { return new Cubie(); }
  clone(): Cubie { return new Cubie(this.cp, this.co, this.ep, this.eo); }

  static fromFacelets(s: string): Cubie | null {
    if (s.length !== 54) return null;
    const f = s.split('');
    const count: Record<string, number> = {};
    for (let i = 0; i < 54; i++) {
      const ch = f[i];
      if ('URFDLB'.indexOf(ch) < 0) return null;
      count[ch] = (count[ch] || 0) + 1;
    }
    for (const c of 'URFDLB') if (count[c] !== 9) return null;
    const cp = new Array(8);
    const co = new Array(8);
    const ep = new Array(12);
    const eo = new Array(12);
    for (let i = 0; i < 8; i++) {
      const cols = CORNER_FACELETS[i].map((idx) => f[idx]);
      let found = false;
      for (let j = 0; j < 8 && !found; j++) {
        for (let ori = 0; ori < 3; ori++) {
          if (cols[0] === CORNER_COLORS[j][ori] &&
              cols[1] === CORNER_COLORS[j][(ori + 1) % 3] &&
              cols[2] === CORNER_COLORS[j][(ori + 2) % 3]) {
            // The rotation found here counts the twist in the opposite direction
            // from the kit's co convention (verified against kit Cube: kit co =
            // (3 - ori) % 3). cp/co/ep/eo then match the kit exactly.
            cp[i] = j; co[i] = (3 - ori) % 3; found = true; break;
          }
        }
      }
      if (!found) return null;
    }
    for (let i = 0; i < 12; i++) {
      const cols = EDGE_FACELETS[i].map((idx) => f[idx]);
      let found = false;
      for (let j = 0; j < 12 && !found; j++) {
        for (let ori = 0; ori < 2; ori++) {
          if (cols[0] === EDGE_COLORS[j][ori] && cols[1] === EDGE_COLORS[j][1 - ori]) {
            ep[i] = j; eo[i] = ori; found = true; break;
          }
        }
      }
      if (!found) return null;
    }
    return new Cubie(cp, co, ep, eo);
  }

  applyMove(m: number): void {
    const face = Math.floor(m / 3);
    const power = (m % 3) + 1;
    for (let p = 0; p < power; p++) this.multiply(BASIC[face]);
  }

  private multiply(b: { cp: number[]; co: number[]; ep: number[]; eo: number[] }): void {
    const ncp = new Array(8);
    const nco = new Array(8);
    const nep = new Array(12);
    const neo = new Array(12);
    for (let i = 0; i < 8; i++) {
      const idx = b.cp[i];
      ncp[i] = this.cp[idx];
      nco[i] = (this.co[idx] + b.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      const idx = b.ep[i];
      nep[i] = this.ep[idx];
      neo[i] = this.eo[idx] ^ b.eo[i];
    }
    this.cp = ncp; this.co = nco; this.ep = nep; this.eo = neo;
  }
}

// ---- Coordinates (all standard; solved state: twist 0, flip 0, corner 0, udEdge 0,
// slice24 0, slice 494 — the slice combination {8,9,10,11} is the last in colex order). ----

export function twistCoord(c: Cubie): number {
  let r = 0;
  for (let i = 0; i < 7; i++) r = r * 3 + c.co[i];
  return r;
}

export function flipCoord(c: Cubie): number {
  let r = 0;
  for (let i = 0; i < 11; i++) r = r * 2 + c.eo[i];
  return r;
}

export function combination(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  if (r === 0 || r === n) return 1;
  if (r > n - r) r = n - r;
  let ans = 1;
  for (let i = 1; i <= r; i++) ans = (ans * (n - i + 1)) / i;
  return ans;
}

// Combination index of the 4 E-slice edges (values 8..11) among the 12 edge
// positions, colex ranking: scanning positions from 11 down, add C(i, r) for each
// slice edge found (r = remaining slice edges to place). Solved = 494.
export function sliceCoord(c: Cubie): number {
  let a = 0;
  let r = 4;
  for (let i = 11; i >= 0; i--) {
    if (c.ep[i] >= 8) {
      a += combination(i, r);
      r--;
    }
  }
  return a;
}

// Factorial (Lehmer) rank of a permutation. digit[i] = perm[i] - #{j<i: perm[j] < perm[i]}.
function lehmerRank(perm: number[]): number {
  let code = 0;
  const n = perm.length;
  for (let i = 0; i < n; i++) {
    let smallerBefore = 0;
    for (let j = 0; j < i; j++) if (perm[j] < perm[i]) smallerBefore++;
    code = code * (n - i) + (perm[i] - smallerBefore);
  }
  return code;
}

// Permutation of the 4 slice edges (values 8..11) in position order, 0..23.
export function slice24Coord(c: Cubie): number {
  const perm: number[] = [];
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) perm.push(c.ep[i] - 8);
  return lehmerRank(perm);
}

// Corner permutation, 0..40319.
export function cornerPermCoord(c: Cubie): number {
  return lehmerRank(c.cp);
}

// Permutation of the 8 non-slice edges (values 0..7) in position order, 0..40319.
export function udEdgePermCoord(c: Cubie): number {
  const perm: number[] = [];
  for (let i = 0; i < 12; i++) if (c.ep[i] < 8) perm.push(c.ep[i]);
  return lehmerRank(perm);
}

// ---- Inverse mappings: coordinate -> representative cubie (for table building). ----

// Decode a Lehmer rank into a permutation of 0..n-1.
function unlehmer(code: number, n: number): number[] {
  const digits = new Array(n);
  let v = code;
  for (let i = n - 1; i >= 0; i--) {
    digits[i] = v % (n - i);
    v = Math.floor(v / (n - i));
  }
  const perm = new Array(n);
  const used = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    let count = digits[i];
    for (let j = 0; j < n; j++) {
      if (!used[j]) {
        if (count === 0) { perm[i] = j; used[j] = true; break; }
        count--;
      }
    }
  }
  return perm;
}

function setTwist(c: Cubie, val: number): void {
  let v = val;
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    c.co[i] = v % 3;
    sum += c.co[i];
    v = Math.floor(v / 3);
  }
  c.co[7] = (3 - (sum % 3)) % 3;
}

function setFlip(c: Cubie, val: number): void {
  let v = val;
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    c.eo[i] = v % 2;
    sum += c.eo[i];
    v = Math.floor(v / 2);
  }
  c.eo[11] = sum % 2;
}

// Set the SET of slice positions from a combination index (inverse of sliceCoord).
function setSlice(c: Cubie, val: number): void {
  let a = val;
  let r = 4;
  const pos: number[] = [];
  for (let i = 11; i >= 0; i--) {
    if (a >= combination(i, r)) {
      a -= combination(i, r);
      pos.push(i);
      r--;
    }
  }
  // pos is descending (largest first); assign slice edges 8..11 to them in order.
  const ep = new Array(12);
  const sliceSet = new Set(pos);
  let s = 8;
  let o = 0;
  for (let i = 0; i < 12; i++) {
    if (sliceSet.has(i)) ep[i] = s++;
    else ep[i] = o++;
  }
  c.ep = ep;
}

function setCorner(c: Cubie, val: number): void {
  c.cp = unlehmer(val, 8);
}

function setUDEdge(c: Cubie, val: number): void {
  const perm = unlehmer(val, 8); // order of the 8 UD edges among the UD positions
  let k = 0;
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] < 8) c.ep[i] = perm[k++];
  }
}

// Permute the slice edges (values 8..11) among the slice positions (wherever they are).
function setSliceEdge24(c: Cubie, val: number): void {
  const perm = unlehmer(val, 4);
  let k = 0;
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] >= 8) c.ep[i] = 8 + perm[k++];
  }
}

export interface Tables {
  twistMove: Uint16Array; // 2187*18
  flipMove: Uint16Array; // 2048*18
  sliceMove: Uint16Array; // 495*18
  cornerMove: Uint16Array; // 40320*18
  udEdgeMove: Uint16Array; // 40320*18
  sliceEdgeMove: Uint8Array; // 24*18
}

export function buildMoveTables(): Tables {
  const twistMove = new Uint16Array(N_TWIST * 18);
  const flipMove = new Uint16Array(N_FLIP * 18);
  const sliceMove = new Uint16Array(N_SLICE * 18);
  const cornerMove = new Uint16Array(N_CORNERS * 18);
  const udEdgeMove = new Uint16Array(N_CORNERS * 18);
  const sliceEdgeMove = new Uint8Array(N_SLICE24 * 18);

  for (let i = 0; i < N_TWIST; i++) {
    const c = Cubie.solved();
    setTwist(c, i);
    for (let m = 0; m < 18; m++) {
      const c2 = c.clone();
      c2.applyMove(m);
      twistMove[i * 18 + m] = twistCoord(c2);
    }
  }
  for (let i = 0; i < N_FLIP; i++) {
    const c = Cubie.solved();
    setFlip(c, i);
    for (let m = 0; m < 18; m++) {
      const c2 = c.clone();
      c2.applyMove(m);
      flipMove[i * 18 + m] = flipCoord(c2);
    }
  }
  for (let i = 0; i < N_SLICE; i++) {
    const c = Cubie.solved();
    setSlice(c, i);
    for (let m = 0; m < 18; m++) {
      const c2 = c.clone();
      c2.applyMove(m);
      sliceMove[i * 18 + m] = sliceCoord(c2);
    }
  }
  // sliceEdgeMove: representative MUST be an H-state (slice edges in the slice,
  // positions 8..11) because the table is only used in phase 2. Start from solved
  // (slice already home) and permute the slice edges among positions 8..11.
  for (let i = 0; i < N_SLICE24; i++) {
    const c = Cubie.solved();
    setSliceEdge24(c, i);
    for (let m = 0; m < 18; m++) {
      const c2 = c.clone();
      c2.applyMove(m);
      sliceEdgeMove[i * 18 + m] = slice24Coord(c2);
    }
  }
  // cornerMove / udEdgeMove: representatives are H-states (solved except for the
  // one permuted coordinate), so the transitions are valid wherever phase 2 uses them.
  for (let i = 0; i < N_CORNERS; i++) {
    const c = Cubie.solved();
    setCorner(c, i);
    for (let m = 0; m < 18; m++) {
      const c2 = c.clone();
      c2.applyMove(m);
      cornerMove[i * 18 + m] = cornerPermCoord(c2);
    }
  }
  for (let i = 0; i < N_CORNERS; i++) {
    const c = Cubie.solved();
    setUDEdge(c, i);
    for (let m = 0; m < 18; m++) {
      const c2 = c.clone();
      c2.applyMove(m);
      udEdgeMove[i * 18 + m] = udEdgePermCoord(c2);
    }
  }
  return { twistMove, flipMove, sliceMove, cornerMove, udEdgeMove, sliceEdgeMove };
}

// ---- Pruning tables (BFS from the solved state, deterministic). ----

export interface Pruning {
  sliceFlip: Int8Array; // 495*2048
  sliceTwist: Int8Array; // 495*2187
}

export function buildPhase1Pruning(t: Tables): Pruning {
  const sliceFlip = new Int8Array(N_SLICE * N_FLIP).fill(-1);
  const sliceTwist = new Int8Array(N_SLICE * N_TWIST).fill(-1);
  // Solved slice coordinate: slice edges home at positions 8..11 -> 494 (colex).
  const solvedSlice = sliceCoord(Cubie.solved());
  const originFlip = solvedSlice * N_FLIP;
  const originTwist = solvedSlice * N_TWIST;

  let queue = new Int32Array(N_SLICE * N_FLIP);
  queue[0] = originFlip;
  sliceFlip[originFlip] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const idx = queue[head++];
    const depth = sliceFlip[idx];
    const slice = Math.floor(idx / N_FLIP);
    const flip = idx % N_FLIP;
    for (let m = 0; m < 18; m++) {
      const nIdx = t.sliceMove[slice * 18 + m] * N_FLIP + t.flipMove[flip * 18 + m];
      if (sliceFlip[nIdx] === -1) {
        sliceFlip[nIdx] = depth + 1;
        queue[tail++] = nIdx;
      }
    }
  }

  queue = new Int32Array(N_SLICE * N_TWIST);
  queue[0] = originTwist;
  sliceTwist[originTwist] = 0;
  head = 0;
  tail = 1;
  while (head < tail) {
    const idx = queue[head++];
    const depth = sliceTwist[idx];
    const slice = Math.floor(idx / N_TWIST);
    const twist = idx % N_TWIST;
    for (let m = 0; m < 18; m++) {
      const nIdx = t.sliceMove[slice * 18 + m] * N_TWIST + t.twistMove[twist * 18 + m];
      if (sliceTwist[nIdx] === -1) {
        sliceTwist[nIdx] = depth + 1;
        queue[tail++] = nIdx;
      }
    }
  }
  return { sliceFlip, sliceTwist };
}

export interface Pruning2 {
  sliceCorner: Int8Array; // 24*40320
  sliceUDEdge: Int8Array; // 24*40320
}

// Phase-2 moves: U,U2,U', D,D2,D', R2, L2, F2, B2.
export const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

export function buildPhase2Pruning(t: Tables): Pruning2 {
  const sliceCorner = new Int8Array(N_SLICE24 * N_CORNERS).fill(-1);
  const sliceUDEdge = new Int8Array(N_SLICE24 * N_CORNERS).fill(-1);

  let queue = new Int32Array(N_SLICE24 * N_CORNERS);
  queue[0] = 0; // solved: slice24 0, corner 0
  sliceCorner[0] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const idx = queue[head++];
    const depth = sliceCorner[idx];
    const slice = Math.floor(idx / N_CORNERS);
    const corner = idx % N_CORNERS;
    for (let k = 0; k < PHASE2_MOVES.length; k++) {
      const m = PHASE2_MOVES[k];
      const nIdx = t.sliceEdgeMove[slice * 18 + m] * N_CORNERS + t.cornerMove[corner * 18 + m];
      if (sliceCorner[nIdx] === -1) {
        sliceCorner[nIdx] = depth + 1;
        queue[tail++] = nIdx;
      }
    }
  }

  queue = new Int32Array(N_SLICE24 * N_CORNERS);
  queue[0] = 0; // solved: slice24 0, udEdge 0
  sliceUDEdge[0] = 0;
  head = 0;
  tail = 1;
  while (head < tail) {
    const idx = queue[head++];
    const depth = sliceUDEdge[idx];
    const slice = Math.floor(idx / N_CORNERS);
    const ud = idx % N_CORNERS;
    for (let k = 0; k < PHASE2_MOVES.length; k++) {
      const m = PHASE2_MOVES[k];
      const nIdx = t.sliceEdgeMove[slice * 18 + m] * N_CORNERS + t.udEdgeMove[ud * 18 + m];
      if (sliceUDEdge[nIdx] === -1) {
        sliceUDEdge[nIdx] = depth + 1;
        queue[tail++] = nIdx;
      }
    }
  }
  return { sliceCorner, sliceUDEdge };
}
