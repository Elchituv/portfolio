// Writes site/config.js from environment variables, so the Sheet ID and the
// OAuth client ID live in the hosting settings and never in the repository.
// Cloudflare Pages: build command `node build.mjs`, output directory `site`.
import { writeFileSync } from 'node:fs';

const sheetId = (process.env.SHEET_ID || '').trim();
const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();

if (!/^[A-Za-z0-9_-]{20,}$/.test(sheetId)) {
  console.error('SHEET_ID is missing or not a Google Sheet ID.');
  process.exit(1);
}
if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(googleClientId)) {
  console.error('GOOGLE_CLIENT_ID is missing or not an OAuth web client ID.');
  process.exit(1);
}

writeFileSync(
  new URL('./site/config.js', import.meta.url),
  `window.JOB_BOARD = ${JSON.stringify({ sheetId, googleClientId })};\n`
);
console.log('Wrote site/config.js');
