/* The one place that says which source files make the app, and in what order. build.js,
   tools/lint.js and tools/audit.js all read it, so the bundle, the lint scope and the
   audit always see the same files in the same order.

   JS: src/js/<area>/NN-name.js or NN-name.ts. The folders are for finding things; the
   ORDER is the NN- prefix of the file name alone (then the name), across all folders,
   exactly as it was when every module sat in one flat folder. A .ts module is a plain
   script with type annotations: readJs() strips the types (amaro, Node's own type
   stripper) and leaves every other character where it was, so line and column numbers
   in lint findings and in the bundle stay those of the source. Every module shares one script scope, so
   order matters for top-level let/const (they are in the temporal dead zone until their
   file has run); top-level functions are hoisted and can live anywhere.

   CSS: src/css/NN-name.css, concatenated in file-name order; later files win ties, so
   the v3 layer (60-) and motion (70-) come after the rules they restyle. */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const jsDir = path.join(root, 'src', 'js');
const cssDir = path.join(root, 'src', 'css');

function walk(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(d => {
    const r = rel ? rel + '/' + d.name : d.name;
    return d.isDirectory() ? walk(dir, r) : [r];
  });
}
const base = f => f.slice(f.lastIndexOf('/') + 1);

/* a module's name without its .js/.ts extension: '02-changelog' */
const stem = f => base(f).replace(/\.(js|ts)$/, '');
const isTs = f => f.endsWith('.ts');

/* relative paths under src/js, in bundle order (.d.ts files are types only, never bundled) */
const jsFiles = walk(jsDir).filter(f => (f.endsWith('.js') || f.endsWith('.ts')) && !f.endsWith('.d.ts'))
  .sort((a, b) => base(a) < base(b) ? -1 : base(a) > base(b) ? 1 : 0);
{ const seen = new Set();
  jsFiles.forEach(f => { if (seen.has(stem(f))) throw new Error('two modules named ' + stem(f) + ': names must be unique across folders and extensions'); seen.add(stem(f)); }); }

/* the module whose file name is `name` (e.g. '02-changelog.js'), as a path under src/js.
   The extension doesn't matter, so a module keeps its name when it moves to TypeScript. */
function jsFile(name) {
  const want = name.replace(/\.(js|ts)$/, '');
  const f = jsFiles.find(x => stem(x) === want);
  if (!f) throw new Error('no module named ' + name + ' under src/js');
  return f;
}

/* A module's code as JavaScript. A .js file is returned as it is. A .ts file has its
   type annotations replaced by spaces (amaro, strip-only), so the result has the same
   lines and columns as the source. Only "erasable" TypeScript is accepted: enum,
   namespace and the other constructs that would need generated code are refused here
   (and by tsconfig.json's erasableSyntaxOnly). */
let amaro = null;
function stripTypes(code, rel) {
  if (!amaro) {
    try { amaro = require('amaro'); }
    catch (e) { throw new Error('src/js/' + rel + ' is TypeScript, and stripping its types needs the dev dependency amaro: run "npm ci" (or "npm install") in the repo root.'); }
  }
  try { return amaro.transformSync(code, { mode: 'strip-only' }).code; }
  catch (e) { throw new Error('src/js/' + rel + ': ' + (e && e.message ? e.message : e)); }
}
function readJs(rel) {
  const code = fs.readFileSync(path.join(jsDir, rel), 'utf8');
  return isTs(rel) ? stripTypes(code, rel) : code;
}

const cssFiles = fs.readdirSync(cssDir).filter(f => f.endsWith('.css')).sort();
const readCss = () => cssFiles.map(f => fs.readFileSync(path.join(cssDir, f), 'utf8')).join('');

module.exports = { root, jsDir, cssDir, jsFiles, jsFile, readJs, isTs, stem, base, cssFiles, readCss };
