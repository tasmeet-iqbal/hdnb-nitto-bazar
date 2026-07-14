// fetch-assets.js: populate public/assets/products/p1..p16 for the featured manifest.
//
// Strategy (per work order A3):
//   1. For each featured product, try a curated list of free-license direct CDN photo URLs.
//   2. A download counts only if: HTTP 200, content-type is an image, body > 15 KB.
//   3. On failure, try the next alternate URL for that product.
//   4. Any product that cannot be fetched gets a generated fallback p<id>.svg:
//      a neutral light-grey tile with the category icon centered. No tinted background.
//
// Build-time only. Nothing here runs in the browser. Downloads are best-effort:
// if the network is unavailable every product falls back to a clean SVG tile and the
// buyer UI is designed to look composed with any mix of jpg and svg.
//
// Run: node scripts/fetch-assets.js

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

const OUT_DIR = path.join(__dirname, '..', 'public', 'assets', 'products');
const MIN_BYTES = 15 * 1024;
const TIMEOUT_MS = 9000;

// Featured manifest (from docs/featured.md). Each item: id, category, and a small
// curated list of direct free-license CDN URLs to try in order. Unsplash Source and
// Pexels direct CDN links are used; any that fail simply fall through to the SVG tile.
const MANIFEST = [
  { id: 1, category: 'Electronics', urls: [
    'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 2, category: 'Fashion', urls: [
    'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 3, category: 'Home & Kitchen', urls: [
    'https://images.unsplash.com/photo-1585515320310-259814833e62?w=800&q=80&fm=jpg&fit=crop',
    'https://loremflickr.com/800/800/frying,pan',
    'https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 4, category: 'Grocery', urls: [
    'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1536304929831-ee1ca9d44906?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 5, category: 'Electronics', urls: [
    'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1585338107529-13afc5f02586?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 6, category: 'Fashion', urls: [
    'https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1583391733956-6c78276477e2?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 7, category: 'Home & Kitchen', urls: [
    'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1534105615256-13940a56ff44?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 8, category: 'Grocery', urls: [
    'https://images.unsplash.com/photo-1587049633312-d628ae50a8ae?w=800&q=80&fm=jpg&fit=crop',
    'https://loremflickr.com/800/800/honey,jar',
    'https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 9, category: 'Electronics', urls: [
    'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1545454675-3531b543be5d?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 10, category: 'Fashion', urls: [
    'https://images.unsplash.com/photo-1600185365483-26d7a4cc7519?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 11, category: 'Home & Kitchen', urls: [
    'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 12, category: 'Grocery', urls: [
    'https://loremflickr.com/800/800/ghee,jar',
    'https://loremflickr.com/800/800/clarified,butter',
    'https://images.unsplash.com/photo-1631206753348-db44968fd440?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 13, category: 'Electronics', urls: [
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 14, category: 'Fashion', urls: [
    'https://loremflickr.com/800/800/kurti',
    'https://images.unsplash.com/photo-1583391733956-6c78276477e2?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 15, category: 'Home & Kitchen', urls: [
    'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1523362628745-0c100150b504?w=800&q=80&fm=jpg&fit=crop' ] },
  { id: 16, category: 'Grocery', urls: [
    'https://images.unsplash.com/photo-1594631252845-29fc4cc8cde9?w=800&q=80&fm=jpg&fit=crop',
    'https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?w=800&q=80&fm=jpg&fit=crop' ] },
];

// Category icon inner SVG (24x24 stroke geometry, lucide-like). Used only for the
// SVG fallback tile. currentColor is set to a neutral grey by the wrapper.
const CATEGORY_ICON = {
  'Electronics': '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/>',
  'Fashion': '<path d="M16 3l4 3-2 3-2-1v11H8V8L6 9 4 6l4-3 2 2a2 2 0 0 0 4 0z"/>',
  'Home & Kitchen': '<path d="M3 10l9-7 9 7"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/>',
  'Grocery': '<path d="M6 8h12l-1 12H7z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  'Beauty': '<path d="M12 3s5 5 5 9a5 5 0 0 1-10 0c0-4 5-9 5-9z"/>',
  'Kids': '<circle cx="12" cy="9" r="5"/><path d="M8 20a4 4 0 0 1 8 0"/><path d="M9 8h.01M15 8h.01"/>',
  'Sports': '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18M3 12a9 9 0 0 0 18 0"/>',
  'Books': '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h12"/>',
};

function fallbackSvg(category) {
  const inner = CATEGORY_ICON[category] || CATEGORY_ICON['Grocery'];
  // Neutral light-grey tile, no tinted background. Icon centered, muted grey stroke.
  // 24x24 icon geometry scaled by 9 and translated to center of a 600x600 tile.
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">',
    '<rect width="600" height="600" fill="#EFF1F3"/>',
    '<g transform="translate(192 192) scale(9)" fill="none" stroke="#9AA0AA" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">',
    inner,
    '</g>',
    '</svg>',
  ].join('');
}

function tryDownload(url) {
  return new Promise((resolve) => {
    let req;
    const done = (result) => { try { req && req.destroy(); } catch (e) {} resolve(result); };
    try {
      req = https.get(url, { timeout: TIMEOUT_MS, headers: { 'User-Agent': 'nitto-fetch-assets/1.0' } }, (res) => {
        // Follow one level of redirect.
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return tryDownload(res.headers.location).then(done);
        }
        if (res.statusCode !== 200) { res.resume(); return done(null); }
        const ct = String(res.headers['content-type'] || '');
        if (!ct.startsWith('image/')) { res.resume(); return done(null); }
        const chunks = [];
        let size = 0;
        res.on('data', (c) => { chunks.push(c); size += c.length; });
        res.on('end', () => {
          if (size < MIN_BYTES) return done(null);
          done(Buffer.concat(chunks));
        });
        res.on('error', () => done(null));
      });
      req.on('timeout', () => done(null));
      req.on('error', () => done(null));
    } catch (e) {
      done(null);
    }
  });
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let jpgCount = 0;
  let svgCount = 0;

  // Optional: pass ids as args to refetch only those (e.g. node fetch-assets.js 3 8 12).
  // With no args, all 16 are (re)fetched.
  const onlyIds = process.argv.slice(2).map(Number).filter((n) => Number.isInteger(n));
  const items = onlyIds.length ? MANIFEST.filter((m) => onlyIds.includes(m.id)) : MANIFEST;

  for (const item of items) {
    // Clear any prior output for this id so a re-run is clean.
    for (const ext of ['jpg', 'svg']) {
      const p = path.join(OUT_DIR, `p${item.id}.${ext}`);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }

    // FORCE_SVG (comma list of ids): skip download, write the clean category tile.
    // Used when no free-license photo reliably matches the item, so the UI shows a
    // composed neutral tile instead of an off-topic photo.
    const forceSvg = String(process.env.FORCE_SVG || '').split(',').map(Number);
    if (forceSvg.includes(item.id)) {
      fs.writeFileSync(path.join(OUT_DIR, `p${item.id}.svg`), fallbackSvg(item.category), 'utf8');
      svgCount += 1;
      console.log(`p${item.id}: forced svg (${item.category})`);
      continue;
    }

    let buf = null;
    for (const url of item.urls) {
      process.stdout.write(`p${item.id}: trying ${url.slice(0, 60)}... `);
      buf = await tryDownload(url);
      if (buf) { console.log(`ok (${Math.round(buf.length / 1024)} KB)`); break; }
      console.log('miss');
    }

    if (buf) {
      fs.writeFileSync(path.join(OUT_DIR, `p${item.id}.jpg`), buf);
      jpgCount += 1;
    } else {
      fs.writeFileSync(path.join(OUT_DIR, `p${item.id}.svg`), fallbackSvg(item.category), 'utf8');
      svgCount += 1;
      console.log(`p${item.id}: fallback svg (${item.category})`);
    }
  }

  writeManifest();
  console.log(`\nDone. ${jpgCount} jpg, ${svgCount} svg fallback, ${items.length} processed.`);
}

// Emit a manifest of the ACTUAL file that exists for each featured id so A1's seed can
// set products.image to the real path (jpg or svg) and avoid 404s. Covers all 16 ids
// regardless of a partial run. The buyer app still renders any mix via an onerror tile,
// but a correct path keeps the browser console clean during the live demo.
function writeManifest() {
  const map = {};
  for (const item of MANIFEST) {
    const jpg = path.join(OUT_DIR, `p${item.id}.jpg`);
    const svg = path.join(OUT_DIR, `p${item.id}.svg`);
    if (fs.existsSync(jpg)) map[item.id] = `assets/products/p${item.id}.jpg`;
    else if (fs.existsSync(svg)) map[item.id] = `assets/products/p${item.id}.svg`;
    else map[item.id] = null;
  }
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(map, null, 2) + '\n', 'utf8');
  console.log('Wrote manifest.json (id to actual image path).');
}

run().catch((e) => { console.error(e); process.exit(1); });
