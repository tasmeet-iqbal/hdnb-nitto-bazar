'use strict';
// Runs the V01-V60 catalog against a DB and prints an aligned pass/fail table.
// Usage: node seed/verify.js [dbPath]   (default: data/seed.pristine.db)
// Exits 1 on any failure. On full success writes data/verify.ok with the
// pristine DB file's mtime so npm start can gate on a verified build.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { CATALOG } = require('../shared/verification-catalog.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const PRISTINE = path.join(DATA_DIR, 'seed.pristine.db');

function num(x) {
  if (x === null || x === undefined) return NaN;
  return Number(x);
}

function runAll(dbPath, writeOk) {
  if (!fs.existsSync(dbPath)) {
    console.error(`verify: DB not found at ${dbPath}. Run npm run seed first.`);
    process.exit(1);
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  let pass = 0;
  let fail = 0;
  const rows = [];
  for (const e of CATALOG) {
    let actual;
    let ok = false;
    let note = '';
    try {
      const r = db.prepare(e.sql).get();
      actual = r ? r.v : null;
      const a = num(actual);
      const exp = num(e.expected);
      const tol = num(e.tol) || 0;
      ok = Number.isFinite(a) && Math.abs(a - exp) <= tol + 1e-9;
    } catch (err) {
      note = 'SQL error: ' + err.message.replace(/\s+/g, ' ').slice(0, 80);
      actual = 'ERR';
    }
    if (ok) pass++; else fail++;
    rows.push({ id: e.id, label: e.label, expected: e.expected, actual, ok, note });
  }
  db.close();

  // Aligned table.
  const pad = (s, n) => String(s).padEnd(n);
  const padL = (s, n) => String(s).padStart(n);
  console.log('');
  console.log(`${pad('ID', 4)} ${pad('Check', 36)} ${padL('Expected', 12)} ${padL('Actual', 14)}  Result`);
  console.log('-'.repeat(80));
  for (const r of rows) {
    const res = r.ok ? 'PASS' : 'FAIL';
    let line = `${pad(r.id, 4)} ${pad(r.label.slice(0, 36), 36)} ${padL(r.expected, 12)} ${padL(r.actual, 14)}  ${res}`;
    if (!r.ok && r.note) line += '  ' + r.note;
    console.log(line);
  }
  console.log('-'.repeat(80));
  console.log(`${pass}/${CATALOG.length} green${fail ? `, ${fail} FAILED` : ''}`);

  if (fail > 0) {
    process.exitCode = 1;
    return false;
  }
  if (writeOk) {
    const stat = fs.statSync(PRISTINE);
    fs.writeFileSync(path.join(DATA_DIR, 'verify.ok'), String(stat.mtimeMs));
    console.log('wrote data/verify.ok');
  }
  return true;
}

if (require.main === module) {
  const arg = process.argv[2];
  const dbPath = arg ? path.resolve(arg) : PRISTINE;
  // Write verify.ok only when verifying the pristine build.
  const writeOk = !arg || path.resolve(arg) === PRISTINE;
  runAll(dbPath, writeOk);
}

module.exports = { runAll };
