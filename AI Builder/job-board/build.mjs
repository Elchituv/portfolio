// Writes site/config.js from environment variables, so the Sheet ID and the
// OAuth client ID live in the hosting settings and never in the repository.
// Cloudflare: run as the build command; the deploy step then serves `site`.
// If a variable is missing, the build still succeeds and the site explains
// what is missing, so the first deploy can happen before the IDs exist.
import { writeFileSync } from 'node:fs';

let sheetId = (process.env.SHEET_ID || '').trim();
let googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();

if (sheetId && !/^[A-Za-z0-9_-]{20,}$/.test(sheetId)) {
  console.warn('SHEET_ID does not look like a Google Sheet ID; leaving it empty.');
  sheetId = '';
}
if (googleClientId && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(googleClientId)) {
  console.warn('GOOGLE_CLIENT_ID does not look like an OAuth web client ID; leaving it empty.');
  googleClientId = '';
}
if (!sheetId || !googleClientId) console.warn('SHEET_ID or GOOGLE_CLIENT_ID is not set yet.');

writeFileSync(
  new URL('./site/config.js', import.meta.url),
  `window.JOB_BOARD = ${JSON.stringify({ sheetId, googleClientId })};\n`
);
console.log(`Wrote site/config.js (Sheet ID ${sheetId ? 'set' : 'missing'}, client ID ${googleClientId ? 'set' : 'missing'})`);
