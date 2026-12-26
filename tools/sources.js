/* The one place that says which source files make the app, and in what order. build.js,
   tools/lint.js and tools/audit.js all read it, so the bundle, the lint scope and the
   audit always see the same files in the same order.

   JS: src/js/<area>/NN-name.js or NN-name.ts. The folders are for finding things; the
   ORDER is the NN- prefix of the file name alone (then the name), across all folders,
   exactly as it was when every module sat in one flat folder. Each module imports what it
   uses and exports what others use, for the type checker; readJs() turns it back into
   plain script code: it strips the types (amaro, Node's own type stripper) and the
   imports and exports (toScript, below), and leaves every other character where it was,
   so line and column numbers in lint findings stay those of the source. In the bundle
   every module shares one script scope, so order matters for top-level let/const (they
   are in the temporal dead zone until their file has run); top-level functions are
   hoisted and can live anywhere. The imports don't change the order.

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
/* Every module is an ES module for the type checker (it imports what it uses and exports
   what others use), but the bundle is still one classic script: the modules are concatenated
   in NN- order and all share one scope, so top-level names stay unique across modules.
   toScript() turns a module into that script code: it removes each top-level
   `import … from '…';` and the `export` keyword in front of a top-level declaration.
   Nothing else is allowed at the top level of a module (no `export default`, `export { … }`,
   re-exports or side-effect imports), so that removing these is all it takes.
   It is a scanner, not a regex over the file: an `import` or `export` inside a string, a
   template literal, a comment or a block is left alone, and it only acts at the start of a
   line. With keepColumns the removed text becomes spaces (newlines stay), so every line and
   column is the source's; without it the text is dropped, for the shipped bundle. */
const IMPORT_RE = /import\s+(?:type\s+)?\{[^}]*\}\s*from\s*'[^'\n]+'\s*;/y;
const EXPORT_RE = /export\s+(?=(?:async\s+function|function|const|let|var|class)\b)/y;
function toScript(code, rel, keepColumns) {
  const n = code.length;
  let out = '', i = 0, depth = 0, prev = '', lineStart = true;
  const templates = [];
  const blank = s => keepColumns ? s.replace(/[^\n]/g, ' ') : s.replace(/[^\n]/g, '');
  const copyTo = j => { out += code.slice(i, j); i = j; };
  const lineOf = k => code.slice(0, k).split('\n').length;
  let mode = 'code';
  while (i < n) {
    if (mode === 'template') {
      let j = i;
      while (j < n) {
        if (code[j] === '\\') { j += 2; continue; }
        if (code[j] === '`') { j++; mode = 'code'; prev = '`'; break; }
        if (code[j] === '$' && code[j + 1] === '{') { j += 2; templates.push(depth); depth++; mode = 'code'; prev = '{'; break; }
        j++;
      }
      copyTo(j); lineStart = false; continue;
    }
    const c = code[i], c2 = code[i + 1];
    if (c === '\n') { copyTo(i + 1); lineStart = true; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { copyTo(i + 1); continue; }
    if (lineStart && depth === 0 && (c === 'i' || c === 'e')) {
      const at = re => { re.lastIndex = i; const m = re.exec(code); return m && m[0]; };
      if (/^(import|export)\b/.test(code.slice(i, i + 7))) {
        const imp = c === 'i' ? at(IMPORT_RE) : null, exp = c === 'e' ? at(EXPORT_RE) : null;
        if (imp) { out += blank(imp); i += imp.length; prev = ';'; continue; }
        if (exp) { out += blank(exp); i += exp.length; lineStart = false; continue; }
        throw new Error('src/js/' + rel + ':' + lineOf(i) + ': a module may only use `import { … } from \'…\';` and `export` in front of a function, class, const, let or var declaration');
      }
    }
    lineStart = false;
    if (c === '/' && c2 === '/') { const j = code.indexOf('\n', i); copyTo(j < 0 ? n : j); continue; }
    if (c === '/' && c2 === '*') { const j = code.indexOf('*/', i + 2); copyTo(j < 0 ? n : j + 2); continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && code[j] !== c && code[j] !== '\n') j += code[j] === '\\' ? 2 : 1;
      copyTo(j + 1); prev = c; continue;
    }
    if (c === '`') { copyTo(i + 1); mode = 'template'; continue; }
    if (c === '}' && templates.length && depth - 1 === templates[templates.length - 1]) { templates.pop(); depth--; copyTo(i + 1); mode = 'template'; continue; }
    if (c === '/' && !/[\w$)\]]/.test(prev)) {
      let j = i + 1, inClass = false, closed = false;
      while (j < n && code[j] !== '\n') {
        const d = code[j];
        if (d === '\\') { j += 2; continue; }
        if (d === '[') inClass = true; else if (d === ']') inClass = false;
        else if (d === '/' && !inClass) { j++; closed = true; break; }
        j++;
      }
      if (closed) { while (j < n && /[a-z]/.test(code[j])) j++; copyTo(j); prev = '/'; continue; }
    }
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') depth--;
    copyTo(i + 1); prev = c;
  }
  return out;
}

/* A module's code as script JavaScript: types stripped (a .ts file), then imports and
   exports removed (toScript). keepColumns (the default) keeps every line and column where
   it is in the source, for lint findings; build.js turns it off for the shipped bundle. */
function readJs(rel, opts) {
  const keepColumns = !(opts && opts.keepColumns === false);
  const code = fs.readFileSync(path.join(jsDir, rel), 'utf8');
  return toScript(isTs(rel) ? stripTypes(code, rel) : code, rel, keepColumns);
}

const cssFiles = fs.readdirSync(cssDir).filter(f => f.endsWith('.css')).sort();
const readCss = () => cssFiles.map(f => fs.readFileSync(path.join(cssDir, f), 'utf8')).join('');

module.exports = { root, jsDir, cssDir, jsFiles, jsFile, readJs, toScript, isTs, stem, base, cssFiles, readCss };
