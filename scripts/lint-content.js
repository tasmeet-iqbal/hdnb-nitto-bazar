// lint-content.js: content and hygiene lint for the Nitto Bazar sandbox (work order C2).
//
// No dependencies. Scans public/**, server/**, seed/**, shared/**, tests/**, docs/**
// (skips node_modules, data, and binary asset files by extension) and reports, at
// file:line granularity:
//   1. Em dash (U+2014) and en dash (U+2013) characters anywhere.
//   2. Emoji-range characters (pictographs, misc symbols, dingbats, flags, VS-16, ZWJ).
//   3. Runtime external references (http:// or https:// inside src=, href=, url(),
//      fetch() in public/** files. localhost is allowed.
//   4. new Date(, Date.now( outside server/clock.js and tests/. Math.random( outside tests/.
//   5. UTF-8 BOM or stray control characters in .html files.
//
// Exit 1 with a grouped report on any hit. No --fix: fixes here are manual and surgical.
// Run: node scripts/lint-content.js  (npm run lint)

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SCAN_ROOTS = ['public', 'server', 'seed', 'shared', 'tests', 'docs'];
const SKIP_DIR_NAMES = new Set(['node_modules', 'data', '.git']);
const TEXT_EXTS = new Set(['.html', '.css', '.js', '.json', '.md', '.sql', '.svg', '.txt']);

const EM_DASH = String.fromCharCode(0x2014);
const EN_DASH = String.fromCharCode(0x2013);

// Emoji-ish ranges: flags, pictographs (main + extended-A), misc symbols, dingbats,
// misc symbols and arrows, emoji presentation selector, zero-width joiner.
const EMOJI_RE = /[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/u;

const EXTERNAL_ATTR_RE = /\b(?:src|href)\s*=\s*["'](https?:\/\/[^"']+)["']/gi;
const EXTERNAL_URLFN_RE = /\burl\(\s*["']?(https?:\/\/[^"')]+)["']?\s*\)/gi;
const EXTERNAL_FETCH_RE = /\bfetch\(\s*["'`](https?:\/\/[^"'`]+)["'`]/gi;

const NEW_DATE_RE = /\bnew\s+Date\s*\(/;
const DATE_NOW_RE = /\bDate\.now\s*\(/;
const MATH_RANDOM_RE = /\bMath\.random\s*\(/;

function isAllowedHost(url) {
  return /^https?:\/\/localhost(:\d+)?(\/|$)/i.test(url) || /^https?:\/\/127\.0\.0\.1(:\d+)?(\/|$)/i.test(url);
}

// Blank out // and /* */ comment bodies in JS source (keep newlines and string
// literals intact) so checks 3 and 4 look at real code, not prose that documents
// the ban (e.g. a header comment reading "never new Date()/Date.now()"). Dash and
// emoji checks deliberately do NOT use this: those bans apply inside comments too.
function stripJsComments(src) {
  let out = '';
  let state = 'code'; // code | line | block | string | template
  let strChar = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const c2 = src[i + 1];
    if (state === 'code') {
      if (c === '/' && c2 === '/') { state = 'line'; out += '  '; i++; continue; }
      if (c === '/' && c2 === '*') { state = 'block'; out += '  '; i++; continue; }
      if (c === '"' || c === '\'') { state = 'string'; strChar = c; out += c; continue; }
      if (c === '`') { state = 'template'; out += c; continue; }
      out += c;
      continue;
    }
    if (state === 'line') {
      out += (c === '\n' ? '\n' : ' ');
      if (c === '\n') state = 'code';
      continue;
    }
    if (state === 'block') {
      if (c === '*' && c2 === '/') { state = 'code'; out += '  '; i++; continue; }
      out += (c === '\n' ? '\n' : ' ');
      continue;
    }
    if (state === 'string' || state === 'template') {
      out += c;
      if (c === '\\') { out += (c2 || ''); i++; continue; }
      if ((state === 'string' && c === strChar) || (state === 'template' && c === '`')) state = 'code';
      continue;
    }
  }
  return out;
}

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    return out;
  }
  for (const entry of entries) {
    if (SKIP_DIR_NAMES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.isFile() && TEXT_EXTS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

function collectFiles() {
  const files = [];
  for (const root of SCAN_ROOTS) {
    const abs = path.join(ROOT, root);
    if (fs.existsSync(abs)) walk(abs, files);
  }
  return files.sort();
}

const findings = []; // { rule, file, line, snippet }

function addFinding(rule, absFile, lineNo, snippet) {
  findings.push({
    rule,
    file: path.relative(ROOT, absFile).split(path.sep).join('/'),
    line: lineNo,
    snippet: snippet.trim().slice(0, 160),
  });
}

function scanFile(absFile) {
  const relFile = path.relative(ROOT, absFile).split(path.sep).join('/');
  const ext = path.extname(absFile).toLowerCase();
  let raw;
  try {
    raw = fs.readFileSync(absFile);
  } catch (e) {
    return;
  }

  // Check 5a: UTF-8 BOM at start of .html files.
  if (ext === '.html' && raw.length >= 3 && raw[0] === 0xEF && raw[1] === 0xBB && raw[2] === 0xBF) {
    addFinding('bom-control-char', absFile, 1, 'UTF-8 BOM at start of file');
  }

  const text = raw.toString('utf8');
  const lines = text.split(/\r\n|\r|\n/);
  const codeLines = ext === '.js' ? stripJsComments(text).split(/\r\n|\r|\n/) : lines;

  const isUnderPublic = relFile.startsWith('public/');
  const isClockFile = relFile === 'server/clock.js';
  const isUnderTests = relFile.startsWith('tests/');

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;

    // Check 1: em dash / en dash, anywhere.
    if (line.indexOf(EM_DASH) !== -1) addFinding('em-dash', absFile, lineNo, line);
    if (line.indexOf(EN_DASH) !== -1) addFinding('en-dash', absFile, lineNo, line);

    // Check 2: emoji ranges.
    if (EMOJI_RE.test(line)) addFinding('emoji', absFile, lineNo, line);

    // Check 5b: stray control characters in .html files (tab excluded, CR/LF already split out).
    if (ext === '.html') {
      for (let i = 0; i < line.length; i++) {
        const code = line.charCodeAt(i);
        if (code <= 0x1f && code !== 0x09) {
          addFinding('bom-control-char', absFile, lineNo, `control char U+${code.toString(16).padStart(4, '0')} at column ${i + 1}`);
          break;
        }
      }
    }

    // Check 4: forbidden clock/RNG calls, JS only. Uses comment-stripped code so a
    // doc comment describing the ban does not trip the check; reported snippet still
    // shows the original line for readability.
    const codeLine = codeLines[idx] !== undefined ? codeLines[idx] : line;
    if (ext === '.js') {
      if (!isClockFile && !isUnderTests) {
        if (NEW_DATE_RE.test(codeLine)) addFinding('new-date', absFile, lineNo, line);
        if (DATE_NOW_RE.test(codeLine)) addFinding('date-now', absFile, lineNo, line);
      }
      if (!isUnderTests && MATH_RANDOM_RE.test(codeLine)) {
        addFinding('math-random', absFile, lineNo, line);
      }
    }

    // Check 3: runtime external references, public/** only. Same comment-stripped
    // source for .js files; markup/CSS files are checked as-is.
    if (isUnderPublic) {
      const refLine = ext === '.js' ? codeLine : line;
      for (const re of [EXTERNAL_ATTR_RE, EXTERNAL_URLFN_RE, EXTERNAL_FETCH_RE]) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(refLine))) {
          if (!isAllowedHost(m[1])) addFinding('external-ref', absFile, lineNo, line);
        }
      }
    }
  });
}

function main() {
  const files = collectFiles();
  files.forEach(scanFile);

  if (findings.length === 0) {
    console.log(`lint-content: clean (${files.length} files scanned, 0 violations).`);
    process.exit(0);
  }

  const byRule = new Map();
  for (const f of findings) {
    if (!byRule.has(f.rule)) byRule.set(f.rule, []);
    byRule.get(f.rule).push(f);
  }

  const RULE_ORDER = ['em-dash', 'en-dash', 'emoji', 'external-ref', 'new-date', 'date-now', 'math-random', 'bom-control-char'];
  const RULE_LABEL = {
    'em-dash': 'Em dash (U+2014)',
    'en-dash': 'En dash (U+2013)',
    emoji: 'Emoji / pictograph character',
    'external-ref': 'Runtime external reference (http/https in src, href, url(), fetch()',
    'new-date': 'new Date( outside server/clock.js and tests/',
    'date-now': 'Date.now( outside server/clock.js and tests/',
    'math-random': 'Math.random( outside tests/',
    'bom-control-char': 'BOM or stray control character in .html',
  };

  console.log(`lint-content: ${findings.length} violation(s) in ${files.length} files scanned.\n`);
  for (const rule of RULE_ORDER) {
    const group = byRule.get(rule);
    if (!group || group.length === 0) continue;
    console.log(`[${rule}] ${RULE_LABEL[rule]} (${group.length})`);
    for (const f of group) {
      console.log(`  ${f.file}:${f.line}  ${f.snippet}`);
    }
    console.log('');
  }

  process.exit(1);
}

main();
