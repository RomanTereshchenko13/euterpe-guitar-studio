/* Dev-only: rasterize the icon SVGs in src/icons/ into the PNGs the PWA manifest +
   iOS need, using system Edge/Chrome headless (same approach as shoot.js —
   no npm install, no bundled browser). The SVGs stay the editable source;
   PNGs are generated, committed (Pages serves them). Run: node tools/make-icons.js
   (set CHROME=/path/to/chrome when the browser lives somewhere else).

   Sources:
   - src/icons/icon.svg           the rounded tile with the Greek-key frame ("any" icons)
   - src/icons/icon-maskable.svg  full bleed, no frame, the guitar inside the safe circle
                                  (Android crops it to a circle or squircle)
   - src/icons/favicon.svg        inlined by build.js, not rasterized here */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'src', 'icons', name), 'utf8').replace(/<!--[\s\S]*?-->/g, '').trim();
const icon = read('icon.svg');
const maskable = read('icon-maskable.svg');
const outDir = path.join(root, 'icons');
fs.mkdirSync(outDir, { recursive: true });

const CANDIDATES = [
  process.env.CHROME,
  process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Microsoft/Edge/Application/msedge.exe'),
  process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'),
  process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
  process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Google/Chrome/Application/chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
].filter(Boolean);
const browser = CANDIDATES.find(p => fs.existsSync(p));
if (!browser) { console.error('No Edge/Chrome found (set CHROME=/path/to/chrome).'); process.exit(1); }
const fileUrl = p => 'file:///' + p.replace(/\\/g, '/').replace(/^\//, '');

// iOS rounds the apple-touch icon itself and paints transparent corners black,
// so that one is the same tile drawn square (full bleed).
const square = icon.replace(/(<rect width="512" height="512") rx="112"/, '$1');
const jobs = [
  { size: 192, name: 'icon-192.png', svg: icon },
  { size: 512, name: 'icon-512.png', svg: icon },
  { size: 512, name: 'icon-maskable.png', svg: maskable },
  { size: 180, name: 'apple-touch-icon.png', svg: square },
];

for (const j of jobs) {
  const page = path.join(outDir, '_p.html');
  fs.writeFileSync(page, '<!DOCTYPE html><html><head><meta charset="utf-8">' +
    '<style>html,body{margin:0}#i,#i svg{display:block;width:' + j.size + 'px;height:' + j.size + 'px}</style></head>' +
    '<body><div id="i">' + j.svg + '</div></body></html>');
  const out = path.join(outDir, j.name);
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--disable-extensions', '--disable-sync', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--default-background-color=00000000', '--virtual-time-budget=1500',
    '--screenshot=' + out, '--window-size=' + j.size + ',' + j.size, fileUrl(page),
  ], { stdio: 'ignore' });
  fs.unlinkSync(page);
  console.log('  ' + j.name + ' (' + j.size + 'px)');
}
console.log('Wrote icons to icons/');
