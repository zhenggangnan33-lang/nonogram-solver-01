// nonogram-solver-01 v2: Soft-RRR (annealed) — solves the dense 60-70 puzzles
// that exact line-solving + DFS cannot. One algorithm for all 10 instances.
// Deterministic: fixed init, fixed iteration budgets, no clock, no randomness.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Scratch buffers (sized per puzzle).
let SC = null;
function setupScratch(maxL, maxK) {
  SC = {
    e: new Float64Array(maxL), pe: new Float64Array(maxL + 1),
    F: new Float64Array((maxK + 1) * (maxL + 1)),
    B: new Float64Array((maxK + 1) * (maxL + 2)),
    f: new Float64Array((maxK + 1) * (maxL + 1)),
    s: new Float64Array(maxL + 1),
  };
}

// Soft line projection into out[0..L): marginals under Gibbs weights exp(w/T).
function softLine(w, off, L, c, T, out) {
  const k = c.length;
  const { e, pe, F, B } = SC;
  let mean = 0;
  for (let i = 0; i < L; i++) mean += w[off + i];
  mean /= L;
  for (let i = 0; i < L; i++) {
    let v = (w[off + i] - mean) / T;
    if (v > 20) v = 20; else if (v < -20) v = -20;
    e[i] = Math.exp(v);
  }
  pe[0] = 1;
  for (let i = 0; i < L; i++) pe[i + 1] = pe[i] * e[i];
  const W = L + 1;
  for (let i = 0; i <= L; i++) F[i] = 1;
  for (let j = 1; j <= k; j++) F[j * W] = 0;
  for (let j = 1; j <= k; j++) {
    const len = c[j - 1];
    const base = j * W, pb = (j - 1) * W;
    for (let i = 1; i <= L; i++) {
      let v = F[base + i - 1];
      const st = i - len;
      if (st >= 0) {
        if (st === 0) { if (j === 1) v += pe[i]; }
        else v += F[pb + st - 1] * (pe[i] / pe[st]);
      }
      F[base + i] = v;
    }
  }
  const W2 = L + 2;
  for (let i = 0; i <= L; i++) B[k * W2 + i] = 1;
  for (let j = 0; j < k; j++) B[j * W2 + L] = 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = c[j];
    for (let i = L - 1; i >= 0; i--) {
      let v = B[j * W2 + i + 1];
      const en = i + len;
      if (en <= L) {
        if (j === k - 1) v += pe[en] / pe[i];
        else if (en < L) v += B[(j + 1) * W2 + en + 1] * (pe[en] / pe[i]);
      }
      B[j * W2 + i] = v;
    }
  }
  const Z = F[k * W + L];
  for (let i = 0; i < L; i++) {
    let tot = 0;
    for (let j = 0; j < k; j++) {
      const len = c[j];
      for (let s = Math.max(0, i - len + 1); s <= i; s++) {
        if (s + len > L) continue;
        let lv;
        if (s === 0) lv = j === 0 ? 1 : 0;
        else lv = F[j * W + s - 1];
        if (lv === 0) continue;
        const en = s + len;
        let rv;
        if (en === L) rv = j === k - 1 ? 1 : 0;
        else rv = B[(j + 1) * W2 + en + 1];
        if (rv === 0) continue;
        tot += lv * (pe[en] / pe[s]) * rv;
      }
    }
    out[i] = tot / Z;
  }
}

// Hard max-weight projection into out[0..L) (Int8Array).
function hardLine(w, off, L, c, out) {
  const k = c.length;
  const { s, f } = SC;
  for (let i = 0; i < L; i++) out[i] = 0;
  for (let i = 0; i < L; i++) s[i + 1] = s[i] + w[off + i];
  const W = L + 1;
  for (let i = 0; i <= L; i++) f[i] = 0;
  for (let j = 1; j <= k; j++) f[j * W] = -1e18;
  for (let j = 1; j <= k; j++) {
    const len = c[j - 1];
    for (let i = 1; i <= L; i++) {
      let v = f[j * W + i - 1];
      const st = i - len;
      if (st >= 0) {
        if (st === 0) { if (j === 1) v = Math.max(v, s[i]); }
        else { const pv = f[(j - 1) * W + st - 1]; if (pv > -1e17) v = Math.max(v, pv + (s[i] - s[st])); }
      }
      f[j * W + i] = v;
    }
  }
  let j = k, i = L;
  while (j > 0) {
    const len = c[j - 1];
    if (i > 0 && f[j * W + i] === f[j * W + i - 1]) i--;
    else {
      const st = i - len;
      for (let t = st; t < i; t++) out[t] = 1;
      i = st === 0 ? 0 : st - 1;
      j--;
    }
  }
  return out;
}

function verify(g, W, H, rows, cols) {
  for (let y = 0; y < H; y++) {
    const clue = rows[y];
    let bi = 0, run = 0;
    for (let x = 0; x < W; x++) {
      if (g[y * W + x]) run++;
      else if (run > 0) { if (bi >= clue.length || clue[bi++] !== run) return false; run = 0; }
    }
    if (run > 0) { if (bi >= clue.length || clue[bi++] !== run) return false; }
    if (bi !== clue.length) return false;
  }
  for (let x = 0; x < W; x++) {
    const clue = cols[x];
    let bi = 0, run = 0;
    for (let y = 0; y < H; y++) {
      if (g[y * W + x]) run++;
      else if (run > 0) { if (bi >= clue.length || clue[bi++] !== run) return false; run = 0; }
    }
    if (run > 0) { if (bi >= clue.length || clue[bi++] !== run) return false; }
    if (bi !== clue.length) return false;
  }
  return true;
}

// Soft-RRR with geometric temperature annealing T0 -> Tend over maxIter.
// Returns a valid binary grid (Int8Array) or null.
function solveRRR(W, H, rows, cols, maxIter, beta, T0, Tend) {
  const N = W * H;
  const maxL = Math.max(W, H);
  let maxK = 0;
  for (const c of rows) if (c.length > maxK) maxK = c.length;
  for (const c of cols) if (c.length > maxK) maxK = c.length;
  setupScratch(maxL, maxK);
  const x = new Float64Array(N);
  const a = new Float64Array(N);
  const b = new Float64Array(N);
  const y = new Float64Array(N);
  const cw = new Float64Array(H);
  const cwa = new Float64Array(H);
  const rowFill = new Float64Array(H), colFill = new Float64Array(W);
  for (let r = 0; r < H; r++) rowFill[r] = rows[r].reduce((s, v) => s + v, 0) / W;
  for (let c = 0; c < W; c++) colFill[c] = cols[c].reduce((s, v) => s + v, 0) / H;
  for (let i = 0; i < N; i++) x[i] = (rowFill[(i / W) | 0] + colFill[i % W]) / 2;
  const hard = new Int8Array(N);
  const rowOut = new Float64Array(maxL);
  const CHECK_EVERY = 10;
  for (let it = 0; it < maxIter; it++) {
    const Tc = T0 * Math.pow(Tend / T0, it / maxIter);
    for (let r = 0; r < H; r++) {
      softLine(x, r * W, W, rows[r], Tc, rowOut);
      a.set(rowOut.subarray(0, W), r * W);
    }
    for (let i = 0; i < N; i++) y[i] = 2 * a[i] - x[i];
    for (let c = 0; c < W; c++) {
      for (let r = 0; r < H; r++) cw[r] = y[r * W + c];
      softLine(cw, 0, H, cols[c], Tc, cwa);
      for (let r = 0; r < H; r++) b[r * W + c] = cwa[r];
    }
    if (it % CHECK_EVERY === CHECK_EVERY - 1 || it === maxIter - 1) {
      hard.fill(0);
      for (let r = 0; r < H; r++) hardLine(a, r * W, W, rows[r], hard.subarray(r * W, (r + 1) * W));
      if (verify(hard, W, H, rows, cols)) return hard;
      hard.fill(0);
      for (let c = 0; c < W; c++) {
        for (let r = 0; r < H; r++) cw[r] = b[r * W + c];
        hardLine(cw, 0, H, cols[c], cwa);
        for (let r = 0; r < H; r++) hard[r * W + c] = cwa[r];
      }
      if (verify(hard, W, H, rows, cols)) return hard;
    }
    for (let i = 0; i < N; i++) x[i] += beta * (b[i] - a[i]);
  }
  // Not converged: return the best-effort hard rounding of a (valid format, may score 0).
  hard.fill(0);
  for (let r = 0; r < H; r++) hardLine(a, r * W, W, rows[r], hard.subarray(r * W, (r + 1) * W));
  return hard;
}

function parsePuzzle(path) {
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  const [W, H] = lines[0].split(' ').map(Number);
  const parse = (s) => s === '0' ? [] : s.split(' ').map(Number);
  const rows = lines.slice(1, 1 + H).map(parse);
  const cols = lines.slice(1 + H, 1 + H + W).map(parse);
  return { W, H, rows, cols };
}

let fallbacksUsed = 0;
for (const id of readdirSync(I).sort()) {
  const { W, H, rows, cols } = parsePuzzle(join(I, id, 'puzzle.txt'));
  const big = Math.max(W, H) >= 55;
  // Main config: fast anneal for small/medium, slow anneal for big.
  let sol = solveRRR(W, H, rows, cols, big ? 3000 : 2000, 0.7, 2.0, 0.05);
  if (!verify(sol, W, H, rows, cols) && fallbacksUsed < 2) {
    // One fallback with a different beta / anneal, capped at 2 across the set.
    fallbacksUsed++;
    const fb = solveRRR(W, H, rows, cols, 2000, 0.5, 2.0, 0.1);
    if (verify(fb, W, H, rows, cols)) sol = fb;
  }
  const lines = [];
  for (let r = 0; r < H; r++) {
    let s = '';
    for (let c = 0; c < W; c++) s += sol[r * W + c] ? '#' : '.';
    lines.push(s);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), lines.join('\n') + '\n');
}
