/**
 * Google Drive™ UI Integration ("Open with") + Google Picker (100% client-side)
 * Uses strictly non-sensitive scopes: drive.file + drive.install (no CASA audit).
 * External Google scripts are loaded lazily only when Drive integration is triggered.
 * Short-lived OAuth tokens (~1h) are shared across tabs via BroadcastChannel and
 * cached temporarily in localStorage (cleared automatically on expiry or Disconnect).
 *
 * Google Drive™ is a trademark of Google LLC.
 */
import { APP_CONFIG } from './config.js';
import { t } from './i18n.js';

const TOKEN_STORAGE_KEY = 'ffv_drive_token_v1';
const TOKEN_CHANNEL_NAME = 'ffv_drive_auth_v1';
const TOKEN_SAFETY_MARGIN_MS = 60_000;

let accessToken = null;
let tokenExpiryMs = 0;
let tokenLoginHint = null;
let gisLoaded = false;
let gapiLoaded = false;

const sessionListeners = new Set();
let authChannel = null;

function notifySessionChange() {
  const active = hasActiveDriveSession();
  sessionListeners.forEach((fn) => {
    try {
      fn(active);
    } catch {
      // Ignore UI listener errors
    }
  });
}

function isTokenUsable(token, expiryMs, storedHint, requestedHint = null) {
  if (!token || !Number.isFinite(expiryMs)) return false;
  if (Date.now() >= expiryMs - TOKEN_SAFETY_MARGIN_MS) return false;
  if (requestedHint && storedHint && requestedHint !== storedHint) return false;
  return true;
}

function readStoredTokenRecord() {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.token !== 'string' || !Number.isFinite(parsed.expiryMs)) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    if (Date.now() >= parsed.expiryMs - TOKEN_SAFETY_MARGIN_MS) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return {
      token: parsed.token,
      expiryMs: parsed.expiryMs,
      loginHint: parsed.loginHint ? String(parsed.loginHint) : null
    };
  } catch {
    return null;
  }
}

function writeStoredTokenRecord(token, expiryMs, loginHint) {
  try {
    localStorage.setItem(
      TOKEN_STORAGE_KEY,
      JSON.stringify({
        token,
        expiryMs,
        loginHint: loginHint || null
      })
    );
  } catch {
    // Ignore storage quota or private-mode restrictions; RAM + BroadcastChannel still work
  }
}

function removeStoredTokenRecord() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

function hydrateMemoryToken(token, expiryMs, loginHint = null) {
  accessToken = token;
  tokenExpiryMs = expiryMs;
  tokenLoginHint = loginHint || null;
}

function getAuthChannel() {
  if (authChannel) return authChannel;
  if (typeof BroadcastChannel !== 'function') return null;
  try {
    authChannel = new BroadcastChannel(TOKEN_CHANNEL_NAME);
    authChannel.addEventListener('message', (event) => {
      const msg = event?.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'REQUEST_TOKEN') {
        const current = getCachedTokenRecord(msg.loginHint || null);
        if (current) {
          authChannel.postMessage({
            type: 'TOKEN_GRANTED',
            requestId: msg.requestId || null,
            token: current.token,
            expiryMs: current.expiryMs,
            loginHint: current.loginHint
          });
        }
      } else if (msg.type === 'TOKEN_UPDATED') {
        if (isTokenUsable(msg.token, msg.expiryMs, msg.loginHint || null)) {
          hydrateMemoryToken(msg.token, msg.expiryMs, msg.loginHint || null);
          notifySessionChange();
        }
      } else if (msg.type === 'TOKEN_CLEARED') {
        accessToken = null;
        tokenExpiryMs = 0;
        tokenLoginHint = null;
        notifySessionChange();
      }
    });
  } catch {
    authChannel = null;
  }
  return authChannel;
}

function saveTokenSession(token, expiryMs, loginHint = null) {
  hydrateMemoryToken(token, expiryMs, loginHint);
  writeStoredTokenRecord(token, expiryMs, loginHint);
  const ch = getAuthChannel();
  if (ch) {
    try {
      ch.postMessage({
        type: 'TOKEN_UPDATED',
        token,
        expiryMs,
        loginHint: loginHint || null
      });
    } catch {
      // Ignore channel post errors
    }
  }
  notifySessionChange();
}

function getCachedTokenRecord(loginHint = null) {
  if (isTokenUsable(accessToken, tokenExpiryMs, tokenLoginHint, loginHint)) {
    return {
      token: accessToken,
      expiryMs: tokenExpiryMs,
      loginHint: tokenLoginHint
    };
  }
  const stored = readStoredTokenRecord();
  if (stored && isTokenUsable(stored.token, stored.expiryMs, stored.loginHint, loginHint)) {
    hydrateMemoryToken(stored.token, stored.expiryMs, stored.loginHint);
    return stored;
  }
  return null;
}

export function hasActiveDriveSession(loginHint = null) {
  return Boolean(getCachedTokenRecord(loginHint));
}

export function onDriveSessionChange(listener) {
  if (typeof listener !== 'function') return () => {};
  getAuthChannel();
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

export function clearDriveSession({ broadcast = true, revoke = false } = {}) {
  const tokenToRevoke = accessToken || readStoredTokenRecord()?.token || null;
  accessToken = null;
  tokenExpiryMs = 0;
  tokenLoginHint = null;
  removeStoredTokenRecord();

  if (revoke && tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(tokenToRevoke, () => {});
    } catch {
      // Best-effort revoke
    }
  }

  if (broadcast) {
    const ch = getAuthChannel();
    if (ch) {
      try {
        ch.postMessage({ type: 'TOKEN_CLEARED' });
      } catch {
        // Ignore channel post errors
      }
    }
  }

  notifySessionChange();
}

export function acquireSilentDriveToken(loginHint = null, timeoutMs = 180) {
  const cached = getCachedTokenRecord(loginHint);
  if (cached) {
    return Promise.resolve(cached.token);
  }

  const ch = getAuthChannel();
  if (!ch) {
    return Promise.resolve(null);
  }

  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ch.removeEventListener('message', onMsg);
      resolve(val);
    };

    const onMsg = (event) => {
      const msg = event?.data;
      if (!msg || msg.type !== 'TOKEN_GRANTED') return;
      if (msg.requestId && msg.requestId !== requestId) return;
      if (isTokenUsable(msg.token, msg.expiryMs, msg.loginHint || null, loginHint)) {
        hydrateMemoryToken(msg.token, msg.expiryMs, msg.loginHint || null);
        writeStoredTokenRecord(msg.token, msg.expiryMs, msg.loginHint || null);
        notifySessionChange();
        finish(msg.token);
      }
    };

    const timer = setTimeout(() => finish(null), timeoutMs);
    ch.addEventListener('message', onMsg);
    try {
      ch.postMessage({
        type: 'REQUEST_TOKEN',
        requestId,
        loginHint: loginHint || null
      });
    } catch {
      finish(null);
    }
  });
}

if (typeof window !== 'undefined') {
  getAuthChannel();
  window.addEventListener('storage', (event) => {
    if (event.key !== TOKEN_STORAGE_KEY) return;
    if (!event.newValue) {
      accessToken = null;
      tokenExpiryMs = 0;
      tokenLoginHint = null;
    } else {
      const stored = readStoredTokenRecord();
      if (stored) {
        hydrateMemoryToken(stored.token, stored.expiryMs, stored.loginHint);
      }
    }
    notifySessionChange();
  });
}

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
        const expiresIn = Number(resp.expires_in || 3500);
        const expiryMs = Date.now() + expiresIn * 1000;
        saveTokenSession(resp.access_token, expiryMs, loginHint || null);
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

  const cached = getCachedTokenRecord(loginHint);
  if (cached && !prompt) {
    return Promise.resolve(cached.token);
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
      clearDriveSession({ broadcast: true, revoke: false });
      const err = new Error(t('errSessionExpired'));
      err.httpStatus = 401;
      throw err;
    }
    const detail = await readDriveErrorDetail(metaRes);
    const baseMsg = t('errDriveMeta', { status: metaRes.status });
    const err = new Error(detail ? `${baseMsg} (${detail})` : baseMsg);
    err.httpStatus = metaRes.status;
    throw err;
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
        .setQuery('.fit OR .tcx OR .gpx OR .gz');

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
