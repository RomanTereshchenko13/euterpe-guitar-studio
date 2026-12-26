/* Build: assemble the shipped single-file app from editable sources.
   Concatenates src/js/<area>/NN-*.{ts,js} (in NN- order across the folders; tools/sources.js
   is the one list, and its readJs strips types, imports and exports) into one <script>, inlines src/css/NN-*.css into <style>,
   and writes index.html. No bundler, no transpile — pure string assembly, so
   the output stays a zero-runtime-dependency single file.

   Run:  node build.js   (or: npm run build) */
'use strict';
const fs = require('fs');
const path = require('path');
const root = __dirname;

/* ---------------------------------------------------------------------------
   Comment stripping for the SHIPPED bundle only.

   src/ is where the explanations live and they stay there untouched — but they
   were also ~22% of the JS and ~28% of the CSS in index.html, i.e. a fifth of
   what every visitor downloads is commentary addressed to whoever edits src/.

   Both strippers are real character scanners, not regexes: a regex that hunts
   for `/*` happily corrupts "https://…" inside a string, a `/regex/` literal,
   or `content: "/*"` in CSS. The JS scanner tracks strings, template literals
   (including nested `${}`), and regex literals; the CSS scanner tracks strings.

   Belt and braces: stripJs output is syntax-checked before it's used, and the
   build falls back to the untouched source if the check fails. A bug in the
   scanner can cost bytes; it can't ship a broken app.
   --------------------------------------------------------------------------- */

// `/` starts a regex literal only when the previous significant token can't end
// an expression. Anything else (identifier, number, `)`, `]`) means division.
function regexCanFollow(prev) {
  if (!prev) return true;
  if (/[\w$)\]]/.test(prev)) return false;
  return true;
}

function stripJs(src) {
  const n = src.length;
  let out = '';
  const literal = [];        // literal[k] = out[k] belongs to a string/template/regex
  const push = (s, isLiteral) => { out += s; for (let k = 0; k < s.length; k++) literal.push(isLiteral); };

  // `templates` holds, for each template literal we're inside an interpolation of,
  // the brace depth its `${` opened at — so the matching `}` resumes the template.
  const templates = [];
  let mode = 'code', braceDepth = 0, prev = '', i = 0;

  while (i < n) {
    if (mode === 'template') {
      let j = i;
      while (j < n) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '`') { j++; mode = 'code'; prev = '`'; break; }
        if (src[j] === '$' && src[j + 1] === '{') {
          j += 2; templates.push(braceDepth); braceDepth++;
          mode = 'code'; prev = '{'; break;
        }
        j++;
      }
      push(src.slice(i, j), true);
      i = j;
      continue;
    }

    const c = src[i], c2 = src[i + 1];

    if (c === '/' && c2 === '/') {                       // line comment
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && c2 === '*') {                       // block comment
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {                        // quoted string
      const q = c; let j = i + 1;
      while (j < n) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === q) { j++; break; }
        j++;
      }
      push(src.slice(i, j), true); prev = q; i = j; continue;
    }
    if (c === '`') {                                     // template literal opens
      push(c, true); i++; mode = 'template'; continue;
    }
    if (c === '}' && templates.length && braceDepth - 1 === templates[templates.length - 1]) {
      templates.pop(); braceDepth--;                     // interpolation closes
      push(c, true); i++; mode = 'template'; continue;
    }
    if (c === '/' && regexCanFollow(prev)) {             // regex literal
      let j = i + 1, inClass = false, closed = false;
      while (j < n) {
        const d = src[j];
        if (d === '\\') { j += 2; continue; }
        if (d === '\n') break;                           // unterminated => it was division
        if (d === '[') inClass = true;
        else if (d === ']') inClass = false;
        else if (d === '/' && !inClass) { j++; closed = true; break; }
        j++;
      }
      if (closed) {
        while (j < n && /[a-z]/.test(src[j])) j++;        // flags
        push(src.slice(i, j), true); prev = '/'; i = j; continue;
      }
    }
    if (c === '{') braceDepth++;
    else if (c === '}') braceDepth--;
    push(c, false);
    if (!/\s/.test(c)) prev = c;
    i++;
  }

  // Comments leave whitespace-only lines behind. Drop such a line only when none
  // of its characters came from a literal, so a blank line inside a template
  // literal (which is real output) is never touched.
  const kept = [];
  let start = 0;
  for (let k = 0; k <= out.length; k++) {
    if (k !== out.length && out[k] !== '\n') continue;
    const text = out.slice(start, k);
    let pureCode = true;
    for (let q = start; q < k; q++) if (literal[q]) { pureCode = false; break; }
    if (!(pureCode && /^[ \t]*$/.test(text))) kept.push(text);
    start = k + 1;
  }
  return kept.join('\n');
}

function stripCss(src) {
  let out = '', i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {
      const q = c; let j = i + 1;
      while (j < n) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === q) { j++; break; }
        j++;
      }
      out += src.slice(i, j); i = j; continue;
    }
    out += c; i++;
  }
  // collapse the blank lines the comments left behind
  return out.replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n');
}

// Compiling the body validates syntax without running a line of it.
/* HTML comments in the template are notes to whoever edits src/ (~24 KB of them),
   so they go too — except the generated-file header, which carries `Version:`.
   A scanner, not a regex: a comment is only recognised in text content, never
   inside a tag (an attribute value may legally contain `<!--`) nor inside the
   raw-text elements (<script>, <style>, <pre>, <textarea>). A comment that fills
   its line(s) takes the line with it, so no blank gaps are left behind. */
function stripHtmlComments(src, keep) {
  let out = '', i = 0;
  const raw = /^<(script|style|pre|textarea)\b/i;
  while (i < src.length) {
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end < 0) { out += src.slice(i); break; }
      const body = src.slice(i, end + 3);
      if (keep && keep(body)) { out += body; i = end + 3; continue; }
      const lineStart = out.lastIndexOf('\n') + 1;
      const before = out.slice(lineStart);
      const nl = src.slice(end + 3).match(/^[ \t]*\r?\n/);
      if (/^[ \t]*$/.test(before) && nl) { out = out.slice(0, lineStart); i = end + 3 + nl[0].length; }
      else i = end + 3;
      continue;
    }
    if (src[i] === '<' && /[A-Za-z\/!]/.test(src[i + 1] || '')) {
      const m = raw.exec(src.slice(i, i + 12));
      // copy the whole tag, honouring quoted attribute values
      let j = i + 1, q = null;
      while (j < src.length && (q || src[j] !== '>')) { const c = src[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; j++; }
      if (m) {   // raw-text element: copy verbatim up to its close tag
        const close = src.toLowerCase().indexOf('</' + m[1].toLowerCase(), j);
        j = close < 0 ? src.length - 1 : close - 1;
      }
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    out += src[i++];
  }
  return out;
}

function parsesAsScript(code) {
  try { new Function(code); return true; } catch (e) { return false; }
}

const tplSrc = fs.readFileSync(path.join(root, 'src', 'index.template.html'), 'utf8');
const tpl = stripHtmlComments(tplSrc, c => c.includes('@@VERSION@@'));
const sources = require('./tools/sources');
const css = sources.readCss();

const jsDir = sources.jsDir;
const jsFiles = sources.jsFiles;
const CHANGELOG_FILE = sources.jsFile('02-changelog.js');

// The changelog is the single source of truth for BOTH the in-app modal and
// CHANGELOG.md, so it's parsed once here and consumed twice below.
const changelogSrc = sources.readJs(CHANGELOG_FILE);
const arrMatch = changelogSrc.match(/=\s*(\[[\s\S]*\]);/);
if (!arrMatch) throw new Error('could not locate CHANGELOG array in 02-changelog.js');
const CHANGELOG = new Function('return ' + arrMatch[1])();

// …but only the newest few releases ship in the bundle. The full history was
// 15% of index.html — release notes nobody scrolls back through, downloaded by
// every visitor. CHANGELOG.md (written below) gets all of it — these entries, then
// the older ones frozen in src/changelog-archive.md — and the modal links there.
// Keep this >= 1 so the current version always has an entry.
const CHANGELOG_KEEP = 5;
const changelogJs = 'const CHANGELOG = ' + JSON.stringify(CHANGELOG.slice(0, CHANGELOG_KEEP)) + ';\n';

// Guitar samples (src/samples/gs-<midi>.mp3) go into the bundle as base64, so the app
// stays one file that fetches nothing: 05-samples.ts holds the token '@@SAMPLES@@'.
const samplesDir = path.join(root, 'src', 'samples');
const samples = {};
if (fs.existsSync(samplesDir)) {
  fs.readdirSync(samplesDir).filter(f => /^gs-\d+\.mp3$/.test(f)).forEach(f => {
    samples[f.match(/\d+/)[0]] = fs.readFileSync(path.join(samplesDir, f)).toString('base64');
  });
}
// The band's recordings (v3.1): src/samples/bd-*.mp3 (drums) and bs-*.mp3 (bass), keyed
// by file name, into 05-samples.ts's token '@@BAND_SAMPLES@@'.
const bandSamples = {};
if (fs.existsSync(samplesDir)) {
  fs.readdirSync(samplesDir).filter(f => /^b[ds]-[a-z0-9-]+\.mp3$/.test(f)).sort().forEach(f => {
    bandSamples[f.slice(0, -4)] = fs.readFileSync(path.join(samplesDir, f)).toString('base64');
  });
}
const jsRaw = jsFiles
  .map(f => (f === CHANGELOG_FILE ? changelogJs : sources.readJs(f, { keepColumns: false })))
  .join('')
  .replace("'@@SAMPLES@@'", () => JSON.stringify(samples))
  .replace("'@@BAND_SAMPLES@@'", () => JSON.stringify(bandSamples));

// Strip comments for the bundle, but only if the result still compiles — a
// scanner bug must degrade to "shipped the comments", never to a broken app.
const jsStripped = stripJs(jsRaw);
const jsOk = parsesAsScript(jsStripped);
if (!jsOk) console.warn('build: comment-stripped JS failed its syntax check — shipping the unstripped source.');
const js = jsOk ? jsStripped : jsRaw;
const cssOut = stripCss(css);

// APP_VERSION is the single source of truth: read it once and inject it into the
// header comment (@@VERSION@@) and the dist filename, so neither drifts from it.
const verMatch = js.match(/APP_VERSION\s*=\s*'([\d.]+)'/);
if (!verMatch) throw new Error('APP_VERSION not found in sources — cannot name versioned build');
const version = verMatch[1];

// Favicon: inline the guitar mark (src/icons/favicon.svg, the icon without its
// Greek-key frame, which is noise at 16-32 px) as a data URI so the single-file
// build stays self-contained (the dist copy has no sidecar files).
// The PNG/manifest icons are separate served files used by the installed PWA.
const iconSvg = fs.readFileSync(path.join(root, 'src', 'icons', 'favicon.svg'), 'utf8')
  .replace(/<!--[\s\S]*?-->/g, '').replace(/\n\s*/g, ' ').replace(/>\s+</g, '><').trim();
const favicon = 'data:image/svg+xml,' + encodeURIComponent(iconSvg);

// Served icons carry a content hash in their URL (icons/icon-512.png?v=1a2b3c4d), in the
// manifest, the apple-touch <link> and the service worker's precache list. A new icon is
// then a new URL: the old worker's cache-first lookup misses it, and the browser's update
// check for an installed app sees the icon changed. Without this, a redrawn icon kept its
// old URL and an installed app went on showing the old one from cache.
// icons/icon.svg is copied from src/ first so its hash is the one that ships.
fs.copyFileSync(path.join(root, 'src', 'icons', 'icon.svg'), path.join(root, 'icons', 'icon.svg'));
const SERVED_ICONS = ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'];
const iconUrl = {};
SERVED_ICONS.forEach(name => {
  const bytes = fs.readFileSync(path.join(root, 'icons', name));
  iconUrl[name] = 'icons/' + name + '?v=' + require('crypto').createHash('sha256').update(bytes).digest('hex').slice(0, 8);
});
const iconRef = name => {
  if (!iconUrl[name]) throw new Error('build: unknown served icon ' + name + ' (add it to SERVED_ICONS)');
  return iconUrl[name];
};

// manifest.webmanifest: written from src/manifest.webmanifest with each icon's src
// versioned as above (edit the source, not the served copy).
const manifestSrc = JSON.parse(fs.readFileSync(path.join(root, 'src', 'manifest.webmanifest'), 'utf8'));
(manifestSrc.icons || []).forEach(ic => {
  const m = /^icons\/([^?]+)$/.exec(ic.src);
  if (!m) throw new Error('build: manifest icon src must be icons/<file> with no query: ' + ic.src);
  ic.src = iconRef(m[1]);
});
const manifestOut = JSON.stringify(manifestSrc, null, 2) + '\n';
fs.writeFileSync(path.join(root, 'manifest.webmanifest'), manifestOut);

// Function replacers: CSS/JS contain `$` (e.g. `${...}`), which a string
// replacement would mis-interpret as $-patterns. A function value is inserted verbatim.
const out = tpl
  .replace(/@@VERSION@@/g, () => version)
  .replace(/@@FAVICON@@/g, () => favicon)
  .replace(/@@ICON:([\w.-]+)@@/g, (_, name) => iconRef(name))
  .replace('@@STYLES@@', () => cssOut)
  .replace('@@SCRIPT@@', () => js);

// index.html: the stable entry point (GitHub Pages URL + what the test suite reads).
fs.writeFileSync(path.join(root, 'index.html'), out);

// sw.js: the service worker, generated from src/sw.template.js. Its cache name carries
// the version AND a hash of the built app: the browser only installs a new worker (and
// the page only offers the update) when sw.js itself changes, so a version alone would
// leave every unreleased change stuck behind the old offline cache.
const swTpl = fs.readFileSync(path.join(root, 'src', 'sw.template.js'), 'utf8');
// The hash covers the manifest too (its icon URLs carry the icons' own hashes), so a new
// icon alone still ships a new worker.
const buildId = version + '-' + require('crypto').createHash('sha256').update(out).update(manifestOut).digest('hex').slice(0, 10);
const coreIcons = SERVED_ICONS.map(name => "  './" + iconUrl[name] + "',").join('\n');
fs.writeFileSync(path.join(root, 'sw.js'), swTpl
  .replace(/@@BUILD@@/g, () => buildId)
  .replace(/@@VERSION@@/g, () => version)
  .replace(/^[ \t]*@@CORE_ICONS@@,?[ \t]*$/m, () => coreIcons));

// icons/icon.svg is published from src/icons/icon.svg above (before its hash is taken).
// The raster PNGs are generated separately (tools/make-icons.js) and committed.

// Versioned standalone copy for file-based sharing / archival. It travels with
// no sidecar files, so strip the served-only <link>s (manifest + apple-touch
// icon) that would otherwise 404 when opened directly. The favicon stays — it's
// an inlined data URI — and 16-pwa.ts self-disables on file://, so this copy is
// fully self-contained.
const distDir = path.join(root, 'dist');
fs.mkdirSync(distDir, { recursive: true });
const versioned = 'guitar-studio-v' + version + '.html';
const standalone = out
  .replace(/<link rel="manifest" href="manifest\.webmanifest">\r?\n/, '')
  .replace(/<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png[^"]*">\r?\n/, '');
fs.writeFileSync(path.join(distDir, versioned), standalone);

// CHANGELOG.md: a human-facing changelog generated from the same CHANGELOG array
// that powers the in-app "What's new" modal, so the two never drift. English
// bullets only (the modal localizes; the repo doc is English). Unlike the
// bundle, this gets the FULL history — it costs the visitor nothing. Releases older
// than the source's list are English only, in src/changelog-archive.md.
let md = '# Changelog\n\n' +
  '_Generated from `src/js/' + CHANGELOG_FILE + '` and `src/changelog-archive.md` by `build.js` — do not edit by hand._\n\n';
CHANGELOG.forEach(rel => {
  md += '## v' + rel.v + ' — ' + rel.date + '\n\n';
  rel.en.forEach(b => { md += '- ' + b + '\n'; });
  md += '\n';
});
md += fs.readFileSync(path.join(root, 'src', 'changelog-archive.md'), 'utf8').replace(/\r\n/g, '\n');
fs.writeFileSync(path.join(root, 'CHANGELOG.md'), md);

console.log('Built from ' + sources.cssFiles.length + ' CSS files + ' + jsFiles.length + ' JS modules:');
jsFiles.forEach(f => console.log('  src/js/' + f));
console.log('Wrote index.html, sw.js, manifest.webmanifest, dist/' + versioned + ', and CHANGELOG.md');
