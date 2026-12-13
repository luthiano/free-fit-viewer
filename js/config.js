/**
 * Free FIT Viewer - Public frontend configuration
 *
 * OAuth Client ID and API Key are public frontend identifiers (not secrets).
 * Security is enforced by Google Cloud Authorized JavaScript Origins
 * and API Key HTTP referrer restrictions.
 *
 * Scopes are strictly limited to non-sensitive Drive scopes:
 * - drive.file: access only files explicitly opened/selected by the user
 * - drive.install: allow appearing in Google Drive "Open with" menu
 */
export const APP_CONFIG = {
  appName: 'Free FIT Viewer',
  version: '0.1.0',
  repoUrl: 'https://github.com/luthiano/free-fit-viewer',
  siteUrl: 'https://luthiano.com/free-fit-viewer/',
  google: {
    // Public OAuth Client ID (Web application) in Google Cloud Console
    clientId: '372977403655-a45n4gvd0r4horh5j4k838kajshp8l6s.apps.googleusercontent.com',
    // Public Google Picker API Key (injected at deploy time via GitHub Actions secret GOOGLE_PICKER_API_KEY)
    // Security is enforced in Google Cloud via HTTP referrer restriction (https://luthiano.com/*) and API restriction (Google Picker API only)
    apiKey: '',
    // Numeric Google Cloud Project Number (optional, improves Picker ownership check)
    appId: '372977403655',
    scopes: [
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/drive.install'
    ].join(' ')
  }
};
