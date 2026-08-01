// sync-class-04.js: copy the Class 4 standalone pages into public/class-04.
//
// The Class 4 deck and the referral prototype are authored in C:/HDNB/class-04,
// which is a sibling of this repo, not part of it. Railway only ever sees what
// is committed here, so the hub tiles would 404 in production unless a copy
// lives inside public/. This script makes that copy.
//
// The hub links to them as ../../../class-04/..., which resolves two ways:
// opened from disk the browser walks up three real folders and reaches the
// authored files, and served over HTTP it clamps at the web root and hits
// public/class-04, this copy. Same href, both work.
//
// Run it after editing anything in class-04, before committing:
//   npm run sync:class-04
//
// No dependencies. Silently skips if the authored folder is not there, so a
// build on Railway, where the sibling folder does not exist, is a no-op.

const fs = require('fs');
const path = require('path');

const SOURCE = path.join(__dirname, '..', '..', '..', 'class-04');
const TARGET = path.join(__dirname, '..', 'public', 'class-04');

// Only what the two hub tiles actually load. Drafts, backups, PRDs and CSVs
// stay out of the repo.
const FILES = [
  'referral-journey.html',
  'slides/class4.html',
  'slides/montserrat.css',
  'slides/viewport-base.css',
  'slides/assets/hdnb-logo.png'
];

function main() {
  if (!fs.existsSync(SOURCE)) {
    console.log('sync-class-04: ' + SOURCE + ' not found, nothing to do.');
    return;
  }

  let copied = 0;
  const missing = [];

  for (const rel of FILES) {
    const from = path.join(SOURCE, rel);
    const to = path.join(TARGET, rel);
    if (!fs.existsSync(from)) {
      missing.push(rel);
      continue;
    }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    copied++;
    console.log('  ' + rel + '  ' + Math.round(fs.statSync(to).size / 1024) + 'K');
  }

  console.log('sync-class-04: ' + copied + ' of ' + FILES.length + ' files copied into public/class-04.');

  if (missing.length) {
    console.error('sync-class-04: missing in source: ' + missing.join(', '));
    process.exitCode = 1;
  }
}

main();
