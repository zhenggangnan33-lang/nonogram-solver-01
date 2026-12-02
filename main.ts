// Nonogram solver v1 — line propagation + probing + depth-first search.
// Pure deterministic: work is counted in line solves, never the wall clock.
// Usage: node main.ts (reads /input, writes /output; env MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR override).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;

// ---------- scratch buffers (solveLine is never re-entered) ----------
const MAXL = 128;
const MAXK = 64;
const fwd = new Uint8Array((MAXK + 1) * (MAXL + 1));
const bwd = new Uint8Array((MAXK + 1) * (MAXL + 2));
const canEmpty = new Uint8Array(MAXL);
const fillMark = new Int32Array(MAXL + 1);
const emptyPref = new Int32Array(MAXL + 1);
const filledPref = new Int32Array(MAXL + 1);

/**
 * One line solved exactly: every arrangement of `clue` consistent with `line`
 * weighed; cells every arrangement agrees on are written to `out`.
 * Returns false when no arrangement fits (contradiction).
 */
function solveLine(line, clue, out) {
  const L = line.length;
  const k = clue.length;
  const W1 = L + 1;
  const W2 = L + 2;
  // Scratch is shared across calls: reset every cell this call reads but does not write.
  for (let j = 1; j <= k; j++) fwd[j * W1] = 0;
  for (let j = 0; j < k; j++) bwd[j * W2 + L] = 0;
  for (let c = 0; c < L; c++) canEmpty[c] = 0;
  for (let i = 0; i < L; i++) {
    emptyPref[i + 1] = emptyPref[i] + (line[i] === EMPTY ? 1 : 0);
    filledPref[i + 1] = filledPref[i] + (line[i] === FILLED ? 1 : 0);
  }
  const noEmpty = (a, b) => emptyPref[b] - emptyPref[a] === 0;
  const noFilled = (a, b) => filledPref[b] - filledPref[a] === 0;
  for (let i = 0; i <= L; i++) fwd[i] = noFilled(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    const base = j * W1;
    const prev = (j - 1) * W1;
    for (let i = 1; i <= L; i++) {
      let ok = fwd[base + i - 1] === 1 && line[i - 1] !== FILLED;
      const s = i - len;
      if (!ok && s >= 0 && noEmpty(s, i)) {
        if (j === 1) ok = fwd[s] === 1;
        else ok = s >= 1 && line[s - 1] !== FILLED && fwd[prev + s - 1] === 1;
      }
      fwd[base + i] = ok ? 1 : 0;
    }
  }
  if (fwd[k * W1 + L] !== 1) return false;
  for (let i = 0; i <= L; i++) bwd[k * W2 + i] = noFilled(i, L) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    const base = j * W2;
    const next = (j + 1) * W2;
    for (let i = L - 1; i >= 0; i--) {
      let ok = line[i] !== FILLED && bwd[base + i + 1] === 1;
      const e = i + len;
      if (!ok && e <= L && noEmpty(i, e)) {
        if (j === k - 1) ok = bwd[k * W2 + e] === 1;
        else ok = e < L && line[e] !== FILLED && bwd[next + e + 1] === 1;
      }
      bwd[base + i] = ok ? 1 : 0;
    }
  }
  for (let c = 0; c < L; c++) {
    if (line[c] === FILLED) continue;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * W1 + c] === 1 && bwd[j * W2 + c + 1] === 1) {
        canEmpty[c] = 1;
        break;
      }
    }
  }
  for (let c = 0; c < L; c++) fillMark[c] = 0;
  fillMark[L] = 0;
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    const next = (j + 1) * W2;
    for (let s = 0; s + len <= L; s++) {
      if (!noEmpty(s, s + len)) continue;
      const left = j === 0 ? fwd[s] === 1 : s >= 1 && line[s - 1] !== FILLED && fwd[j * W1 + s - 1] === 1;
      if (!left) continue;
      const e = s + len;
      const right = j === k - 1 ? bwd[k * W2 + e] === 1 : e < L && line[e] !== FILLED && bwd[next + e + 1] === 1;
      if (!right) continue;
      fillMark[s]++;
      fillMark[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += fillMark[c];
    const f = run > 0;
    const e = canEmpty[c] === 1;
    if (!f && !e) return false;
    out[c] = f && e ? UNKNOWN : f ? FILLED : EMPTY;
  }
  return true;
}

function readPuzzle(text) {
  const lines = text.trim().split('\n');
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(' ').map(Number));
  return {
    width,
    height,
    rows: lines.slice(1, 1 + height).map(clue),
    cols: lines.slice(1 + height, 1 + height + width).map(clue),
  };
}

function lineClue(cells) {
  const out = [];
  let n = 0;
  for (const c of cells) {
    if (c === FILLED) n++;
    else if (n > 0) {
      out.push(n);
      n = 0;
    }
  }
  if (n > 0) out.push(n);
  return out;
}

function verify(puzzle, grid) {
  const { width: W, height: H, rows, cols } = puzzle;
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < H; y++) if (!same(lineClue(grid.subarray(y * W, (y + 1) * W)), rows[y])) return false;
  for (let x = 0; x < W; x++) {
    const col = [];
    for (let y = 0; y < H; y++) col.push(grid[y * W + x]);
    if (!same(lineClue(col), cols[x])) return false;
  }
  return true;
}

/**
 * Line solving to a fixed point on `grid` (changed in place).
 * Returns {status: 'solved'|'stuck'|'contradiction', work}.
 * `budget` caps the line solves spent; hitting it returns 'stuck'.
 */
function lineSolve(puzzle, grid, budget, dirtyRows, dirtyCols) {
  const { width: W, height: H, rows, cols } = puzzle;
  const rowDirty = dirtyRows ?? new Uint8Array(H).fill(1);
  const colDirty = dirtyCols ?? new Uint8Array(W).fill(1);
  const rowBuf = new Int8Array(W);
  const rowOut = new Int8Array(W);
  const colBuf = new Int8Array(H);
  const colOut = new Int8Array(H);
  let work = 0;
  for (let more = true; more; ) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unknown = 0;
      for (let x = 0; x < W; x++) {
        rowBuf[x] = grid[y * W + x];
        if (rowBuf[x] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (++work > budget) return { status: 'stuck', work };
      if (!solveLine(rowBuf, rows[y], rowOut)) return { status: 'contradiction', work };
      for (let x = 0; x < W; x++) {
        if (rowOut[x] !== rowBuf[x]) {
          grid[y * W + x] = rowOut[x];
          colDirty[x] = 1;
          more = true;
        }
      }
    }
    for (let x = 0; x < W; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unknown = 0;
      for (let y = 0; y < H; y++) {
        colBuf[y] = grid[y * W + x];
        if (colBuf[y] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (++work > budget) return { status: 'stuck', work };
      if (!solveLine(colBuf, cols[x], colOut)) return { status: 'contradiction', work };
      for (let y = 0; y < H; y++) {
        if (colOut[y] !== colBuf[y]) {
          grid[y * W + x] = colOut[y];
          rowDirty[y] = 1;
          more = true;
        }
      }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return { status: 'stuck', work };
  return { status: verify(puzzle, grid) ? 'solved' : 'contradiction', work };
}

/** One trial: set one cell, line-solve a copy. */
function trial(puzzle, grid, cell, value, budget) {
  const g = grid.slice();
  g[cell] = value;
  const { width: W, height: H } = puzzle;
  const dr = new Uint8Array(H);
  const dc = new Uint8Array(W);
  dr[(cell / W) | 0] = 1;
  dc[cell % W] = 1;
  const r = lineSolve(puzzle, g, budget, dr, dc);
  return { grid: g, status: r.status, work: r.work };
}

/**
 * Probing: line solving, then each unknown cell tried both ways; a value that
 * contradicts is ruled out, cells both trials agree on are set; repeat until
 * a full pass moves nothing.
 */
function probe(puzzle, grid, budget) {
  let work = 0;
  let r = lineSolve(puzzle, grid, budget);
  work += r.work;
  if (r.status !== 'stuck' || work > budget) return { status: r.status, work };
  for (let moved = true; moved; ) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== UNKNOWN) continue;
      const a = trial(puzzle, grid, cell, FILLED, budget - work);
      work += a.work;
      if (a.status === 'solved') {
        grid.set(a.grid);
        return { status: 'solved', work };
      }
      if (work > budget) return { status: 'stuck', work };
      const b = trial(puzzle, grid, cell, EMPTY, budget - work);
      work += b.work;
      if (work > budget) return { status: 'stuck', work };
      if (a.status === 'contradiction' && b.status === 'contradiction') return { status: 'contradiction', work };
      let changed = false;
      if (a.status === 'contradiction') {
        grid.set(b.grid);
        changed = true;
      } else if (b.status === 'contradiction') {
        grid.set(a.grid);
        changed = true;
      } else {
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] === UNKNOWN && a.grid[i] !== UNKNOWN && a.grid[i] === b.grid[i]) {
            grid[i] = a.grid[i];
            changed = true;
          }
        }
        if (changed) {
          r = lineSolve(puzzle, grid, budget - work);
          work += r.work;
          if (r.status !== 'stuck') return { status: r.status, work };
        }
      }
      if (changed) moved = true;
    }
  }
  return { status: 'stuck', work };
}

/** The unknown cell to branch on: the one in the line with the fewest unknowns. */
function branchCell(puzzle, grid) {
  const { width: W, height: H } = puzzle;
  const rowUnknown = new Int32Array(H);
  const colUnknown = new Int32Array(W);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (grid[y * W + x] === UNKNOWN) {
      rowUnknown[y]++;
      colUnknown[x]++;
    }
  let best = -1;
  let bestScore = Infinity;
  for (let y = 0; y < H; y++) {
    if (rowUnknown[y] === 0) continue;
    for (let x = 0; x < W; x++) {
      if (grid[y * W + x] !== UNKNOWN) continue;
      const s = rowUnknown[y] + colUnknown[x];
      if (s < bestScore) {
        bestScore = s;
        best = y * W + x;
      }
    }
  }
  return best;
}

/**
 * Solve one puzzle. `budget` is a cap on line solves (deterministic work, not clock).
 * Returns {grid, solved, work}.
 */
function solvePuzzle(puzzle, budget) {
  let work = 0;
  let out = false;
  const settle = (grid, useProbe) => {
    const r = useProbe ? probe(puzzle, grid, budget - work) : lineSolve(puzzle, grid, budget - work);
    work += r.work;
    if (work > budget) out = true;
    return r.status;
  };
  // Iterative DFS with an explicit stack (recursion overflows on 70x70 grids).
  // A frame holds the propagated grid before the branch, the branch cell, and
  // which values have been tried (0 = FILLED tried, 1 = both tried).
  let grid = new Int8Array(puzzle.width * puzzle.height);
  const stack = [];
  let depth = 0;
  while (true) {
    // Probe at the root and at shallow nodes; plain line solving deeper down.
    const status = settle(grid, depth <= 1);
    if (out) break;
    if (status === 'solved') return { grid, solved: true, work };
    if (status === 'contradiction') {
      let frame;
      let resumed = false;
      while ((frame = stack.pop()) !== undefined) {
        depth--;
        if (frame.tried === 0) {
          frame.tried = 1;
          grid = frame.grid.slice();
          grid[frame.cell] = EMPTY;
          stack.push(frame);
          depth++;
          resumed = true;
          break;
        }
      }
      if (!resumed) break; // whole tree searched, no solution
      continue;
    }
    const cell = branchCell(puzzle, grid);
    if (cell < 0) break;
    stack.push({ grid: grid.slice(), cell, tried: 0 });
    grid = grid.slice();
    grid[cell] = FILLED;
    depth++;
  }
  // Budget exhausted or tree exhausted without a solution: return best-effort grid.
  const g = new Int8Array(puzzle.width * puzzle.height);
  lineSolve(puzzle, g, Math.max(0, budget - work));
  return { grid: g, solved: false, work };
}

function gridText(puzzle, grid) {
  const { width: W, height: H } = puzzle;
  const lines = [];
  for (let y = 0; y < H; y++) {
    let s = '';
    for (let x = 0; x < W; x++) s += grid[y * W + x] === FILLED ? '#' : '.';
    lines.push(s);
  }
  return lines.join('\n') + '\n';
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
// Total work budget across the set, in line solves. Each puzzle gets an equal
// share of what remains, so unused budget flows to later puzzles.
// ~700k line solves runs in ~15 s here (the server sandbox is slower, so
// keep well inside the 60 s wall); the four 60-70 puzzles cannot be solved by
// search at any affordable budget, so they fail fast and the six smaller ones
// (which need only ~85k) are safe.
const TOTAL_BUDGET = 700000;
const ids = readdirSync(I).sort();
let remaining = TOTAL_BUDGET;
for (let i = 0; i < ids.length; i++) {
  const id = ids[i];
  const puzzle = readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const budget = Math.floor(remaining / (ids.length - i));
  const { grid, solved, work } = solvePuzzle(puzzle, budget);
  remaining -= work;
  if (process.env.MAKEFUN_DEBUG) console.error(id, solved ? 'solved' : 'UNSOLVED', 'work', work, 'budget', budget);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(puzzle, grid));
}
