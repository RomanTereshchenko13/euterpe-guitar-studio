/* Dev-only type check: runs the TypeScript compiler over src/js (tsconfig.json: plain
   JS, checkJs, one shared global scope like the shipped bundle) and compares what it
   reports with tools/ts-baseline.json.

   The baseline holds the errors that existed when the check was introduced, keyed by
   file + error code + message (no line numbers, so unrelated edits don't shift them).
   The gate is a ratchet:
     - an error that is not in the baseline fails the check;
     - an error in the baseline that no longer occurs also fails, so the baseline only
       ever shrinks: lower it with `npm run typecheck -- --update-baseline`.
   An empty baseline means the code type-checks cleanly.

   Nothing here touches the build: build.js does not read tsconfig.json, src/types/ or
   this file, and the shipped index.html is the same with or without TypeScript.

   Run:  npm run typecheck                       (exits non-zero on any difference)
         npm run typecheck -- --update-baseline  (rewrite the baseline to match) */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const baselinePath = path.join(__dirname, 'ts-baseline.json');
const update = process.argv.includes('--update-baseline');

function tscBin() {
  let pkg;
  try { pkg = require.resolve('typescript/package.json', { paths: [root] }); }
  catch (e) {
    console.error('typecheck: TypeScript is not installed. Run "npm ci" (or "npm install") in the repo root.');
    process.exit(2);
  }
  return path.join(path.dirname(pkg), 'bin', 'tsc');
}

const run = spawnSync(process.execPath, [tscBin(), '-p', path.join(root, 'tsconfig.json'), '--pretty', 'false'],
  { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (run.error) { console.error('typecheck: could not run tsc:', run.error.message); process.exit(2); }
const out = (run.stdout || '') + (run.stderr || '');

/* tsc --pretty false prints one diagnostic per line; a message that continues on
   the next lines indents them. Paths are made repo-relative with forward slashes,
   so the baseline is the same on Windows and Linux. */
const errors = [];
for (const line of out.split(/\r?\n/)) {
  const m = line.match(/^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/);
  if (m) {
    const file = path.relative(root, path.resolve(root, m[1])).split(path.sep).join('/');
    errors.push({ file, line: +m[2], col: +m[3], code: m[4], msg: m[5] });
    continue;
  }
  const g = line.match(/^error (TS\d+): (.*)$/);
  if (g) { errors.push({ file: '(config)', line: 0, col: 0, code: g[1], msg: g[2] }); continue; }
  if (/^\s+\S/.test(line) && errors.length) errors[errors.length - 1].msg += ' ' + line.trim();
}
if (run.status !== 0 && !errors.length) {
  console.error('typecheck: tsc failed without reporting a type error:\n' + out);
  process.exit(2);
}

const keyOf = e => e.file + ' | ' + e.code + ' | ' + e.msg;
const now = {};
errors.forEach(e => { const k = keyOf(e); now[k] = (now[k] || 0) + 1; });

if (update) {
  const sorted = {};
  Object.keys(now).sort().forEach(k => { sorted[k] = now[k]; });
  fs.writeFileSync(baselinePath, JSON.stringify({
    note: 'Known type errors, written by `npm run typecheck -- --update-baseline`. Keys are "file | code | message", values are counts. Only ever shrink it.',
    total: errors.length,
    errors: sorted
  }, null, 2) + '\n');
  console.log('typecheck: baseline written with ' + errors.length + ' known error(s).');
  process.exit(0);
}

let base = {};
try { base = JSON.parse(fs.readFileSync(baselinePath, 'utf8')).errors || {}; }
catch (e) { console.warn('typecheck: no readable tools/ts-baseline.json, so every error counts as new.'); }

const added = [], gone = [];
Object.keys(now).forEach(k => { const extra = now[k] - (base[k] || 0); if (extra > 0) added.push([k, extra]); });
Object.keys(base).forEach(k => { const less = base[k] - (now[k] || 0); if (less > 0) gone.push([k, less]); });

if (added.length) {
  console.error('typecheck: new type error(s):');
  const newKeys = new Set(added.map(a => a[0]));
  errors.filter(e => newKeys.has(keyOf(e)))
    .forEach(e => console.error('  ' + e.file + ':' + e.line + ':' + e.col + '  ' + e.code + '  ' + e.msg));
  console.error('Fix them (a JSDoc type, a declaration in src/types/, or a real bug fix).');
}
if (gone.length) {
  console.error('typecheck: ' + gone.reduce((n, g) => n + g[1], 0) + ' known error(s) no longer occur. Good. Lower the baseline:');
  console.error('  npm run typecheck -- --update-baseline');
  gone.forEach(([k, n]) => console.error('  fixed ' + n + 'x  ' + k));
}
if (added.length || gone.length) process.exit(1);
console.log('typecheck: ok (' + errors.length + ' known error(s) in the baseline, none new).');
