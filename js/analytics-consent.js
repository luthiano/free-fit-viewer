/**
 * luthiano.com — Google Analytics 4 com Consent Mode v2 (estritamente opt-in)
 *
 * Princípios de privacidade:
 * - Zero carregamento de scripts ou cookies do Google antes do aceite explícito.
 * - Recursos de publicidade e Google Signals permanentemente desativados.
 * - URLs sanitizadas (sem parâmetros de query, evitando vazamento de tokens/IDs).
 * - Preferência compartilhada na mesma origem https://luthiano.com via localStorage.
 * - Ativo apenas em produção (luthiano.com); forks open-source em outros domínios
 *   nunca enviam dados para esta propriedade.
 */
(function () {
  'use strict';

  var MEASUREMENT_ID = 'G-0DCZ1E7ZYN';
  var CONSENT_KEY = 'luthiano_analytics_consent_v1';
  var PROD_HOSTS = { 'luthiano.com': true, 'www.luthiano.com': true };

  var currentScript = document.currentScript ||
    document.querySelector('script[src*="analytics-consent.js"]');
  var SITE_ID = (currentScript && currentScript.getAttribute('data-site')) || 'main';
  var PRIVACY_URL = (currentScript && currentScript.getAttribute('data-privacy-url')) || '/sobre/#privacidade';

  var hostname = window.location.hostname || '';
  var isProdHost = Boolean(PROD_HOSTS[hostname]);
  var isLocalPreview = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '';
  var debugEnabled = new URLSearchParams(window.location.search).get('debug_analytics') === '1';

  // Em forks de terceiros (outros domínios), não exibe banner nem carrega GA4.
  if (!isProdHost && !isLocalPreview) {
    return;
  }

  var COPY = {
    'pt-BR': {
      ariaLabel: 'Preferências de cookies de análise',
      title: 'Métricas de visitação (opcional)',
      text: 'Usamos Google Analytics 4 (sem anúncios ou perfilamento) apenas se você aceitar, para entender os acessos e melhorar o site. Nenhum arquivo ou dado pessoal é coletado.',
      privacyLink: 'Privacidade',
      googleLink: 'Como o Google usa os dados',
      decline: 'Recusar',
      accept: 'Aceitar',
      statusGranted: 'Análise ativada',
      statusDenied: 'Análise desativada'
    },
    en: {
      ariaLabel: 'Analytics cookie preferences',
      title: 'Optional visit analytics',
      text: 'We use Google Analytics 4 (no ads or profiling) only if you accept, to understand visits and improve the site. No files or personal data are collected.',
      privacyLink: 'Privacy',
      googleLink: 'How Google uses data',
      decline: 'Decline',
      accept: 'Accept',
      statusGranted: 'Analytics enabled',
      statusDenied: 'Analytics disabled'
    }
  };

  function getLang() {
    var htmlLang = (document.documentElement.lang || '').toLowerCase();
    if (htmlLang.indexOf('en') === 0) return 'en';
    if (htmlLang.indexOf('pt') === 0) return 'pt-BR';
    var nav = (navigator.language || 'pt-BR').toLowerCase();
    return nav.indexOf('pt') === 0 ? 'pt-BR' : 'en';
  }

  function readConsent() {
    try {
      var val = window.localStorage.getItem(CONSENT_KEY);
      return val === 'granted' || val === 'denied' ? val : null;
    } catch (_) {
      return null;
    }
  }

  function writeConsent(val) {
    try {
      window.localStorage.setItem(CONSENT_KEY, val);
    } catch (_) {
      // Ignora falhas em navegação privada restrita
    }
  }

  function clearGaCookies() {
    try {
      var cookies = document.cookie ? document.cookie.split(';') : [];
      var hostParts = hostname.split('.');
      var domains = [''];
      if (hostname) domains.push(hostname);
      if (hostParts.length >= 2) {
        domains.push('.' + hostParts.slice(-2).join('.'));
      }
      cookies.forEach(function (pair) {
        var name = pair.split('=')[0].trim();
        if (name === '_ga' || name === '_gid' || name.indexOf('_ga_') === 0) {
          domains.forEach(function (d) {
            var domainAttr = d ? '; domain=' + d : '';
            document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + domainAttr + '; SameSite=Lax';
          });
        }
      });
    } catch (_) {
      // Silencioso
    }
  }

  // Inicializa dataLayer e Consent Mode v2 em estado negado por padrão
  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = window.gtag || gtag;

  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500
  });
  window.gtag('set', 'ads_data_redaction', true);
  window.gtag('set', 'allow_google_signals', false);
  window.gtag('set', 'allow_ad_personalization_signals', false);

  var gaLoaded = false;
  var gaConfigured = false;

  function getCleanLocation() {
    // Remove query string para jamais enviar parâmetros sensíveis (ex.: ?state= do Google Drive)
    return window.location.origin + window.location.pathname;
  }

  function enableAnalytics() {
    window.gtag('consent', 'update', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted'
    });

    if (!isProdHost) {
      if (debugEnabled) {
        console.info('[LuthianoAnalytics] dry-run granted (local preview)', { site: SITE_ID, url: getCleanLocation() });
      }
      return;
    }

    if (!gaLoaded) {
      gaLoaded = true;
      var script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(MEASUREMENT_ID);
      document.head.appendChild(script);
    }

    if (!gaConfigured) {
      gaConfigured = true;
      window.gtag('js', new Date());
      window.gtag('config', MEASUREMENT_ID, {
        page_location: getCleanLocation(),
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_flags: 'SameSite=Lax;Secure',
        anonymize_ip: true
      });
    }
  }

  function disableAnalytics() {
    window.gtag('consent', 'update', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied'
    });
    clearGaCookies();
    if (!isProdHost && debugEnabled) {
      console.info('[LuthianoAnalytics] consent denied & cookies cleared');
    }
  }

  function trackEvent(eventName, params) {
    if (readConsent() !== 'granted') return;
    var payload = Object.assign({ site_section: SITE_ID }, params || {});
    if (!isProdHost) {
      if (debugEnabled) {
        console.info('[LuthianoAnalytics] dry-run event:', eventName, payload);
      }
      return;
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, payload);
    }
  }

  // Estilos encapsulados do banner discreto (respeita tema claro/escuro e deixa livre o VLibras à direita)
  function injectStyles() {
    if (document.getElementById('la-consent-styles')) return;
    var style = document.createElement('style');
    style.id = 'la-consent-styles';
    style.textContent =
      '.la-consent-banner{' +
        'position:fixed;left:16px;bottom:16px;z-index:9999;max-width:430px;width:calc(100% - 32px);' +
        'background:#ffffff;color:#0f2236;border:1px solid #c7d6e6;border-radius:14px;' +
        'box-shadow:0 16px 40px rgba(15,34,54,0.16);padding:14px 16px;' +
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;' +
        'font-size:13px;line-height:1.48;box-sizing:border-box;' +
      '}' +
      ':root.theme-dark .la-consent-banner,body.theme-dark .la-consent-banner{' +
        'background:#122030;color:#eaf2f8;border-color:#264059;box-shadow:0 16px 40px rgba(0,0,0,0.45);' +
      '}' +
      '.la-consent-banner[hidden]{display:none!important;}' +
      '.la-consent-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;}' +
      '.la-consent-title{font-weight:700;font-size:13.5px;margin:0;}' +
      '.la-consent-badge{font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:#e3f6f8;color:#007582;}' +
      ':root.theme-dark .la-consent-badge,body.theme-dark .la-consent-badge{background:#0f3942;color:#6ce0ec;}' +
      '.la-consent-text{margin:0 0 10px;color:#43586e;}' +
      ':root.theme-dark .la-consent-text,body.theme-dark .la-consent-text{color:#b6c7d9;}' +
      '.la-consent-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;}' +
      '.la-consent-links{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px;}' +
      '.la-consent-links a{color:#007582;text-decoration:underline;text-underline-offset:2px;}' +
      ':root.theme-dark .la-consent-links a,body.theme-dark .la-consent-links a{color:#5bd7e4;}' +
      '.la-consent-actions{display:inline-flex;align-items:center;gap:8px;margin-left:auto;}' +
      '.la-consent-btn{' +
        'appearance:none;border-radius:8px;padding:7px 13px;font-size:12.5px;font-weight:600;' +
        'cursor:pointer;border:1px solid #c7d6e6;background:#f0f5fa;color:#0f2236;transition:background .15s ease;' +
      '}' +
      '.la-consent-btn:hover{background:#e2ecf6;}' +
      '.la-consent-btn:focus-visible{outline:2px solid #009aab;outline-offset:2px;}' +
      ':root.theme-dark .la-consent-btn,body.theme-dark .la-consent-btn{' +
        'background:#1b3047;color:#eaf2f8;border-color:#2e4a66;' +
      '}' +
      ':root.theme-dark .la-consent-btn:hover,body.theme-dark .la-consent-btn:hover{background:#233d59;}' +
      '.la-consent-btn-accept{background:#007582;border-color:#007582;color:#ffffff;}' +
      '.la-consent-btn-accept:hover{background:#005f6a;border-color:#005f6a;}' +
      ':root.theme-dark .la-consent-btn-accept,body.theme-dark .la-consent-btn-accept{' +
        'background:#009aab;border-color:#009aab;color:#ffffff;' +
      '}' +
      ':root.theme-dark .la-consent-btn-accept:hover,body.theme-dark .la-consent-btn-accept:hover{' +
        'background:#007f8e;border-color:#007f8e;' +
      '}' +
      '@media (max-width:520px){.la-consent-banner{left:12px;right:12px;bottom:12px;width:auto;max-width:none;}}';
    document.head.appendChild(style);
  }

  var bannerEl = null;

  function renderBannerContent() {
    if (!bannerEl) return;
    var t = COPY[getLang()] || COPY['pt-BR'];
    var saved = readConsent();
    var statusBadge = saved === 'granted'
      ? '<span class="la-consent-badge">' + t.statusGranted + '</span>'
      : saved === 'denied'
        ? '<span class="la-consent-badge">' + t.statusDenied + '</span>'
        : '';

    bannerEl.setAttribute('aria-label', t.ariaLabel);
    bannerEl.innerHTML =
      '<div class="la-consent-head">' +
        '<p class="la-consent-title">' + t.title + '</p>' +
        statusBadge +
      '</div>' +
      '<p class="la-consent-text">' + t.text + '</p>' +
      '<div class="la-consent-footer">' +
        '<div class="la-consent-links">' +
          '<a href="' + PRIVACY_URL + '">' + t.privacyLink + '</a>' +
          '<span aria-hidden="true">·</span>' +
          '<a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">' + t.googleLink + '</a>' +
        '</div>' +
        '<div class="la-consent-actions">' +
          '<button type="button" class="la-consent-btn" data-la-choice="denied">' + t.decline + '</button>' +
          '<button type="button" class="la-consent-btn la-consent-btn-accept" data-la-choice="granted">' + t.accept + '</button>' +
        '</div>' +
      '</div>';
  }

  function ensureBanner() {
    if (bannerEl) return bannerEl;
    injectStyles();
    bannerEl = document.createElement('aside');
    bannerEl.id = 'la-consent-banner';
    bannerEl.className = 'la-consent-banner';
    bannerEl.setAttribute('role', 'dialog');
    bannerEl.setAttribute('aria-modal', 'false');
    bannerEl.hidden = true;

    bannerEl.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-la-choice]') : null;
      if (!btn) return;
      var choice = btn.getAttribute('data-la-choice');
      if (choice === 'granted') {
        writeConsent('granted');
        enableAnalytics();
      } else {
        writeConsent('denied');
        disableAnalytics();
      }
      bannerEl.hidden = true;
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && bannerEl && !bannerEl.hidden && readConsent() !== null) {
        bannerEl.hidden = true;
      }
    });

    document.body.appendChild(bannerEl);
    renderBannerContent();
    return bannerEl;
  }

  function openPreferences() {
    var el = ensureBanner();
    renderBannerContent();
    el.hidden = false;
    var firstBtn = el.querySelector('[data-la-choice="denied"]');
    if (firstBtn) firstBtn.focus();
  }

  // Observa trocas de idioma (PT/EN) em tempo real para atualizar o banner aberto
  function observeLangChanges() {
    if (typeof MutationObserver === 'undefined') return;
    new MutationObserver(function () {
      if (bannerEl && !bannerEl.hidden) {
        renderBannerContent();
      }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }

  // Instrumentação de eventos anônimos de alto valor (sem PII, sem nomes de arquivo, sem GPS)
  function bindEvents() {
    document.addEventListener('click', function (ev) {
      var target = ev.target && ev.target.closest ? ev.target : null;
      if (!target) return;

      // Botão de preferências de cookies no rodapé
      var prefsBtn = target.closest('[data-analytics-prefs]');
      if (prefsBtn) {
        ev.preventDefault();
        openPreferences();
        return;
      }

      if (SITE_ID === 'main') {
        var link = target.closest('a[href]');
        if (link) {
          var href = link.getAttribute('href') || '';
          if (href.indexOf('chromewebstore.google.com') !== -1) {
            trackEvent('project_cta_click', { project_name: 'tre_ce_ext', cta_type: 'chrome_web_store' });
          } else if (href.indexOf('microsoftedge.microsoft.com') !== -1) {
            trackEvent('project_cta_click', { project_name: 'tre_ce_ext', cta_type: 'edge_addons' });
          } else if (href.indexOf('workspace.google.com/marketplace') !== -1) {
            trackEvent('project_cta_click', { project_name: 'free_fit_viewer', cta_type: 'google_workspace_marketplace' });
          } else if (href.indexOf('/free-fit-viewer') !== -1) {
            trackEvent('project_cta_click', { project_name: 'free_fit_viewer', cta_type: 'web_app' });
          } else if (href.indexOf('/workout-heatmap') !== -1) {
            trackEvent('project_cta_click', { project_name: 'workout_heatmap', cta_type: 'configurator' });
          } else if (href.indexOf('github.com/luthiano/') !== -1) {
            var m = href.match(/github\.com\/luthiano\/([^/#?]+)/);
            trackEvent('project_cta_click', { project_name: m ? m[1] : 'github_profile', cta_type: 'github' });
          } else if (href.indexOf('linkedin.com/in/luthiano') !== -1) {
            trackEvent('social_profile_click', { network: 'linkedin' });
          } else if (href.indexOf('instagram.com/luthiano') !== -1) {
            trackEvent('social_profile_click', { network: 'instagram' });
          } else if (href.indexOf('strava.com/') !== -1) {
            trackEvent('social_profile_click', { network: 'strava' });
          }
          return;
        }

        if (target.closest('#pg-owl-btn')) {
          trackEvent('playground_interaction', { action: 'open_owl_popup' });
        } else if (target.closest('[data-pg-select]')) {
          trackEvent('playground_interaction', { action: 'quick_select_norm' });
        } else if (target.closest('[data-pipe-stage]')) {
          var stageBtn = target.closest('[data-pipe-stage]');
          trackEvent('fit2cal_sim_interaction', { action: 'pipeline_stage', value: stageBtn.getAttribute('data-pipe-stage') || '' });
        } else if (target.closest('[data-f2c-sample]')) {
          var sampleBtn = target.closest('[data-f2c-sample]');
          trackEvent('fit2cal_sim_interaction', { action: 'sample_select', value: sampleBtn.getAttribute('data-f2c-sample') || '' });
        } else if (target.closest('#f2c-privacy-toggle')) {
          trackEvent('fit2cal_sim_interaction', { action: 'privacy_mode_toggle' });
        } else if (target.closest('[data-wh-attr]')) {
          var ctrl = target.closest('[data-wh-attr]');
          trackEvent('heatmap_live_control', {
            control: ctrl.getAttribute('data-wh-attr') || '',
            value: ctrl.getAttribute('data-wh-val') || ''
          });
        } else if (target.closest('#wh-copy-snippet-btn')) {
          trackEvent('heatmap_live_control', { control: 'copy_snippet', value: 'main_showcase' });
        }
      } else if (SITE_ID === 'free-fit-viewer') {
        if (target.closest('#btnLocalFile')) {
          trackEvent('ffv_action', { action: 'click_local_file' });
        } else if (target.closest('#btnDrive') || target.closest('#btnDriveAuthorizeOpen')) {
          trackEvent('ffv_action', { action: 'click_google_drive' });
        } else if (target.closest('#btnDemo')) {
          trackEvent('ffv_action', { action: 'click_demo' });
        } else if (target.closest('#btnToggleCompare')) {
          trackEvent('ffv_action', { action: 'toggle_compare' });
        } else if (target.closest('#btnShareDownload')) {
          trackEvent('ffv_action', { action: 'share_card_download' });
        } else if (target.closest('#btnShareCopy')) {
          trackEvent('ffv_action', { action: 'share_card_copy' });
        } else if (target.closest('#btnConfirmGpxDownload')) {
          trackEvent('ffv_action', { action: 'export_gpx' });
        }
      } else if (SITE_ID === 'workout-heatmap') {
        if (target.closest('#btnCopySnippet')) {
          trackEvent('wh_action', { action: 'copy_snippet' });
        } else if (target.closest('#tabWebComp')) {
          trackEvent('wh_action', { action: 'switch_embed_mode', mode: 'webcomp' });
        } else if (target.closest('#tabIframe')) {
          trackEvent('wh_action', { action: 'switch_embed_mode', mode: 'iframe' });
        } else if (target.closest('#btnPickCsv')) {
          trackEvent('wh_action', { action: 'pick_local_csv' });
        } else if (target.closest('#btnDownloadJson')) {
          trackEvent('wh_action', { action: 'download_json' });
        }
      }
    });
  }

  function init() {
    observeLangChanges();
    bindEvents();

    var saved = readConsent();
    if (saved === 'granted') {
      enableAnalytics();
    } else if (saved === 'denied') {
      disableAnalytics();
    } else {
      ensureBanner().hidden = false;
    }
  }

  window.LuthianoAnalytics = {
    getConsent: readConsent,
    openPreferences: openPreferences,
    trackEvent: trackEvent
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
