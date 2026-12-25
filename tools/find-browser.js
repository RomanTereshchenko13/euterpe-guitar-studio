/* Dev-only: the system Chromium-family browser the browser tools drive headless.
   $CHROME_PATH wins; then the usual install places on Windows, macOS and Linux. The
   tools install nothing, so with none found they say so and exit. */
'use strict';
const fs = require('fs');
const path = require('path');

function findBrowser() {
  const env = process.env;
  const win = base => base && [
    path.join(base, 'Microsoft/Edge/Application/msedge.exe'),
    path.join(base, 'Google/Chrome/Application/chrome.exe'),
  ];
  const candidates = [
    env.CHROME_PATH,
    ...(win(env.ProgramFiles) || []), ...(win(env['ProgramFiles(x86)']) || []),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge', '/snap/bin/chromium',
  ].filter(Boolean);
  return candidates.find(p => { try { return fs.statSync(p).isFile(); } catch (_) { return false; } }) || null;
}

/* the browser, or exit 1 with where it looked */
function requireBrowser() {
  const b = findBrowser();
  if (!b) {
    console.error('No Edge/Chrome/Chromium found. Install one, or set CHROME_PATH to its executable.');
    process.exit(1);
  }
  return b;
}

module.exports = { findBrowser, requireBrowser };
