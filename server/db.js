'use strict';
// Database connection manager. One writable WAL connection plus one readOnly
// connection for the SQL console. Handles the reset flow: close both, restore
// live.db from the pristine build, reopen. Windows file locks are retried on
// EBUSY/EPERM with a synchronous backoff (no Date, no timers on the hot path).

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
const LIVE = path.join(DATA_DIR, 'live.db');
const PRISTINE = path.join(DATA_DIR, 'seed.pristine.db');
const VERIFY_OK = path.join(DATA_DIR, 'verify.ok');

let write = null;
let read = null;
let resetting = false;

// synchronous sleep in ms without Date.now / setTimeout (Atomics.wait on a dummy).
function syncSleep(msArg) {
  const sab = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(sab, 0, 0, msArg);
}

function openConnections() {
  write = new DatabaseSync(LIVE);
  write.exec('PRAGMA journal_mode=WAL;');
  write.exec('PRAGMA synchronous=NORMAL;');
  write.exec('PRAGMA foreign_keys=OFF;');
  read = new DatabaseSync(LIVE, { readOnly: true });
}

function closeConnections() {
  try { if (write) write.close(); } catch (e) { /* ignore */ }
  try { if (read) read.close(); } catch (e) { /* ignore */ }
  write = null;
  read = null;
}

function safeUnlink(f) {
  for (let i = 0; i < 5; i++) {
    try {
      if (fs.existsSync(f)) fs.unlinkSync(f);
      return;
    } catch (e) {
      if (e.code === 'ENOENT') return;
      if (e.code === 'EBUSY' || e.code === 'EPERM') { syncSleep(200); continue; }
      throw e;
    }
  }
  // final attempt (let it throw if still locked).
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

function copyPristineToLive() {
  let last = null;
  for (let i = 0; i < 5; i++) {
    try { fs.copyFileSync(PRISTINE, LIVE); return; }
    catch (e) {
      last = e;
      if (e.code === 'EBUSY' || e.code === 'EPERM') { syncSleep(200); continue; }
      throw e;
    }
  }
  throw last;
}

// Refuse to boot if the pristine build has not been verified for the current build.
function verifyGate() {
  if (!fs.existsSync(PRISTINE)) {
    return { ok: false, reason: 'data/seed.pristine.db missing. Run: npm run seed' };
  }
  if (!fs.existsSync(VERIFY_OK)) {
    return { ok: false, reason: 'data/verify.ok missing. Run: npm run seed (verification gate not passed)' };
  }
  const okStat = fs.statSync(VERIFY_OK);
  const prStat = fs.statSync(PRISTINE);
  if (okStat.mtimeMs < prStat.mtimeMs) {
    return { ok: false, reason: 'data/verify.ok is older than the pristine DB. Re-run: npm run seed' };
  }
  return { ok: true };
}

function init() {
  if (!fs.existsSync(LIVE)) {
    if (!fs.existsSync(PRISTINE)) throw new Error('No pristine DB to restore from. Run npm run seed.');
    fs.copyFileSync(PRISTINE, LIVE);
  }
  openConnections();
}

function reset() {
  resetting = true;
  try {
    closeConnections();
    safeUnlink(LIVE);
    safeUnlink(LIVE + '-wal');
    safeUnlink(LIVE + '-shm');
    copyPristineToLive();
    openConnections();
  } finally {
    resetting = false;
  }
}

module.exports = {
  init, reset, verifyGate,
  getWrite: () => write,
  getRead: () => read,
  isResetting: () => resetting,
  paths: { LIVE, PRISTINE, VERIFY_OK, DATA_DIR }
};
