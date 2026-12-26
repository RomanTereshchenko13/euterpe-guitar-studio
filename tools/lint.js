/* Dev-only static-analysis gate. Concatenates src/js/*.js in the SAME order
   build.js uses and lints the result as ONE shared script scope, then maps every
   finding back to its real src/js file:line. Modelling the single concatenated
   scope is the whole point: it makes `no-undef`, `no-redeclare`, `no-unused-vars`
   and `no-use-before-define` see cross-file references the way the shipped app
   does — the bug class the jsdom suite can't reach.

   No bundled browser, nothing added to the shipped app. ESLint + globals are
   dev-only devDependencies (same status as jsdom in tests/).

   Run:  npm run lint          (exits non-zero on any error) */
'use strict';
const fs = require('fs');
const path = require('path');
const { ESLint } = require('eslint');

const sources = require('./sources');
const root = sources.root;
const jsDir = sources.jsDir;
const concatPath = path.join(__dirname, '.eslint-concat.js');   // gitignored scratch

// Same selection + order as build.js (tools/sources.js): NN- order across src/js/<area>/.
const jsFiles = sources.jsFiles;

// Build the concatenation while recording the concat line each file starts on,
// so a reported line can be mapped back to "src/js/NN-foo.js:localLine".
let out = '';
let newlines = 0;          // newlines written so far == lines fully emitted
const map = [];            // { startLine, rel } per source file, ascending
const countNl = s => (s.match(/\n/g) || []).length;

for (const f of jsFiles) {
  const rel = path.posix.join('src/js', f);
  const banner = `/* ===== ${rel} ===== */\n`;
  out += banner; newlines += countNl(banner);
  map.push({ startLine: newlines + 1, rel });
  let content = sources.readJs(f);
  if (!content.endsWith('\n')) content += '\n';   // keep file boundaries on line breaks
  out += content; newlines += countNl(content);
}
fs.writeFileSync(concatPath, out);

// Map a concat line number back to its source file + local line.
function locate(concatLine) {
  let hit = map[0];
  for (const m of map) { if (m.startLine <= concatLine) hit = m; else break; }
  return { rel: hit.rel, line: concatLine - hit.startLine + 1 };
}

/* ---------------------------------------------------------------------------
   Dead-resource checks. ESLint sees unused *bindings*; it can't see a
   translation key or a CSS class nobody references, because those are strings.
   That's the drift this catches: merging or removing a feature reliably leaves
   orphans behind (the 5c/6a and 5b/5d merges left 7 dead i18n keys and a dead
   .btn.co-prog rule, and the smoke suite was actively pinning two of them).

   Dynamic lookups are the tricky part — `t('qg_'+g)` and `t(head+'_h')` build
   keys at runtime. Rather than hand-maintaining an allowlist that goes stale,
   we harvest the literal fragments that flank a `+` inside a t(...) call and
   treat them as prefixes/suffixes: any key matching one counts as used. Same
   trick for class names assembled as `'ear-'+type`.
   --------------------------------------------------------------------------- */
const tplPath = path.join(root, 'src', 'index.template.html');
const I18N_FILE = sources.jsFile('03-i18n.ts');

// keys declared in a given `uk:{...}` / `en:{...}` block of 03-i18n.ts
function i18nBlock(src, name) {
  const at = src.search(new RegExp('\\b' + name + '\\s*:\\s*\\{'));
  if (at < 0) return null;
  let depth = 0, i = src.indexOf('{', at);
  const start = i;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) break;
  }
  return src.slice(start, i);
}
function blockKeys(block) {
  const keys = new Set();
  // a key sits at the start of the file/line or right after `,` — never inside a
  // value string, which is what a naive /\w+:/ would happily match.
  const re = /(?:^|[{,])\s*([A-Za-z_]\w*)\s*:/gm;
  let m;
  while ((m = re.exec(block))) keys.add(m[1]);
  return keys;
}

function deadResourceReport() {
  const problems = [];
  const i18nSrc = sources.readJs(I18N_FILE);
  const tpl = fs.existsSync(tplPath) ? fs.readFileSync(tplPath, 'utf8') : '';
  const css = sources.readCss();
  const otherJs = jsFiles.filter(f => f !== I18N_FILE)
    .map(f => sources.readJs(f)).join('\n');
  const hay = otherJs + '\n' + tpl;

  /* ---- error-handling guardrail: no silent swallows. Lives here rather than in
     the smoke suite because it's a rule about how src/ is written — the bundle
     ships comment-stripped, so the explanatory comment that satisfies the rule
     isn't visible in the built file any more.

     `catch(_){}` is the codebase's deliberate-swallow marker and stays allowed;
     an empty catch under any other binding is the accidental kind. */
  jsFiles.forEach(f => {
    const lines = sources.readJs(f).split('\n');
    lines.forEach((ln, k) => {
      const m = ln.match(/catch\s*\(\s*(\w+)\s*\)\s*\{\s*\}/);
      if (m && m[1] !== '_')
        problems.push(`src/js/${f}:${k + 1} silent catch(${m[1]}){} — explain it, or use catch(_){} to mark it deliberate`);
    });
  });

  /* ---- no guards that can't fail. Every module shares one script scope, so a
     top-level `function X(){}` exists from the first line of the bundle, whatever
     slot declares it: `typeof X==='function'` is always true and only suggests a
     load-order hazard that isn't there (90 of these were removed in one pass).
     A load-order problem is a `let`/`const` in the TDZ, which no typeof guard of a
     FUNCTION catches anyway. */
  const topFns = new Set();
  jsFiles.forEach(f => {
    const re = /^function\s+([A-Za-z_$][\w$]*)\s*\(/gm; let m;
    const s = sources.readJs(f, { keepColumns: false });   // `export function` loses its export at column 0
    while ((m = re.exec(s))) topFns.add(m[1]);
  });
  jsFiles.filter(f => !/^00-vendor/.test(sources.base(f))).forEach(f => {
    sources.readJs(f).split('\n').forEach((ln, k) => {
      const re = /typeof\s+([A-Za-z_$][\w$]*)\s*[!=]==?\s*['"]function['"]/g; let m;
      while ((m = re.exec(ln))) if (topFns.has(m[1]))
        problems.push(`src/js/${f}:${k + 1} typeof ${m[1]}==='function' can never fail — ${m[1]} is a top-level function in the shared scope; call it directly`);
    });
  });

  /* ---- the platform boundary. Storage, the screen, sound and the mic are reached only
     through src/js/platform/ (04-store, 04-display, 04-audio-out, 04-mic-in), so a native
     shell around the same code replaces those four modules and nothing else. A browser API
     named anywhere else is a way around them. Comments don't count. */
  const PLATFORM_ONLY = [
    [/\blocalStorage\b|\bnavigator\.storage\b/, 'storage: use store (platform/04-store.ts)'],
    [/\bwakeLock\b|\b(?:request|exit)Fullscreen\b|\bfullscreenElement\b|['"]fullscreenchange['"]/, 'the screen: use display (platform/04-display.ts)'],
    [/\bwindow\.(?:webkit)?(?:Offline)?AudioContext\b|\bnew\s+(?:webkit)?(?:Offline)?AudioContext\b|\baudioSession\b|\benumerateDevices\b|['"]devicechange['"]/, 'sound: use audioOut (platform/04-audio-out.ts)'],
    [/\bgetUserMedia\b|\bmediaDevices\b/, 'the mic: use micIn (platform/04-mic-in.ts)'],
  ];
  const blankComments = s => s.replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
  jsFiles.filter(f => !/^(vendor|platform)\//.test(f)).forEach(f => {
    blankComments(sources.readJs(f)).split('\n').forEach((ln, k) => {
      PLATFORM_ONLY.forEach(([re, why]) => { if (re.test(ln)) problems.push(`src/js/${f}:${k + 1} ${why}`); });
    });
  });

  // ---- i18n symmetry (the smoke suite enforces it too; failing here is faster)
  const uk = i18nBlock(i18nSrc, 'uk'), en = i18nBlock(i18nSrc, 'en');
  if (uk && en) {
    const a = blockKeys(uk), b = blockKeys(en);
    [...a].filter(k => !b.has(k)).forEach(k => problems.push(`i18n key '${k}' exists in uk but not en`));
    [...b].filter(k => !a.has(k)).forEach(k => problems.push(`i18n key '${k}' exists in en but not uk`));
  }

  // ---- unreferenced i18n keys
  // literal fragments flanking a `+` inside t(...) => dynamic prefixes / suffixes
  const dynPrefix = [...otherJs.matchAll(/\bt\(\s*'([A-Za-z_]\w*)'\s*\+/g)].map(m => m[1]);
  const dynSuffix = [...otherJs.matchAll(/\+\s*'(\w+)'\s*\)/g)].map(m => m[1]);
  const keys = uk ? blockKeys(uk) : new Set();
  const usedKey = k =>
    new RegExp(`(['"\`])${k}\\1`).test(hay) ||
    new RegExp(`data-i18n=["']${k}["']`).test(tpl) ||
    dynPrefix.some(p => k.startsWith(p)) ||
    dynSuffix.some(s => k.endsWith(s));
  [...keys].filter(k => !usedKey(k)).sort()
    .forEach(k => problems.push(`i18n key '${k}' is never referenced (dead string in both languages)`));

  // ---- referenced-but-undefined i18n keys (the mirror of the two checks above)
  // Those catch a key present in only ONE language, and a key present in both but
  // asked for by nobody. Neither catches the opposite failure: markup or JS asking
  // for a key that exists in NEITHER. That one is silent by construction —
  // applyLang skips an undefined key instead of blanking the element, so the
  // hardcoded Ukrainian fallback in the template quietly becomes the English string
  // too. Exactly how Phase 10/A2's deleted `mode_reference` left a Ukrainian word on
  // the first-run welcome card for every English visitor, past both other checks and
  // past the smoke suite. Only literal `t('key')` calls are collected — `t('qg_'+g)`
  // has no single key to check and is covered by the dynamic-prefix logic above.
  const asked = new Set([
    ...[...tpl.matchAll(/data-i18n=["']([A-Za-z_][\w-]*)["']/g)].map(m => m[1]),
    ...[...otherJs.matchAll(/\bt\(\s*'([A-Za-z_]\w*)'\s*\)/g)].map(m => m[1]),
  ]);
  [...asked].filter(k => !keys.has(k)).sort()
    .forEach(k => problems.push(`i18n key '${k}' is referenced but declared in neither language`));

  // ---- unreferenced CSS classes
  // selector text only: blank out declaration blocks so property values can't
  // masquerade as selectors.
  const selectorText = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{[^{}]*\}/g, '{}');
  const classes = new Set([...selectorText.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(m => m[1]));
  // class names built by concatenation, e.g. `'ear-'+ear.type` or `'pp-'+kind`
  const dynClass = [...otherJs.matchAll(/'([a-zA-Z][\w-]*-)'\s*\+/g)].map(m => m[1]);
  const usedClass = c =>
    new RegExp(`(^|[^\\w-])${c.replace(/-/g, '\\-')}([^\\w-]|$)`).test(hay) ||
    dynClass.some(p => c.startsWith(p));
  [...classes].filter(c => !usedClass(c)).sort()
    .forEach(c => problems.push(`CSS class '.${c}' is styled but never applied in markup or JS`));

  return problems;
}

(async () => {
  try {
    const eslint = new ESLint({ cwd: root });
    const results = await eslint.lintFiles([concatPath]);
    const msgs = results[0] ? results[0].messages : [];

    let errors = 0, warnings = 0;
    const byFile = new Map();
    for (const m of msgs) {
      const { rel, line } = locate(m.line);
      if (!byFile.has(rel)) byFile.set(rel, []);
      byFile.get(rel).push({ line, col: m.column, sev: m.severity, ruleId: m.ruleId, message: m.message });
      if (m.severity === 2) errors++; else warnings++;
    }

    const dead = deadResourceReport();
    errors += dead.length;

    if (msgs.length === 0 && dead.length === 0) {
      console.log(`lint: clean — ${jsFiles.length} modules linted as one scope, no dead strings.`);
    } else {
      for (const [rel, list] of byFile) {
        console.log('\n' + rel);
        list.sort((a, b) => a.line - b.line || a.col - b.col);
        for (const m of list) {
          const tag = m.sev === 2 ? 'error  ' : 'warning';
          console.log(`  ${String(m.line).padStart(4)}:${m.col}  ${tag}  ${m.message}  ${m.ruleId || ''}`);
        }
      }
      if (dead.length) {
        console.log('\ndead resources (' + path.posix.join('src/js', I18N_FILE) + ' · src/css)');
        dead.forEach(p => console.log(`  error    ${p}`));
      }
      console.log(`\nlint: ${errors} error(s), ${warnings} warning(s).`);
    }

    fs.unlinkSync(concatPath);
    process.exit(errors > 0 ? 1 : 0);
  } catch (err) {
    try { fs.unlinkSync(concatPath); } catch { /* already gone */ }
    console.error('lint: failed to run —', err.message);
    process.exit(2);
  }
})();
