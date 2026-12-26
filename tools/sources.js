/* The one place that says which source files make the app, and in what order. build.js,
   tools/lint.js and tools/audit.js all read it, so the bundle, the lint scope and the
   audit always see the same files in the same order.

   JS: src/js/<area>/NN-name.js. The folders are for finding things; the ORDER is the
   NN- prefix of the file name alone (then the name), across all folders, exactly as it
   was when every module sat in one flat folder. Every module shares one script scope, so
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

/* relative paths under src/js, in bundle order */
const jsFiles = walk(jsDir).filter(f => f.endsWith('.js'))
  .sort((a, b) => base(a) < base(b) ? -1 : base(a) > base(b) ? 1 : 0);
{ const seen = new Set();
  jsFiles.forEach(f => { if (seen.has(base(f))) throw new Error('two JS modules named ' + base(f) + ': names must be unique across folders'); seen.add(base(f)); }); }

/* the module whose file name is `name` (e.g. '02-changelog.js'), as a path under src/js */
function jsFile(name) {
  const f = jsFiles.find(x => base(x) === name);
  if (!f) throw new Error('no module named ' + name + ' under src/js');
  return f;
}

const cssFiles = fs.readdirSync(cssDir).filter(f => f.endsWith('.css')).sort();
const readCss = () => cssFiles.map(f => fs.readFileSync(path.join(cssDir, f), 'utf8')).join('');

module.exports = { root, jsDir, cssDir, jsFiles, jsFile, base, cssFiles, readCss };
