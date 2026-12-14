/**
 * Google Drive UI Integration ("Open with") + Google Picker (100% client-side)
 * Uses strictly non-sensitive scopes: drive.file + drive.install (no CASA audit).
 * External Google scripts are loaded lazily only when Drive integration is triggered.
 */
import { APP_CONFIG } from './config.js';
import { t } from './i18n.js';

let accessToken = null;
let tokenExpiryMs = 0;
let tokenLoginHint = null;
let gisLoaded = false;
let gapiLoaded = false;

export function getGoogleConfig() {
  return {
    clientId: (APP_CONFIG.google.clientId || '').trim(),
    apiKey: (APP_CONFIG.google.apiKey || '').trim(),
    appId: (APP_CONFIG.google.appId || '').trim(),
    scopes: APP_CONFIG.google.scopes
  };
}

export function parseDriveOpenState(search = window.location.search) {
  const params = new URLSearchParams(search);
  const rawState = params.get('state');
  if (!rawState) return null;

  try {
    const parsed = JSON.parse(rawState);
    const ids = Array.isArray(parsed.ids)
      ? parsed.ids
      : Array.isArray(parsed.exportIds)
        ? parsed.exportIds
        : [];
    if (!ids.length) return null;
    return {
      action: parsed.action || 'open',
      ids: ids.map(String),
      userId: parsed.userId ? String(parsed.userId) : null,
      resourceKeys: parsed.resourceKeys && typeof parsed.resourceKeys === 'object'
        ? parsed.resourceKeys
        : {}
    };
  } catch {
    return null;
  }
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') return resolve();
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true';
      resolve();
    }, { once: true });
    script.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
    document.head.appendChild(script);
  });
}

async function ensureGis() {
  if (gisLoaded && window.google?.accounts?.oauth2) return;
  await loadScriptOnce('https://accounts.google.com/gsi/client');
  if (!window.google?.accounts?.oauth2) {
    throw new Error(t('errGisLoad'));
  }
  gisLoaded = true;
}

export function preloadGoogleIdentity() {
  return ensureGis().catch(() => {});
}

async function ensurePickerApi() {
  if (gapiLoaded && window.google?.picker) return;
  await loadScriptOnce('https://apis.google.com/js/api.js');
  await new Promise((resolve, reject) => {
    if (!window.gapi) return reject(new Error(t('errGapiLoad')));
    window.gapi.load('picker', {
      callback: resolve,
      onerror: () => reject(new Error(t('errPickerInit')))
    });
  });
  gapiLoaded = true;
}

function requestTokenWithLoadedGis(cfg, { prompt = '', loginHint = null } = {}) {
  return new Promise((resolve, reject) => {
    const clientConfig = {
      client_id: cfg.clientId,
      scope: cfg.scopes,
      callback: (resp) => {
        if (resp?.error) {
          reject(new Error(resp.error_description || resp.error));
          return;
        }
        if (!resp?.access_token) {
          reject(new Error(t('errTokenMissing')));
          return;
        }
        accessToken = resp.access_token;
        tokenLoginHint = loginHint || null;
        const expiresIn = Number(resp.expires_in || 3500);
        tokenExpiryMs = Date.now() + expiresIn * 1000;
        resolve(accessToken);
      },
      error_callback: (err) => {
        const msg = err?.type === 'popup_failed_to_open'
          ? t('errPopupBlocked')
          : (err?.message || t('errPopupBlocked'));
        reject(new Error(msg));
      }
    };

    if (loginHint) {
      clientConfig.login_hint = loginHint;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient(clientConfig);
    const reqOpts = { prompt };
    if (loginHint) {
      reqOpts.login_hint = loginHint;
    }
    tokenClient.requestAccessToken(reqOpts);
  });
}

export function requestDriveAccessToken({ prompt = '', loginHint = null } = {}) {
  const cfg = getGoogleConfig();
  if (!cfg.clientId) {
    return Promise.reject(new Error('GOOGLE_CLIENT_ID_MISSING'));
  }

  const sameUser = !loginHint || !tokenLoginHint || loginHint === tokenLoginHint;
  if (accessToken && sameUser && Date.now() < tokenExpiryMs - 60_000) {
    return Promise.resolve(accessToken);
  }

  // Run GIS synchronously when already loaded so browsers keep the user gesture (no popup block)
  if (window.google?.accounts?.oauth2) {
    gisLoaded = true;
    return requestTokenWithLoadedGis(cfg, { prompt, loginHint });
  }

  return ensureGis().then(() => requestTokenWithLoadedGis(cfg, { prompt, loginHint }));
}

async function readDriveErrorDetail(res) {
  try {
    const data = await res.json();
    const reason = data?.error?.errors?.[0]?.reason;
    const message = data?.error?.message;
    if (reason && message) return `${reason}: ${message}`;
    return message || reason || '';
  } catch {
    return '';
  }
}

export async function fetchDriveFitFile(fileId, resourceKey = null, { token = null, loginHint = null } = {}) {
  const activeToken = token || await requestDriveAccessToken({ loginHint });
  const headers = { Authorization: `Bearer ${activeToken}` };
  if (resourceKey) {
    headers['X-Goog-Drive-Resource-Keys'] = `${fileId}/${resourceKey}`;
  }

  const metaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,size,mimeType&supportsAllDrives=true`;
  const metaRes = await fetch(metaUrl, { headers });
  if (!metaRes.ok) {
    if (metaRes.status === 401) {
      accessToken = null;
      throw new Error(t('errSessionExpired'));
    }
    const detail = await readDriveErrorDetail(metaRes);
    const baseMsg = t('errDriveMeta', { status: metaRes.status });
    throw new Error(detail ? `${baseMsg} (${detail})` : baseMsg);
  }
  const meta = await metaRes.json();

  const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
  const mediaRes = await fetch(mediaUrl, { headers });
  if (!mediaRes.ok) {
    const detail = await readDriveErrorDetail(mediaRes);
    const baseMsg = t('errDriveDownload', { name: meta.name || fileId, status: mediaRes.status });
    throw new Error(detail ? `${baseMsg} (${detail})` : baseMsg);
  }
  const buffer = await mediaRes.arrayBuffer();

  return {
    id: meta.id || fileId,
    name: meta.name || `${fileId}.fit`,
    buffer,
    source: 'google-drive'
  };
}

export async function openGoogleDrivePicker() {
  const cfg = getGoogleConfig();
  if (!cfg.clientId) {
    throw new Error('GOOGLE_CLIENT_ID_MISSING');
  }
  if (!cfg.apiKey) {
    throw new Error('GOOGLE_API_KEY_MISSING');
  }

  const token = await requestDriveAccessToken();
  await ensurePickerApi();

  return new Promise((resolve, reject) => {
    try {
      const docsView = new window.google.picker.DocsView(window.google.picker.ViewId.DOCS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)
        .setQuery('.fit');

      const allFilesView = new window.google.picker.DocsView(window.google.picker.ViewId.DOCS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false);

      const builder = new window.google.picker.PickerBuilder()
        .setTitle(t('pickerTitle'))
        .setOAuthToken(token)
        .setDeveloperKey(cfg.apiKey)
        .enableFeature(window.google.picker.Feature.MULTISELECT_ENABLED)
        .addView(docsView)
        .addView(allFilesView)
        .setCallback((data) => {
          if (data.action === window.google.picker.Action.PICKED) {
            const docs = (data.docs || []).map((doc) => ({
              id: doc.id,
              name: doc.name,
              resourceKey: doc.resourceKey || null
            }));
            resolve(docs);
          } else if (data.action === window.google.picker.Action.CANCEL) {
            resolve([]);
          }
        });

      if (cfg.appId) {
        builder.setAppId(cfg.appId);
      }

      const picker = builder.build();
      picker.setVisible(true);
    } catch (err) {
      reject(err);
    }
  });
}
