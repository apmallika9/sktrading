/**
 * Copy this file to config.js and fill in your Kite Connect credentials.
 * Get API key & secret from: https://developers.kite.trade/
 *
 * ⚠️ PERSONAL USE ONLY: Do not distribute the app with config.js or api_secret.
 * Never commit config.js to version control (add config.js to .gitignore).
 */

export default {
  // Your Kite Connect app API key (public)
  KITE_API_KEY: 'your_api_key',

  // Your Kite Connect app API secret (keep private – personal use only)
  KITE_API_SECRET: 'your_api_secret',

  // Redirect URL you registered in Kite developer console. Must match exactly.
  // Mobile (in-app WebView): zerodhaconnect://kite/callback
  // Web (browser): http://localhost:8081/ or http://YOUR_PC_IP:8081/
  KITE_REDIRECT_URL: 'zerodhaconnect://kite/callback',
};
