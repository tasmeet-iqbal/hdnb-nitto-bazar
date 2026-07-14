'use strict';
// Deterministic helpers for the seed engine. Seeded PRNG only, no wall-clock Date.

// mulberry32: small fast seeded PRNG returning a float in [0, 1).
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Build a PRNG object with typed helpers bound to one stream.
function makeRng(seed) {
  const r = mulberry32(seed);
  // int(lo, hi): inclusive integer in [lo, hi].
  function int(lo, hi) {
    if (hi < lo) return lo;
    return lo + Math.floor(r() * (hi - lo + 1));
  }
  // float in [0, 1).
  function next() { return r(); }
  // Fisher-Yates in place, returns the same array.
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }
  // sampleExact(set, n): n distinct elements from set (array), order shuffled.
  function sampleExact(set, n) {
    if (n >= set.length) return shuffle(set.slice());
    const copy = set.slice();
    // partial Fisher-Yates: pick n from the front.
    for (let i = 0; i < n; i++) {
      const j = i + Math.floor(r() * (copy.length - i));
      const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
    }
    return copy.slice(0, n);
  }
  // pick(arr): one random element.
  function pick(arr) { return arr[Math.floor(r() * arr.length)]; }
  // weightedIndex(cumWeights, total): index by cumulative weights.
  function weightedIndex(cum, total) {
    const x = r() * total;
    for (let i = 0; i < cum.length; i++) if (x < cum[i]) return i;
    return cum.length - 1;
  }
  return { int, next, shuffle, sampleExact, pick, weightedIndex, raw: r };
}

// apportion(total, weights): largest-remainder allocation of an integer total
// across len(weights) buckets in proportion to weights. Sums to total exactly.
function apportion(total, weights) {
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW <= 0) {
    const out = new Array(weights.length).fill(0);
    if (weights.length > 0) out[0] = total;
    return out;
  }
  const exact = weights.map((w) => (total * w) / sumW);
  const floor = exact.map((x) => Math.floor(x));
  let used = floor.reduce((a, b) => a + b, 0);
  let remainder = total - used;
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  const out = floor.slice();
  for (let k = 0; k < remainder; k++) out[order[k % order.length].i] += 1;
  return out;
}

// sumConstrainedFill(rows, target, lo, hi, rng): bounded residual redistribution.
// rows is a mutable array of integers already within [lo, hi]. Walk the rows in
// PRNG-shuffled order, adding sign(D) * min(|D|, headroom to the band edge) to each
// until the sum equals target exactly. Values never leave [lo, hi].
function sumConstrainedFill(rows, target, lo, hi, rng) {
  const n = rows.length;
  const minTotal = n * lo;
  const maxTotal = n * hi;
  if (target < minTotal || target > maxTotal) {
    throw new Error(
      `sumConstrainedFill infeasible: target ${target} outside [${minTotal}, ${maxTotal}] for n=${n} band [${lo}, ${hi}]`
    );
  }
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (rows[i] < lo) rows[i] = lo;
    if (rows[i] > hi) rows[i] = hi;
    sum += rows[i];
  }
  let D = target - sum;
  if (D === 0) return rows;
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  rng.shuffle(idx);
  // Repeat passes until D is fully absorbed (feasibility guarantees it will be).
  let guard = 0;
  while (D !== 0) {
    for (let k = 0; k < n && D !== 0; k++) {
      const i = idx[k];
      if (D > 0) {
        const room = hi - rows[i];
        if (room <= 0) continue;
        const step = Math.min(D, room);
        rows[i] += step;
        D -= step;
      } else {
        const room = rows[i] - lo;
        if (room <= 0) continue;
        const step = Math.min(-D, room);
        rows[i] -= step;
        D += step;
      }
    }
    guard++;
    if (guard > n + 5) {
      throw new Error(`sumConstrainedFill did not converge (residual ${D})`);
    }
  }
  return rows;
}

// ---- Pure calendar math for 2026 (not a leap year). No Date object. ----
// Cumulative days before month start, index 1..12.
const DAYS_IN_MONTH_2026 = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const CUM_BEFORE_MONTH = (() => {
  const out = [0];
  let acc = 0;
  for (let m = 0; m < 12; m++) { acc += DAYS_IN_MONTH_2026[m]; out.push(acc); }
  return out; // out[m] = days before month (m+1); out[12] = 365
})();

// doyToYmd(doy): day-of-year (1-based) in 2026 -> {y, m, d}. Supports 1..365.
function doyToYmd(doy) {
  let d = doy;
  for (let m = 1; m <= 12; m++) {
    const dim = DAYS_IN_MONTH_2026[m - 1];
    if (d <= dim) return { y: 2026, m, d };
    d -= dim;
  }
  return { y: 2026, m: 12, d: 31 };
}

function pad2(n) { return n < 10 ? '0' + n : '' + n; }

// tsFromDoy(doy, hh, mm, ss): ISO 'YYYY-MM-DD HH:MM:SS'.
function tsFromDoy(doy, hh, mm, ss) {
  const { y, m, d } = doyToYmd(doy);
  return `${y}-${pad2(m)}-${pad2(d)} ${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
}

// dateFromDoy(doy): 'YYYY-MM-DD'.
function dateFromDoy(doy) {
  const { y, m, d } = doyToYmd(doy);
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

// randomTsInDoy(doy, rng): a timestamp at a random time of day on that doy.
function randomTsInDoy(doy, rng) {
  return tsFromDoy(doy, rng.int(6, 22), rng.int(0, 59), rng.int(0, 59));
}

module.exports = {
  mulberry32, makeRng, apportion, sumConstrainedFill,
  doyToYmd, tsFromDoy, dateFromDoy, randomTsInDoy,
  DAYS_IN_MONTH_2026, CUM_BEFORE_MONTH
};
