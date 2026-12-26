#!/usr/bin/env node
/* Code-health audit: a dependency-free report of things worth cleaning, run on demand
   (`node tools/audit.js`, or `--strict` to exit 1 on findings). It complements
   tools/lint.js (which gates CI): lint catches errors; audit lists candidates for a
   human to judge.

   - unused top-level functions and let/const: declared in src/js but never named
     again anywhere in src/js, the template or the tests' hooks
   - CSS selectors written as their own rule in more than one place outside @media
     (the later rule silently overrides the earlier one: fold them together)
   - modules over a size budget, so a growing file is noticed before it is a tangle
   The JS is read as the one shared scope build.js makes of it. */
'use strict';
const fs = require('fs');
const path = require('path');
const sources = require('./sources');
const root = sources.root;
const strict = process.argv.includes('--strict');
const jsDir = sources.jsDir;
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : d.name.endsWith('.js') ? [path.join(dir, d.name)] : []);
}
const files = sources.jsFiles.filter(f => !/^00-vendor-/.test(sources.base(f))).map(f => path.join(jsDir, f));
const src = Object.fromEntries(files.map(f => [path.relative(root, f), fs.readFileSync(f, 'utf8')]));
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
const allJs = Object.values(src).map(stripComments).join('\n');
const template = fs.readFileSync(path.join(root, 'src', 'index.template.html'), 'utf8');
const testDir = path.join(root, 'tests');
const tests = fs.existsSync(testDir) ? walk(testDir).filter(f => !f.includes('node_modules')).map(f => fs.readFileSync(f, 'utf8')).join('\n') : '';
const findings = [];

// --- unused top-level declarations ---
for (const [rel, s] of Object.entries(src)) {
  const lines = stripComments(s).split('\n');
  lines.forEach((ln, i) => {
    const m = ln.match(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/) || ln.match(/^(?:let|const)\s+([A-Za-z_$][\w$]*)\s*=/);
    if (!m) return;
    const name = m[1], re = new RegExp('(^|[^\\w$.])' + name.replace(/\$/g, '\\$') + '(?![\\w$])', 'g');
    const uses = (allJs.match(re) || []).length + (template.match(re) || []).length;
    if (uses <= 1 && !(tests.match(re) || []).length) findings.push(`unused     ${rel}:${i + 1}  ${name}`);
  });
}

// --- CSS selectors written twice outside @media ---
const cssFiles = sources.cssFiles.map(f => path.join(sources.cssDir, f));
const seen = new Map();
for (const f of cssFiles) {
  const css = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  let depth = 0, inMedia = 0, buf = '', line = 1;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\n') line++;
    if (c === '{') {
      const sel = buf.trim();
      if (/^@/.test(sel)) inMedia++;
      else if (depth === inMedia && !inMedia && !/^@|^from$|^to$|^\d+%/.test(sel)) {
        sel.split(',').map(x => x.trim().replace(/\s+/g, ' ')).forEach(x => {
          if (!seen.has(x)) seen.set(x, []);
          seen.get(x).push(path.relative(root, f) + ':' + line);
        });
      }
      depth++; buf = '';
    } else if (c === '}') { depth--; if (inMedia > depth) inMedia = depth; buf = ''; }
    else if (c === ';' && depth > 0) buf = '';
    else buf += c;
  }
}
for (const [sel, at] of seen) if (at.length > 1) findings.push(`css twice  ${sel}  (${at.join(', ')})`);

// --- size budget ---
const BUDGET = 450;
for (const [rel, s] of Object.entries(src)) { const n = s.split('\n').length; if (n > BUDGET) findings.push(`large      ${rel}  ${n} lines (budget ${BUDGET})`); }
for (const f of cssFiles) { const n = fs.readFileSync(f, 'utf8').split('\n').length; if (n > 600) findings.push(`large      ${path.relative(root, f)}  ${n} lines (budget 600)`); }

const order = ['unused', 'css twice', 'large'];
findings.sort((a, b) => order.findIndex(o => a.startsWith(o)) - order.findIndex(o => b.startsWith(o)) || a.localeCompare(b));
console.log(findings.length ? findings.join('\n') : 'audit: nothing to report');
console.log(`\naudit: ${findings.length} finding(s) — ${findings.filter(f => f.startsWith('unused')).length} unused, ${findings.filter(f => f.startsWith('css')).length} CSS selectors written twice, ${findings.filter(f => f.startsWith('large')).length} large files`);
if (strict && findings.length) process.exit(1);
