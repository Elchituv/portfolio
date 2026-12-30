/* Copy to config.js for local use. On Cloudflare Pages, build.mjs writes config.js
   from the SHEET_ID and GOOGLE_CLIENT_ID environment variables, so no ID is committed. */
window.JOB_BOARD = {
  sheetId: 'YOUR_GOOGLE_SHEET_ID',
  googleClientId: 'YOUR_OAUTH_CLIENT_ID.apps.googleusercontent.com'
};
