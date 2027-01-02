/**
 * Búzios Admin — plans, images, texts, submissions, clients
 */
(function () {
  'use strict';

  // Password lives only in Worker secret ADMIN_PASSWORD — never hardcoded here.
  // After successful login we keep the typed value in memory + sessionStorage for API calls.
  let sessionPassword = sessionStorage.getItem('buzios_admin_pw') || '';
  const PUBLISH_URL = 'https://buzios-publish.gymngola.workers.dev/publish';
  const ADMIN_DATA_URL = 'https://buzios-publish.gymngola.workers.dev/admin/data';
  const CLOUD_NAME = 'ogtzpc3v';
  const UPLOAD_PRESET = 'buzios_unsigned';
  const CATALOG_FOLDER = 'buzios';
  // Worker proxy = always fresh (avoids Cloudinary CDN 30-day cache)
  const CATALOG_JSON_URL = 'https://buzios-publish.gymngola.workers.dev/catalog';
  /** Worker /admin/data can hang on restrictive networks (e.g. gym Wi‑Fi). Never wait forever. */
  const WORKER_FETCH_MS = 12000;

  /**
   * fetch with AbortController timeout.
   * Rejects with err.name === 'AbortError' on timeout (or caller abort).
   */
  async function fetchWithTimeout(url, options, ms) {
    const timeoutMs = typeof ms === 'number' ? ms : WORKER_FETCH_MS;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const opts = Object.assign({}, options || {});
      if (ctrl) {
        if (options && options.signal) {
          // Honour both caller signal and timeout
          const onAbort = () => ctrl.abort();
          if (options.signal.aborted) ctrl.abort();
          else options.signal.addEventListener('abort', onAbort, { once: true });
        }
        opts.signal = ctrl.signal;
      }
      return await fetch(url, opts);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function isTimeoutError(err) {
    return !!(err && (err.name === 'AbortError' || /abort/i.test(String(err.message || ''))));
  }

  function getAdminPassword() {
    return sessionPassword || sessionStorage.getItem('buzios_admin_pw') || '';
  }

  function setSessionPassword(pw) {
    sessionPassword = pw || '';
    if (pw) sessionStorage.setItem('buzios_admin_pw', pw);
    else sessionStorage.removeItem('buzios_admin_pw');
  }

  const ADMIN_USERS = [
    'Julio Figueiredo',
    'Nataniel Figueiredo',
    'Keuria Oliveira',
    'Garcia Kissanga',
    'Amarildo Salvador',
    'Maria Eusébio',
    'José Muacovaco'
  ];

  function getAdminName() {
    try {
      return sessionStorage.getItem('buzios_admin_name') || localStorage.getItem('buzios_admin_name') || '';
    } catch (e) {
      return '';
    }
  }

  function getAuthEpoch() {
    try {
      const n = parseInt(sessionStorage.getItem('buzios_admin_epoch') || '0', 10);
      return Number.isFinite(n) ? n : 0;
    } catch (e) {
      return 0;
    }
  }

  function setAuthEpoch(n) {
    try {
      if (n != null && n !== '') sessionStorage.setItem('buzios_admin_epoch', String(n));
      else sessionStorage.removeItem('buzios_admin_epoch');
    } catch (e) {}
  }

  /** If server auth epoch moved ahead, invalidate this browser session. */
  function checkAuthEpochFromServer(serverEpoch) {
    if (serverEpoch == null || serverEpoch === '') return;
    const remote = parseInt(serverEpoch, 10);
    if (!Number.isFinite(remote) || remote < 1) return;
    const local = getAuthEpoch();
    if (!local) {
      setAuthEpoch(remote);
      return;
    }
    if (remote > local) {
      forceRemoteLogout('Sessão terminada remotamente. Entre de novo.');
    }
  }

  function forceRemoteLogout(message) {
    stopStoreSync();
    setSessionPassword('');
    setAuthEpoch(null);
    try { sessionStorage.removeItem('buzios_admin_name'); } catch (e) {}
    sessionStorage.removeItem(LS.auth);
    localStorage.removeItem(LS.auth);
    document.documentElement.classList.remove('admin-authed');
    $('#adminApp')?.classList.add('hidden');
    $('#loginScreen')?.classList.remove('hidden');
    if ($('#loginError')) {
      $('#loginError').textContent = message || 'Sessão terminada. Entre de novo.';
      $('#loginError').style.display = 'block';
    }
    toast(message || 'Sessão terminada');
  }

  function setAdminName(name) {
    const n = String(name || '').trim();
    try {
      if (n) {
        sessionStorage.setItem('buzios_admin_name', n);
        localStorage.setItem('buzios_admin_name', n);
      } else {
        sessionStorage.removeItem('buzios_admin_name');
        localStorage.removeItem('buzios_admin_name');
      }
    } catch (e) {}
    const el = $('#adminUserLabel');
    if (el) el.textContent = n || '—';
  }

  function updateAdminUserLabel() {
    const el = $('#adminUserLabel');
    if (el) el.textContent = getAdminName() || '—';
  }
  const SITE_IMAGE_SLOTS = [
    { key: 'hero', label: 'Hero 1 (página inicial)' },
    { key: 'hero2', label: 'Hero 2 (página inicial)' },
    { key: 'intro', label: 'Secção Sobre / Intro' },
    { key: 'services', label: 'Secção “O que oferecemos” (fundo)' },
    { key: 'cta', label: 'CTA “Pronto para começar?” (início)' },
    { key: 'ginasio', label: 'Página Ginásio (hero)' },
    { key: 'ginasio_equip1', label: 'Ginásio — Equipamento (foto 1)' },
    { key: 'ginasio_equip2', label: 'Ginásio — Equipamento (foto 2)' },
    { key: 'ginasio_equip3', label: 'Ginásio — Equipamento (foto 3)' },
    { key: 'ginasio_cta', label: 'Ginásio — CTA “Marque a sua visita”' },
    { key: 'natacao', label: 'Página Natação (hero)' },
    { key: 'natacao_equip1', label: 'Natação — Instalações (foto 1)' },
    { key: 'natacao_equip2', label: 'Natação — Instalações (foto 2)' },
    { key: 'natacao_equip3', label: 'Natação — Instalações (foto 3)' },
    { key: 'natacao_cta', label: 'Natação — CTA “Inscreva-se na escola”' },
    { key: 'planos', label: 'Planos & Preços (hero)' },
    { key: 'inscricao', label: 'Inscrição (hero)' },
    { key: 'contacto', label: 'Contacto (hero)' },
    { key: 'contacto_form', label: 'Contacto — fundo do formulário' },
    { key: 'promo', label: 'Promo / banner extra' }
  ];

  const LS = {
    auth: 'buzios_admin_auth',
    products: 'buzios_products_override',
    texts: 'buzios_texts_override',
    images: 'buzios_images_override',
    media: 'buzios_media_library',
    dirty: 'buzios_draft_dirty'
  };

  let products = [];
  let texts = { pt: {}, en: {} };
  let images = {};
  let mediaLibrary = [];
  let store = { submissions: [], clients: [], newsletters: [] };
  let editingId = null;
  let editingClientId = null;
  /** Slot key waiting for a pick from the media library (or null). */
  let pendingSlotKey = null;

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2800);
  }

  // ── Platform subscription reminder (Workers Dev plan for Búzios) ──
  // End date: 2027-01-03 (end of day, local). Show from 3 days before.
  // Permanent kill: set SUB_REMIND_DISABLED = true (developer turns off after payment).
  // Dismiss is in-memory only → reappears on every hard reload / fresh login.
  const SUB_REMIND_DISABLED = false;
  const SUB_REMIND_END = new Date(2027, 0, 3, 23, 59, 59, 999).getTime();
  const SUB_REMIND_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
  let subRemindTimer = null;
  let subRemindDismissedThisLoad = false;

  function subRemindRemaining() {
    const ms = Math.max(0, SUB_REMIND_END - Date.now());
    const totalH = Math.floor(ms / 3600000);
    const days = Math.floor(totalH / 24);
    const hours = totalH % 24;
    return { days: days, hours: hours, ms: ms };
  }

  function updateSubRemindCountdown() {
    const r = subRemindRemaining();
    const dEl = $('#subRemindDays');
    const hEl = $('#subRemindHours');
    if (dEl) dEl.textContent = String(r.days);
    if (hEl) hEl.textContent = String(r.hours);
  }

  function closeSubRemind() {
    const modal = $('#subRemindModal');
    if (modal) modal.classList.remove('open');
    if (subRemindTimer) {
      clearInterval(subRemindTimer);
      subRemindTimer = null;
    }
    subRemindDismissedThisLoad = true;
  }

  function maybeShowSubRemind() {
    if (SUB_REMIND_DISABLED) return;
    if (subRemindDismissedThisLoad) return;
    const now = Date.now();
    // Only from 3 days before end (and keep showing after expiry until disabled)
    if (now < SUB_REMIND_END - SUB_REMIND_WINDOW_MS) return;
    const modal = $('#subRemindModal');
    if (!modal) return;
    updateSubRemindCountdown();
    modal.classList.add('open');
    if (subRemindTimer) clearInterval(subRemindTimer);
    subRemindTimer = setInterval(updateSubRemindCountdown, 60000);
  }

  /**
   * Styled confirm — replaces window.confirm.
   * opts: { title, confirmLabel, cancelLabel, danger }
   * @returns {Promise<boolean>}
   */
  function adminConfirm(message, opts) {
    opts = opts || {};
    const modal = $('#adminConfirmModal');
    if (!modal) return Promise.resolve(window.confirm(message));
    const titleEl = $('#adminConfirmTitle');
    const msgEl = $('#adminConfirmMsg');
    const okBtn = $('#adminConfirmOk');
    const cancelBtn = $('#adminConfirmCancel');
    if (titleEl) titleEl.textContent = opts.title || 'Confirmar';
    if (msgEl) msgEl.textContent = message || '';
    if (okBtn) {
      okBtn.textContent = opts.confirmLabel || 'Confirmar';
      okBtn.classList.toggle('is-danger', !!opts.danger);
    }
    if (cancelBtn) cancelBtn.textContent = opts.cancelLabel || 'Cancelar';
    modal.classList.add('open');
    return new Promise((resolve) => {
      function finish(val) {
        modal.classList.remove('open');
        okBtn && okBtn.removeEventListener('click', onOk);
        cancelBtn && cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(val);
      }
      function onOk(e) { e.preventDefault(); finish(true); }
      function onCancel(e) { e.preventDefault(); finish(false); }
      function onBackdrop(e) { if (e.target === modal) finish(false); }
      function onKey(e) {
        if (e.key === 'Escape') finish(false);
        if (e.key === 'Enter') finish(true);
      }
      okBtn && okBtn.addEventListener('click', onOk);
      cancelBtn && cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
      setTimeout(() => { try { okBtn && okBtn.focus(); } catch (_) {} }, 30);
    });
  }

  /**
   * Styled single-field prompt — replaces window.prompt.
   * @returns {Promise<string|null>} null if cancelled
   */
  function adminPrompt(message, defaultValue, opts) {
    opts = opts || {};
    const modal = $('#adminPromptModal');
    if (!modal) return Promise.resolve(window.prompt(message, defaultValue));
    const titleEl = $('#adminPromptTitle');
    const msgEl = $('#adminPromptMsg');
    const input = $('#adminPromptInput');
    const okBtn = $('#adminPromptOk');
    const cancelBtn = $('#adminPromptCancel');
    if (titleEl) titleEl.textContent = opts.title || 'Editar';
    if (msgEl) {
      msgEl.textContent = message || '';
      msgEl.style.display = message ? '' : 'none';
    }
    if (input) {
      input.type = opts.inputType || 'text';
      input.value = defaultValue != null ? String(defaultValue) : '';
      input.placeholder = opts.placeholder || '';
    }
    if (okBtn) okBtn.textContent = opts.confirmLabel || 'OK';
    if (cancelBtn) cancelBtn.textContent = opts.cancelLabel || 'Cancelar';
    modal.classList.add('open');
    return new Promise((resolve) => {
      function finish(val) {
        modal.classList.remove('open');
        okBtn && okBtn.removeEventListener('click', onOk);
        cancelBtn && cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(val);
      }
      function onOk(e) {
        e.preventDefault();
        finish(input ? input.value : '');
      }
      function onCancel(e) { e.preventDefault(); finish(null); }
      function onBackdrop(e) { if (e.target === modal) finish(null); }
      function onKey(e) {
        if (e.key === 'Escape') finish(null);
        if (e.key === 'Enter') finish(input ? input.value : '');
      }
      okBtn && okBtn.addEventListener('click', onOk);
      cancelBtn && cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
      setTimeout(() => {
        try {
          if (input) {
            input.focus();
            input.select();
          }
        } catch (_) {}
      }, 30);
    });
  }

  // Password show/hide
  const passToggle = $('#passToggle');
  if (passToggle) {
    passToggle.addEventListener('click', () => {
      const input = $('#adminPass');
      if (input.type === 'password') {
        input.type = 'text';
        passToggle.textContent = 'Ocultar';
      } else {
        input.type = 'password';
        passToggle.textContent = 'Mostrar';
      }
    });
  }

  function checkAuth() {
    // Session only: password + auth flag live in sessionStorage (survive hard reload,
    // not full tab/PWA close). Never use localStorage for auth — shared devices.
    try { localStorage.removeItem(LS.auth); } catch (e) {}
    const authed = sessionStorage.getItem(LS.auth) === '1';
    const hasPw = !!getAdminPassword();
    // Pre-fill last user on the login form
    const sel = $('#adminUser');
    if (sel) {
      const last = getAdminName() || localStorage.getItem('buzios_admin_name') || '';
      if (ADMIN_USERS.indexOf(last) >= 0) sel.value = last;
    }
    const name = getAdminName();
    const hasName = !!(name && ADMIN_USERS.indexOf(name) >= 0);
    if (authed && hasPw && hasName) {
      setAdminName(name);
      showApp({ resume: true });
    } else {
      // Always land on a clean login screen — never leave half-auth / empty shell
      try {
        sessionStorage.removeItem(LS.auth);
      } catch (e) {}
      document.documentElement.classList.remove('admin-authed');
      $('#adminApp')?.classList.add('hidden');
      $('#loginScreen')?.classList.remove('hidden');
      if (authed && !hasPw && $('#loginError')) {
        $('#loginError').textContent = 'Sessão expirada neste dispositivo. Introduza a palavra-passe de novo.';
        $('#loginError').style.display = 'block';
      }
    }
  }
  async function showApp(opts) {
    const resume = !!(opts && opts.resume);
    document.documentElement.classList.add('admin-authed');
    $('#loginScreen').classList.add('hidden');
    $('#adminApp').classList.remove('hidden');
    updateAdminUserLabel();
    if (!resume) toast('A carregar catálogo…');
    await loadState();
    let ok = await loadStore();
    // One automatic retry — common on gym Wi‑Fi / installed PWA cold start
    if (!ok && getAdminPassword()) {
      await new Promise(r => setTimeout(r, 800));
      ok = await loadStore();
    }
    // If password vanished mid-load (PWA session cleared), forceRemoteLogout already ran
    if (!getAdminPassword()) return;
    renderAll();
    // Panel may have been restored before store/clients existed — load live data now
    try {
      const saved = sessionStorage.getItem('buzios_admin_panel');
      if (saved && $('#panel-' + saved)) activatePanel(saved);
    } catch (e) {}
    startStoreSync();
    // Platform subscription reminder (Workers Dev plan)
    try { maybeShowSubRemind(); } catch (e) {}
  }

  function logoutAdmin() {
    stopStoreSync();
    setSessionPassword('');
    setAuthEpoch(null);
    // Keep last selected name in localStorage for convenience; clear session only
    try { sessionStorage.removeItem('buzios_admin_name'); } catch (e) {}
    sessionStorage.removeItem(LS.auth);
    localStorage.removeItem(LS.auth);
    document.documentElement.classList.remove('admin-authed');
    $('#adminApp').classList.add('hidden');
    $('#loginScreen').classList.remove('hidden');
    const pass = $('#adminPass');
    if (pass) {
      pass.value = '';
      pass.focus();
    }
    if ($('#loginError')) $('#loginError').style.display = 'none';
    // Pre-select last user if still in the list
    const sel = $('#adminUser');
    if (sel) {
      const last = localStorage.getItem('buzios_admin_name') || '';
      sel.value = ADMIN_USERS.indexOf(last) >= 0 ? last : '';
    }
    toast('Sessão terminada');
  }

  async function loginWithPassword(pw) {
    const password = String(pw || '').trim();
    const adminName = ($('#adminUser') && $('#adminUser').value) || getAdminName() || '';
    const errEl = $('#loginError');
    if (!adminName || ADMIN_USERS.indexOf(adminName) < 0) {
      if (errEl) {
        errEl.textContent = 'Seleccione o seu nome';
        errEl.style.display = 'block';
      }
      return false;
    }
    if (!password) {
      if (errEl) {
        errEl.textContent = 'Introduza a palavra-passe';
        errEl.style.display = 'block';
      }
      return false;
    }
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, action: 'auth', adminName }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) {
        if (errEl) {
          errEl.textContent = 'Palavra-passe incorrecta';
          errEl.style.display = 'block';
        }
        return false;
      }
      const data = await res.json();
      if (!data || !data.ok) {
        if (errEl) {
          errEl.textContent = 'Palavra-passe incorrecta';
          errEl.style.display = 'block';
        }
        return false;
      }
      setSessionPassword(password);
      setAdminName(adminName);
      if (data.authEpoch != null) setAuthEpoch(data.authEpoch);
      sessionStorage.setItem(LS.auth, '1');
      try { localStorage.removeItem(LS.auth); } catch (e) {}
      if (errEl) errEl.style.display = 'none';
      showApp();
      return true;
    } catch (e) {
      console.warn('Login failed', e);
      if (errEl) {
        errEl.textContent = isTimeoutError(e)
          ? 'Servidor não respondeu. Verifique a rede (Wi‑Fi do ginásio pode bloquear a API).'
          : 'Sem ligação ao servidor. Verifique a rede e tente de novo.';
        errEl.style.display = 'block';
      }
      return false;
    }
  }

  // When staff switches back to this tab/device, pull latest immediately
  document.addEventListener('visibilitychange', () => {
    if (!$('#adminApp') || $('#adminApp').classList.contains('hidden')) return;
    if (!document.hidden) {
      // Restart interval at focus cadence and fetch now
      startStoreSync();
      refreshStoreIfChanged();
    }
  });
  window.addEventListener('focus', () => {
    if ($('#adminApp') && !$('#adminApp').classList.contains('hidden')) {
      refreshStoreIfChanged();
    }
  });
  window.addEventListener('online', () => {
    if ($('#adminApp') && !$('#adminApp').classList.contains('hidden')) {
      setSyncStatus('syncing');
      refreshStoreIfChanged();
    }
  });
  $('#loginBtn').addEventListener('click', () => {
    loginWithPassword($('#adminPass').value);
  });
  $('#adminPass').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('#loginBtn').click();
  });
  const logoutBtn = $('#logoutAdminBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      logoutAdmin();
    });
  }

  $('#forceLogoutAllBtn')?.addEventListener('click', async () => {
    if (!(await adminConfirm(
      'Terminar a sessão em TODOS os dispositivos com o painel aberto?\n\nTodos (incluindo você) terão de entrar de novo.',
      { title: 'Terminar sessões', confirmLabel: 'Terminar todas', danger: true }
    ))) return;
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action: 'force_logout_all',
          adminName: getAdminName()
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        toast((data && data.error) || 'Não foi possível terminar as sessões');
        return;
      }
      // Invalidate this browser immediately
      forceRemoteLogout('Todas as sessões foram terminadas. Entre de novo.');
    } catch (e) {
      toast(isTimeoutError(e) ? 'Servidor não respondeu' : 'Erro de rede');
    }
  });

  // Close modals when clicking the dimmed backdrop (not the panel itself)
  function bindModalBackdropClose(modalId) {
    const modal = $('#' + modalId);
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });
  }
  // clientModal uses requestCloseClientModal (dirty-form guard) — see below
  bindModalBackdropClose('prodModal');
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Client modal: handled by dedicated listener (may confirm dirty close)
    if ($('#clientModal')?.classList.contains('open')) return;
    if ($('#photoLightbox')?.classList.contains('open')) return;
    $$('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
    $$('.client-row .row-more[open]').forEach(d => { d.open = false; });
  });

  // Close "Mais" menus when clicking anywhere outside them
  document.addEventListener('click', (e) => {
    const openMenus = $$('.client-row .row-more[open]');
    if (!openMenus.length) return;
    openMenus.forEach(d => {
      if (!d.contains(e.target)) d.open = false;
    });
  });
  // Prevent the toggle click from immediately re-closing via the document listener
  // (details toggle happens before bubble; closing only when outside is enough)

  const PANEL_TITLES = {
    inbox: 'Inscrições',
    contacts: 'Contactos',
    newsletters: 'Newsletter',
    clients: 'Clientes',
    accounts: 'Contas de membros',
    receitas: 'Receitas',
    trainings: 'Treinos',
    products: 'Planos',
    images: 'Imagens',
    texts: 'Textos',
    audit: 'Histórico',
    guide: 'Guia'
  };

  /** Panels that edit the public website catalog (need Publish). */
  const PUBLISH_PANELS = { products: true, images: true, texts: true };

  function isPanelActive(name) {
    const panel = $('#panel-' + name);
    return !!(panel && panel.classList.contains('active'));
  }

  function activatePanel(name, opts) {
    if (!name) return;
    // skipFetch: UI-only switch (used on early reload restore before store is loaded)
    const skipFetch = !!(opts && opts.skipFetch);
    $$('.admin-tabs button').forEach(b => {
      b.classList.toggle('active', b.dataset.panel === name);
    });
    $$('.panel').forEach(p => p.classList.remove('active'));
    const panel = $('#panel-' + name);
    if (panel) panel.classList.add('active');
    const titleEl = $('#sectionTitle');
    if (titleEl) titleEl.textContent = PANEL_TITLES[name] || name;
    const publishBar = $('#publishBar');
    if (publishBar) {
      if (PUBLISH_PANELS[name]) publishBar.removeAttribute('hidden');
      else publishBar.setAttribute('hidden', '');
    }
    try {
      sessionStorage.setItem('buzios_admin_panel', name);
    } catch (e) {}
    if (skipFetch) return;
    // Live data panels: refresh when opened (clients force full D1 overlay)
    if (name === 'clients') {
      overlayClientsFromD1({ force: true });
      refreshStoreIfChanged();
      // Month training badges on the Clientes list need trainings_summary
      // (same payload as Treinos — not loaded on every poll to save D1 reads).
      refreshTrainingsSummary({ silent: true }).then(() => {
        if (isPanelActive('clients')) renderClients();
      });
    } else if (name === 'inbox' || name === 'contacts' || name === 'newsletters') {
      refreshStoreIfChanged();
    }
    // Opening Newsletter clears the "unseen" badge (no status field on rows)
    if (name === 'newsletters') {
      markNewslettersSeen();
    }
    if (name === 'accounts') {
      overlayClientsFromD1({ force: true }).then(() => {
        if (isPanelActive('accounts')) renderAccountsPanel();
      }).catch(() => {
        if (isPanelActive('accounts')) renderAccountsPanel();
      });
      refreshStoreIfChanged();
    }
    if (name === 'receitas') {
      renderReceitasPanel();
      overlayClientsFromD1({ force: true }).then(() => {
        if (isPanelActive('receitas')) renderReceitasPanel();
      }).catch(() => {
        if (isPanelActive('receitas')) renderReceitasPanel();
      });
      refreshStoreIfChanged();
    }
    if (name === 'trainings') {
      refreshStoreIfChanged();
      loadTrainingsPanel();
    }
    if (name === 'audit') {
      loadAuditLog();
    }
    
  }

  $$('.admin-tabs button').forEach(btn => {
    btn.addEventListener('click', () => activatePanel(btn.dataset.panel));
  });

  // Keep the same tab after reload (UI only — data loads after showApp/loadStore)
  try {
    const saved = sessionStorage.getItem('buzios_admin_panel');
    if (saved && $('#panel-' + saved)) activatePanel(saved, { skipFetch: true });
  } catch (e) {}

  /**
   * Source of truth:
   * 1. Defaults (products.js)
   * 2. Live catalog.json from Cloudinary (shared across browsers)
   * 3. If this browser has an unpublished draft (dirty flag), layer localStorage on top
   * After publish → clear dirty and sync local to published state.
   * Media library is always local-only.
   */
  async function loadState() {
    products = (window.DEFAULT_PRODUCTS || []).map(x => ({ ...x }));
    texts = JSON.parse(JSON.stringify(window.DEFAULT_TEXTS || { pt: {}, en: {} }));
    images = Object.assign({}, window.DEFAULT_SITE_IMAGES || {});

    try {
      mediaLibrary = JSON.parse(localStorage.getItem(LS.media) || '[]');
    } catch (e) {
      mediaLibrary = [];
    }

    let loadedRemote = false;
    try {
      const res = await fetch(CATALOG_JSON_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.products) && data.products.length) {
          products = data.products.map(x => ({ ...x }));
        }
        if (data.texts) {
          texts = JSON.parse(JSON.stringify(data.texts));
        }
        if (data.images && typeof data.images === 'object') {
          images = Object.assign({}, images, data.images);
        }
        loadedRemote = true;
      }
    } catch (e) {
      console.warn('Catalog fetch failed', e);
    }

    const hasDirtyDraft = localStorage.getItem(LS.dirty) === '1';

    if (hasDirtyDraft || !loadedRemote) {
      // Keep unpublished work in this browser
      try {
        const p = localStorage.getItem(LS.products);
        if (p) products = JSON.parse(p);
      } catch (e) {}
      try {
        const t = localStorage.getItem(LS.texts);
        if (t) texts = JSON.parse(t);
      } catch (e) {}
      try {
        const i = localStorage.getItem(LS.images);
        if (i) images = Object.assign({}, images, JSON.parse(i));
      } catch (e) {}
      if (hasDirtyDraft) {
        toast('Rascunho local neste browser (Produtos/Imagens/Textos). Publique ou ignore.');
      }
    } else {
      // Clean browser → match live catalog
      localStorage.setItem(LS.products, JSON.stringify(products));
      localStorage.setItem(LS.texts, JSON.stringify(texts));
      localStorage.setItem(LS.images, JSON.stringify(images));
    }
  }

  async function loadStoreFromCloudinaryDirect() {
    const url =
      'https://res.cloudinary.com/' +
      CLOUD_NAME +
      '/raw/upload/' +
      CATALOG_FOLDER +
      '/store.json?_=' +
      Date.now() +
      '&cb=' +
      Math.random().toString(36).slice(2, 8);
    // Timeout — a hung Cloudinary fetch used to leave admin stuck on "Em sincronização"
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || typeof data !== 'object') return null;
      return data;
    } catch (e) {
      console.warn('Cloudinary store fetch failed/timed out', e && e.message);
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** Multi-device + multi-tab sync. */
  let lastKnownUpdatedAt = null;
  let storeFetchInFlight = false;
  /** Last ops load failure: null | 'timeout' | 'network' — drives sync status + empty state. */
  let lastOpsLoadError = null;
  let localWriteInFlight = 0;
  let localWriteUntil = 0; // pause remote poll briefly after local write
  let storeSyncTimer = null;
  // D1 free-tier: keep polls sparse. Clients full-table read is expensive (~400 rows each).
  // Focused tab: 3 min; background: 10 min. Panel open / local write still force refresh.
  const STORE_SYNC_FOCUS_MS = 180000;
  const STORE_SYNC_HIDDEN_MS = 600000;
  const CLIENTS_OVERLAY_MIN_MS = 180000; // min gap between silent full clients overlays
  let lastClientsOverlayAt = 0;
  const LOCAL_WRITE_COOLDOWN_MS = 1800;
  let syncChannel = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      syncChannel = new BroadcastChannel('buzios-admin-store');
      syncChannel.onmessage = (ev) => {
        const msg = ev && ev.data;
        if (!msg || msg.type !== 'store' || !msg.store) return;
        // Ignore our own echoes shortly after a local write
        if (Date.now() < localWriteUntil) return;
        const remoteAt = msg.store.updatedAt || null;
        if (remoteAt && remoteAt === lastKnownUpdatedAt) return;
        applyStore(msg.store, { silent: true, source: 'tab' });
      };
    }
  } catch (e) {}

  function storeTimestamp(s) {
    if (!s || !s.updatedAt) return 0;
    const t = Date.parse(s.updatedAt);
    return Number.isFinite(t) ? t : 0;
  }

  function storeScore(s) {
    if (!s) return -1;
    return (
      (s.clients || []).length +
      (s.submissions || []).length +
      (s.newsletters || []).length
    );
  }

  /** Prefer newer updatedAt; richness only as tie-breaker. */
  function preferStoreSnapshot(a, b) {
    if (!a) return b;
    if (!b) return a;
    const ta = storeTimestamp(a);
    const tb = storeTimestamp(b);
    if (ta !== tb) return ta > tb ? a : b;
    return storeScore(a) >= storeScore(b) ? a : b;
  }

  function setSyncStatus(kind, detail) {
    const el = $('#syncStatus');
    if (!el) return;
    el.dataset.state = kind || 'idle';
    if (kind === 'syncing') el.textContent = 'A sincronizar…';
    else if (kind === 'ok') el.textContent = detail || 'Sincronizado';
    else if (kind === 'remote') el.textContent = detail || 'Actualizado noutro dispositivo';
    else if (kind === 'error') el.textContent = detail || 'Falha de sincronização';
    else el.textContent = detail || 'Em sincronização';
  }

  function broadcastStore(next) {
    if (!syncChannel || !next) return;
    try {
      syncChannel.postMessage({ type: 'store', store: next, at: Date.now() });
    } catch (e) {}
  }

  function applyStore(next, ops) {
    const opts = ops || {};
    const silent = !!opts.silent;
    const source = opts.source || 'server';
    // D1 is source of truth for clients (WRITE_OPS_TO_STORE=false). Server/Cloudinary
    // snapshots lag behind mutations — never paint their clients list into the UI.
    // Tab broadcasts already carry post-overlay D1 data, so they may apply clients.
    const deferClients = !!opts.deferClients || (source !== 'tab' && source !== 'local');
    const prevAt = lastKnownUpdatedAt;
    const nextAt = next && next.updatedAt ? next.updatedAt : null;
    const changed = !!(nextAt && nextAt !== prevAt);
    // Don't clobber a newer local view with an older remote snapshot
    if (nextAt && prevAt && storeTimestamp({ updatedAt: nextAt }) < storeTimestamp({ updatedAt: prevAt })) {
      return false;
    }
    // CRITICAL: never replace a non-empty local store with an empty remote
    // (this was the main cause of "clientes desapareceram")
    const localScore = storeScore(store);
    const nextScore = storeScore(next);
    if (localScore > 0 && nextScore <= 0) {
      console.warn('Blocked empty store overwrite', { localScore, nextScore, nextAt, prevAt });
      setSyncStatus('error', 'Servidor devolveu vazio — mantive os dados locais');
      return false;
    }
    // Prefer richer if timestamps are equal / missing
    if (localScore > nextScore && storeTimestamp(store) >= storeTimestamp(next || {})) {
      return false;
    }
    if (deferClients && next) {
      // Keep current clients (often [] on first load, or last D1 overlay) until overlay runs
      const existingClients = store.clients || [];
      store = Object.assign({}, next, { clients: existingClients });
    } else {
      store = next || store;
    }
    if (nextAt) lastKnownUpdatedAt = nextAt;
    renderInbox();
    renderContacts();
    renderNewsletters();
    if (!deferClients) {
      renderClients();
      if (isPanelActive('trainings')) renderTrainingsPanel();
    }
    if (silent && changed && prevAt) {
      const label = source === 'tab'
        ? 'Actualizado noutro separador'
        : 'Actualizado noutro dispositivo';
      toast(label);
      setSyncStatus('remote', label);
      setTimeout(() => setSyncStatus('ok', 'Sincronizado'), 2500);
    } else if (!silent) {
      setSyncStatus('ok', 'Sincronizado');
    }
    return changed;
  }

  /** Placeholder stats + list while the forced D1 clients overlay is in flight. */
  function showClientsLoading() {
    const summary = $('#clientsSummary');
    if (summary) {
      summary.innerHTML =
        '<button type="button" class="stat ok" data-stat-filter="activo" disabled><strong>…</strong><span>Activos</span></button>' +
        '<button type="button" class="stat warn" data-stat-filter="a_expirar" disabled><strong>…</strong><span>A expirar (7d)</span></button>' +
        '<button type="button" class="stat danger" data-stat-filter="recem_expirados" disabled><strong>…</strong><span>Recém expirados (7d)</span></button>' +
        '<button type="button" class="stat danger" data-stat-filter="expirado" disabled><strong>…</strong><span>Expirados</span></button>' +
        '<button type="button" class="stat danger" data-stat-filter="em_divida" disabled><strong>…</strong><span>Em dívida</span></button>' +
        '<button type="button" class="stat neutral" data-stat-filter="pendente" disabled><strong>…</strong><span>Pendentes</span></button>';
    }
    const list = $('#clientsList');
    if (list && !(store.clients || []).length) {
      list.innerHTML = '<div class="clients-empty">A carregar clientes…</div>';
    }
  }

  /** Sort clients in the browser (avoids expensive SQL ORDER BY on every poll). */
  function sortClientsList(list) {
    if (!Array.isArray(list)) return [];
    return list.slice().sort((a, b) => {
      const ma = a && a.memberNumber != null ? Number(a.memberNumber) : null;
      const mb = b && b.memberNumber != null ? Number(b.memberNumber) : null;
      const aNull = ma == null || Number.isNaN(ma);
      const bNull = mb == null || Number.isNaN(mb);
      if (aNull !== bNull) return aNull ? 1 : -1;
      if (!aNull && !bNull && ma !== mb) return ma - mb;
      return String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'pt', {
        sensitivity: 'base'
      });
    });
  }

  /**
   * Overlay store.clients with D1 list (source of truth for clients).
   * @param {{ force?: boolean }} [opts] force=true bypasses the silent throttle
   *   (use after local writes and when opening the Clientes panel).
   */
  async function overlayClientsFromD1(opts) {
    if (!getAdminPassword()) return false;
    const force = !!(opts && opts.force);
    if (!force && lastClientsOverlayAt && Date.now() - lastClientsOverlayAt < CLIENTS_OVERLAY_MIN_MS) {
      return false;
    }
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: getAdminPassword(), action: 'd1_get_clients', adminName: getAdminName() }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) {
        console.warn('D1 clients overlay HTTP', res.status);
        return false;
      }
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.clients)) return false;
      // Prefer D1 when it has data (or equal count). Never replace non-empty local with empty D1.
      if (data.clients.length === 0 && (store.clients || []).length > 0) return false;
      store.clients = sortClientsList(data.clients);
      lastClientsOverlayAt = Date.now();
      lastOpsLoadError = null;
      renderClients();
      // Treinos list depends on store.clients — refresh if that panel is open
      if (isPanelActive('trainings')) renderTrainingsPanel();
      if (isPanelActive('receitas')) renderReceitasPanel();
      return true;
    } catch (e) {
      console.warn('D1 clients overlay failed', e);
      lastOpsLoadError = isTimeoutError(e) ? 'timeout' : 'network';
      return false;
    }
  }

  /** Ids already known this session (null = not seeded yet → no toast on first load). */
  let knownEnrollmentIds = null;
  let knownContactIds = null;
  let knownNewsletterIds = null;
  /** Newsletter has no status field — badge uses unseen ids until staff opens the panel. */
  let unseenNewsletterIds = new Set();

  function isContactSubmission(s) {
    return !!(s && (s.type === 'contact' || (!s.type && s.message)));
  }

  /** Overlay store.submissions with D1 list (inbox + contacts). Same safety as clients. */
  async function overlaySubmissionsFromD1() {
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: getAdminPassword(), action: 'd1_get_submissions', adminName: getAdminName() }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) {
        console.warn('D1 submissions overlay HTTP', res.status);
        return false;
      }
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.submissions)) {
        console.warn('D1 submissions overlay bad payload', data && data.error);
        return false;
      }
      if (data.submissions.length === 0 && (store.submissions || []).length > 0) return false;

      const next = data.submissions;
      store.submissions = next;

      // —— New enrollments ——
      const enrollmentIds = next
        .filter(s => s && s.type === 'enrollment' && !isInTrash(s))
        .map(s => String(s.id));
      if (knownEnrollmentIds == null) {
        knownEnrollmentIds = new Set(enrollmentIds);
      } else {
        const fresh = next.filter(s =>
          s && s.type === 'enrollment' && !isInTrash(s) && s.id != null &&
          !knownEnrollmentIds.has(String(s.id))
        );
        if (fresh.length) {
          fresh.forEach(s => knownEnrollmentIds.add(String(s.id)));
          notifyNewInboxItems('enrollment', fresh);
        }
        enrollmentIds.forEach(id => knownEnrollmentIds.add(id));
      }

      // —— New contact messages ——
      const contactIds = next
        .filter(s => isContactSubmission(s) && !isInTrash(s))
        .map(s => String(s.id));
      if (knownContactIds == null) {
        knownContactIds = new Set(contactIds);
      } else {
        const fresh = next.filter(s =>
          isContactSubmission(s) && !isInTrash(s) && s.id != null &&
          !knownContactIds.has(String(s.id))
        );
        if (fresh.length) {
          fresh.forEach(s => knownContactIds.add(String(s.id)));
          notifyNewInboxItems('contact', fresh);
        }
        contactIds.forEach(id => knownContactIds.add(id));
      }

      renderInbox();
      renderContacts();
      return true;
    } catch (e) {
      console.warn('D1 submissions overlay failed', e);
      if (!lastOpsLoadError) lastOpsLoadError = isTimeoutError(e) ? 'timeout' : 'network';
      return false;
    }
  }

  /**
   * Toast + title flash + optional OS notification for new enrollments / contacts / newsletters.
   * kind: 'enrollment' | 'contact' | 'newsletter'
   */
  function notifyNewInboxItems(kind, list) {
    if (!list || !list.length) return;
    let msg;
    let notifTitle;
    let panel;
    let tag;
    if (kind === 'enrollment') {
      const names = list.map(s => s.name || 'Sem nome');
      msg = list.length === 1
        ? 'Nova inscrição: ' + names[0]
        : list.length + ' novas inscrições: ' + names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '');
      notifTitle = 'Búzios Admin — nova inscrição';
      panel = 'inbox';
      tag = 'buzios-enrollment';
    } else if (kind === 'contact') {
      const names = list.map(s => s.name || s.phone || 'Sem nome');
      msg = list.length === 1
        ? 'Novo contacto: ' + names[0]
        : list.length + ' novos contactos: ' + names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '');
      notifTitle = 'Búzios Admin — novo contacto';
      panel = 'contacts';
      tag = 'buzios-contact';
    } else {
      const phones = list.map(n => n.phone || n.name || '—');
      msg = list.length === 1
        ? 'Nova newsletter: ' + phones[0]
        : list.length + ' novos na newsletter: ' + phones.slice(0, 3).join(', ') + (phones.length > 3 ? '…' : '');
      notifTitle = 'Búzios Admin — newsletter';
      panel = 'newsletters';
      tag = 'buzios-newsletter';
    }
    toast(msg);
    try {
      const base = document.title.replace(/^\(\d+\+?\)\s*/, '');
      document.title = '(' + (list.length > 99 ? '99+' : list.length) + ') ' + base;
      clearTimeout(notifyNewInboxItems._titleTimer);
      notifyNewInboxItems._titleTimer = setTimeout(() => {
        document.title = base;
      }, 8000);
    } catch (e) { /* ignore */ }
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
        const n = new Notification(notifTitle, {
          body: msg,
          tag: tag,
          renotify: true
        });
        n.onclick = () => {
          try { window.focus(); } catch (e) {}
          activatePanel(panel);
          if (panel === 'inbox') {
            inboxFilter = 'novo';
            $('#inboxFilters')?.querySelectorAll('[data-inbox-filter]').forEach(b => {
              b.classList.toggle('active', b.dataset.inboxFilter === 'novo');
            });
            renderInbox();
          } else if (panel === 'contacts') {
            contactsFilter = 'novo';
            $('#contactsFilters')?.querySelectorAll('[data-contacts-filter]').forEach(b => {
              b.classList.toggle('active', b.dataset.contactsFilter === 'novo');
            });
            renderContacts();
          } else {
            renderNewsletters();
          }
          n.close();
        };
      }
    } catch (e) { /* ignore */ }
  }

  /** Overlay store.newsletters with D1 list. Same safety as clients/submissions. */
  async function overlayNewslettersFromD1() {
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: getAdminPassword(), action: 'd1_get_newsletters', adminName: getAdminName() }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) {
        console.warn('D1 newsletters overlay HTTP', res.status);
        return false;
      }
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.newsletters)) {
        console.warn('D1 newsletters overlay bad payload', data && data.error);
        return false;
      }
      if (data.newsletters.length === 0 && (store.newsletters || []).length > 0) return false;

      const next = data.newsletters;
      store.newsletters = next;

      const ids = next.filter(n => n && n.id != null).map(n => String(n.id));
      if (knownNewsletterIds == null) {
        knownNewsletterIds = new Set(ids);
      } else {
        const fresh = next.filter(n => n && n.id != null && !knownNewsletterIds.has(String(n.id)));
        if (fresh.length) {
          fresh.forEach(n => {
            knownNewsletterIds.add(String(n.id));
            unseenNewsletterIds.add(String(n.id));
          });
          notifyNewInboxItems('newsletter', fresh);
        }
        ids.forEach(id => knownNewsletterIds.add(id));
      }

      renderNewsletters();
      return true;
    } catch (e) {
      console.warn('D1 newsletters overlay failed', e);
      if (!lastOpsLoadError) lastOpsLoadError = isTimeoutError(e) ? 'timeout' : 'network';
      return false;
    }
  }

  async function loadStore(opts) {
    const silent = !!(opts && opts.silent);
    const workerOnly = !!(opts && opts.workerOnly);
    if (storeFetchInFlight) return false;
    storeFetchInFlight = true;
    if (!silent) setSyncStatus('syncing');
    lastOpsLoadError = null;
    try {
      // No password → cannot call Worker. Force clean login instead of empty shell.
      if (!getAdminPassword()) {
        if (!silent) {
          setSyncStatus('error', 'Sessão sem password — volte a entrar');
          forceRemoteLogout('Sessão sem palavra-passe neste dispositivo. Entre de novo.');
        }
        return false;
      }

      let fromWorker = null;
      let workerReachable = false;
      try {
        const res = await fetchWithTimeout(ADMIN_DATA_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: getAdminPassword(), action: 'get', adminName: getAdminName() }),
          cache: 'no-store'
        }, WORKER_FETCH_MS);
        workerReachable = true;
        if (res.status === 401) {
          forceRemoteLogout('Não autorizado. Entre de novo com a palavra-passe correcta.');
          return false;
        }
        if (res.ok) {
          const data = await res.json();
          if (data.authEpoch != null) checkAuthEpochFromServer(data.authEpoch);
          if (data.store) fromWorker = data.store;
        }
      } catch (e) {
        console.warn('Store load (worker) failed', e);
        lastOpsLoadError = isTimeoutError(e) ? 'timeout' : 'network';
      }

      let chosen = fromWorker;
      // Initial load may also consult Cloudinary; silent polls use worker only
      // to avoid CDN-stale snapshots overwriting fresher worker data.
      if (!workerOnly && !silent) {
        let fromCloud = null;
        try {
          fromCloud = await loadStoreFromCloudinaryDirect();
        } catch (e) {
          console.warn('Store load (cloudinary) failed', e);
        }
        chosen = preferStoreSnapshot(fromWorker, fromCloud);
      }

      // After cutover, operational data lives in D1. Even if store snapshot is
      // missing/empty, still overlay from D1 so Clientes/Inscrições appear.
      // Clients full-list is throttled on silent polls (see CLIENTS_OVERLAY_MIN_MS).
      // Server/Cloudinary store.clients is intentionally NOT painted (deferClients):
      // it lags mutations and caused a flash of wrong stats on hard reload.
      const forceClients = !silent;
      if (chosen) {
        if (silent && chosen.updatedAt && chosen.updatedAt === lastKnownUpdatedAt) {
          await overlayClientsFromD1({ force: forceClients });
          await overlaySubmissionsFromD1();
          await overlayNewslettersFromD1();
          if (lastOpsLoadError && !(store.clients || []).length) {
            setSyncStatus(
              'error',
              lastOpsLoadError === 'timeout'
                ? 'Servidor não respondeu (tempo esgotado)'
                : 'Sem ligação ao servidor'
            );
          } else {
            setSyncStatus('ok', 'Sincronizado');
          }
          return false;
        }
        applyStore(chosen, {
          silent: silent && !!lastKnownUpdatedAt,
          deferClients: true,
          source: 'server'
        });
      }

      // First paint / hard reload: show loading until D1 responds (no stale snapshot numbers)
      if (forceClients && !(store.clients || []).length) {
        showClientsLoading();
      }

      const gotClients = await overlayClientsFromD1({ force: forceClients });
      await overlaySubmissionsFromD1();
      await overlayNewslettersFromD1();

      // overlayClientsFromD1 renders on success; always render on failure/empty so
      // the loading placeholder is replaced by real stats or an error/empty state.
      if (!gotClients) {
        renderClients();
      }

      if (!chosen && !gotClients && !(store.clients || []).length) {
        if (!silent) {
          if (lastOpsLoadError === 'timeout') {
            setSyncStatus('error', 'Servidor não respondeu (tempo esgotado)');
          } else if (lastOpsLoadError === 'network' || !workerReachable) {
            setSyncStatus('error', 'Sem ligação ao servidor');
          } else {
            setSyncStatus('error', 'Sem dados do servidor');
          }
        }
        return false;
      }

      if (gotClients || (store.clients || []).length) {
        setSyncStatus('ok', 'Sincronizado');
      } else if (lastOpsLoadError) {
        setSyncStatus(
          'error',
          lastOpsLoadError === 'timeout'
            ? 'Servidor não respondeu (tempo esgotado)'
            : 'Sem ligação ao servidor'
        );
      } else {
        setSyncStatus('ok', 'Sincronizado');
      }
      return !!chosen;
    } catch (e) {
      console.warn('loadStore failed', e);
      if (!silent) {
        setSyncStatus(
          'error',
          isTimeoutError(e) ? 'Servidor não respondeu (tempo esgotado)' : 'Erro ao sincronizar'
        );
      }
      return false;
    } finally {
      storeFetchInFlight = false;
    }
  }

  async function refreshStoreIfChanged() {
    // Background tabs use the long interval only; skip if a fetch is already running.
    if (storeFetchInFlight) return;
    if (Date.now() < localWriteUntil) return;
    await loadStore({ silent: true, workerOnly: true });
  }

  const AUDIT_ACTION_LABELS = {
    save_client: 'Guardou cliente',
    save_submission: 'Guardou inscrição/contacto',
    trash_client: 'Lixeira (cliente)',
    restore_client: 'Restaurou cliente',
    archive_client: 'Arquivou cliente',
    delete_client: 'Apagou cliente',
    trash_submission: 'Lixeira (inscrição)',
    restore_submission: 'Restaurou inscrição',
    delete_submission: 'Apagou inscrição',
    purge_trash: 'Limpeza lixeira',
    d1_backup: 'Backup D1',
    d1_import: 'Importação D1'
  };

  /** Angola (WAT = UTC+1, no DST). Force this zone so gym devices with wrong system TZ still show correct local times. */
  const AO_TZ = 'Africa/Luanda';
  const AO_OFFSET = '+01:00';

  /** Full date+time in Angola, e.g. "12/11/2026, 10:05". */
  function formatDateTimeAO(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso).slice(0, 16);
      return d.toLocaleString('pt-AO', {
        timeZone: AO_TZ,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
    } catch (e) {
      return String(iso).slice(0, 16);
    }
  }

  /** Time only in Angola, e.g. "10:05". */
  function formatTimeAO(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleTimeString('pt-AO', {
        timeZone: AO_TZ,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
    } catch (e) {
      return '';
    }
  }

  /** Short audit style: "12/11 10:05" in Angola time. */
  function formatAuditWhen(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso).slice(0, 16);
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: AO_TZ,
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(d);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
      return get('day') + '/' + get('month') + ' ' + get('hour') + ':' + get('minute');
    } catch (e) {
      return String(iso).slice(0, 16);
    }
  }

  /** Global Histórico: page size for initial load and each “Carregar mais”. */
  const AUDIT_PAGE_SIZE = 200;
  let auditEntries = [];
  let auditHasMore = false;
  let auditLoading = false;

  function auditRowHtml(e) {
    const label = AUDIT_ACTION_LABELS[e.action] || e.action || '—';
    const entity = e.entity ? String(e.entity) : '';
    const idShort = e.entity_id ? String(e.entity_id).slice(0, 12) : '';
    const detail = e.detail ? String(e.detail) : '';
    const meta = [entity, idShort].filter(Boolean).join(' · ');
    return (
      '<div class="audit-row">' +
        '<span class="audit-when">' + formatAuditWhen(e.at) + '</span>' +
        '<span class="audit-action">' + label + '</span>' +
        (meta ? '<span class="audit-meta">' + meta + '</span>' : '') +
        (detail ? '<span class="audit-detail">' + detail + '</span>' : '') +
      '</div>'
    );
  }

  function updateAuditLoadMore() {
    const box = $('#auditList');
    if (!box) return;
    const parent = box.parentElement;
    if (!parent) return;
    const existing = parent.querySelector('#auditLoadMoreWrap');
    if (existing) existing.remove();
    if (!auditHasMore || !auditEntries.length) return;
    const wrap = document.createElement('div');
    wrap.id = 'auditLoadMoreWrap';
    wrap.style.cssText = 'text-align:center;margin-top:0.75rem';
    wrap.innerHTML =
      '<button type="button" class="btn-ghost" id="auditLoadMoreBtn"' +
      (auditLoading ? ' disabled' : '') +
      '>Carregar mais</button>';
    box.insertAdjacentElement('afterend', wrap);
    const btn = wrap.querySelector('#auditLoadMoreBtn');
    if (btn) {
      btn.addEventListener('click', function () {
        loadAuditLog({ append: true });
      });
    }
  }

  function renderAuditLog(entries, opts) {
    const box = $('#auditList');
    if (!box) return;
    const append = !!(opts && opts.append);
    if (!append) {
      if (!entries || !entries.length) {
        box.innerHTML =
          '<p class="empty-hint" style="color:#888;font-size:0.9rem">Ainda não há registos. As acções de guardar, arquivar e apagar passam a aparecer aqui.</p>';
        updateAuditLoadMore();
        return;
      }
      box.innerHTML = entries.map(auditRowHtml).join('');
    } else if (entries && entries.length) {
      box.insertAdjacentHTML('beforeend', entries.map(auditRowHtml).join(''));
    }
    updateAuditLoadMore();
  }

  async function loadAuditLog(opts) {
    const append = !!(opts && opts.append);
    const box = $('#auditList');
    if (auditLoading) return;
    if (!append && box) {
      box.innerHTML = '<p class="empty-hint" style="color:#888;font-size:0.9rem">A carregar…</p>';
      const parent = box.parentElement;
      const existing = parent && parent.querySelector('#auditLoadMoreWrap');
      if (existing) existing.remove();
    }
    const password = getAdminPassword();
    if (!password) {
      if (box) {
        box.innerHTML =
          '<p class="empty-hint" style="color:#b33;font-size:0.9rem">Sessão inválida. Volte a entrar.</p>';
      }
      return;
    }
    const dataPayload = { limit: AUDIT_PAGE_SIZE };
    if (append && auditEntries.length) {
      const last = auditEntries[auditEntries.length - 1];
      const lastId = last && last.id != null ? parseInt(last.id, 10) : NaN;
      if (!Number.isFinite(lastId) || lastId <= 0) return;
      dataPayload.beforeId = lastId;
    }
    auditLoading = true;
    updateAuditLoadMore();
    try {
      const res = await fetchWithTimeout(
        ADMIN_DATA_URL,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            password: password,
            action: 'get_audit_log',
            adminName: getAdminName(),
            data: dataPayload
          }),
          cache: 'no-store'
        },
        WORKER_FETCH_MS
      );
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !data.ok) throw new Error((data && data.error) || 'Falha');
      const page = data.entries || [];
      if (append) {
        auditEntries = auditEntries.concat(page);
        auditHasMore = data.hasMore === true || page.length >= AUDIT_PAGE_SIZE;
        renderAuditLog(page, { append: true });
      } else {
        auditEntries = page;
        auditHasMore = data.hasMore === true || page.length >= AUDIT_PAGE_SIZE;
        renderAuditLog(page, { append: false });
      }
    } catch (err) {
      console.warn('audit log', err);
      if (!append && box) {
        box.innerHTML =
          '<p class="empty-hint" style="color:#b33;font-size:0.9rem">Não foi possível carregar o histórico' +
          (isTimeoutError(err) ? ' (timeout de rede).' : '.') +
          '</p>';
      }
      if (append) {
        auditHasMore = true;
        updateAuditLoadMore();
      }
    } finally {
      auditLoading = false;
      updateAuditLoadMore();
    }
  }

  function currentSyncInterval() {
    return document.hidden ? STORE_SYNC_HIDDEN_MS : STORE_SYNC_FOCUS_MS;
  }

  function startStoreSync() {
    stopStoreSync();
    const tick = async () => {
      await refreshStoreIfChanged();
      storeSyncTimer = setTimeout(tick, currentSyncInterval());
    };
    storeSyncTimer = setTimeout(tick, currentSyncInterval());
    setSyncStatus('ok', 'Sincronizado');
  }

  function stopStoreSync() {
    if (storeSyncTimer) {
      clearTimeout(storeSyncTimer);
      storeSyncTimer = null;
    }
  }

  /** Auto-save catalog edits to this browser (no manual “Guardar rascunho”). */
  function markDirty() {
    try {
      localStorage.setItem(LS.products, JSON.stringify(products));
      localStorage.setItem(LS.texts, JSON.stringify(texts));
      localStorage.setItem(LS.images, JSON.stringify(images));
      localStorage.setItem(LS.media, JSON.stringify(mediaLibrary));
      localStorage.setItem(LS.dirty, '1');
    } catch (e) {}
  }

  /** After publish: local matches live catalog; clear dirty so other browsers stay in sync. */
  function syncLocalFromState() {
    localStorage.setItem(LS.products, JSON.stringify(products));
    localStorage.setItem(LS.texts, JSON.stringify(texts));
    localStorage.setItem(LS.images, JSON.stringify(images));
    localStorage.setItem(LS.media, JSON.stringify(mediaLibrary));
    localStorage.removeItem(LS.dirty);
  }

  // —— Inbox (enrollments only) ——
  let inboxFilter = 'novo';
  let inboxSearch = '';
  const SUB_STATUS_LABEL = {
    novo: 'novo',
    contactado: 'contactado',
    pendente_docs: 'aguarda docs',
    inscrito: 'inscrito',
    arquivado: 'arquivado'
  };
  const SUB_STATUS_ORDER = { novo: 0, contactado: 1, pendente_docs: 2, inscrito: 3, arquivado: 4 };

  /** Resolve the client linked to a submission (null if none or permanently purged). */
  function linkedClientForSubmission(s) {
    if (!s || !s.fromClientId) return null;
    return (store.clients || []).find(c => String(c.id) === String(s.fromClientId)) || null;
  }

  function enrollmentActionButtons(s) {
    const status = s.status || 'novo';
    const id = s.id;
    const primary = [];
    const more = [];
    const linked = linkedClientForSubmission(s);

    if (isInTrash(s)) {
      primary.push(`<button type="button" data-restore-sub="${id}">Restaurar</button>`);
      primary.push(`<button type="button" class="danger" data-del-sub="${id}" data-purge="1">Apagar já</button>`);
      return primary.join('');
    }

    // WhatsApp when phone exists
    if (s.phone) {
      primary.push(
        `<button type="button" class="btn-wa" data-wa-phone="${escapeHtml(s.phone)}" title="Abrir WhatsApp">WhatsApp</button>`
      );
    }

    // Client create / open (primary for most states)
    if (linked && isInTrash(linked)) {
      primary.push(`<button type="button" data-restore-cli-from-sub="${escapeHtml(linked.id)}">Restaurar cliente</button>`);
      primary.push(`<button type="button" data-open-cli="${escapeHtml(linked.id)}">Ver cliente</button>`);
    } else if (linked) {
      primary.push(`<button type="button" data-open-cli="${escapeHtml(linked.id)}">Ver cliente</button>`);
    } else if (status === 'pendente_docs') {
      primary.push(`<button type="button" data-promote-cli-pend="${id}">Criar pendente (docs)</button>`);
      primary.push(`<button type="button" data-promote-cli="${id}">Criar cliente</button>`);
    } else if (status !== 'inscrito' && status !== 'arquivado') {
      primary.push(`<button type="button" data-promote-cli="${id}">Criar cliente</button>`);
      more.push(`<button type="button" data-promote-cli-pend="${id}">Criar pendente (docs)</button>`);
    } else if (!linked) {
      primary.push(`<button type="button" data-promote-cli="${id}">Criar cliente</button>`);
    }

    // Status pipeline — primary next step only
    if (status === 'novo') {
      primary.push(`<button type="button" data-st="${id}" data-v="contactado">Contactado</button>`);
      more.push(`<button type="button" data-st="${id}" data-v="pendente_docs">Aguarda docs</button>`);
      more.push(`<button type="button" data-st="${id}" data-v="inscrito">Inscrito</button>`);
    } else if (status === 'contactado') {
      primary.push(`<button type="button" data-st="${id}" data-v="pendente_docs">Aguarda docs</button>`);
      more.push(`<button type="button" data-st="${id}" data-v="inscrito">Inscrito</button>`);
      more.push(`<button type="button" data-st="${id}" data-v="novo">Reabrir (novo)</button>`);
    } else if (status === 'pendente_docs') {
      primary.push(`<button type="button" data-st="${id}" data-v="inscrito">Inscrito</button>`);
      more.push(`<button type="button" data-st="${id}" data-v="contactado">Contactado</button>`);
      more.push(`<button type="button" data-st="${id}" data-v="novo">Reabrir (novo)</button>`);
    } else if (status === 'inscrito') {
      more.push(`<button type="button" data-st="${id}" data-v="pendente_docs">Aguarda docs</button>`);
      more.push(`<button type="button" data-st="${id}" data-v="novo">Reabrir (novo)</button>`);
    } else if (status === 'arquivado') {
      primary.push(`<button type="button" data-st="${id}" data-v="novo">Reabrir (novo)</button>`);
    }

    if (status !== 'arquivado') {
      more.push(`<button type="button" data-st="${id}" data-v="arquivado">Arquivar</button>`);
    }
    more.push(`<button type="button" class="danger" data-del-sub="${id}">Lixeira</button>`);

    let html = primary.join('');
    if (more.length) {
      html +=
        '<details class="enroll-more-actions">' +
        '<summary>Mais</summary>' +
        '<div class="enroll-more-actions-body">' + more.join('') + '</div>' +
        '</details>';
    }
    return html;
  }

  function countNewEnrollments() {
    return (store.submissions || []).filter(
      s => s.type === 'enrollment' && !isInTrash(s) && (s.status || 'novo') === 'novo'
    ).length;
  }

  function updateInboxNavBadge() {
    const btn = document.querySelector('.admin-tabs button[data-panel="inbox"]');
    if (!btn) return;
    let badge = btn.querySelector('.nav-badge');
    const n = countNewEnrollments();
    if (n > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        btn.appendChild(badge);
      }
      badge.textContent = n > 99 ? '99+' : String(n);
      badge.style.display = '';
      badge.title = n === 1 ? '1 inscrição nova' : n + ' inscrições novas';
    } else if (badge) {
      badge.style.display = 'none';
      badge.title = '';
    }
    // Mirror count on the "Novos" filter chip
    const novoBtn = $('#inboxFilters')?.querySelector('[data-inbox-filter="novo"]');
    if (novoBtn) {
      novoBtn.textContent = n > 0 ? ('Novos (' + n + ')') : 'Novos';
    }
  }

  function renderInbox() {
    const list = $('#inboxList');
    if (!list) return;
    updateInboxNavBadge();
    let items = (store.submissions || []).filter(s => s.type === 'enrollment');
    if (inboxFilter === 'lixeira') {
      items = items.filter(isInTrash);
    } else {
      items = items.filter(s => !isInTrash(s));
      if (inboxFilter && inboxFilter !== 'all') {
        items = items.filter(s => (s.status || 'novo') === inboxFilter);
      }
    }
    if (inboxSearch) {
      const q = normalizeForSearch(inboxSearch);
      const digits = String(inboxSearch).replace(/\D/g, '');
      items = items.filter(s => {
        const hay = normalizeForSearch([s.name, s.phone, s.email, s.planName, s.notes].filter(Boolean).join(' '));
        if (hay.includes(q)) return true;
        if (digits && String(s.phone || '').replace(/\D/g, '').includes(digits)) return true;
        return false;
      });
    }
    items = items.slice().sort((a, b) => {
      const sa = SUB_STATUS_ORDER[a.status || 'novo'] ?? 9;
      const sb = SUB_STATUS_ORDER[b.status || 'novo'] ?? 9;
      if (sa !== sb) return sa - sb;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    if (!items.length) {
      list.innerHTML = '<p style="color:#666;font-size:0.9rem">' +
        (inboxFilter && inboxFilter !== 'all'
          ? 'Nenhuma inscrição neste filtro.'
          : 'Nenhuma inscrição ainda. Aparecem quando alguém preenche o formulário de inscrição.') +
        '</p>';
      // Keep selection in memory; only the visible list is empty for this filter
      updateBulkBar('inbox');
      return;
    }
    list.innerHTML = items.map(s => {
      const status = s.status || 'novo';
      const statusLabel = SUB_STATUS_LABEL[status] || status;
      const when = s.createdAt ? formatDateTimeAO(s.createdAt) : '';
      const planBit = escapeHtml(s.planName || friendlyPlanName(s.planId) || s.planId || '');
      const areaBit = s.area ? escapeHtml(formatAreaLabel(s.area)) : '';
      const summaryLine = [areaBit, planBit].filter(Boolean).join(' · ');
      const totalBit = s.estimatedTotal != null
        ? '<span class="enroll-total">' + Number(s.estimatedTotal).toLocaleString('pt') + ' Kz</span>'
        : '';
      const detailParts = [];
      if (s.planIdGym || s.planIdSwim) {
        detailParts.push(
          '<div class="meta">' +
          (s.planIdGym ? 'Ginásio: ' + escapeHtml(friendlyPlanName(s.planIdGym) || s.planIdGym) : '') +
          (s.planIdGym && s.planIdSwim ? ' · ' : '') +
          (s.planIdSwim ? 'Natação: ' + escapeHtml(friendlyPlanName(s.planIdSwim) || s.planIdSwim) : '') +
          '</div>'
        );
      }
      const lines = typeof renderEnrollmentLines === 'function' ? renderEnrollmentLines(s) : '';
      if (lines) detailParts.push(lines);
      if (s.annualFee) detailParts.push('<div class="meta">Inscrição anual ginásio: sim</div>');
      if (s.extras && s.extras.length) {
        detailParts.push('<div class="meta">Extras: ' + escapeHtml(s.extras.map(id => friendlyPlanName(id) || id).join(', ')) + '</div>');
      }
      if (s.birthDate) {
        detailParts.push(
          '<div class="meta">Nascimento: ' + escapeHtml(formatDatePT(s.birthDate)) +
          (s.age != null ? ' · Idade ' + escapeHtml(String(s.age)) : '') + '</div>'
        );
      } else if (s.age) {
        detailParts.push('<div class="meta">Idade: ' + escapeHtml(String(s.age)) + '</div>');
      }
      if (s.email) detailParts.push('<div class="meta">Email: ' + escapeHtml(s.email) + '</div>');
      if (s.emergencyName || s.emergencyPhone) {
        detailParts.push(
          '<div class="meta">Emergência: ' +
          escapeHtml([s.emergencyName, s.emergencyPhone].filter(Boolean).join(' — ')) +
          '</div>'
        );
      } else if (s.emergency) {
        detailParts.push('<div class="meta">Emergência: ' + escapeHtml(s.emergency) + '</div>');
      }
      if (s.goals) detailParts.push('<div class="meta"><strong>Objectivos:</strong> ' + escapeHtml(s.goals) + '</div>');
      if (s.medicalConditions) {
        detailParts.push('<div class="meta"><strong>Condições médicas:</strong> ' + escapeHtml(s.medicalConditions) + '</div>');
      }
      if (Array.isArray(s.schedule) && s.schedule.length) {
        detailParts.push('<div class="meta">Horário: ' + escapeHtml(s.schedule.join(', ')) + '</div>');
      }
      if (s.notes) detailParts.push('<div class="meta"><strong>Notas:</strong> ' + escapeHtml(s.notes) + '</div>');
      if (s.docsLater) detailParts.push('<div class="meta">Documentos: a entregar no local</div>');
      const gallery = typeof renderAttachmentGallery === 'function' ? renderAttachmentGallery(s) : '';
      if (gallery) detailParts.push(gallery);
      if (s.fromClientId) {
        const linked = linkedClientForSubmission(s);
        if (linked && isInTrash(linked)) {
          detailParts.push(
            '<div class="meta" style="color:#b45309">Cliente ligado (na lixeira): <code>' +
            escapeHtml(s.fromClientId) + '</code></div>'
          );
        } else if (linked) {
          detailParts.push('<div class="meta">Cliente ligado: <code>' + escapeHtml(s.fromClientId) + '</code></div>');
        } else {
          detailParts.push(
            '<div class="meta" style="color:#888">Cliente ligado foi apagado em definitivo — pode criar um novo</div>'
          );
        }
      }
      const hasDetails = detailParts.length > 0;
      // Auto-expand notes that look operationally important, or non-terminal statuses stay compact
      const openDetails = !!(s.notes && String(s.notes).trim());
      return `
        <div class="prod-card enroll-card" data-enroll-id="${escapeHtml(s.id)}">
          <label class="card-check"><input type="checkbox" class="bulk-item" data-list="inbox" data-id="${escapeHtml(s.id)}"></label>
          <h3>${escapeHtml(s.name || '—')} <span class="status-badge status-${status}">${escapeHtml(statusLabel)}</span></h3>
          <div class="meta enroll-headline">
            ${s.phone ? '<a class="enroll-phone" href="tel:' + escapeHtml(String(s.phone).replace(/\s+/g, '')) + '">' + escapeHtml(s.phone) + '</a>' : '—'}
            ${when ? ' · ' + when : ''}
            ${totalBit ? ' · ' + totalBit : ''}
          </div>
          ${summaryLine ? '<div class="meta">' + summaryLine + '</div>' : ''}
          ${hasDetails
            ? '<details class="enroll-details"' + (openDetails ? ' open' : '') + '>' +
              '<summary>Ver detalhes</summary>' +
              '<div class="enroll-details-body">' + detailParts.join('') + '</div>' +
              '</details>'
            : ''}
          <div class="actions enroll-actions" style="margin-top:0.65rem">
            ${enrollmentActionButtons(s)}
          </div>
        </div>`;
    }).join('');

    bindSubmissionActions(list);
    list.querySelectorAll('[data-wa-phone]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const phone = btn.getAttribute('data-wa-phone') || '';
        const wa = whatsappUrl(phone);
        if (!wa) return toast('Telefone em falta');
        window.open(wa, '_blank', 'noopener');
      });
    });
    list.querySelectorAll('[data-promote-cli]').forEach(btn => {
      btn.addEventListener('click', () => promoteSubmissionToClient(btn.dataset.promoteCli, { asPending: false }));
    });
    list.querySelectorAll('[data-promote-cli-pend]').forEach(btn => {
      btn.addEventListener('click', () => promoteSubmissionToClient(btn.dataset.promoteCliPend, { asPending: true }));
    });
    list.querySelectorAll('[data-restore-cli-from-sub]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const cid = btn.dataset.restoreCliFromSub;
        if (!cid) return;
        const existing = (store.clients || []).find(c => String(c.id) === String(cid));
        if (!existing) return toast('Cliente não encontrado (pode ter sido apagado em definitivo)');
        if (!isInTrash(existing)) {
          toast('Cliente já não está na lixeira');
          activatePanel('clients');
          openClientModal(cid);
          return;
        }
        btn.disabled = true;
        const ok = await adminAction('restore_client', { id: cid });
        if (ok) {
          toast('Cliente restaurado');
          activatePanel('clients');
          // Leave filter on "all" so the restored client is visible
          if (clientsFilter === 'lixeira') {
            clientsFilter = 'all';
            $('#clientFilters')?.querySelectorAll('[data-filter]').forEach(b => {
              b.classList.toggle('active', b.dataset.filter === 'all');
            });
            renderClients();
          }
          openClientModal(cid);
        } else {
          btn.disabled = false;
          toast('Não foi possível restaurar o cliente');
        }
      });
    });
    list.querySelectorAll('[data-open-cli]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.openCli;
        const c = (store.clients || []).find(x => String(x.id) === String(cid));
        activatePanel('clients');
        if (c && isInTrash(c)) {
          clientsFilter = 'lixeira';
          $('#clientFilters')?.querySelectorAll('[data-filter]').forEach(b => {
            b.classList.toggle('active', b.dataset.filter === 'lixeira');
          });
          renderClients();
          if (typeof syncClientsBulkActionsForFilter === 'function') syncClientsBulkActionsForFilter();
        }
        openClientModal(cid);
      });
    });
    bindBulkItemChecks('inbox');
    restoreBulkSelection('inbox');
    updateBulkBar('inbox');
  }

  // —— Contact form messages ——
  let contactsFilter = 'all';
  const CONTACT_STATUS_LABEL = {
    novo: 'novo',
    contactado: 'respondido',
    respondido: 'respondido',
    arquivado: 'arquivado'
  };
  const CONTACT_STATUS_ORDER = { novo: 0, contactado: 1, respondido: 1, arquivado: 2 };

  function contactActionButtons(s) {
    const id = escapeHtml(s.id);
    const status = s.status || 'novo';
    const btns = [];
    if (isInTrash(s)) {
      btns.push(`<button type="button" data-restore-sub="${id}">Restaurar</button>`);
      btns.push(`<button type="button" class="danger" data-del-sub="${id}" data-purge="1">Apagar já</button>`);
      return btns.join('');
    }
    if (status !== 'novo') {
      btns.push(`<button type="button" data-st="${id}" data-v="novo">Reabrir (novo)</button>`);
    }
    if (status !== 'contactado' && status !== 'respondido') {
      btns.push(`<button type="button" data-st="${id}" data-v="contactado">Respondido</button>`);
    }
    if (status !== 'arquivado') {
      btns.push(`<button type="button" data-st="${id}" data-v="arquivado">Arquivar</button>`);
    }
    const wa = whatsappUrl(s.phone);
    if (wa) {
      btns.push(`<a class="wa-btn" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>`);
    }
    btns.push(`<button type="button" class="danger" data-del-sub="${id}">Lixeira</button>`);
    return btns.join('');
  }

  function countNewContacts() {
    return (store.submissions || []).filter(
      s => isContactSubmission(s) && !isInTrash(s) && (s.status || 'novo') === 'novo'
    ).length;
  }

  function updateContactsNavBadge() {
    const btn = document.querySelector('.admin-tabs button[data-panel="contacts"]');
    if (!btn) return;
    let badge = btn.querySelector('.nav-badge');
    const n = countNewContacts();
    if (n > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        btn.appendChild(badge);
      }
      badge.textContent = n > 99 ? '99+' : String(n);
      badge.style.display = '';
      badge.title = n === 1 ? '1 contacto novo' : n + ' contactos novos';
    } else if (badge) {
      badge.style.display = 'none';
      badge.title = '';
    }
    const novoBtn = $('#contactsFilters')?.querySelector('[data-contacts-filter="novo"]');
    if (novoBtn) {
      novoBtn.textContent = n > 0 ? ('Novos (' + n + ')') : 'Novos';
    }
  }

  function renderContacts() {
    const list = $('#contactsList');
    if (!list) return;
    updateContactsNavBadge();
    let items = (store.submissions || []).filter(s => isContactSubmission(s));
    if (contactsFilter === 'lixeira') {
      items = items.filter(isInTrash);
    } else {
      items = items.filter(s => !isInTrash(s));
      if (contactsFilter && contactsFilter !== 'all') {
        if (contactsFilter === 'contactado') {
          items = items.filter(s => {
            const st = s.status || 'novo';
            return st === 'contactado' || st === 'respondido';
          });
        } else {
          items = items.filter(s => (s.status || 'novo') === contactsFilter);
        }
      }
    }
    items = items.slice().sort((a, b) => {
      const sa = CONTACT_STATUS_ORDER[a.status || 'novo'] ?? 9;
      const sb = CONTACT_STATUS_ORDER[b.status || 'novo'] ?? 9;
      if (sa !== sb) return sa - sb;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    if (!items.length) {
      list.innerHTML = '<p style="color:#666;font-size:0.9rem">' +
        (contactsFilter && contactsFilter !== 'all'
          ? 'Nenhuma mensagem neste filtro.'
          : 'Nenhuma mensagem de contacto ainda. Aparecem quando alguém envia o formulário na página Contacto.') +
        '</p>';
      updateBulkBar('contacts');
      return;
    }
    list.innerHTML = items.map(s => {
      const status = s.status || 'novo';
      const statusLabel = CONTACT_STATUS_LABEL[status] || status;
      const badgeClass = (status === 'respondido') ? 'contactado' : status;
      const when = s.createdAt ? formatDateTimeAO(s.createdAt) : '';
      const msg = s.message || s.notes || '';
      return `
        <div class="prod-card">
          <label class="card-check"><input type="checkbox" class="bulk-item" data-list="contacts" data-id="${escapeHtml(s.id)}"></label>
          <h3>${escapeHtml(s.name || '—')} <span class="status-badge status-${badgeClass}">${escapeHtml(statusLabel)}</span></h3>
          <div class="meta">Contacto · ${escapeHtml(s.phone || '')} · ${when}</div>
          <div class="meta" style="margin-top:0.35rem">
            ${s.subject ? 'Assunto: ' + escapeHtml(s.subject) : ''}
            ${s.preferContact ? ' · Preferência: ' + escapeHtml(s.preferContact) : ''}
            ${s.email ? ' · ' + escapeHtml(s.email) : ''}
          </div>
          ${msg ? '<p style="font-size:0.85rem;margin:0.5rem 0;color:#444;white-space:pre-wrap">' + escapeHtml(msg) + '</p>' : ''}
          <div class="actions" style="margin-top:0.65rem">
            ${contactActionButtons(s)}
          </div>
        </div>`;
    }).join('');

    bindSubmissionActions(list);
    bindBulkItemChecks('contacts');
    restoreBulkSelection('contacts');
    updateBulkBar('contacts');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** PDFs stored under /image/upload/ return 401; serve them via /raw/upload/ */
  function fixAttachmentUrl(url) {
    if (!url) return '';
    if (typeof url === 'object') url = url.url || '';
    if (typeof url !== 'string') return '';
    if (/\.pdf($|\?)/i.test(url) && url.includes('/image/upload/')) {
      return url.replace('/image/upload/', '/raw/upload/');
    }
    return url;
  }

  const DOC_KEY_LABELS = {
    id: 'BI / Cédula / Passaporte',
    medicalCert: 'Atestado médico',
    photo1: 'Foto 1',
    photo2: 'Foto 2',
    paymentProof: 'Comprovativo de pagamento',
    doc: 'Documento'
  };

  /** Standard slots in the client modal — same types as inscrição + comprovativo. */
  const CLIENT_DOC_SLOTS = [
    { key: 'id', label: 'BI / Cédula / Passaporte', short: 'BI / Cédula', accept: 'image/*,.pdf,application/pdf', hint: 'Imagem ou PDF' },
    { key: 'medicalCert', label: 'Atestado médico', short: 'Atestado', accept: 'image/*,.pdf,application/pdf', hint: 'Imagem ou PDF' },
    { key: 'photo1', label: 'Foto 1 (tipo passe)', short: 'Foto 1', accept: 'image/*', hint: 'Só imagem' },
    { key: 'photo2', label: 'Foto 2 (tipo passe)', short: 'Foto 2', accept: 'image/*', hint: 'Só imagem' },
    { key: 'paymentProof', label: 'Comprovativo de pagamento', short: 'Pagamento', accept: 'image/*,.pdf,application/pdf', hint: 'Imagem ou PDF' }
  ];

  function shortDocLabel(a) {
    if (!a) return 'Doc';
    if (a.key && DOC_KEY_LABELS[a.key]) {
      // Compact chip labels for the list view
      if (a.key === 'id') return 'BI / Cédula';
      if (a.key === 'medicalCert') return 'Atestado';
      if (a.key === 'paymentProof') return 'Pagamento';
      return DOC_KEY_LABELS[a.key];
    }
    const lab = String(a.label || '').trim();
    if (/bi|c[eé]dula|passaporte/i.test(lab)) return 'BI / Cédula';
    if (/atestado|m[eé]dic/i.test(lab)) return 'Atestado';
    if (/foto.*1|passe\s*1/i.test(lab)) return 'Foto 1';
    if (/foto.*2|passe\s*2/i.test(lab)) return 'Foto 2';
    if (/comprova|pagament|recibo/i.test(lab)) return 'Pagamento';
    if (/foto|photo|passe/i.test(lab)) return 'Foto';
    return lab ? (lab.length > 18 ? lab.slice(0, 16) + '…' : lab) : 'Documento';
  }

  /** Resolve attachment for a standard slot key (documents object or attachments list). */
  function findDocByKey(items, key) {
    if (!key || !items || !items.length) return null;
    const byKey = items.find(a => a && a.key === key);
    if (byKey) return byKey;
    // Heuristic fallback for legacy unlabeled uploads
    return items.find(a => {
      const lab = String((a && (a.label || a.name)) || '');
      if (key === 'id') return /bi|c[eé]dula|passaporte/i.test(lab);
      if (key === 'medicalCert') return /atestado|m[eé]dic/i.test(lab);
      if (key === 'photo1') return /foto.*1|passe\s*1/i.test(lab);
      if (key === 'photo2') return /foto.*2|passe\s*2/i.test(lab);
      if (key === 'paymentProof') return /comprova|pagament|recibo/i.test(lab);
      return false;
    }) || null;
  }

  /**
   * Refresh only photo + documents in the open client modal.
   * Does NOT re-fill form fields — preserves in-progress edits above.
   */
  function refreshClientMediaUI(opts) {
    // Existing client from store, or staged media for a new (unsaved) client
    const c = editingClientId
      ? (store.clients || []).find(x => x.id === editingClientId)
      : pendingClientAsPseudo();
    if (!c && editingClientId) return;
    const docsHost = $('#cDocsHost');
    if (docsHost) {
      docsHost.innerHTML = renderClientDocsBlock(c || {});
      bindClientDocsActions();
    }
    renderClientPhoto(c || {});
    if (opts && opts.keepDocsOpen) {
      setClientTab('dados');
    }
  }

  /**
   * Prefer enrollment "Foto tipo passe" (photo1, then photo2) as client profile photo.
   * Falls back to any image-like attachment labeled as foto.
   */
  function profilePhotoFromEnrollment(s) {
    if (!s) return null;
    const docs = s.documents && typeof s.documents === 'object' ? s.documents : null;
    function urlFromDoc(entry) {
      if (!entry) return null;
      if (typeof entry === 'string') return entry;
      return entry.url || entry.secure_url || null;
    }
    if (docs) {
      const p1 = urlFromDoc(docs.photo1);
      if (p1) return p1;
      const p2 = urlFromDoc(docs.photo2);
      if (p2) return p2;
    }
    const atts = normalizeAttachments(s);
    const photoAtt = atts.find(a =>
      a && a.url && (
        a.key === 'photo1' || a.key === 'photo2' ||
        /foto|photo|passe/i.test(String(a.label || ''))
      ) && !/\.pdf($|\?)/i.test(a.url)
    );
    if (photoAtt) return photoAtt.url;
    // Last resort: first non-PDF image attachment
    const anyImg = atts.find(a => a && a.url && !/\.pdf($|\?)/i.test(a.url) && /\.(jpe?g|png|webp|gif)($|\?)/i.test(a.url));
    return anyImg ? anyImg.url : null;
  }

  function normalizeAttachments(s) {
    const list = [];
    const seen = new Set();
    function push(item) {
      if (!item) return;
      const url = typeof item === 'string' ? item : (item.url || '');
      if (!url || seen.has(url)) return;
      seen.add(url);
      const key = (typeof item === 'object' && item.key) ? item.key : 'doc';
      const label = (typeof item === 'object' && item.label)
        ? item.label
        : (DOC_KEY_LABELS[key] || 'Documento');
      list.push({
        url,
        label,
        key,
        name: (typeof item === 'object' && item.name) ? item.name : ''
      });
    }
    if (!s) return list;
    if (s.documents && typeof s.documents === 'object') {
      Object.keys(s.documents).forEach(k => {
        const d = s.documents[k];
        if (!d) return;
        push(typeof d === 'string' ? { url: d, key: k, label: DOC_KEY_LABELS[k] || k } : Object.assign({ key: k }, d));
      });
    }
    (s.attachments || []).forEach(push);
    if (s.paymentProof && typeof s.paymentProof === 'string') {
      push({ url: s.paymentProof, label: 'Comprovativo de pagamento', key: 'paymentProof' });
    }
    return list;
  }

  /** Client docs, or fall back to linked enrollment submission. */
  function clientAttachments(c) {
    if (!c) return [];
    const own = normalizeAttachments(c);
    if (own.length) return own;
    if (c.fromSubmission) {
      const sub = (store.submissions || []).find(s => s.id === c.fromSubmission);
      if (sub) return normalizeAttachments(sub);
    }
    return [];
  }

  function isImageUrl(url) {
    return /\.(jpe?g|png|gif|webp|bmp)($|\?)/i.test(url || '') ||
      (url || '').includes('/image/upload/');
  }

  /** Compact chips for client list — icon + short label, click opens file. */
  function renderDocChips(items) {
    if (!items || !items.length) return '';
    const chips = items.map(a => {
      const href = escapeHtml(fixAttachmentUrl(a.url));
      const label = escapeHtml(shortDocLabel(a));
      const img = isImageUrl(a.url);
      const icon = img ? '📷' : '📄';
      const title = escapeHtml(a.label || a.name || label);
      if (img) {
        return `<button type="button" class="doc-chip is-photo" data-lightbox-src="${href}" data-lightbox-name="${title}" title="${title}">${icon} ${label}</button>`;
      }
      return `<a class="doc-chip is-file" href="${href}" target="_blank" rel="noopener" title="${title}">${icon} ${label}</a>`;
    }).join('');
    return `<div class="row-docs">${chips}</div>`;
  }

  function renderAttachmentGallery(s) {
    const items = Array.isArray(s) ? s : normalizeAttachments(s);
    if (!items.length) return '';
    const cards = items.map((a, i) => {
      const href = escapeHtml(fixAttachmentUrl(a.url));
      const label = escapeHtml(a.label || ('Doc ' + (i + 1)));
      const thumb = isImageUrl(a.url)
        ? `<button type="button" data-lightbox-src="${href}" data-lightbox-name="${label}" style="display:block;width:100%;border:1px solid #ddd;border-radius:6px;overflow:hidden;aspect-ratio:4/3;background:#f4f4f4;padding:0;cursor:zoom-in">
             <img src="${href}" alt="${label}" style="width:100%;height:100%;object-fit:cover;pointer-events:none" loading="lazy">
           </button>`
        : `<a href="${href}" target="_blank" rel="noopener" style="display:flex;align-items:center;justify-content:center;border:1px solid #ddd;border-radius:6px;aspect-ratio:4/3;background:#f4f4f4;font-size:0.75rem;color:#555;text-decoration:none;padding:0.5rem;text-align:center">Abrir PDF / ficheiro</a>`;
      return `<div style="min-width:0">
        ${thumb}
        <div style="font-size:0.72rem;margin-top:0.35rem;color:#555;line-height:1.3">${label}</div>
      </div>`;
    }).join('');
    return `<div class="meta" style="margin-top:0.65rem"><strong>Documentos (${items.length})</strong></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:0.65rem;margin-top:0.45rem">${cards}</div>`;
  }

  /** Compact gallery for client modal: typed slots (BI, atestado, foto 1/2) + extras. */
  function renderClientDocsBlock(c) {
    const items = clientAttachments(c);
    const usedUrls = new Set();

    const slotsHtml = CLIENT_DOC_SLOTS.map(slot => {
      const found = findDocByKey(items, slot.key);
      if (found && found.url) usedUrls.add(found.url);
      const label = escapeHtml(slot.label);
      const short = escapeHtml(slot.short || slot.label);
      if (found && found.url) {
        const href = escapeHtml(fixAttachmentUrl(found.url));
        const urlAttr = escapeHtml(found.url);
        const img = isImageUrl(found.url);
        const preview = img
          ? `<button type="button" class="client-doc-slot-preview" data-lightbox-src="${href}" data-lightbox-name="${label}" title="Ver ${label}">
               <img src="${href}" alt="${short}" loading="lazy">
             </button>`
          : `<a class="client-doc-slot-preview is-file" href="${href}" target="_blank" rel="noopener" title="Abrir ${label}">📄 PDF</a>`;
        return `<div class="client-doc-slot is-filled" data-doc-key="${escapeHtml(slot.key)}">
          <div class="client-doc-slot-head">
            <span class="client-doc-slot-label">${label}</span>
            <span class="client-doc-slot-badge is-ok">Anexado</span>
          </div>
          <div class="client-doc-slot-body">
            ${preview}
            <div class="client-doc-slot-actions">
              <label class="btn-secondary client-doc-upload-label client-doc-slot-replace">
                Substituir
                <input type="file" class="c-doc-slot-upload" data-doc-key="${escapeHtml(slot.key)}" data-doc-label="${label}" accept="${escapeHtml(slot.accept)}" hidden>
              </label>
              <button type="button" class="pay-icon-btn pay-icon-danger client-doc-del" data-doc-del-url="${urlAttr}" title="Remover ${label}" aria-label="Remover ${label}">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
              </button>
            </div>
          </div>
        </div>`;
      }
      return `<div class="client-doc-slot is-empty" data-doc-key="${escapeHtml(slot.key)}">
        <div class="client-doc-slot-head">
          <span class="client-doc-slot-label">${label}</span>
          <span class="client-doc-slot-badge">Em falta</span>
        </div>
        <div class="client-doc-slot-body">
          <p class="client-doc-slot-hint muted">${escapeHtml(slot.hint || '')}</p>
          <label class="btn-secondary client-doc-upload-label client-doc-slot-add">
            + Adicionar
            <input type="file" class="c-doc-slot-upload" data-doc-key="${escapeHtml(slot.key)}" data-doc-label="${label}" accept="${escapeHtml(slot.accept)}" hidden>
          </label>
        </div>
      </div>`;
    }).join('');

    // Extra / legacy docs that don't match a standard slot
    const extras = items.filter(a => a && a.url && !usedUrls.has(a.url));
    const extrasHtml = extras.length
      ? `<div class="client-docs-extras">
          <div class="meta" style="margin:0.55rem 0 0.35rem"><strong>Outros ficheiros</strong></div>
          <div class="client-docs-grid">${extras.map((a, idx) => {
            const href = escapeHtml(fixAttachmentUrl(a.url));
            const label = escapeHtml(shortDocLabel(a));
            const full = escapeHtml(a.label || a.name || label);
            const img = isImageUrl(a.url);
            const urlAttr = escapeHtml(a.url);
            const body = img
              ? `<button type="button" class="client-doc-thumb" data-lightbox-src="${href}" data-lightbox-name="${full}" title="${full}">
                  <img src="${href}" alt="${label}" loading="lazy">
                  <span>${label}</span>
                </button>`
              : `<a class="client-doc-file" href="${href}" target="_blank" rel="noopener" title="${full}">📄 ${label}</a>`;
            return `<div class="client-doc-item" data-doc-url="${urlAttr}" data-doc-idx="${idx}">
              ${body}
              <button type="button" class="pay-icon-btn pay-icon-danger client-doc-del" data-doc-del-url="${urlAttr}" title="Remover documento" aria-label="Remover documento">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
              </button>
            </div>`;
          }).join('')}</div>
        </div>`
      : '';

    const filled = CLIENT_DOC_SLOTS.filter(s => findDocByKey(items, s.key)).length;
    return `<div id="cDocsBlock" class="client-docs-block">
      <div class="meta" style="margin-bottom:0.5rem;display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap">
        <strong>Documentos oficiais (${filled}/${CLIENT_DOC_SLOTS.length})</strong>
        <span class="muted" style="font-size:0.75rem">BI · atestado · 2 fotos · pagamento</span>
      </div>
      <div class="client-doc-slots">${slotsHtml}</div>
      ${extrasHtml}
      <p id="cDocUploadStatus" class="muted" style="font-size:0.75rem;margin:0.45rem 0 0;min-height:1.1em"></p>
    </div>`;
  }

  // Docs staged while creating a new client (before first save)
  let pendingClientDocs = { attachments: [], documents: {}, paymentProof: null };

  function clearPendingClientDocs() {
    pendingClientDocs = { attachments: [], documents: {}, paymentProof: null };
  }

  function pendingClientAsPseudo() {
    return {
      attachments: pendingClientDocs.attachments || [],
      documents: pendingClientDocs.documents || {},
      paymentProof: pendingClientDocs.paymentProof || null,
      photoUrl: typeof pendingClientPhotoUrl !== 'undefined' ? pendingClientPhotoUrl : null
    };
  }

  function bindClientDocsActions() {
    const host = $('#cDocsHost');
    if (!host) return;
    host.querySelectorAll('[data-doc-del-url]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const url = btn.getAttribute('data-doc-del-url');
        if (!url) return;
        if (!(await adminConfirm('Remover este documento do cliente?', {
          title: 'Remover documento', confirmLabel: 'Remover', danger: true
        }))) return;
        await removeClientAttachment(url);
      });
    });
    host.querySelectorAll('.c-doc-slot-upload').forEach(input => {
      input.addEventListener('change', async () => {
        const files = input.files;
        if (!files || !files.length) return;
        const key = input.getAttribute('data-doc-key') || 'doc';
        const label = input.getAttribute('data-doc-label') || (DOC_KEY_LABELS[key] || 'Documento');
        await uploadClientAttachmentForSlot(files[0], key, label);
        input.value = '';
      });
    });
  }

  async function uploadClientAttachmentForSlot(file, key, label) {
    if (!file) return;
    const status = $('#cDocUploadStatus');
    if (status) status.textContent = 'A carregar ' + (label || 'documento') + '…';

    let url;
    try {
      url = await uploadToCloudinary(file);
    } catch (err) {
      console.warn('client doc upload failed', err);
      if (status) status.textContent = '';
      toast('Erro no upload: ' + (err.message || err));
      return;
    }

    const entry = {
      url,
      label: label || DOC_KEY_LABELS[key] || 'Documento',
      key: key || 'doc',
      name: file.name || ''
    };

    // New client (not saved yet): stage in memory until Guardar
    if (!editingClientId) {
      let attachments = (pendingClientDocs.attachments || []).filter(a => a && a.key !== key && a.url !== url);
      attachments = attachments.filter(a => !findDocByKey([a], key));
      attachments.push(entry);
      const documents = Object.assign({}, pendingClientDocs.documents || {});
      documents[key] = entry;
      pendingClientDocs = {
        attachments,
        documents,
        paymentProof: key === 'paymentProof' ? url : (pendingClientDocs.paymentProof || null)
      };
      if (status) status.textContent = '';
      toast(label + ' pronto — será guardado com o cliente');
      refreshClientMediaUI({ keepDocsOpen: true });
      return;
    }

    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) {
      if (status) status.textContent = '';
      return toast('Cliente não encontrado');
    }

    // Replace any previous file for this slot key
    let attachments = normalizeAttachments(existing).filter(a => a.key !== key);
    // Also drop heuristic matches for the same slot so we don't keep duplicates
    attachments = attachments.filter(a => {
      if (a.url === url) return false;
      const other = findDocByKey([a], key);
      return !other;
    });
    attachments.push(entry);

    let documents = Object.assign({}, (existing.documents && typeof existing.documents === 'object') ? existing.documents : {});
    documents[key] = entry;

    const data = enrichClient(Object.assign({}, existing, {
      attachments,
      documents,
      // Dedicated payment proof field mirrors the slot when used
      paymentProof: key === 'paymentProof' ? url : (existing.paymentProof || null)
    }));
    const saved = await adminAction('update_client', data);
    if (status) status.textContent = saved ? (label + ' adicionado') : '';
    if (saved) {
      toast(label + ' guardado');
      // Soft refresh: keep form fields the staff may still be editing
      refreshClientMediaUI({ keepDocsOpen: true });
    } else {
      toast('Upload feito, mas falhou a gravar no servidor. Verifique a migração D1 (0003).');
    }
  }

  async function removeClientAttachment(url) {
    // New client: remove from pending only
    if (!editingClientId) {
      let attachments = (pendingClientDocs.attachments || []).filter(a => a && a.url !== url);
      let documents = Object.assign({}, pendingClientDocs.documents || {});
      Object.keys(documents).forEach(k => {
        const d = documents[k];
        const u = typeof d === 'string' ? d : (d && d.url);
        if (u === url) delete documents[k];
      });
      let paymentProof = pendingClientDocs.paymentProof;
      if (paymentProof === url) paymentProof = null;
      pendingClientDocs = { attachments, documents, paymentProof };
      toast('Documento removido');
      refreshClientMediaUI({ keepDocsOpen: true });
      return;
    }

    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) return;
    let attachments = normalizeAttachments(existing).filter(a => a.url !== url);
    // Also clear matching paymentProof / documents keys if they point to this URL
    let paymentProof = existing.paymentProof;
    if (paymentProof === url) paymentProof = null;
    let documents = existing.documents;
    if (documents && typeof documents === 'object') {
      documents = Object.assign({}, documents);
      Object.keys(documents).forEach(k => {
        const d = documents[k];
        const u = typeof d === 'string' ? d : (d && d.url);
        if (u === url) delete documents[k];
      });
    }
    const data = enrichClient(Object.assign({}, existing, {
      attachments,
      documents,
      paymentProof
    }));
    const saved = await adminAction('update_client', data);
    if (saved) {
      toast('Documento removido');
      refreshClientMediaUI({ keepDocsOpen: true });
    }
  }

  function clientInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // Photo chosen while creating a new client (before first save)
  let pendingClientPhotoUrl = null;

  function renderClientPhoto(c) {
    const img = $('#cPhotoImg');
    const initials = $('#cPhotoInitials');
    const removeBtn = $('#cPhotoRemove');
    const status = $('#cPhotoStatus');
    const avatar = $('#cPhotoAvatar');
    const viewHint = $('#cPhotoViewHint');
    const url = (c && c.photoUrl)
      ? String(c.photoUrl)
      : (pendingClientPhotoUrl ? String(pendingClientPhotoUrl) : '');
    if (img) {
      if (url) {
        img.src = url;
        img.hidden = false;
        img.alt = (c && c.name) ? ('Foto de ' + c.name) : 'Foto de perfil';
      } else {
        img.removeAttribute('src');
        img.hidden = true;
        img.alt = '';
      }
    }
    if (initials) {
      initials.textContent = clientInitials(c && c.name);
      initials.style.display = url ? 'none' : '';
    }
    if (avatar) {
      // Always clickable → file picker (add or replace)
      avatar.disabled = false;
      avatar.title = url ? 'Clique para alterar foto' : 'Clique para adicionar foto';
      avatar.setAttribute('aria-label', url ? 'Alterar foto de perfil' : 'Adicionar foto de perfil');
      avatar.dataset.photoUrl = url || '';
      avatar.dataset.photoName = (c && c.name) ? String(c.name) : '';
    }
    if (viewHint) {
      if (url) {
        viewHint.hidden = false;
        viewHint.title = 'Ver foto ampliada';
      } else {
        viewHint.hidden = true;
      }
    }
    // Allow remove for pending (new client) or saved profile photo
    if (removeBtn) removeBtn.style.display = url ? '' : 'none';
    if (status) status.textContent = '';
  }

  function openPhotoLightbox(url, name) {
    if (!url) return;
    const box = $('#photoLightbox');
    const img = $('#photoLightboxImg');
    const caption = $('#photoLightboxCaption');
    if (!box || !img) return;
    img.src = url;
    img.alt = name ? ('Foto de ' + name) : 'Foto de perfil do cliente';
    if (caption) caption.textContent = name || '';
    box.classList.add('open');
  }

  function closePhotoLightbox() {
    const box = $('#photoLightbox');
    const img = $('#photoLightboxImg');
    if (box) box.classList.remove('open');
    if (img) {
      img.removeAttribute('src');
      img.alt = '';
    }
  }

  async function uploadClientPhoto(file) {
    if (!file) return;
    const status = $('#cPhotoStatus');
    if (status) status.textContent = 'A carregar foto…';
    try {
      const url = await uploadToCloudinary(file);
      // New client (not saved yet): keep URL in memory until Guardar
      if (!editingClientId) {
        pendingClientPhotoUrl = url;
        if (status) status.textContent = '';
        renderClientPhoto({ name: ($('#cName') && $('#cName').value) || '', photoUrl: url });
        toast('Foto pronta — será guardada com o cliente');
        return;
      }
      const existing = (store.clients || []).find(x => x.id === editingClientId);
      if (!existing) {
        if (status) status.textContent = '';
        return toast('Cliente não encontrado');
      }
      const data = enrichClient(Object.assign({}, existing, { photoUrl: url }));
      const saved = await adminAction('update_client', data);
      if (status) status.textContent = '';
      if (saved) {
        toast('Foto de perfil actualizada');
        // Soft refresh: do not wipe unsaved form fields
        refreshClientMediaUI();
      }
    } catch (err) {
      console.warn('client photo upload failed', err);
      if (status) status.textContent = '';
      toast('Erro no upload: ' + (err.message || err));
    }
  }

  async function removeClientPhoto() {
    // New client: clear pending photo only
    if (!editingClientId) {
      if (!pendingClientPhotoUrl) return;
      if (!(await adminConfirm('Remover a foto de perfil?', {
        title: 'Remover foto', confirmLabel: 'Remover', danger: true
      }))) return;
      pendingClientPhotoUrl = null;
      renderClientPhoto({ name: ($('#cName') && $('#cName').value) || '', photoUrl: null });
      toast('Foto removida');
      return;
    }
    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) return;
    if (!(await adminConfirm('Remover a foto de perfil deste cliente?', {
      title: 'Remover foto', confirmLabel: 'Remover', danger: true
    }))) return;
    const data = enrichClient(Object.assign({}, existing, { photoUrl: null }));
    const saved = await adminAction('update_client', data);
    if (saved) {
      toast('Foto removida');
      refreshClientMediaUI();
    }
  }

  function bindSubmissionActions(list) {
    if (!list) return;
    list.querySelectorAll('[data-st]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute('data-st');
        const status = btn.getAttribute('data-v');
        if (!id || !status) return;
        btn.disabled = true;
        const ok = await adminAction('update_submission', { id, status });
        if (ok) toast('Estado actualizado');
        else {
          btn.disabled = false;
          toast('Não foi possível actualizar');
        }
      });
    });
    list.querySelectorAll('[data-del-sub]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute('data-del-sub');
        if (!id) return;
        const purge = btn.getAttribute('data-purge') === '1';
        if (purge) {
          if (!(await adminConfirm('Apagar definitivamente? Já não poderá restaurar.', {
            title: 'Apagar inscrição', confirmLabel: 'Apagar já', danger: true
          }))) return;
        } else if (!(await adminConfirm('Mover para a lixeira? Pode restaurar nos próximos 30 dias.', {
          title: 'Lixeira', confirmLabel: 'Mover para lixeira', danger: true
        }))) {
          return;
        }
        btn.disabled = true;
        const ok = await adminAction('delete_submission', { id, purge: !!purge });
        if (ok) toast(purge ? 'Apagado definitivamente' : 'Na lixeira (30 dias)');
        else {
          btn.disabled = false;
          toast('Não foi possível apagar');
        }
      });
    });
    list.querySelectorAll('[data-restore-sub]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute('data-restore-sub');
        if (!id) return;
        btn.disabled = true;
        const ok = await adminAction('restore_submission', { id });
        if (ok) toast('Restaurado (arquivado)');
        else {
          btn.disabled = false;
          toast('Não foi possível restaurar');
        }
      });
    });
  }

  async function adminAction(action, data, opts) {
    const silent = opts && opts.silent;
    const skipOverlay = opts && opts.skipOverlay;
    const skipRender = opts && opts.skipRender;
    localWriteInFlight++;
    localWriteUntil = Date.now() + LOCAL_WRITE_COOLDOWN_MS;
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action,
          data,
          adminName: getAdminName()
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (res.ok) {
        const json = await res.json();
        if (json.store) {
          // Own write (legacy dual-write path): apply store then overlay D1
          store = json.store;
          if (json.store.updatedAt) lastKnownUpdatedAt = json.store.updatedAt;
        }
        // After cutover, mutations return without store — always re-read ops from D1
        // Bulk tools can skipOverlay and refresh once at the end
        if (!skipOverlay) {
          if (action === 'update_client' || action === 'delete_client' || action === 'restore_client') {
            await overlayClientsFromD1({ force: true });
          }
          if (
            action === 'update_submission' ||
            action === 'delete_submission' ||
            action === 'restore_submission'
          ) {
            await overlaySubmissionsFromD1();
          }
          if (action === 'delete_newsletter') {
            await overlayNewslettersFromD1();
          }
        }
        if (!skipRender) {
          renderInbox();
          renderContacts();
          renderNewsletters();
          renderClients();
        }
        if (json.store) broadcastStore(store);
        setSyncStatus('ok', 'Sincronizado');
        return true;
      } else {
        if (res.status === 401) {
          setSessionPassword('');
          sessionStorage.removeItem(LS.auth);
          toast('Sessão expirada — volte a entrar');
          location.reload();
          return false;
        }
        if (!silent) toast('Erro ao actualizar');
        setSyncStatus('error', 'Erro ao gravar');
        return false;
      }
    } catch (e) {
      if (!silent) {
        toast(
          isTimeoutError(e)
            ? 'Servidor não respondeu. Tente de novo ou use outra rede.'
            : 'Erro de rede'
        );
      }
      setSyncStatus(
        'error',
        isTimeoutError(e) ? 'Servidor não respondeu (tempo esgotado)' : 'Erro de rede'
      );
      return false;
    } finally {
      localWriteInFlight = Math.max(0, localWriteInFlight - 1);
    }
  }

  // —— Bulk selection ——
  // Survives list re-renders (poll / D1 overlay used to wipe checkbox state).
  const bulkSelected = {
    clients: new Set(),
    inbox: new Set(),
    contacts: new Set(),
    newsletters: new Set()
  };

  function getSelectedIds(listName) {
    const set = bulkSelected[listName];
    if (set) return Array.from(set);
    return $$('.bulk-item[data-list="' + listName + '"]:checked').map(el => el.dataset.id).filter(Boolean);
  }

  function clearBulkSelection(listName) {
    const set = bulkSelected[listName];
    if (set) set.clear();
  }

  /** After re-render, re-check boxes that were selected before the DOM was rebuilt.
   * Does not drop ids just because a filter hides them — only clearBulkSelection does.
   */
  function restoreBulkSelection(listName) {
    const set = bulkSelected[listName];
    if (!set || !set.size) return;
    $$('.bulk-item[data-list="' + listName + '"]').forEach(cb => {
      const id = String(cb.dataset.id || '');
      cb.checked = !!(id && set.has(id));
    });
  }

  function idsMatch(a, b) {
    return a != null && b != null && String(a) === String(b);
  }

  function clientById(id) {
    return (store.clients || []).find(c => idsMatch(c.id, id)) || null;
  }

  /** Swap bulk action buttons for normal vs lixeira view. */
  function syncClientsBulkActionsForFilter() {
    const inTrash = clientsFilter === 'lixeira';
    $$('#clientsBulkBar .bulk-action, #clientsBulkFloat .bulk-action').forEach(btn => {
      const act = btn.dataset.action;
      if (!act) return;
      if (inTrash) {
        // Trash: Restaurar / Apagar já / WhatsApp / Exportar
        if (act === 'suspend' || act === 'archive') {
          btn.style.display = 'none';
        } else if (act === 'restore') {
          btn.style.display = '';
        } else if (act === 'delete') {
          btn.style.display = '';
          btn.textContent = 'Apagar já';
          btn.title = 'Apagar definitivamente';
        } else {
          btn.style.display = '';
        }
      } else {
        if (act === 'restore') {
          btn.style.display = 'none';
        } else if (act === 'delete') {
          btn.style.display = '';
          btn.textContent = 'Apagar';
          btn.title = 'Mover para a lixeira';
        } else {
          btn.style.display = '';
        }
      }
    });
  }

  function updateBulkBar(listName) {
    const bar = document.querySelector('.bulk-bar[data-list="' + listName + '"]');
    if (!bar) return;
    const items = $$('.bulk-item[data-list="' + listName + '"]');
    const selected = getSelectedIds(listName);
    const countEl = bar.querySelector('.bulk-count[data-list="' + listName + '"]');
    if (countEl) countEl.textContent = selected.length ? selected.length + ' seleccionado(s)' : '0';
    // Show bulk bar only while something is selected (all lists).
    // Avoids a permanent "Seleccionar todos 0" strip on Inscrições/Contactos.
    bar.style.display = selected.length > 0 ? '' : 'none';
    const all = bar.querySelector('.bulk-select-all[data-list="' + listName + '"]');
    if (all) {
      all.checked = items.length > 0 && selected.length === items.length && items.length > 0;
      all.indeterminate = selected.length > 0 && selected.length < items.length;
    }
    // Floating action bar for clients when something is selected
    if (listName === 'clients') {
      syncClientsBulkActionsForFilter();
      const float = $('#clientsBulkFloat');
      if (float) {
        if (selected.length > 0) {
          float.hidden = false;
          const fc = float.querySelector('.bulk-float-count');
          if (fc) fc.textContent = selected.length + ' seleccionado' + (selected.length === 1 ? '' : 's');
        } else {
          float.hidden = true;
        }
      }
    }
  }

  function bindBulkItemChecks(listName) {
    const set = bulkSelected[listName] || (bulkSelected[listName] = new Set());
    $$('.bulk-item[data-list="' + listName + '"]').forEach(cb => {
      cb.addEventListener('change', () => {
        const id = String(cb.dataset.id || '');
        if (!id) return;
        if (cb.checked) set.add(id);
        else set.delete(id);
        updateBulkBar(listName);
      });
    });
  }

  async function runBulkAction(listName, action) {
    const ids = getSelectedIds(listName);
    if (!ids.length) return toast('Seleccione pelo menos um item');

    // Clients: bulk WhatsApp / export selected
    if (listName === 'clients' && action === 'whatsapp') {
      const clients = (store.clients || []).filter(c => ids.some(id => idsMatch(c.id, id)));
      const phones = clients.map(c => c.phone).filter(Boolean);
      if (!phones.length) return toast('Nenhum telefone nos seleccionados');
      const first = clients.find(c => c.phone);
      const wa = first ? whatsappUrl(first.phone) : null;
      try {
        await navigator.clipboard.writeText(phones.join('\n'));
        toast(phones.length + ' telefone(s) copiados' + (wa ? ' · a abrir WhatsApp…' : ''));
      } catch (e) {
        toast('Não foi possível copiar telefones');
      }
      if (wa) window.open(wa, '_blank', 'noopener');
      return;
    }
    if (listName === 'clients' && action === 'export') {
      const items = getVisibleClients().filter(c => ids.some(id => idsMatch(c.id, id)));
      if (!items.length) return toast('Nada para exportar');
      const headers = ['Nº', 'Nome', 'Telefone', 'Email', 'Área', 'Idade', 'Horário', 'Cartão', 'Plano', 'Preço', 'Ciclo', 'Início', 'Fim', 'Membership', 'Faturação', 'Emergência', 'Tel. emergência', 'Notas'];
      const rows = items.map(c => [
        c.memberNumber, c.name, c.phone, c.email, c.area, c.age, c.schedule, c.hasCard,
        c.planName || c.planId, c.price,
        c.billingCycle, c.planStart, c.planEnd, c.membershipStatus, c.billingStatus,
        c.emergencyName, c.emergencyPhone, c.notes
      ].map(v => {
        const s = v == null ? '' : String(v);
        return '"' + s.replace(/"/g, '""') + '"';
      }).join(','));
      const csv = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'buzios-clientes-seleccionados-' + todayISO() + '.csv';
      a.click();
      URL.revokeObjectURL(a.href);
      toast(items.length + ' cliente(s) exportados');
      return;
    }

    // —— Clients: one bulk_clients request (Worker D1 batch), then single overlay/render ——
    if (listName === 'clients') {
      let mode = null;
      let workIds = ids.slice();

      if (action === 'restore') {
        if (!(await adminConfirm(
          'Restaurar ' + ids.length + ' cliente(s) da lixeira?',
          { title: 'Restaurar', confirmLabel: 'Restaurar' }
        ))) return;
        mode = 'restore';
      } else if (action === 'delete') {
        const inTrash = clientsFilter === 'lixeira';
        if (inTrash) {
          if (!(await adminConfirm(
            'Apagar definitivamente ' + ids.length + ' cliente(s)?\nEsta acção não pode ser desfeita.',
            { title: 'Apagar já', confirmLabel: 'Apagar definitivamente', danger: true }
          ))) return;
          mode = 'purge';
        } else {
          if (!(await adminConfirm(
            'Mover ' + ids.length + ' item(ns) para a lixeira?\nPode restaurar nos próximos 30 dias.',
            { title: 'Lixeira', confirmLabel: 'Mover para lixeira', danger: true }
          ))) return;
          mode = 'trash';
        }
      } else if (action === 'archive') {
        workIds = ids.filter((id) => {
          const existing = clientById(id);
          return !(existing && isInTrash(existing));
        });
        if (workIds.length < ids.length) {
          toast('Na lixeira: use Restaurar, não Arquivar');
        }
        if (!workIds.length) return;
        mode = 'archive';
      } else if (action === 'suspend') {
        workIds = ids.filter((id) => {
          const existing = clientById(id);
          return existing && !isInTrash(existing);
        });
        if (workIds.length < ids.length) {
          toast('Na lixeira: use Restaurar primeiro');
        }
        if (!workIds.length) return;
        mode = 'suspend';
      } else {
        return toast('Acção não suportada');
      }

      const ok = await adminAction(
        'bulk_clients',
        { ids: workIds, mode },
        { silent: true, skipOverlay: true, skipRender: true }
      );
      clearBulkSelection('clients');
      if (ok) {
        await overlayClientsFromD1({ force: true });
        renderClients();
        const label = mode === 'restore' ? 'restaurado(s)' : 'actualizado(s)';
        toast(workIds.length + ' de ' + workIds.length + ' ' + label);
      } else {
        renderClients();
        toast('Erro ao actualizar seleccionados');
      }
      return;
    }

    if (action === 'delete') {
      if (!(await adminConfirm(
        'Mover ' + ids.length + ' item(ns) para a lixeira?\nPode restaurar nos próximos 30 dias.',
        { title: 'Lixeira', confirmLabel: 'Mover para lixeira', danger: true }
      ))) return;
    }

    let ok = 0;
    for (const id of ids) {
      let success = false;
      if (listName === 'inbox' || listName === 'contacts') {
        if (action === 'delete') {
          success = await adminAction('delete_submission', { id }, { silent: true });
        } else {
          success = await adminAction('update_submission', { id, status: action }, { silent: true });
        }
      } else if (listName === 'newsletters') {
        if (action === 'delete') {
          success = await adminAction('delete_newsletter', { id }, { silent: true });
        }
      }
      if (success) ok++;
    }
    // Clear selection for processed ids so they don't stick after re-render
    clearBulkSelection(listName);
    renderInbox();
    renderContacts();
    renderNewsletters();
    renderClients();
    toast(ok + ' de ' + ids.length + ' actualizado(s)');
  }

  // Wire bulk bars once
  $$('.bulk-select-all').forEach(all => {
    all.addEventListener('change', () => {
      const listName = all.dataset.list;
      const set = bulkSelected[listName] || (bulkSelected[listName] = new Set());
      $$('.bulk-item[data-list="' + listName + '"]').forEach(cb => {
        cb.checked = all.checked;
        const id = String(cb.dataset.id || '');
        if (!id) return;
        if (all.checked) set.add(id);
        else set.delete(id);
      });
      updateBulkBar(listName);
    });
  });
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.bulk-action');
    if (!btn || !btn.dataset.list) return;
    runBulkAction(btn.dataset.list, btn.dataset.action);
  });
  $('#clientsBulkClear')?.addEventListener('click', () => {
    clearBulkSelection('clients');
    $$('.bulk-item[data-list="clients"]').forEach(cb => { cb.checked = false; });
    updateBulkBar('clients');
  });

  // Keyboard shortcuts on Clients panel: / = search, N = new client
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable;
    if (typing && e.key !== 'Escape') return;
    const clientsPanel = $('#panel-clients');
    if (!clientsPanel || !clientsPanel.classList.contains('active')) return;
    if (e.key === '/' && !typing) {
      e.preventDefault();
      const search = $('#clientSearch');
      if (search) { search.focus(); search.select(); }
    } else if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey && !e.altKey && !typing) {
      e.preventDefault();
      openClientModal(null);
    }
  });

  // —— Newsletter phones ——
  function updateNewslettersNavBadge() {
    const btn = document.querySelector('.admin-tabs button[data-panel="newsletters"]');
    if (!btn) return;
    let badge = btn.querySelector('.nav-badge');
    // Drop ids that no longer exist (deleted)
    const live = new Set((store.newsletters || []).map(n => String(n.id)));
    unseenNewsletterIds.forEach(id => {
      if (!live.has(id)) unseenNewsletterIds.delete(id);
    });
    const n = unseenNewsletterIds.size;
    if (n > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        btn.appendChild(badge);
      }
      badge.textContent = n > 99 ? '99+' : String(n);
      badge.style.display = '';
      badge.title = n === 1 ? '1 novo na newsletter' : n + ' novos na newsletter';
    } else if (badge) {
      badge.style.display = 'none';
      badge.title = '';
    }
  }

  function markNewslettersSeen() {
    unseenNewsletterIds.clear();
    updateNewslettersNavBadge();
  }

  function renderNewsletters() {
    const list = $('#newslettersList');
    if (!list) return;
    updateNewslettersNavBadge();
    const items = store.newsletters || [];
    if (!items.length) {
      list.innerHTML = '<p style="color:#666;font-size:0.9rem">Nenhum número ainda. Aparecem quando alguém preenche o formulário no rodapé do site.</p>';
      updateBulkBar('newsletters');
      return;
    }
    list.innerHTML = items.map(n => {
      const when = n.createdAt ? formatDateTimeAO(n.createdAt) : '';
      const phone = n.phone || '—';
      const wa = String(phone).replace(/\D/g, '');
      const waLink = wa ? `https://wa.me/${wa.startsWith('244') ? wa : '244' + wa}` : '#';
      return `
        <div class="prod-card">
          <label class="card-check"><input type="checkbox" class="bulk-item" data-list="newsletters" data-id="${escapeHtml(n.id)}"></label>
          <h3>${phone}</h3>
          <div class="meta">${when}</div>
          <div class="actions" style="margin-top:0.65rem">
            <a href="${waLink}" target="_blank" rel="noopener" style="padding:0.4rem 0.75rem;border:1px solid #ddd;border-radius:8px;background:#fff;font-size:0.8rem;text-decoration:none;color:inherit">WhatsApp</a>
            <button type="button" class="danger" data-del-nl="${n.id}">Apagar</button>
          </div>
        </div>`;
    }).join('');

    list.querySelectorAll('[data-del-nl]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!(await adminConfirm('Apagar este número da newsletter?', {
          title: 'Newsletter', confirmLabel: 'Apagar', danger: true
        }))) return;
        await adminAction('delete_newsletter', { id: btn.dataset.delNl });
        toast('Número apagado');
      });
    });
    bindBulkItemChecks('newsletters');
    restoreBulkSelection('newsletters');
    updateBulkBar('newsletters');
  }

  $('#copyNewslettersBtn')?.addEventListener('click', async () => {
    const phones = (store.newsletters || []).map(n => n.phone).filter(Boolean);
    if (!phones.length) {
      toast('Nenhum número para copiar');
      return;
    }
    try {
      await navigator.clipboard.writeText(phones.join('\n'));
      toast(phones.length + ' número(s) copiado(s)');
    } catch (e) {
      toast('Não foi possível copiar');
    }
  });

  // —— Clients (membership dates, debt, alerts) ——
  let clientsFilter = 'activo';
  let clientsSearch = '';
  let clientsSort = 'priority';
  let clientsAgeFilter = '';
  /** When false, hide clients whose plan ended >24 months ago on Todos / Expirados / Em dívida. */
  let clientsShowOld = false;
  const CLIENT_OLD_DAYS = 730; // ~24 months

  /** Business periods in fixed days (not calendar months). Mensal = 30 days. */
  const CYCLE_DAYS = { mensal: 30, trimestral: 90, anual: 365, pacote: 30 };
  const ANNUAL_FEE_ID = 'inscricao-anual';
  const ANNUAL_FEE_DEFAULT = 6500;
  const SWIM_FEE_ID = 'natacao-inscricao';
  const SWIM_FEE_DEFAULT = 10500;
  const EXTRA_AVALIACAO_ID = 'avaliacao-fisica';
  const EXTRA_AVALIACAO_DEFAULT = 5000;
  const EXTRA_AVULSAS_ID = 'aulas-avulsas';
  const EXTRA_AVULSAS_DEFAULT = 30000;

  /** Full years from YYYY-MM-DD. */
  function ageFromBirthDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return null;
    const parts = String(iso).split('-').map(Number);
    const y = parts[0];
    const m = parts[1];
    const day = parts[2];
    if (!y || !m || !day) return null;
    const today = new Date();
    let age = today.getFullYear() - y;
    const md = today.getMonth() + 1;
    const dd = today.getDate();
    if (md < m || (md === m && dd < day)) age -= 1;
    if (age < 0 || age > 120) return null;
    return age;
  }

  function productPrice(id, fallback) {
    const p = (products || []).find(x => x.id === id);
    const n = p && p.price != null ? Number(p.price) : fallback;
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }
  function annualFeeAmount() { return productPrice(ANNUAL_FEE_ID, ANNUAL_FEE_DEFAULT); }
  function swimFeeAmount() { return productPrice(SWIM_FEE_ID, SWIM_FEE_DEFAULT); }
  function avaliacaoAmount() { return productPrice(EXTRA_AVALIACAO_ID, EXTRA_AVALIACAO_DEFAULT); }
  function avulsasAmount() { return productPrice(EXTRA_AVULSAS_ID, EXTRA_AVULSAS_DEFAULT); }

  /** Recurring plan price from form (cPrice), ignoring one-off addons. */
  function planPriceFromForm() {
    const raw = $('#cPrice') && $('#cPrice').value;
    if (raw === '' || raw == null) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  function formatKzLabel(n) {
    return Number(n).toLocaleString('pt') + ' Kz';
  }

  function updateClientAddonVisibility() {
    const area = ($('#cArea') && $('#cArea').value) || 'ginasio';
    const isGym = area === 'ginasio' || area === 'ambos';
    const isSwim = area === 'natacao' || area === 'ambos';
    const setDisp = (sel, show) => {
      const el = $(sel);
      if (!el) return;
      el.style.display = show ? 'flex' : 'none';
    };
    setDisp('#cAnnualFeeRow', isGym);
    setDisp('#cExtraAvaliacaoRow', isGym);
    setDisp('#cExtraAvulsasRow', isGym);
    // Swim enrollment fee is always visible (not gated by Área)
    setDisp('#cSwimFeeRow', true);
    if ($('#cAnnualFeePrice')) $('#cAnnualFeePrice').textContent = formatKzLabel(annualFeeAmount());
    if ($('#cSwimFeePrice')) $('#cSwimFeePrice').textContent = formatKzLabel(swimFeeAmount());
    if ($('#cExtraAvaliacaoPrice')) $('#cExtraAvaliacaoPrice').textContent = formatKzLabel(avaliacaoAmount());
    if ($('#cExtraAvulsasPrice')) $('#cExtraAvulsasPrice').textContent = formatKzLabel(avulsasAmount());
  }

  function addonsTotalFromForm() {
    let t = 0;
    const area = ($('#cArea') && $('#cArea').value) || 'ginasio';
    const isGym = area === 'ginasio' || area === 'ambos';
    if (isGym && $('#cAnnualFee') && $('#cAnnualFee').checked) t += annualFeeAmount();
    // Swim fee always available (visible regardless of Área)
    if ($('#cSwimFee') && $('#cSwimFee').checked) t += swimFeeAmount();
    if (isGym && $('#cExtraAvaliacao') && $('#cExtraAvaliacao').checked) t += avaliacaoAmount();
    if (isGym && $('#cExtraAvulsas') && $('#cExtraAvulsas').checked) t += avulsasAmount();
    return t;
  }

  function addonLabelsFromForm() {
    const labels = [];
    const area = ($('#cArea') && $('#cArea').value) || 'ginasio';
    const isGym = area === 'ginasio' || area === 'ambos';
    if (isGym && $('#cAnnualFee') && $('#cAnnualFee').checked) labels.push('Inscrição anual ' + formatKzLabel(annualFeeAmount()));
    if ($('#cSwimFee') && $('#cSwimFee').checked) labels.push('Inscrição natação ' + formatKzLabel(swimFeeAmount()));
    if (isGym && $('#cExtraAvaliacao') && $('#cExtraAvaliacao').checked) labels.push('Avaliação física ' + formatKzLabel(avaliacaoAmount()));
    if (isGym && $('#cExtraAvulsas') && $('#cExtraAvulsas').checked) labels.push('Aulas avulsas ' + formatKzLabel(avulsasAmount()));
    return labels;
  }

  /** cPayAmount = plan + selected one-offs. cPrice stays recurring only. */
  function syncPayAmountWithAnnual() {
    const payEl = $('#cPayAmount');
    if (!payEl) return;
    const total = planPriceFromForm() + addonsTotalFromForm();
    payEl.value = total > 0 ? total : '';
    updatePayPreview();
  }

  function clearAddonCheckboxes() {
    ['cAnnualFee', 'cSwimFee', 'cExtraAvaliacao', 'cExtraAvulsas'].forEach(id => {
      if ($('#' + id)) $('#' + id).checked = false;
    });
  }

  function clientExtrasFromForm() {
    const extras = [];
    if ($('#cExtraAvaliacao') && $('#cExtraAvaliacao').checked) extras.push(EXTRA_AVALIACAO_ID);
    if ($('#cExtraAvulsas') && $('#cExtraAvulsas').checked) extras.push(EXTRA_AVULSAS_ID);
    return extras;
  }

  function addonsFromSubmission(s) {
    const lines = Array.isArray(s && s.lineItems) ? s.lineItems : [];
    const extraIds = Array.isArray(s && s.extras) ? s.extras.slice() : [];
    lines.forEach(l => {
      if (l && l.id && !extraIds.includes(l.id)) extraIds.push(l.id);
    });
    const has = (id) => extraIds.includes(id) || lines.some(l => l && l.id === id);
    return {
      annualFee: !!(s && s.annualFee) || has(ANNUAL_FEE_ID),
      swimFee: has(SWIM_FEE_ID),
      extras: [EXTRA_AVALIACAO_ID, EXTRA_AVULSAS_ID].filter(id => has(id))
    };
  }

  /** Calendar date (YYYY-MM-DD) in Angola — not browser TZ / UTC. */
  function todayISO() {
    return new Date().toLocaleDateString('en-CA', { timeZone: AO_TZ });
  }

  /** Instant for a civil date+time in Angola (permanent UTC+1). */
  function angolaDateTimeISO(dateStr, timeStr) {
    const t = (timeStr && /^\d{2}:\d{2}/.test(timeStr)) ? timeStr.slice(0, 5) : '12:00';
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return new Date().toISOString();
    const d = new Date(dateStr + 'T' + t + ':00' + AO_OFFSET);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    // Whole civil days Angola (date-only). End day itself → 0 (still valid today).
    const end = new Date(dateStr + 'T00:00:00' + AO_OFFSET);
    const today = new Date(todayISO() + 'T00:00:00' + AO_OFFSET);
    if (isNaN(end.getTime()) || isNaN(today.getTime())) return null;
    return Math.round((end - today) / 86400000);
  }

  /** True when client needs annual re-enrollment (≥90 days since last payment / plan end, or never paid). */
  function needsReenrollment(c) {
    if (!c) return true; // new client
    let ref = c.lastPaymentAt || null;
    if (ref) ref = String(ref).slice(0, 10);
    if (!ref) ref = c.planEnd || null;
    if (!ref) return true;
    const refDay = String(ref).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(refDay)) return true;
    const a = new Date(refDay + 'T00:00:00' + AO_OFFSET);
    const b = new Date(todayISO() + 'T00:00:00' + AO_OFFSET);
    if (isNaN(a.getTime()) || isNaN(b.getTime())) return true;
    const days = Math.floor((b - a) / 86400000);
    return days >= 90;
  }

  function addMonthsISO(isoDate, months) {
    // Anchor at noon Angola so month arithmetic stays on the intended civil day
    const base = isoDate
      ? new Date(isoDate + 'T12:00:00' + AO_OFFSET)
      : new Date();
    base.setMonth(base.getMonth() + months);
    // Return the calendar date in Angola for that instant
    return base.toLocaleDateString('en-CA', { timeZone: AO_TZ });
  }

  /** Add a fixed number of calendar days (Angola civil date). Used for plan cycles. */
  function addDaysISO(isoDate, days) {
    const n = Number(days) || 0;
    const base = isoDate
      ? new Date(isoDate + 'T12:00:00' + AO_OFFSET)
      : new Date(todayISO() + 'T12:00:00' + AO_OFFSET);
    base.setDate(base.getDate() + n);
    return base.toLocaleDateString('en-CA', { timeZone: AO_TZ });
  }

  /** Plan end from start + billing cycle (fixed-day business periods). */
  function planEndFromCycle(startISO, cycle) {
    const days = CYCLE_DAYS[cycle] || CYCLE_DAYS.mensal;
    return addDaysISO(startISO || todayISO(), days);
  }

  function formatDatePT(iso) {
    if (!iso) return '—';
    try {
      const [y, m, d] = iso.split('-');
      return d + '/' + m + '/' + y;
    } catch (e) {
      return iso;
    }
  }

  function normalizePhone(p) {
    return String(p || '').replace(/\D/g, '');
  }

  function whatsappUrl(phone) {
    const wa = normalizePhone(phone);
    if (!wa) return null;
    const full = wa.startsWith('244') ? wa : '244' + wa;
    return 'https://wa.me/' + full;
  }

  /** Derive membership/billing from planEnd (respect suspenso/cancelado/arquivado/isento). */
  function enrichClient(c) {
    const out = Object.assign({}, c);
    let days = daysUntil(out.planEnd);
    out._daysLeft = days;
    out._expiringSoon = days !== null && days >= 0 && days <= 7;
    out._expired = days !== null && days < 0;
    out._recentlyExpired = days !== null && days < 0 && days >= -7;

    // Manual overrides that must not be auto-flipped by planEnd
    if (
      out.membershipStatus === 'suspenso' ||
      out.membershipStatus === 'cancelado' ||
      out.membershipStatus === 'arquivado' ||
      out.membershipStatus === 'pendente'
    ) {
      return out;
    }
    if (out.billingStatus === 'isento' || out.billingStatus === 'desistente') {
      if (out.billingStatus === 'isento' && out._expired) out.membershipStatus = out.membershipStatus || 'activo';
      return out;
    }
    // Explicit "expirado" from the form: keep it. If planEnd is still in the future
    // (or missing), backdate planEnd to yesterday so derived state matches.
    if (out.membershipStatus === 'expirado') {
      if (days === null || days >= 0) {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        out.planEnd = y.toISOString().slice(0, 10);
        days = -1;
        out._daysLeft = -1;
        out._expiringSoon = false;
        out._expired = true;
        out._recentlyExpired = true;
      }
      if (out.billingStatus !== 'isento' && out.billingStatus !== 'desistente') out.billingStatus = 'em_divida';
      return out;
    }
    if (out._expired) {
      out.membershipStatus = 'expirado';
      if (out.billingStatus !== 'isento' && out.billingStatus !== 'desistente') out.billingStatus = 'em_divida';
    }
    // Do NOT force expirado → activo when planEnd is still valid; respect explicit choice.
    if (out.billingStatus === 'atrasado') out.billingStatus = 'em_divida';
    return out;
  }

  function isInTrash(item) {
    return !!(item && item.deletedAt);
  }

  function clientMatchesFilter(c, filter) {
    if (filter === 'lixeira') return isInTrash(c);
    // All non-trash views hide trashed rows
    if (isInTrash(c)) return false;
    if (filter === 'all') return c.membershipStatus !== 'arquivado';
    if (filter === 'activo') return c.membershipStatus === 'activo' && !c._expired;
    if (filter === 'a_expirar') return c._expiringSoon && c.membershipStatus === 'activo';
    if (filter === 'recem_expirados') {
      return !!c._recentlyExpired
        && c.membershipStatus !== 'arquivado'
        && c.membershipStatus !== 'suspenso'
        && c.membershipStatus !== 'cancelado'
        && c.membershipStatus !== 'pendente';
    }
    if (filter === 'expirado') return c.membershipStatus === 'expirado' || c._expired;
    if (filter === 'em_divida') return c.billingStatus === 'em_divida' || c.billingStatus === 'atrasado';
    if (filter === 'precisa_inscricao') return needsReenrollment(c) && c.membershipStatus !== 'arquivado';
    if (filter === 'pendente') return c.membershipStatus === 'pendente';
    if (filter === 'suspenso') return c.membershipStatus === 'suspenso' || c.membershipStatus === 'cancelado';
    if (filter === 'arquivado') return c.membershipStatus === 'arquivado';
    return true;
  }

  /** Strip Portuguese diacritics so "Jose" matches "José", "c" matches "ç", etc. */
  function normalizeForSearch(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ç/g, 'c');
  }

  function clientMatchesSearch(c, q) {
    if (!q) return true;
    const nq = normalizeForSearch(q);
    const hay = [
      c.name, c.phone, c.email, c.planName, c.notes,
      c.emergencyName, c.emergencyPhone, c.memberNumber, c.schedule, c.age, c.hasCard
    ]
      .map(x => normalizeForSearch(x))
      .join(' ');
    const digits = normalizePhone(q);
    if (digits && normalizePhone(c.phone).includes(digits)) return true;
    if (/^\d+$/.test(q.trim()) && String(c.memberNumber || '') === q.trim()) return true;
    return hay.includes(nq);
  }

  function sortClients(items, mode) {
    const list = items.slice();
    if (mode === 'name') {
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt'));
    } else if (mode === 'planEnd') {
      list.sort((a, b) => String(a.planEnd || '9999').localeCompare(String(b.planEnd || '9999')));
    } else if (mode === 'recent') {
      list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    } else {
      // priority: dívida → recém expirado → a expirar → pendente → resto (then planEnd)
      list.sort((a, b) => {
        const score = (c) => {
          if (c.membershipStatus === 'arquivado') return 9;
          const debt = c.billingStatus === 'em_divida' || c.billingStatus === 'atrasado';
          // Dívida first (includes most expirados — enrich sets em_divida on expiry)
          if (debt) return 0;
          if (c._recentlyExpired) return 1;
          if (c._expired || c.membershipStatus === 'expirado') return 2;
          if (c._expiringSoon && c.membershipStatus === 'activo') return 3;
          if (c.membershipStatus === 'pendente') return 4;
          if (c.membershipStatus === 'suspenso' || c.membershipStatus === 'cancelado') return 5;
          return 6;
        };
        const d = score(a) - score(b);
        if (d !== 0) return d;
        // Within band: nearest plan end first (recently expired before long-expired)
        const da = a._daysLeft;
        const db = b._daysLeft;
        if (da != null && db != null && da !== db) {
          // Ascending daysLeft: -1 before -30; 3 before 20
          // For expired (negative), prefer less negative (more recent) first
          if (da < 0 && db < 0) return db - da;
          return da - db;
        }
        return String(a.planEnd || '9999').localeCompare(String(b.planEnd || '9999'));
      });
    }
    return list;
  }

  function clientsStats(items) {
    let activo = 0, aExpirar = 0, recemExpirados = 0, expirado = 0, divida = 0, pendente = 0, visible = 0;
    items.forEach(c => {
      if (isInTrash(c)) return;
      if (c.membershipStatus === 'arquivado') return;
      visible++;
      if (c.membershipStatus === 'pendente') pendente++;
      if (c.membershipStatus === 'activo' && !c._expired) activo++;
      if (c._expiringSoon && c.membershipStatus === 'activo') aExpirar++;
      if (
        c._recentlyExpired
        && c.membershipStatus !== 'suspenso'
        && c.membershipStatus !== 'cancelado'
        && c.membershipStatus !== 'pendente'
      ) {
        recemExpirados++;
      }
      if (c.membershipStatus === 'expirado' || c._expired) expirado++;
      if (c.billingStatus === 'em_divida' || c.billingStatus === 'atrasado') divida++;
    });
    return { activo, aExpirar, recemExpirados, expirado, divida, pendente, total: visible };
  }

  function updateClientsNavBadge(stats) {
    const btn = document.querySelector('.admin-tabs button[data-panel="clients"]');
    if (!btn) return;
    let badge = btn.querySelector('.nav-badge');
    const n = (stats.divida || 0) + (stats.expirado || 0);
    if (n > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        btn.appendChild(badge);
      }
      badge.textContent = n > 99 ? '99+' : String(n);
      badge.style.display = '';
    } else if (badge) {
      badge.style.display = 'none';
    }
  }

  function findDuplicatePhone(phone, excludeId) {
    const n = normalizePhone(phone);
    if (!n || n.length < 6) return null;
    return (store.clients || []).find(c => {
      if (excludeId && c.id === excludeId) return false;
      if (isInTrash(c) || c.membershipStatus === 'arquivado') return false;
      return normalizePhone(c.phone) === n;
    }) || null;
  }

  function clientMatchesAgeFilter(c, ageFilter) {
    if (!ageFilter) return true;
    const age = c.age != null && c.age !== '' ? Number(c.age) : null;
    if (ageFilter === 'none') return age == null || Number.isNaN(age);
    if (age == null || Number.isNaN(age)) return false;
    const parts = String(ageFilter).split('-');
    const min = Number(parts[0]);
    const max = Number(parts[1]);
    if (Number.isNaN(min) || Number.isNaN(max)) return true;
    return age >= min && age <= max;
  }

  /** Plan ended more than ~24 months ago (soft archive for daily lists). */
  function isVeryOldClient(c) {
    if (!c) return false;
    const days = c._daysLeft != null ? c._daysLeft : daysUntil(c.planEnd);
    if (days === null || days === undefined) return false;
    return days < -CLIENT_OLD_DAYS;
  }

  /** Age-out applies on noisy filters only; search always shows matches. */
  function shouldHideVeryOld(filter) {
    if (clientsShowOld || clientsSearch) return false;
    return filter === 'all' || filter === 'expirado' || filter === 'em_divida';
  }

  function setClientsFilterUI(filter) {
    clientsFilter = filter;
    $('#clientFilters')?.querySelectorAll('[data-filter]').forEach(b => {
      b.classList.toggle('active', b.dataset.filter === filter);
    });
    $('#clientsSummary')?.querySelectorAll('[data-stat-filter]').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-stat-filter') === filter);
    });
  }

  function getVisibleClients() {
    const raw = store.clients || [];
    let items = raw.map(enrichClient);
    items = items.filter(c => clientMatchesFilter(c, clientsFilter));
    items = items.filter(c => clientMatchesSearch(c, clientsSearch));
    items = items.filter(c => clientMatchesAgeFilter(c, clientsAgeFilter));
    if (shouldHideVeryOld(clientsFilter)) {
      items = items.filter(c => !isVeryOldClient(c));
    }
    return sortClients(items, clientsSort);
  }

  /** Count how many would be hidden by the 24‑month soft age-out (current filter + search + age). */
  function countHiddenVeryOld() {
    if (!shouldHideVeryOld(clientsFilter)) return 0;
    const raw = store.clients || [];
    let items = raw.map(enrichClient);
    items = items.filter(c => clientMatchesFilter(c, clientsFilter));
    items = items.filter(c => clientMatchesSearch(c, clientsSearch));
    items = items.filter(c => clientMatchesAgeFilter(c, clientsAgeFilter));
    return items.filter(isVeryOldClient).length;
  }

  function daysPillHtml(days) {
    if (days === null || days === undefined) return '';
    if (days < 0) return '<span class="days-pill danger">há ' + Math.abs(days) + ' d</span>';
    if (days === 0) return '<span class="days-pill danger">vence hoje</span>';
    if (days <= 7) return '<span class="days-pill warn">' + days + ' dia(s)</span>';
    if (days <= 14) return '<span class="days-pill warn">' + days + ' dia(s)</span>';
    return '<span class="days-pill ok">' + days + ' dia(s)</span>';
  }

  function renderClients() {
    const list = $('#clientsList');
    if (!list) return;
    const raw = store.clients || [];
    const allEnriched = raw.map(enrichClient);
    const stats = clientsStats(allEnriched);
    updateClientsNavBadge(stats);

    const summary = $('#clientsSummary');
    if (summary) {
      const f = clientsFilter;
      summary.innerHTML = `
        <button type="button" class="stat ok${f === 'activo' ? ' active' : ''}" data-stat-filter="activo" title="Filtrar activos"><strong>${stats.activo}</strong><span>Activos</span></button>
        <button type="button" class="stat warn${f === 'a_expirar' ? ' active' : ''}" data-stat-filter="a_expirar" title="Filtrar a expirar"><strong>${stats.aExpirar}</strong><span>A expirar (7d)</span></button>
        <button type="button" class="stat danger${f === 'recem_expirados' ? ' active' : ''}" data-stat-filter="recem_expirados" title="Filtrar recém expirados"><strong>${stats.recemExpirados}</strong><span>Recém expirados (7d)</span></button>
        <button type="button" class="stat danger${f === 'expirado' ? ' active' : ''}" data-stat-filter="expirado" title="Filtrar expirados"><strong>${stats.expirado}</strong><span>Expirados</span></button>
        <button type="button" class="stat danger${f === 'em_divida' ? ' active' : ''}" data-stat-filter="em_divida" title="Filtrar em dívida"><strong>${stats.divida}</strong><span>Em dívida</span></button>
        <button type="button" class="stat neutral${f === 'pendente' ? ' active' : ''}" data-stat-filter="pendente" title="Filtrar pendentes"><strong>${stats.pendente}</strong><span>Pendentes</span></button>
      `;
    }

    // Soft age-out toggle (Todos / Expirados / Em dívida)
    const oldToggleHost = $('#clientsOldToggle');
    if (oldToggleHost) {
      const canAgeOut = clientsFilter === 'all' || clientsFilter === 'expirado' || clientsFilter === 'em_divida';
      if (canAgeOut && !clientsSearch) {
        const hiddenN = clientsShowOld ? 0 : countHiddenVeryOld();
        // When showing old, estimate how many are old in current filter for the label
        let oldInView = 0;
        if (clientsShowOld) {
          const rawAll = (store.clients || []).map(enrichClient)
            .filter(c => clientMatchesFilter(c, clientsFilter))
            .filter(c => clientMatchesAgeFilter(c, clientsAgeFilter));
          oldInView = rawAll.filter(isVeryOldClient).length;
        }
        const n = clientsShowOld ? oldInView : hiddenN;
        oldToggleHost.hidden = false;
        oldToggleHost.innerHTML =
          '<label class="clients-old-toggle">' +
          '<input type="checkbox" id="clientsShowOldCb"' + (clientsShowOld ? ' checked' : '') + '>' +
          (clientsShowOld
            ? ' Mostrar antigos (&gt;24 meses)' + (n ? ' · ' + n : '')
            : ' Mostrar antigos' + (n ? ' (' + n + ' ocultos)' : '')) +
          '</label>';
        $('#clientsShowOldCb')?.addEventListener('change', (e) => {
          clientsShowOld = !!e.target.checked;
          renderClients();
        });
      } else {
        oldToggleHost.hidden = true;
        oldToggleHost.innerHTML = '';
      }
    }

    const filtered = getVisibleClients();

    // Search / filter result count (helps staff trust the list)
    let countHost = $('#clientsResultCount');
    if (!countHost) {
      const toolbar = document.querySelector('#panel-clients .client-toolbar');
      if (toolbar) {
        countHost = document.createElement('p');
        countHost.id = 'clientsResultCount';
        countHost.className = 'clients-result-count';
        countHost.setAttribute('aria-live', 'polite');
        toolbar.insertAdjacentElement('afterend', countHost);
      }
    }
    if (countHost) {
      if (clientsSearch) {
        countHost.hidden = false;
        countHost.textContent = filtered.length === 1
          ? '1 resultado para «' + clientsSearch + '»'
          : filtered.length + ' resultados para «' + clientsSearch + '»';
      } else if (clientsFilter && clientsFilter !== 'all' && clientsFilter !== 'activo') {
        countHost.hidden = false;
        countHost.textContent = filtered.length === 1
          ? '1 cliente neste filtro'
          : filtered.length + ' clientes neste filtro';
      } else {
        countHost.hidden = true;
        countHost.textContent = '';
      }
    }

    if (!raw.length) {
      if (lastOpsLoadError) {
        const detail =
          lastOpsLoadError === 'timeout'
            ? 'O servidor não respondeu a tempo (rede lenta ou bloqueada).'
            : 'Não foi possível contactar o servidor.';
        list.innerHTML =
          '<div class="clients-empty" style="padding:1.5rem;text-align:center">' +
          '<strong style="display:block;margin-bottom:0.5rem;font-size:1rem">Clientes não carregaram</strong>' +
          '<span style="display:block;margin-bottom:1rem;color:#666">' + detail + '</span>' +
          '<button type="button" id="retryLoadStoreBtn" style="padding:0.55rem 1.1rem;border:none;border-radius:8px;background:#c45c26;color:#fff;font-size:0.9rem;cursor:pointer">Tentar novamente</button>' +
          '<button type="button" id="retryLogoutBtn" style="margin-left:0.5rem;padding:0.55rem 1.1rem;border:1px solid #ddd;border-radius:8px;background:#fff;font-size:0.9rem;cursor:pointer">Voltar ao login</button>' +
          '</div>';
        $('#retryLoadStoreBtn')?.addEventListener('click', async () => {
          list.innerHTML = '<div class="clients-empty">A carregar clientes…</div>';
          await loadStore();
          renderClients();
        });
        $('#retryLogoutBtn')?.addEventListener('click', () => {
          forceRemoteLogout('Volte a entrar para sincronizar os dados.');
        });
      } else {
        list.innerHTML =
          '<div class="clients-empty">Nenhum cliente ainda. Surgem automaticamente das inscrições ou adicione com <strong>+ Cliente</strong>.</div>';
      }
      updateBulkBar('clients');
      return;
    }
    if (!filtered.length) {
      const hiddenOld = countHiddenVeryOld();
      list.innerHTML = `
        <div class="clients-empty">
          Nenhum cliente neste filtro${clientsSearch ? ' / pesquisa' : ''}.
          ${hiddenOld ? '<br><span class="empty-hint">' + hiddenOld + ' cliente(s) com plano terminado há mais de 24 meses estão ocultos.</span>' : ''}
          <br><button type="button" id="clearClientFiltersBtn">Voltar a Activos</button>
          ${hiddenOld && !clientsShowOld ? ' <button type="button" id="showOldClientsBtn" class="btn-secondary">Mostrar antigos</button>' : ''}
        </div>`;
      $('#clearClientFiltersBtn')?.addEventListener('click', () => {
        clientsSearch = '';
        clientsAgeFilter = '';
        clientsShowOld = false;
        const search = $('#clientSearch');
        if (search) search.value = '';
        const ageSel = $('#clientAgeFilter');
        if (ageSel) ageSel.value = '';
        setClientsFilterUI('activo');
        renderClients();
      });
      $('#showOldClientsBtn')?.addEventListener('click', () => {
        clientsShowOld = true;
        renderClients();
      });
      updateBulkBar('clients');
      return;
    }

    // Compact row action icons (title + aria-label keep meaning for staff)
    const ICO = {
      renew: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.6-6.2"/><path d="M21 3v6h-6"/></svg>',
      wa: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.15 6.4 2.15 11.84c0 2.08.62 4.02 1.7 5.63L2 22l4.7-1.53a9.86 9.86 0 0 0 5.34 1.55c5.46 0 9.89-4.4 9.89-9.84C21.93 6.4 17.5 2 12.04 2zm5.75 13.99c-.24.67-1.38 1.23-1.9 1.31-.49.07-1.1.1-1.78-.11-.41-.13-.94-.3-1.62-.59-2.85-1.23-4.7-4.1-4.84-4.29-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.36.26-.29.57-.36.76-.36h.55c.18 0 .41-.07.64.49.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.31.38-.44.51-.14.14-.29.29-.12.56.16.28.73 1.2 1.56 1.94 1.08.96 1.98 1.26 2.26 1.4.28.14.45.12.61-.07.17-.19.71-.83.9-1.11.19-.28.38-.23.64-.14.26.1 1.66.78 1.95.92.28.14.47.21.54.33.07.12.07.67-.17 1.34z"/></svg>',
      edit: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
      more: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>'
    };

    list.innerHTML = filtered.map(c => {
      const days = c._daysLeft;
      const bill = c.billingStatus || 'em_dia';
      const mem = c.membershipStatus || 'pendente';
      const isDebt = bill === 'em_divida' || c._expired;
      const isExpiring = c._expiringSoon && !c._expired;
      const rowClass = isDebt ? 'client-row row-debt' : (isExpiring ? 'client-row row-expiring' : 'client-row');
      const price = c.price != null && c.price !== ''
        ? Number(c.price).toLocaleString('pt') + ' Kz'
        : '';
      const wa = whatsappUrl(c.phone);
      const contactBits = [c.phone, c.email, c.area].filter(Boolean).map(escapeHtml).join(' · ');
      const periodDates = (c.planStart || c.planEnd)
        ? escapeHtml(formatDatePT(c.planStart) + ' → ' + formatDatePT(c.planEnd))
        : '';
      const needsAttention = isDebt || isExpiring;
      const photoUrl = c.photoUrl ? String(c.photoUrl) : '';
      const initials = clientInitials(c.name);
      const avatarHtml = photoUrl
        ? `<button type="button" class="row-avatar has-photo" data-photo-open="${escapeHtml(photoUrl)}" data-photo-name="${escapeHtml(c.name || '')}" title="Ver foto" aria-label="Ver foto de ${escapeHtml(c.name || 'cliente')}">
             <img src="${escapeHtml(photoUrl)}" alt="" loading="lazy">
           </button>`
        : `<button type="button" class="row-avatar" data-edit-cli="${c.id}" title="Editar cliente" aria-label="Editar ${escapeHtml(c.name || 'cliente')}">
             <span class="row-avatar-initials">${escapeHtml(initials)}</span>
           </button>`;

      const btnRenew = isInTrash(c)
        ? ''
        : `<button type="button" class="icon-btn btn-renew" data-renew-cli="${c.id}" title="Renovar" aria-label="Renovar">${ICO.renew}</button>`;
      const btnWa = wa
        ? `<a class="icon-btn wa-btn" href="${wa}" target="_blank" rel="noopener" title="WhatsApp" aria-label="WhatsApp">${ICO.wa}</a>`
        : '';
      const btnEdit = isInTrash(c)
        ? ''
        : `<button type="button" class="icon-btn" data-edit-cli="${c.id}" title="Editar" aria-label="Editar">${ICO.edit}</button>`;
      const btnRestore = isInTrash(c)
        ? `<button type="button" class="icon-btn btn-restore" data-restore-cli="${c.id}" title="Restaurar cliente" aria-label="Restaurar" style="background:#e8f5e9;color:#1b5e20;border-color:#a5d6a7">↩</button>`
        : '';

      const secondaryButtons = isInTrash(c)
        ? `
        <button type="button" data-restore-cli="${c.id}">Restaurar</button>
        <button type="button" class="danger" data-del-cli="${c.id}" data-purge="1">Apagar já</button>
      `
        : `
        <button type="button" data-edit-cli="${c.id}">Editar</button>
        ${mem !== 'suspenso' && mem !== 'arquivado' ? '<button type="button" data-status-cli="' + c.id + '" data-status-v="suspenso">Suspender</button>' : ''}
        ${mem === 'suspenso' || mem === 'arquivado' ? '<button type="button" data-status-cli="' + c.id + '" data-status-v="activo">Reactivar</button>' : ''}
        ${mem !== 'arquivado' ? '<button type="button" data-archive-cli="' + c.id + '">Arquivar</button>' : ''}
        <button type="button" class="danger" data-del-cli="${c.id}">Lixeira</button>
      `;

      return `
        <div class="${rowClass}">
          <div class="row-check">
            <input type="checkbox" class="bulk-item" data-list="clients" data-id="${escapeHtml(c.id)}" aria-label="Seleccionar ${escapeHtml(c.name || '')}">
          </div>
          <div class="row-main">
            <div class="row-identity">
              ${avatarHtml}
              <div class="row-identity-text">
                <span class="row-name" data-edit-cli="${c.id}" title="Editar">${c.memberNumber != null ? '<span class="member-n">Nº ' + escapeHtml(String(c.memberNumber)) + '</span> ' : ''}${escapeHtml(c.name || '—')}</span>
                <span class="row-badges">
                  <span class="status-badge status-${mem}">${mem}</span>
                  ${bill !== 'em_dia' ? '<span class="status-badge status-' + bill + '">' + bill.replace('_', ' ') + '</span>' : ''}
                  ${isExpiring ? '<span class="status-badge status-a_expirar">a expirar</span>' : ''}
                  ${!isExpiring && needsReenrollment(c) ? '<span class="status-badge status-precisa_inscricao" title="Sem pagamento há 90+ dias">precisa inscrição</span>' : ''}
                </span>
                <div class="row-contact">${[
                  contactBits,
                  c.schedule ? 'Horário ' + escapeHtml(c.schedule) : '',
                  c.age != null ? 'Idade ' + escapeHtml(String(c.age)) : '',
                  c.hasCard === 'sim' ? 'Cartão' : '',
                  (() => {
                    const mn = monthTrainingsForClient(c.id);
                    return mn != null ? (mn + '× mês') : '';
                  })()
                ].filter(Boolean).join(' · ') || '—'}</div>
              </div>
            </div>
          </div>
          <div class="row-plan">
            <div class="plan-name">${escapeHtml(c.planName || c.planId || 'Sem plano')}</div>
            <div class="plan-meta">${[price, c.billingCycle].filter(Boolean).map(escapeHtml).join(' · ')}</div>
          </div>
          <div class="row-period">
            ${periodDates ? '<span class="period-dates">' + periodDates + '</span>' : ''}
            ${daysPillHtml(days)}
          </div>
          <div class="row-actions">
            ${isInTrash(c)
              ? (btnRestore + btnWa)
              : (needsAttention ? btnRenew + btnWa : btnEdit + btnRenew + btnWa) + (needsAttention ? btnEdit : '')}
            <details class="row-more">
              <summary class="icon-btn" title="Mais acções" aria-label="Mais acções">${ICO.more}</summary>
              <div class="more-menu">
                ${secondaryButtons}
              </div>
            </details>
          </div>
          ${c.notes
            ? '<div class="row-notes is-collapsed" data-note-toggle title="Clique para expandir / recolher">' +
              '<span class="row-notes-text">' + escapeHtml(c.notes) + '</span>' +
              '</div>'
            : ''}
          ${renderDocChips(clientAttachments(c))}
        </div>`;
    }).join('');

    list.querySelectorAll('[data-note-toggle]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.toggle('is-collapsed');
      });
    });
    list.querySelectorAll('[data-edit-cli]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openClientModal(btn.dataset.editCli);
      });
    });
    list.querySelectorAll('[data-photo-open]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPhotoLightbox(btn.getAttribute('data-photo-open'), btn.getAttribute('data-photo-name') || '');
      });
    });
    list.querySelectorAll('[data-renew-cli]').forEach(btn => {
      btn.addEventListener('click', () => quickRenewClient(btn.dataset.renewCli));
    });
    list.querySelectorAll('[data-status-cli]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const existing = (store.clients || []).find(x => x.id === btn.dataset.statusCli);
        if (!existing) return;
        const v = btn.dataset.statusV;
        const data = enrichClient(Object.assign({}, existing, {
          membershipStatus: v,
          billingStatus: v === 'activo' ? (existing.billingStatus === 'em_divida' ? existing.billingStatus : 'em_dia') : existing.billingStatus
        }));
        await adminAction('update_client', data);
        toast(v === 'activo' ? 'Cliente reactivado' : 'Cliente suspenso');
      });
    });
    list.querySelectorAll('[data-archive-cli]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const existing = (store.clients || []).find(x => String(x.id) === String(btn.dataset.archiveCli));
        if (!existing) return;
        if (!(await adminConfirm(
          'Arquivar ' + (existing.name || 'este cliente') + '? Pode reactivar depois no filtro Arquivados.',
          { title: 'Arquivar cliente', confirmLabel: 'Arquivar' }
        ))) return;
        const ok = await adminAction('delete_client', { id: existing.id, hard: false });
        if (ok) toast('Cliente arquivado');
      });
    });
    list.querySelectorAll('[data-del-cli]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const existing = (store.clients || []).find(x => String(x.id) === String(btn.dataset.delCli));
        if (!existing) return;
        const purge = btn.getAttribute('data-purge') === '1';
        if (purge) {
          if (!(await adminConfirm(
            'Apagar definitivamente ' + (existing.name || 'este cliente') + '?\nJá não poderá restaurar.',
            { title: 'Apagar cliente', confirmLabel: 'Apagar já', danger: true }
          ))) return;
          const ok = await adminAction('delete_client', { id: existing.id, hard: true, purge: true });
          if (ok) toast('Cliente apagado definitivamente');
        } else {
          if (!(await adminConfirm(
            'Mover ' + (existing.name || 'este cliente') + ' para a lixeira?\nPode restaurar nos próximos 30 dias. (Prefira Arquivar se só quiser esconder da lista principal.)',
            { title: 'Lixeira', confirmLabel: 'Mover para lixeira', danger: true }
          ))) return;
          const ok = await adminAction('delete_client', { id: existing.id, hard: true });
          if (ok) toast('Cliente na lixeira (30 dias)');
        }
      });
    });
    list.querySelectorAll('[data-restore-cli]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const existing = (store.clients || []).find(x => String(x.id) === String(btn.dataset.restoreCli));
        if (!existing) return;
        const ok = await adminAction('restore_client', { id: existing.id });
        if (ok) toast('Cliente restaurado');
      });
    });
    // Close "Mais" menus when clicking outside
    list.querySelectorAll('.row-more').forEach(d => {
      d.addEventListener('toggle', () => {
        if (d.open) {
          list.querySelectorAll('.row-more').forEach(other => {
            if (other !== d) other.open = false;
          });
        }
      });
    });
    bindBulkItemChecks('clients');
    restoreBulkSelection('clients');
    updateBulkBar('clients');
  }

  /** paidAt (new) or date (legacy import) — always prefer newest-first elsewhere */
  /** Max payments kept on the client row when saving (newest first). */
  const PAYMENTS_KEEP = 1000;
  /** Initial visible rows in payment history list; “Carregar mais” adds 40. */
  let payHistoryVisible = 40;

  function paymentAt(p) {
    if (!p) return '';
    return String(p.paidAt || p.date || '');
  }

  function sortPaymentsNewestFirst(list) {
    return (list || []).slice().sort((a, b) => String(paymentAt(b)).localeCompare(String(paymentAt(a))));
  }

  function formatPaymentWhen(p) {
    const at = paymentAt(p);
    if (!at) return '';
    return at.length > 12 ? formatDateTimeAO(at) : formatDatePT(at.slice(0, 10));
  }

  function renderPayHistory(payments) {
    const el = $('#cPayHistory');
    if (!el) return;
    const existingMore = el.parentElement && el.parentElement.querySelector('#cLoadMorePaymentsWrap');
    if (existingMore) existingMore.remove();
    const list = sortPaymentsNewestFirst(payments);
    if (!list.length) {
      el.innerHTML = '<li style="color:#999">Ainda sem pagamentos registados.</li>';
      return;
    }
    const methodLabel = { cash: 'Numerário', transfer: 'Transferência', multicaixa: 'Multicaixa', other: 'Outro' };
    const visible = Math.min(payHistoryVisible, list.length);
    const hasMore = visible < list.length;
    el.innerHTML = list.slice(0, visible).map((p, idx) => {
      const when = formatPaymentWhen(p);
      const amt = p.amount != null ? Number(p.amount).toLocaleString('pt') + ' Kz' : '';
      const method = methodLabel[p.method] || p.method || '';
      const note = p.note ? ' — ' + escapeHtml(p.note) : '';
      const pid = p.id || ('idx-' + idx);
      const methodBit = method ? ' · ' + escapeHtml(method) : '';
      const whenBit = when ? ' · ' + escapeHtml(when) : '';
      return `<li class="pay-row" data-pay-id="${escapeHtml(String(pid))}" data-pay-idx="${idx}">
        <span class="pay-info"><strong>${amt}</strong>${methodBit}${whenBit}${note}</span>
        <span class="pay-actions">
          <button type="button" class="pay-icon-btn" data-pay-edit="${escapeHtml(String(pid))}" title="Editar" aria-label="Editar pagamento">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button type="button" class="pay-icon-btn pay-icon-danger" data-pay-del="${escapeHtml(String(pid))}" title="Apagar" aria-label="Apagar pagamento">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>
          </button>
        </span>
      </li>`;
    }).join('');

    el.querySelectorAll('[data-pay-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        editPayment(btn.getAttribute('data-pay-edit'));
      });
    });
    el.querySelectorAll('[data-pay-del]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        deletePayment(btn.getAttribute('data-pay-del'));
      });
    });

    if (hasMore) {
      const wrap = document.createElement('div');
      wrap.id = 'cLoadMorePaymentsWrap';
      wrap.style.cssText = 'text-align:center;margin-top:0.5rem';
      wrap.innerHTML = '<button type="button" class="btn-ghost" id="cLoadMorePayments">Carregar mais (' + (list.length - visible) + ' restantes)</button>';
      el.insertAdjacentElement('afterend', wrap);
      const moreBtn = wrap.querySelector('#cLoadMorePayments');
      if (moreBtn) {
        moreBtn.addEventListener('click', () => {
          payHistoryVisible = Math.min(payHistoryVisible + 40, list.length);
          const c = editingClientId
            ? (store.clients || []).find(x => x.id === editingClientId)
            : null;
          renderPayHistory((c && c.payments) || payments);
        });
      }
    }
  }

  function findPaymentIndex(payments, payId) {
    if (!payments || !payments.length) return -1;
    let idx = payments.findIndex(p => String(p.id) === String(payId));
    if (idx >= 0) return idx;
    // fallback for older payments without id — idx is relative to newest-first order
    if (String(payId).startsWith('idx-')) {
      const n = Number(String(payId).slice(4));
      const sorted = sortPaymentsNewestFirst(payments);
      if (!Number.isNaN(n) && n >= 0 && n < sorted.length) {
        const target = sorted[n];
        const byRef = payments.indexOf(target);
        if (byRef >= 0) return byRef;
        return payments.findIndex(p =>
          paymentAt(p) === paymentAt(target) &&
          Number(p.amount) === Number(target.amount) &&
          String(p.note || '') === String(target.note || '')
        );
      }
    }
    return -1;
  }

  async function deletePayment(payId) {
    if (!editingClientId) return;
    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) return;
    const payments = (existing.payments || []).slice();
    const idx = findPaymentIndex(payments, payId);
    if (idx < 0) return toast('Pagamento não encontrado');
    const p = payments[idx];
    const whenLabel = formatPaymentWhen(p);
    const label = (p.amount != null ? Number(p.amount).toLocaleString('pt') + ' Kz' : 'pagamento') +
      (whenLabel ? ' · ' + whenLabel : '');
    if (!(await adminConfirm('Apagar este pagamento?\n' + label, {
      title: 'Apagar pagamento', confirmLabel: 'Apagar', danger: true
    }))) return;
    payments.splice(idx, 1);
    const sortedLeft = sortPaymentsNewestFirst(payments);
    const data = enrichClient(Object.assign({}, existing, {
      payments: sortedLeft.slice(0, PAYMENTS_KEEP),
      lastPaymentAt: paymentAt(sortedLeft[0]) || null
    }));
    await adminAction('update_client', data);
    toast('Pagamento apagado');
    openClientModal(editingClientId);
  }

  /** Build paidAt ISO from #cPayDate (YYYY-MM-DD). Empty → now. Uses Angola civil day. */
  function paidAtFromForm() {
    const raw = ($('#cPayDate') && $('#cPayDate').value) || '';
    if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return new Date().toISOString();
    const today = todayISO();
    if (raw === today) return new Date().toISOString();
    // Past/future calendar day: noon in Angola so the displayed date is stable
    return angolaDateTimeISO(raw, '12:00');
  }

  let _payEditCtx = null; // { payId, clientId }

  function closePayEditModal() {
    const modal = $('#payEditModal');
    if (modal) modal.classList.remove('open');
    _payEditCtx = null;
  }

  function openPayEditModal(payId) {
    if (!editingClientId) return;
    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) return;
    const payments = existing.payments || [];
    const idx = findPaymentIndex(payments, payId);
    if (idx < 0) return toast('Pagamento não encontrado');
    const p = payments[idx];
    _payEditCtx = { payId: p.id || payId, clientId: editingClientId, idx: idx };

    if ($('#payEditAmount')) $('#payEditAmount').value = p.amount != null ? p.amount : '';
    if ($('#payEditMethod')) {
      const m = p.method || 'cash';
      $('#payEditMethod').value = ['cash', 'transfer', 'multicaixa', 'other'].includes(m) ? m : 'other';
    }
    if ($('#payEditDate')) {
      const at = paymentAt(p);
      $('#payEditDate').value = at
        ? (at.length > 12 ? toLocalDateAndTime(at).date : at.slice(0, 10))
        : todayISO();
    }
    if ($('#payEditNote')) $('#payEditNote').value = p.note || '';

    const modal = $('#payEditModal');
    if (modal) modal.classList.add('open');
    setTimeout(() => { try { $('#payEditAmount') && $('#payEditAmount').focus(); } catch (_) {} }, 40);
  }

  async function savePayEditModal() {
    if (!_payEditCtx || !editingClientId) return closePayEditModal();
    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) return closePayEditModal();
    const payments = (existing.payments || []).slice();
    const idx = findPaymentIndex(payments, _payEditCtx.payId);
    if (idx < 0) {
      toast('Pagamento não encontrado');
      return closePayEditModal();
    }
    const p = payments[idx];
    const amount = Number($('#payEditAmount') && $('#payEditAmount').value);
    if (Number.isNaN(amount) || amount < 0) return toast('Valor inválido');
    const method = ($('#payEditMethod') && $('#payEditMethod').value) || 'cash';
    const dateRaw = ($('#payEditDate') && $('#payEditDate').value) || '';
    let paidAt = p.paidAt || new Date().toISOString();
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) {
      paidAt = dateRaw === todayISO()
        ? new Date().toISOString()
        : angolaDateTimeISO(dateRaw, '12:00');
    }
    const note = ($('#payEditNote') && $('#payEditNote').value.trim()) || '';

    payments[idx] = Object.assign({}, p, {
      id: p.id || ('pay-' + Date.now() + '-' + idx),
      amount: amount,
      method: method,
      note: note,
      paidAt: paidAt,
      date: paidAt.slice(0, 10) // keep legacy field in sync
    });
    const sorted = sortPaymentsNewestFirst(payments);

    const data = enrichClient(Object.assign({}, existing, {
      payments: sorted.slice(0, PAYMENTS_KEEP),
      lastPaymentAt: paymentAt(sorted[0]) || existing.lastPaymentAt || null
    }));
    closePayEditModal();
    await adminAction('update_client', data);
    toast('Pagamento actualizado');
    openClientModal(editingClientId);
  }

  function editPayment(payId) {
    openPayEditModal(payId);
  }

  $('#closePayEditModal')?.addEventListener('click', closePayEditModal);
  $('#payEditCancel')?.addEventListener('click', closePayEditModal);
  $('#payEditSave')?.addEventListener('click', () => { savePayEditModal(); });
  $('#payEditModal')?.addEventListener('click', (e) => {
    if (e.target === $('#payEditModal')) closePayEditModal();
  });

  $('#closeTrainingEditModal')?.addEventListener('click', closeTrainingEditModal);
  $('#trainingEditCancel')?.addEventListener('click', closeTrainingEditModal);
  $('#trainingEditSave')?.addEventListener('click', () => { saveTrainingEditModal(); });
  $('#trainingEditModal')?.addEventListener('click', (e) => {
    if (e.target === $('#trainingEditModal')) closeTrainingEditModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('#trainingEditModal') && $('#trainingEditModal').classList.contains('open')) {
      closeTrainingEditModal();
    }
  });

  function updateDupWarn(phone, excludeId) {
    const el = $('#cDupWarn');
    if (!el) return;
    const dup = findDuplicatePhone(phone, excludeId);
    if (dup) {
      el.style.display = '';
      el.textContent = 'Já existe um cliente com este telefone: ' + (dup.name || dup.phone) + '. Confirme se não é duplicado.';
    } else {
      el.style.display = 'none';
      el.textContent = '';
    }
  }

  /** Parse legacy notes dump: "Nº 1344 · Horário 18:00 · Cartão: SIM · Idade 23 · …" */
  function parseClientNotesMeta(notes) {
    const out = {
      memberNumber: null,
      schedule: '',
      hasCard: '',
      age: null,
      goals: '',
      medicalConditions: '',
      cleanedNotes: notes || ''
    };
    if (!notes) return out;
    let rest = String(notes);

    const nMatch = rest.match(/(?:^|[·|]\s*)N[ºo°.]?\s*(\d+)/i);
    if (nMatch) out.memberNumber = Number(nMatch[1]);

    const hMatch = rest.match(/(?:^|[·|]\s*)Hor[aá]rio\s+([0-2]?\d:[0-5]\d)/i);
    if (hMatch) out.schedule = hMatch[1].length === 4 ? '0' + hMatch[1] : hMatch[1];

    const cMatch = rest.match(/(?:^|[·|]\s*)Cart[aã]o:\s*([^\s·|]+)/i);
    if (cMatch) {
      const v = cMatch[1].toLowerCase();
      if (v === 'sim' || v === 's' || v === 'yes') out.hasCard = 'sim';
      else if (v === 'n' || v === 'nao' || v === 'não' || v === 'sem' || v === 'no') out.hasCard = 'nao';
    }

    const aMatch = rest.match(/(?:^|[·|]\s*)Idade\s+(\d{1,3})/i);
    if (aMatch) out.age = Number(aMatch[1]);

    // Extract structured goals / medical lines (from enrollment promote or legacy text)
    const goalsMatch = rest.match(/(?:^|\n)\s*(?:Objectivos?(?:\s+de\s+treino)?|Objetivos?(?:\s+de\s+treino)?)\s*:\s*(.+?)(?=\n\s*(?:Condi[cç][oõ]es?\s+m[eé]dicas?|M[eé]dicas?|Notas)\s*:|\n\s*\n|$)/is);
    if (goalsMatch) out.goals = goalsMatch[1].replace(/\s+/g, ' ').trim();

    const medMatch = rest.match(/(?:^|\n)\s*(?:Condi[cç][oõ]es?\s+m[eé]dicas?|M[eé]dicas?)\s*:\s*(.+?)(?=\n\s*(?:Objectivos?|Objetivos?|Notas)\s*:|\n\s*\n|$)/is);
    if (medMatch) out.medicalConditions = medMatch[1].replace(/\s+/g, ' ').trim();

    // Strip structured segments so notes stay free-text only
    rest = rest
      .replace(/(?:^|[·|]\s*)N[ºo°.]?\s*\d+/gi, '')
      .replace(/(?:^|[·|]\s*)Hor[aá]rio\s+[0-2]?\d:[0-5]\d/gi, '')
      .replace(/(?:^|[·|]\s*)Cart[aã]o:\s*[^\s·|]+/gi, '')
      .replace(/(?:^|[·|]\s*)Idade\s+\d{1,3}/gi, '')
      .replace(/(?:^|\n)\s*(?:Objectivos?(?:\s+de\s+treino)?|Objetivos?(?:\s+de\s+treino)?)\s*:.*/gi, '')
      .replace(/(?:^|\n)\s*(?:Condi[cç][oõ]es?\s+m[eé]dicas?|M[eé]dicas?)\s*:.*/gi, '')
      .replace(/(?:^|\n)\s*Notas(?:\s+ou\s+quest[oõ]es)?\s*:\s*/gi, '\n')
      .replace(/^[·|\s]+|[·|\s]+$/g, '')
      .replace(/\s*[·|]\s*[·|]\s*/g, ' · ')
      .replace(/\s{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    out.cleanedNotes = rest;
    return out;
  }

  function setScheduleSelect(value) {
    const sel = $('#cSchedule');
    if (!sel) return;
    const v = value || '';
    if (v && !Array.from(sel.options).some(o => o.value === v)) {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    }
    sel.value = v;
  }

  function populatePlanSelect(selectedId, selectedName) {
    const sel = $('#cPlanSelect');
    if (!sel) return;
    const list = (products || []).filter(p => p && p.active !== false).slice().sort((a, b) => {
      const ao = a.order != null ? a.order : 999;
      const bo = b.order != null ? b.order : 999;
      if (ao !== bo) return ao - bo;
      return String(a.name || '').localeCompare(String(b.name || ''), 'pt');
    });
    let html = '<option value="">— Escolher plano —</option>';
    const byCat = { ginasio: [], natacao: [], other: [] };
    list.forEach(p => {
      const cat = p.category === 'ginasio' || p.category === 'natacao' ? p.category : 'other';
      byCat[cat].push(p);
    });
    const groups = [
      { key: 'ginasio', label: 'Ginásio' },
      { key: 'natacao', label: 'Natação' },
      { key: 'other', label: 'Outros' }
    ];
    groups.forEach(g => {
      if (!byCat[g.key].length) return;
      html += '<optgroup label="' + escapeHtml(g.label) + '">';
      byCat[g.key].forEach(p => {
        const price = p.price != null ? ' — ' + Number(p.price).toLocaleString('pt') + ' Kz' : '';
        html += '<option value="' + escapeHtml(p.id) + '">' + escapeHtml(p.name || p.id) + price + '</option>';
      });
      html += '</optgroup>';
    });
    html += '<option value="__custom">Outro (escrever nome)</option>';
    sel.innerHTML = html;

    const matchById = selectedId && list.find(p => p.id === selectedId);
    const matchByName = !matchById && selectedName
      ? list.find(p => String(p.name).toLowerCase() === String(selectedName).toLowerCase())
      : null;
    if (matchById) {
      sel.value = matchById.id;
      setPlanCustomVisible(false);
      if ($('#cPlan')) $('#cPlan').value = matchById.name || '';
    } else if (matchByName) {
      sel.value = matchByName.id;
      setPlanCustomVisible(false);
      if ($('#cPlan')) $('#cPlan').value = matchByName.name || '';
    } else if (selectedName || selectedId) {
      sel.value = '__custom';
      setPlanCustomVisible(true);
      if ($('#cPlan')) $('#cPlan').value = selectedName || selectedId || '';
    } else {
      sel.value = '';
      setPlanCustomVisible(false);
      if ($('#cPlan')) $('#cPlan').value = '';
    }
  }

  function setPlanCustomVisible(show) {
    const row = $('#cPlanCustomRow');
    if (row) row.style.display = show ? '' : 'none';
  }

  function applyPlanFromSelect() {
    const sel = $('#cPlanSelect');
    if (!sel) return;
    const v = sel.value;
    if (!v) {
      setPlanCustomVisible(false);
      return;
    }
    if (v === '__custom') {
      setPlanCustomVisible(true);
      return;
    }
    setPlanCustomVisible(false);
    const p = (products || []).find(x => x.id === v);
    if (!p) return;
    if ($('#cPlan')) $('#cPlan').value = p.name || '';
    if (p.price != null && $('#cPrice')) {
      $('#cPrice').value = p.price;
    }
    if (p.period && $('#cCycle')) {
      const period = String(p.period).toLowerCase();
      if (period === 'mensal' || period === 'trimestral' || period === 'anual' || period === 'pacote') {
        $('#cCycle').value = period;
      } else if (period === 'única' || period === 'unica') {
        $('#cCycle').value = 'pacote';
      }
    }
    // Selecting the annual product itself: treat as addon, not main plan price overwrite oddly
    if (p.id === ANNUAL_FEE_ID && $('#cAnnualFee')) {
      $('#cAnnualFee').checked = true;
    }
    suggestPlanEnd();
    updateClientStatusChips();
    updatePlanSummaryLine();
    syncPayAmountWithAnnual();
  }

  function suggestPlanEnd() {
    const startEl = $('#cPlanStart');
    const endEl = $('#cPlanEnd');
    const cycleEl = $('#cCycle');
    const hint = $('#cEndHint');
    if (hint) { hint.style.display = 'none'; hint.textContent = ''; }
    if (!startEl || !endEl || !cycleEl) return;
    const start = startEl.value;
    if (!start) return;
    // Silently fill empty end date from start + cycle (no suggestion text shown)
    if (!endEl.value) {
      const cycle = cycleEl.value || 'mensal';
      endEl.value = planEndFromCycle(start, cycle);
    }
  }

  function membershipLabel(v) {
    const map = {
      pendente: 'Pendente', activo: 'Activo', expirado: 'Expirado',
      suspenso: 'Suspenso', cancelado: 'Cancelado', arquivado: 'Arquivado'
    };
    return map[v] || v || '';
  }

  function billingLabel(v) {
    const map = {
      em_dia: 'Em dia', em_divida: 'Em dívida', atrasado: 'Atrasado',
      isento: 'Isento', desistente: 'Desistente'
    };
    return map[v] || v || '';
  }

  /**
   * Validate plan dates vs membership before save.
   * payMode 'activate' | 'renew' update dates first — skip the past-end block for those.
   * Returns { ok: true } or { ok: false, error: string }.
   */
  function validateClientPlanDates(payMode) {
    const planStart = ($('#cPlanStart') && $('#cPlanStart').value) || '';
    const planEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || '';
    const membership = ($('#cMembership') && $('#cMembership').value) || '';
    const mode = payMode || 'none';
    const today = todayISO();

    if (planStart && planEnd && planEnd < planStart) {
      return {
        ok: false,
        error:
          'Datas incoerentes. Início ' +
          formatDatePT(planStart) +
          ' · Fim ' +
          formatDatePT(planEnd) +
          ' (fim antes do início). Corrija o dia, mês ou ano de uma das datas.'
      };
    }

    // activate/renew rewrite planEnd to a future date before persist
    if (mode === 'activate' || mode === 'renew') return { ok: true };

    const days = planEnd ? daysUntil(planEnd) : null;
    if (membership === 'activo' && days !== null && days < 0) {
      return {
        ok: false,
        error:
          'Não é possível guardar como Activo. Fim do plano: ' +
          formatDatePT(planEnd) +
          ' (há ' +
          Math.abs(days) +
          ' d — hoje é ' +
          formatDatePT(today) +
          '). Corrija o dia, mês ou ano do fim, ou use «Pagar e renovar».'
      };
    }
    return { ok: true };
  }

  /** Live hint under plan dates + Ano+1 visibility (mirrors enrichClient rules). */
  function updatePlanDateHint() {
    const hint = $('#cPlanDateHint');
    const planStart = ($('#cPlanStart') && $('#cPlanStart').value) || '';
    const planEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || '';
    const membership = ($('#cMembership') && $('#cMembership').value) || '';
    const billing = ($('#cBilling') && $('#cBilling').value) || '';
    const payMode = typeof getSelectedPayMode === 'function' ? getSelectedPayMode() : 'none';
    const days = planEnd ? daysUntil(planEnd) : null;
    const pastEnd = days !== null && days < 0;
    const today = todayISO();

    if (!hint) return;

    if (planStart && planEnd && planEnd < planStart) {
      hint.hidden = false;
      hint.className = 'plan-date-hint is-danger';
      hint.textContent =
        'Datas incoerentes. Início ' +
        formatDatePT(planStart) +
        ' · Fim ' +
        formatDatePT(planEnd) +
        ' (fim antes do início). Corrija o dia, mês ou ano.';
      return;
    }

    // Manual overrides not flipped by planEnd
    if (
      membership === 'suspenso' ||
      membership === 'cancelado' ||
      membership === 'arquivado' ||
      membership === 'pendente' ||
      billing === 'isento' ||
      billing === 'desistente'
    ) {
      hint.hidden = true;
      hint.textContent = '';
      hint.className = 'plan-date-hint';
      return;
    }

    if (pastEnd && (payMode === 'none' || payMode === 'only')) {
      if (membership === 'activo') {
        hint.hidden = false;
        hint.className = 'plan-date-hint is-danger';
        hint.textContent =
          'Não é possível guardar como Activo. Fim: ' +
          formatDatePT(planEnd) +
          ' (há ' +
          Math.abs(days) +
          ' d — hoje ' +
          formatDatePT(today) +
          '). Corrija dia, mês ou ano do fim, ou use «Pagar e renovar». ';
        return;
      }
      hint.hidden = false;
      hint.className = 'plan-date-hint is-warn';
      hint.textContent =
        'Fim do plano no passado: ' +
        formatDatePT(planEnd) +
        ' (há ' +
        Math.abs(days) +
        ' d — hoje ' +
        formatDatePT(today) +
        '). Estado derivado: Expirado · Em dívida.';
      return;
    }

    if (membership === 'activo' && days !== null && days >= 0) {
      hint.hidden = false;
      hint.className = 'plan-date-hint is-ok';
      hint.textContent =
        days === 0
          ? 'Fim do plano é hoje (' + formatDatePT(planEnd) + ') — Activo mantém-se até ao fim do dia.'
          : 'Após guardar: Activo · fim ' + formatDatePT(planEnd) + ' (vence em ' + days + ' d).';
      return;
    }

    hint.hidden = true;
    hint.textContent = '';
    hint.className = 'plan-date-hint';
  }

  function updateClientStatusChips(client) {
    const host = $('#cStatusChips');
    if (!host) return;
    const membership = ($('#cMembership') && $('#cMembership').value) || client?.membershipStatus || '';
    const billing = ($('#cBilling') && $('#cBilling').value) || client?.billingStatus || '';
    const planEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || client?.planEnd || '';
    const chips = [];

    if (membership) {
      let cls = 'is-muted';
      if (membership === 'activo') cls = 'is-ok';
      else if (membership === 'expirado' || membership === 'cancelado') cls = 'is-danger';
      else if (membership === 'suspenso' || membership === 'pendente') cls = 'is-warn';
      chips.push('<span class="c-chip ' + cls + '">' + escapeHtml(membershipLabel(membership)) + '</span>');
    }
    if (billing) {
      let cls = 'is-muted';
      if (billing === 'em_dia' || billing === 'isento') cls = 'is-ok';
      else if (billing === 'em_divida' || billing === 'atrasado') cls = 'is-danger';
      else if (billing === 'desistente') cls = 'is-warn';
      chips.push('<span class="c-chip ' + cls + '">' + escapeHtml(billingLabel(billing)) + '</span>');
    }
    if (planEnd) {
      const days = daysUntil(planEnd);
      if (days == null) {
        chips.push('<span class="c-chip is-info">Vence ' + escapeHtml(formatDatePT(planEnd)) + '</span>');
      } else if (days < 0) {
        chips.push('<span class="c-chip is-danger">Expirou há ' + Math.abs(days) + 'd</span>');
      } else if (days <= 7) {
        chips.push('<span class="c-chip is-warn">Expira em ' + days + 'd</span>');
      } else {
        chips.push('<span class="c-chip is-info">Vence ' + escapeHtml(formatDatePT(planEnd)) + '</span>');
      }
    }
    host.innerHTML = chips.join('');
    updatePlanDateHint();
  }

  function updatePayPreview() {
    const preview = $('#cPayPreview');
    if (!preview) return;
    const mode = typeof getSelectedPayMode === 'function' ? getSelectedPayMode() : 'none';
    const amount = ($('#cPayAmount') && $('#cPayAmount').value) || ($('#cPrice') && $('#cPrice').value) || '';
    const amtTxt = amount !== '' ? Number(amount).toLocaleString('pt') + ' Kz · ' : '';
    const cycle = ($('#cCycle') && $('#cCycle').value) || 'mensal';

    if (mode === 'none') {
      preview.style.display = 'none';
      preview.textContent = '';
      return;
    }

    if (mode === 'only') {
      preview.style.display = '';
      preview.textContent =
        'Após pagar: faturação em dia (datas do plano inalteradas)' +
        (amtTxt ? ' · ' + amtTxt.trim() : '');
      return;
    }

    if (mode === 'activate') {
      // First payment: keep form dates if set, otherwise today → today+cycle (fixed days)
      const formStart = ($('#cPlanStart') && $('#cPlanStart').value) || '';
      const formEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || '';
      const start = formStart || todayISO();
      const end = formEnd || planEndFromCycle(start, cycle);
      preview.style.display = '';
      preview.textContent =
        'Após activar: ' +
        formatDatePT(start) +
        ' → ' +
        formatDatePT(end) +
        ' · Activo · Em dia' +
        (amtTxt ? ' · ' + amtTxt.trim() : '');
      return;
    }

    // renew (default preview)
    const currentEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || '';
    const start = currentEnd && daysUntil(currentEnd) >= 0 ? currentEnd : todayISO();
    const end = planEndFromCycle(start, cycle);
    preview.style.display = '';
    preview.textContent =
      'Após renovar: novo fim ' +
      formatDatePT(end) +
      ' · Activo · Em dia' +
      (amtTxt ? ' · ' + amtTxt.trim() : '');
  }

  function setClientSectionOpen(section, open) {
    if (!section) return;
    const head = section.querySelector('.client-section-head');
    const body = section.querySelector('.client-section-body');
    if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (body) {
      if (open) body.removeAttribute('hidden');
      else body.setAttribute('hidden', '');
    }
  }

  function setClientTab(tabKey) {
    const key = tabKey || 'resumo';
    document.querySelectorAll('#clientModal .client-tab').forEach(btn => {
      const on = btn.getAttribute('data-tab') === key;
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.classList.toggle('is-active', on);
    });
    document.querySelectorAll('#clientModal .client-tab-panel').forEach(panel => {
      const on = panel.getAttribute('data-tab-panel') === key;
      if (on) {
        panel.removeAttribute('hidden');
        panel.style.display = '';
      } else {
        panel.setAttribute('hidden', '');
        panel.style.display = 'none';
      }
    });
    if (typeof editingClientId !== 'undefined' && editingClientId) {
      if (key === 'historico') {
        const host = $('#cHistoryHost');
        if (host && (!host.innerHTML || host.innerHTML.indexOf('A carregar') >= 0)) {
          if (typeof loadClientHistory === 'function') loadClientHistory(editingClientId);
        }
      }
      if (key === 'treinos') {
        const tHost = $('#cTrainingsHost');
        if (tHost && (!tHost.innerHTML || tHost.innerHTML.indexOf('A carregar') >= 0 || !tHost.innerHTML.trim())) {
          if (typeof loadClientTrainings === 'function') loadClientTrainings(editingClientId);
        }
      }
    }
  }

  function updatePlanSummaryLine(client) {
    const el = $('#cPlanSummary');
    if (!el) return;
    const planName = (($('#cPlan') && $('#cPlan').value) ||
      ($('#cPlanSelect') && $('#cPlanSelect').selectedOptions[0] && $('#cPlanSelect').selectedOptions[0].text) ||
      (client && client.plan) || '').trim();
    const price = ($('#cPrice') && $('#cPrice').value) || (client && client.price) || '';
    const cycle = ($('#cCycle') && $('#cCycle').value) || (client && client.cycle) || '';
    const start = ($('#cPlanStart') && $('#cPlanStart').value) || (client && client.planStart) || '';
    const end = ($('#cPlanEnd') && $('#cPlanEnd').value) || (client && client.planEnd) || '';
    const parts = [];
    if (planName && planName !== '— Escolher plano —' && planName !== '__custom') parts.push(planName);
    if (price !== '' && price != null) {
      const n = Number(price);
      parts.push((Number.isFinite(n) ? n.toLocaleString('pt') : price) + ' Kz');
    }
    if (cycle) {
      const cycleLabels = { mensal: 'Mensal', trimestral: 'Trimestral', anual: 'Anual', pacote: 'Pacote' };
      parts.push(cycleLabels[cycle] || cycle);
    }
    if (start || end) {
      const a = start ? formatDatePT(start) : '—';
      const b = end ? formatDatePT(end) : '—';
      parts.push(a + ' → ' + b);
    }
    if (!parts.length) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.textContent = parts.join(' · ');
  }



  // —— Client modal dirty-close guard ——
  // Only real user edits count (isTrusted). No snapshot compare — async
  // history/trainings/docs re-renders were causing false "Fechar sem guardar?".
  let clientFormDirty = false;

  function markClientFormDirty(e) {
    if (!$('#clientModal')?.classList.contains('open')) return;
    // Ignore programmatic updates and file inputs (photo/docs soft-refresh)
    if (e && e.isTrusted === false) return;
    if (e && e.target && e.target.type === 'file') return;
    // Section heads / icon buttons are not form edits
    if (e && e.target && e.target.closest && e.target.closest('.client-section-head, .client-doc-del, .pay-icon-btn, .modal-close')) return;
    clientFormDirty = true;
  }

  function clearClientFormDirty() {
    clientFormDirty = false;
  }

  function isClientFormDirty() {
    return !!(clientFormDirty && $('#clientModal')?.classList.contains('open'));
  }

  /** Close client modal; if form was edited, ask before discarding. */
  async function requestCloseClientModal() {
    const modal = $('#clientModal');
    if (!modal || !modal.classList.contains('open')) return true;
    if (isClientFormDirty()) {
      const ok = await adminConfirm(
        'Tem alterações por guardar neste cliente.\n\nFechar sem guardar?',
        { title: 'Alterações por guardar', confirmLabel: 'Fechar sem guardar', danger: true }
      );
      if (!ok) return false;
    }
    modal.classList.remove('open');
    clientFormDirty = false;
    return true;
  }

  function openClientModal(id) {
    editingClientId = id || null;
    // Fresh modal: drop any media staged for a previous "novo cliente"
    if (!id) {
      pendingClientPhotoUrl = null;
      clearPendingClientDocs();
    } else {
      pendingClientPhotoUrl = null;
      clearPendingClientDocs();
    }
    const c = id ? (store.clients || []).find(x => x.id === id) : null;
    const inTrash = !!(c && isInTrash(c));
    const title = $('#clientModalTitle');
    if (title) {
      if (inTrash) title.textContent = 'Cliente (na lixeira)';
      else if (c) title.textContent = 'Editar cliente';
      else title.textContent = 'Novo cliente';
    }
    const trashBanner = $('#cTrashBanner');
    if (trashBanner) trashBanner.style.display = inTrash ? '' : 'none';
    $('#cName').value = c?.name || '';
    $('#cPhone').value = c?.phone || '';
    $('#cEmail').value = c?.email || '';
    $('#cArea').value = c?.area || 'ginasio';
    // Banner after Área is set so copy matches what we actually pre-check
    const reenrollBanner = $('#cReenrollBanner');
    const needsRe = needsReenrollment(c);
    const areaForRe = ($('#cArea') && $('#cArea').value) || 'ginasio';
    const isGymForRe = areaForRe === 'ginasio' || areaForRe === 'ambos';
    if (reenrollBanner) {
      reenrollBanner.style.display = !inTrash && needsRe ? '' : 'none';
      if (needsRe && isGymForRe) {
        reenrollBanner.innerHTML =
          '<strong>Precisa inscrição</strong> — sem pagamento há 90+ dias (ou nunca pagou). A inscrição anual foi pré-seleccionada.';
      } else if (needsRe) {
        reenrollBanner.innerHTML =
          '<strong>Precisa inscrição</strong> — sem pagamento há 90+ dias (ou nunca pagou).';
      }
    }

    // Structured fields — prefer real keys; fallback-parse legacy notes once
    const meta = parseClientNotesMeta(c?.notes);
    const memberNum = c?.memberNumber != null ? c.memberNumber : meta.memberNumber;
    const birthDate = c?.birthDate || null;
    let age = c?.age != null ? c.age : meta.age;
    if (birthDate) {
      const computed = ageFromBirthDate(birthDate);
      if (computed != null) age = computed;
    }
    let schedule = c?.schedule || meta.schedule || '';
    let hasCard = c?.hasCard || meta.hasCard || '';
    if (hasCard === true || hasCard === 'SIM' || hasCard === 'Sim') hasCard = 'sim';
    if (hasCard === false || hasCard === 'N' || hasCard === 'SEM' || hasCard === 'Não' || hasCard === 'Nao') hasCard = 'nao';

    $('#cMemberNumber').value = memberNum != null && memberNum !== '' ? memberNum : '';
    if ($('#cBirthDate')) $('#cBirthDate').value = birthDate || '';
    $('#cAge').value = age != null && age !== '' ? age : '';
    setScheduleSelect(schedule);
    $('#cHasCard').value = hasCard === 'sim' || hasCard === 'nao' ? hasCard : '';

    const usedNotesFallback = c && (
      (c.memberNumber == null && meta.memberNumber != null) ||
      (c.age == null && meta.age != null) ||
      (!c.schedule && meta.schedule) ||
      (!c.hasCard && meta.hasCard) ||
      (!c.goals && meta.goals) ||
      (!c.medicalConditions && meta.medicalConditions)
    );
    // Prefer structured client fields; fall back to lines embedded in notes
    if ($('#cGoals')) {
      $('#cGoals').value = (c && c.goals) || meta.goals || '';
    }
    if ($('#cMedical')) {
      $('#cMedical').value = (c && c.medicalConditions) || meta.medicalConditions || '';
    }
    $('#cNotes').value = usedNotesFallback ? meta.cleanedNotes : (c?.notes || '');
    // If structured fields exist but notes still contain the old labeled lines, clean the notes box
    if ((c && (c.goals || c.medicalConditions)) || meta.goals || meta.medicalConditions) {
      const cleaned = stripEnrollmentNoteLines($('#cNotes').value);
      // Also strip short "Objectivos:" / "Médicas:" forms
      const cleaned2 = String(cleaned || '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => {
          if (!l) return false;
          const lower = l.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          return !(
            lower.startsWith('objectivos') ||
            lower.startsWith('objetivos') ||
            lower.startsWith('medicas') ||
            lower.startsWith('condicoes medicas')
          );
        })
        .join('\n')
        .trim();
      if (cleaned2 !== $('#cNotes').value.trim()) $('#cNotes').value = cleaned2;
    }

    populatePlanSelect(c?.planId || '', c?.planName || '');
    $('#cPrice').value = c?.price != null ? c.price : '';
    $('#cCycle').value = c?.billingCycle || 'mensal';
    if ($('#cAnnualFee')) $('#cAnnualFee').checked = !!c?.annualFee;
    if ($('#cSwimFee')) $('#cSwimFee').checked = !!c?.swimFee;
    const extras = Array.isArray(c?.extras) ? c.extras : [];
    if ($('#cExtraAvaliacao')) $('#cExtraAvaliacao').checked = extras.includes(EXTRA_AVALIACAO_ID);
    if ($('#cExtraAvulsas')) $('#cExtraAvulsas').checked = extras.includes(EXTRA_AVULSAS_ID);
    updateClientAddonVisibility();
    $('#cPlanStart').value = c?.planStart || '';
    $('#cPlanEnd').value = c?.planEnd || '';
    $('#cMembership').value = c?.membershipStatus || 'pendente';
    $('#cBilling').value = (c?.billingStatus === 'atrasado' ? 'em_divida' : (c?.billingStatus || 'em_dia'));
    if (c?.billingStatus && !$('#cBilling').querySelector('option[value="' + c.billingStatus + '"]')) {
      const opt = document.createElement('option');
      opt.value = c.billingStatus;
      opt.textContent = c.billingStatus;
      $('#cBilling').appendChild(opt);
      $('#cBilling').value = c.billingStatus;
    }
    $('#cEmergencyName').value = c?.emergencyName || '';
    $('#cEmergencyPhone').value = c?.emergencyPhone || '';
    // Payment area defaults empty — staff fills only when registering a payment
    if ($('#cPayAmount')) $('#cPayAmount').value = '';
    if ($('#cPayMethod')) $('#cPayMethod').value = 'cash';
    if ($('#cPayNote')) $('#cPayNote').value = '';
    if ($('#cPayDate')) $('#cPayDate').value = '';
    clearAddonCheckboxes();
    // Auto-check annual enrollment fee when client needs re-enrollment and Área includes ginásio
    // (row is hidden for natação-only; checking a hidden box would still flag includesAnnualFee on save)
    if (needsReenrollment(c) && $('#cAnnualFee')) {
      const areaNow = ($('#cArea') && $('#cArea').value) || 'ginasio';
      if (areaNow === 'ginasio' || areaNow === 'ambos') {
        $('#cAnnualFee').checked = true;
      }
    }
    // New client: default to "Pagar e activar" (first payment). Existing: "Só registar pagamento".
    if (!id) {
      const activate = $('#cPayModeActivate');
      if (activate) {
        activate.checked = true;
        ensurePayFieldsForMode('activate');
      } else if (typeof resetPayModeToDefault === 'function') {
        resetPayModeToDefault();
      }
    } else if (typeof resetPayModeToDefault === 'function') {
      resetPayModeToDefault();
    } else {
      const only = $('#cPayModeOnly');
      if (only) only.checked = true;
    }
    updatePayPreview();
    payHistoryVisible = 40;
    renderPayHistory(c?.payments);

    const archBtn = $('#archiveClientBtn');
    const delBtn = $('#deleteClientBtn');
    const restoreBtn = $('#restoreClientBtn');
    // In trash: show Restaurar; hide Arquivar; Apagar still available (purge from modal is separate flow)
    if (inTrash) {
      if (archBtn) archBtn.style.display = 'none';
      if (delBtn) delBtn.style.display = 'none';
      if (restoreBtn) restoreBtn.style.display = '';
    } else {
      if (archBtn) archBtn.style.display = id ? '' : 'none';
      if (delBtn) delBtn.style.display = id ? '' : 'none';
      if (restoreBtn) restoreBtn.style.display = 'none';
    }

    const qa = $('#cQuickActions');
    if (qa) qa.style.display = id ? 'flex' : 'none';

    const subLink = $('#cSubLink');
    if (subLink) {
      if (c && c.fromSubmission) {
        subLink.style.display = '';
        subLink.innerHTML = 'Ligado à inscrição <code>' + escapeHtml(c.fromSubmission) + '</code>' +
          (inTrash ? ' <span style="color:#b45309">(cliente na lixeira)</span>' : '');
      } else {
        subLink.style.display = 'none';
        subLink.innerHTML = '';
      }
    }

    // Default tab: Dados for new clients, Resumo for existing
    setClientTab(id ? 'resumo' : 'dados');

    const docsHost = $('#cDocsHost');
    if (docsHost) {
      docsHost.innerHTML = renderClientDocsBlock(c);
      bindClientDocsActions();
    }
    renderClientPhoto(c);
    updateDupWarn(c?.phone || '', id);
    updateClientStatusChips(c);
    updatePlanSummaryLine(c);
    updatePayPreview();
    suggestPlanEnd();

    if (id) {
      clientHistoryYear = '';
      loadClientHistory(id);
      const tHost = $('#cTrainingsHost');
      if (tHost) tHost.innerHTML = '<p class="muted" style="font-size:0.8rem">A carregar treinos…</p>';
    } else {
      const th = $('#cHistoryHost');
      if (th) th.innerHTML = '';
      const tHost = $('#cTrainingsHost');
      if (tHost) tHost.innerHTML = '';
    }

    const modal = $('#clientModal');
    modal.classList.add('open');
    const scroll = modal.querySelector('.client-modal-scroll') || modal;
    if (scroll) scroll.scrollTop = 0;
    modal.scrollTop = 0;
    // Baseline after all fields are filled — edits after this count as dirty
    clearClientFormDirty();
  }

  function readClientForm(existing) {
    const priceVal = $('#cPrice').value;
    const memberRaw = $('#cMemberNumber') && $('#cMemberNumber').value;
    const ageRaw = $('#cAge') && $('#cAge').value;
    const scheduleVal = ($('#cSchedule') && $('#cSchedule').value) || '';
    const hasCardVal = ($('#cHasCard') && $('#cHasCard').value) || '';
    const planSel = ($('#cPlanSelect') && $('#cPlanSelect').value) || '';
    let planId = existing?.planId || '';
    let planName = ($('#cPlan') && $('#cPlan').value.trim()) || '';
    if (planSel && planSel !== '__custom') {
      planId = planSel;
      const p = (products || []).find(x => x.id === planSel);
      if (p && p.name) planName = p.name;
    } else if (planSel === '__custom') {
      planId = existing?.planId && !((products || []).some(x => x.id === existing.planId))
        ? existing.planId
        : '';
    }
    const data = {
      id: editingClientId || ('cli-' + Date.now()),
      name: $('#cName').value.trim(),
      phone: $('#cPhone').value.trim(),
      email: $('#cEmail').value.trim(),
      area: $('#cArea').value,
      memberNumber: memberRaw === '' || memberRaw == null ? null : Number(memberRaw),
      birthDate: ($('#cBirthDate') && $('#cBirthDate').value) || existing?.birthDate || null,
      age: (() => {
        const bd = ($('#cBirthDate') && $('#cBirthDate').value) || '';
        if (bd) {
          const a = ageFromBirthDate(bd);
          if (a != null) return a;
        }
        return ageRaw === '' || ageRaw == null ? null : Number(ageRaw);
      })(),
      schedule: scheduleVal || '',
      hasCard: hasCardVal || '',
      planName: planName,
      planId: planId,
      price: priceVal === '' ? null : Number(priceVal),
      billingCycle: $('#cCycle').value,
      planStart: $('#cPlanStart').value || null,
      planEnd: $('#cPlanEnd').value || null,
      membershipStatus: $('#cMembership').value,
      billingStatus: $('#cBilling').value,
      emergencyName: ($('#cEmergencyName') && $('#cEmergencyName').value.trim()) || '',
      emergencyPhone: ($('#cEmergencyPhone') && $('#cEmergencyPhone').value.trim()) || '',
      goals: ($('#cGoals') && $('#cGoals').value.trim()) || '',
      medicalConditions: ($('#cMedical') && $('#cMedical').value.trim()) || '',
      notes: $('#cNotes').value.trim(),
      payments: existing?.payments || [],
      lastPaymentAt: existing?.lastPaymentAt || null,
      historyNotes: Array.isArray(existing?.historyNotes) ? existing.historyNotes : [],
      createdAt: existing?.createdAt || new Date().toISOString(),
      fromSubmission: existing?.fromSubmission || null,
      fromImport: existing?.fromImport || null,
      archivedAt: existing?.archivedAt || null,
      annualFee: !!( $('#cAnnualFee') && $('#cAnnualFee').checked ),
      swimFee: !!( $('#cSwimFee') && $('#cSwimFee').checked ),
      extras: clientExtrasFromForm(),
      attachments: existing?.attachments || (
        (pendingClientDocs.attachments && pendingClientDocs.attachments.length)
          ? pendingClientDocs.attachments
          : null
      ),
      documents: existing?.documents || (
        (pendingClientDocs.documents && Object.keys(pendingClientDocs.documents).length)
          ? pendingClientDocs.documents
          : null
      ),
      paymentProof: existing?.paymentProof || pendingClientDocs.paymentProof || null,
      photoUrl: existing?.photoUrl || pendingClientPhotoUrl || null
    };
    return enrichClient(data);
  }

  async function quickRenewClient(id) {
    const existing = (store.clients || []).find(x => x.id === id);
    if (!existing) return;
    const cycle = existing.billingCycle || 'mensal';
    const start = existing.planEnd && daysUntil(existing.planEnd) >= 0
      ? existing.planEnd
      : todayISO();
    const end = planEndFromCycle(start, cycle);
    const amount = existing.price != null ? Number(existing.price) : 0;
    if (!(await adminConfirm(
      'Renovar ' + (existing.name || 'cliente') + ' até ' + formatDatePT(end) + (amount ? ' (' + amount.toLocaleString('pt') + ' Kz)?' : '?'),
      { title: 'Renovar período', confirmLabel: 'Renovar' }
    ))) return;
    const payment = {
      id: 'pay-' + Date.now(),
      amount: amount,
      paidAt: new Date().toISOString(),
      method: 'cash',
      note: 'Renovação rápida',
      periodStart: start,
      periodEnd: end
    };
    const payments = (existing.payments || []).slice();
    payments.unshift(payment);
    const data = enrichClient(Object.assign({}, existing, {
      planStart: existing.planStart || start,
      planEnd: end,
      membershipStatus: 'activo',
      billingStatus: 'em_dia',
      lastPaymentAt: payment.paidAt,
      payments: payments.slice(0, PAYMENTS_KEEP)
    }));
    await adminAction('update_client', data);
    toast('Período renovado até ' + formatDatePT(end));
  }

  /**
   * Remove previously embedded enrollment lines from client notes so promote
   * does not duplicate Objectivos / Condições médicas / Notas.
   */
  function stripEnrollmentNoteLines(text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => {
        if (!l) return false;
        const lower = l.toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return !(
          lower.startsWith('objectivos') ||
          lower.startsWith('objetivos') ||
          lower.startsWith('medicas') ||
          lower.startsWith('condicoes medicas') ||
          lower.startsWith('notas ou questoes') ||
          lower.startsWith('notas:') ||
          lower.startsWith('aguarda documentos')
        );
      })
      .join('\n')
      .trim();
  }

  /** Format enrollment fields with the same labels used on the public form. */
  function formatEnrollmentNotesForClient(s) {
    const lines = [];
    const goals = String((s && s.goals) || '').trim();
    const medical = String((s && s.medicalConditions) || '').trim();
    const notes = String((s && s.notes) || '').trim();
    if (goals) lines.push('Objectivos de treino: ' + goals);
    if (medical) lines.push('Condições médicas: ' + medical);
    if (notes) lines.push('Notas ou questões: ' + notes);
    return lines.join('\n');
  }

  /** Create or update client from an enrollment submission. */
  async function promoteSubmissionToClient(subId, opts) {
    const asPending = !!(opts && opts.asPending);
    const s = (store.submissions || []).find(x => x.id === subId);
    if (!s) return toast('Inscrição não encontrada');
    const phone = s.phone || '';
    let existing = null;
    if (s.fromClientId) {
      existing = (store.clients || []).find(c => c.id === s.fromClientId);
    }
    if (!existing && phone) {
      existing = findDuplicatePhone(phone, null);
    }
    const base = existing || {};
    const scheduleFromSub = Array.isArray(s.schedule) ? (s.schedule[0] || '') : (s.schedule || '');
    const pendingNote = asPending
      ? 'Aguarda documentos completos — activar quando a documentação estiver completa.'
      : '';
    // Copy enrollment documents onto the client so they appear on Clientes.
    // Prefer a full normalized list so we still work if only `documents` or
    // only `attachments` is present on the submission.
    const subAttachments = normalizeAttachments(s);
    const existingAttachments = normalizeAttachments(base);
    const mergedAttachments = (() => {
      const seen = new Set(existingAttachments.map(a => a.url));
      const out = existingAttachments.slice();
      subAttachments.forEach(a => {
        if (a.url && !seen.has(a.url)) {
          seen.add(a.url);
          out.push(a);
        }
      });
      return out;
    })();
    // Keep structured documents map when present (enrollment keys: id, medical, photo1, …)
    const mergedDocuments = (() => {
      const fromSub = (s.documents && typeof s.documents === 'object') ? s.documents : null;
      const fromBase = (base.documents && typeof base.documents === 'object') ? base.documents : null;
      if (!fromSub && !fromBase) return null;
      return Object.assign({}, fromBase || {}, fromSub || {});
    })();

    const data = enrichClient({
      id: base.id || ('cli-' + Date.now()),
      name: s.name || base.name || '',
      phone: phone || base.phone || '',
      email: s.email || base.email || '',
      area: s.area || base.area || 'ginasio',
      memberNumber: base.memberNumber != null ? base.memberNumber : null,
      birthDate: s.birthDate || base.birthDate || null,
      age: (() => {
        if (s.birthDate) {
          const a = ageFromBirthDate(s.birthDate);
          if (a != null) return a;
        }
        if (s.age != null && s.age !== '') return Number(s.age);
        if (base.birthDate) {
          const a = ageFromBirthDate(base.birthDate);
          if (a != null) return a;
        }
        return base.age != null ? base.age : null;
      })(),
      schedule: scheduleFromSub || base.schedule || '',
      hasCard: base.hasCard || '',
      planName: s.planName || friendlyPlanName(s.planIdSwim || s.planIdGym || s.planId) || base.planName || '',
      planId: s.planId || s.planIdGym || s.planIdSwim || base.planId || '',
      price: (() => {
        // Prefer monthly plan price (not total with one-off fees)
        const lines = Array.isArray(s.lineItems) ? s.lineItems : [];
        const monthly = lines.find(l => l.period === 'mensal');
        if (monthly && monthly.price != null) return Number(monthly.price);
        if (s.planIdSwim) {
          const p = (products || []).find(x => x.id === s.planIdSwim);
          if (p) return p.price;
        }
        if (s.planIdGym) {
          const p = (products || []).find(x => x.id === s.planIdGym);
          if (p) return p.price;
        }
        return s.estimatedTotal != null ? s.estimatedTotal : (base.price != null ? base.price : null);
      })(),
      billingCycle: (() => {
        const pid = s.planIdSwim || s.planIdGym || s.planId;
        const p = pid && (products || []).find(x => x.id === pid);
        if (p && p.period === 'pacote') return 'pacote';
        if (p && p.period === 'mensal') return 'mensal';
        return base.billingCycle || 'mensal';
      })(),
      // One-off fees from enrollment (not part of recurring plan price)
      annualFee: (() => {
        const a = addonsFromSubmission(s);
        return a.annualFee || !!base.annualFee;
      })(),
      swimFee: (() => {
        const a = addonsFromSubmission(s);
        return a.swimFee || !!base.swimFee;
      })(),
      extras: (() => {
        const a = addonsFromSubmission(s);
        const baseEx = Array.isArray(base.extras) ? base.extras : [];
        return Array.from(new Set(a.extras.concat(baseEx)));
      })(),
      planStart: base.planStart || todayISO(),
      planEnd: base.planEnd || planEndFromCycle(todayISO(), 'mensal'),
      // Pending until all documents are provided; otherwise active
      membershipStatus: asPending ? 'pendente' : 'activo',
      billingStatus: asPending ? (base.billingStatus || 'em_dia') : (base.billingStatus || 'em_dia'),
      emergencyName: s.emergencyName || base.emergencyName || '',
      emergencyPhone: s.emergencyPhone || base.emergencyPhone || '',
      goals: String(s.goals || base.goals || '').trim(),
      medicalConditions: String(s.medicalConditions || base.medicalConditions || '').trim(),
      // Keep free-text notes only — goals / medical live in their own fields.
      // Member enrollment notes (s.notes) stay on the inscrição; do not copy into staff Notas internas.
      notes: [
        stripEnrollmentNoteLines(base.notes),
        pendingNote
      ].filter(Boolean).join('\n').trim(),
      payments: base.payments || [],
      lastPaymentAt: base.lastPaymentAt || null,
      createdAt: base.createdAt || new Date().toISOString(),
      fromSubmission: s.id,
      attachments: mergedAttachments.length ? mergedAttachments : (base.attachments || null),
      documents: mergedDocuments,
      paymentProof: s.paymentProof || base.paymentProof || null,
      // Use "Foto tipo passe" from inscrição as profile photo when client has none yet
      photoUrl: base.photoUrl || profilePhotoFromEnrollment(s) || null
    });
    const ok = await adminAction('update_client', data);
    if (!ok) return;
    // Link submission; status depends on docs
    const subStatus = asPending ? 'pendente_docs' : 'inscrito';
    await adminAction('update_submission', { id: s.id, status: subStatus, fromClientId: data.id });
    toast(
      existing
        ? (asPending ? 'Cliente actualizado como pendente (docs)' : 'Cliente actualizado a partir da inscrição')
        : (asPending ? 'Cliente criado como pendente — aguarda documentos' : 'Cliente criado a partir da inscrição')
    );
    activatePanel('clients');
    openClientModal(data.id);
  }

  function exportClientsCsv() {
    const selected = getSelectedIds('clients');
    let items = getVisibleClients();
    if (selected.length) items = items.filter(c => selected.includes(c.id));
    if (!items.length) return toast('Nada para exportar');
    const headers = ['Nº', 'Nome', 'Telefone', 'Email', 'Área', 'Idade', 'Horário', 'Cartão', 'Plano', 'Preço', 'Ciclo', 'Início', 'Fim', 'Membership', 'Faturação', 'Emergência', 'Tel. emergência', 'Notas'];
    const rows = items.map(c => [
      c.memberNumber, c.name, c.phone, c.email, c.area, c.age, c.schedule, c.hasCard,
      c.planName || c.planId, c.price,
      c.billingCycle, c.planStart, c.planEnd, c.membershipStatus, c.billingStatus,
      c.emergencyName, c.emergencyPhone, c.notes
    ].map(v => {
      const s = v == null ? '' : String(v);
      return '"' + s.replace(/"/g, '""') + '"';
    }).join(','));
    const csv = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'buzios-clientes-' + todayISO() + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    toast(items.length + ' cliente(s) exportados');
  }

  /** Full backup: store (clients, inbox, newsletter) + catalog (plans, texts, images). */
  function downloadFullBackup() {
    const payload = {
      meta: {
        app: 'buzios-admin',
        version: 1,
        exportedAt: new Date().toISOString(),
        source: 'admin-backup'
      },
      store: {
        clients: (store && store.clients) || [],
        submissions: (store && store.submissions) || [],
        newsletters: (store && store.newsletters) || [],
        classes: (store && store.classes) || [],
        updatedAt: (store && store.updatedAt) || null
      },
      catalog: {
        products: products || [],
        texts: texts || { pt: {}, en: {} },
        images: images || {},
        mediaLibrary: mediaLibrary || []
      }
    };
    const nClients = payload.store.clients.length;
    const nSub = payload.store.submissions.length;
    const nNews = payload.store.newsletters.length;
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'buzios-backup-' + todayISO() + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast(
      'Backup: ' +
        nClients +
        ' clientes, ' +
        nSub +
        ' inscrições/contactos, ' +
        nNews +
        ' newsletter'
    );
  }

  async function copyClientPhones() {
    const selected = getSelectedIds('clients');
    let items = getVisibleClients();
    if (selected.length) items = items.filter(c => selected.includes(c.id));
    const phones = items.map(c => c.phone).filter(Boolean);
    if (!phones.length) return toast('Nenhum telefone na lista');
    try {
      await navigator.clipboard.writeText(phones.join('\n'));
      toast(phones.length + ' telefone(s) copiados' + (selected.length ? ' (seleccionados)' : ''));
    } catch (e) {
      toast('Não foi possível copiar');
    }
  }

  $('#closeClientModal')?.addEventListener('click', () => { requestCloseClientModal(); });
  $('#clientModal')?.addEventListener('click', (e) => {
    if (e.target === $('#clientModal')) requestCloseClientModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('#photoLightbox')?.classList.contains('open')) return;
    if ($('#clientModal')?.classList.contains('open')) {
      e.preventDefault();
      requestCloseClientModal();
    }
  });
  // Mark dirty only on real user edits (not programmatic / file / chrome noise)
  $('#clientModal')?.addEventListener('input', markClientFormDirty, true);
  $('#clientModal')?.addEventListener('change', markClientFormDirty, true);
  $('#addClientBtn')?.addEventListener('click', () => openClientModal(null));

  // Profile photo upload / remove / enlarge
  $('#cPhotoUpload')?.addEventListener('change', async (e) => {
    const input = e.target;
    const file = input && input.files && input.files[0];
    if (!file) return;
    await uploadClientPhoto(file);
    if (input) input.value = '';
  });
  $('#cPhotoRemove')?.addEventListener('click', () => removeClientPhoto());
  // Avatar circle: always open file picker (add / replace). Eye hint opens lightbox.
  $('#cPhotoAvatar')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'cPhotoViewHint') {
      e.preventDefault();
      e.stopPropagation();
      const avatar = $('#cPhotoAvatar');
      if (avatar && avatar.dataset.photoUrl) {
        openPhotoLightbox(avatar.dataset.photoUrl, avatar.dataset.photoName);
      }
      return;
    }
    const upload = $('#cPhotoUpload');
    if (upload) upload.click();
  });
  $('#cPhotoViewHint')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const avatar = $('#cPhotoAvatar');
    if (avatar && avatar.dataset.photoUrl) {
      openPhotoLightbox(avatar.dataset.photoUrl, avatar.dataset.photoName);
    }
  });
  $('#closePhotoLightbox')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closePhotoLightbox();
  });
  $('#photoLightbox')?.addEventListener('click', (e) => {
    // Close when tapping the dark backdrop (not the image itself)
    if (e.target === $('#photoLightbox') || e.target === $('#photoLightboxCaption')) {
      closePhotoLightbox();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#photoLightbox')?.classList.contains('open')) {
      closePhotoLightbox();
    }
  });
  // Client documents / receipts / profile images → open inside admin lightbox
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-lightbox-src]');
    if (!trigger) return;
    e.preventDefault();
    e.stopPropagation();
    openPhotoLightbox(trigger.getAttribute('data-lightbox-src'), trigger.getAttribute('data-lightbox-name') || '');
  });
  $('#backupAllBtn')?.addEventListener('click', downloadFullBackup);
  $('#exportClientsBtn')?.addEventListener('click', exportClientsCsv);
  $('#copyClientPhonesBtn')?.addEventListener('click', copyClientPhones);
  $('#refreshAuditBtn')?.addEventListener('click', () => loadAuditLog());

  // Client modal: tab navigation (delegated — survives re-renders / late DOM)
  $('#clientModal')?.addEventListener('click', (e) => {
    const tabBtn = e.target && e.target.closest && e.target.closest('.client-tab');
    if (tabBtn && tabBtn.closest('#clientModal')) {
      e.preventDefault();
      const key = tabBtn.getAttribute('data-tab');
      if (key) {
        setClientTab(key);
        const scroll = document.querySelector('#clientModal .client-modal-scroll');
        if (scroll) scroll.scrollTop = 0;
      }
      return;
    }
    // Status chips → jump to Resumo dates
    if (e.target && e.target.closest && e.target.closest('#cStatusChips')) {
      setClientTab('resumo');
      const end = $('#cPlanEnd');
      if (end) {
        end.focus();
        end.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  });

  // Plan select → fill price / cycle / custom name
  $('#cPlanSelect')?.addEventListener('change', () => applyPlanFromSelect());
  ['cPrice', 'cPlan'].forEach(id => {
    $('#' + id)?.addEventListener('input', () => updatePlanSummaryLine());
    $('#' + id)?.addEventListener('change', () => updatePlanSummaryLine());
  });

  $('#cName')?.addEventListener('input', () => {
    const initials = $('#cPhotoInitials');
    if (initials && initials.style.display !== 'none') {
      initials.textContent = clientInitials(($('#cName') && $('#cName').value) || '');
    }
  });

  // Auto end-date suggestion + chips + plan-date safety hint
  ['cPlanStart', 'cCycle'].forEach(id => {
    $('#' + id)?.addEventListener('change', () => {
      suggestPlanEnd();
      updatePayPreview();
      updateClientStatusChips();
      updatePlanSummaryLine();
    });
  });
  ['cPlanEnd', 'cMembership', 'cBilling'].forEach(id => {
    $('#' + id)?.addEventListener('change', () => {
      updateClientStatusChips();
      updatePlanSummaryLine();
      updatePayPreview();
    });
  });
  // Live hint while picking dates (input fires before change on some browsers)
  ['cPlanStart', 'cPlanEnd'].forEach(id => {
    $('#' + id)?.addEventListener('input', () => {
      updateClientStatusChips();
      updatePlanSummaryLine();
    });
  });
  $('#cPayAmount')?.addEventListener('input', () => updatePayPreview());
  // Only push plan/addon totals into pay amount when staff is actually registering a payment
  function syncPayAmountIfPaying() {
    const mode = typeof getSelectedPayMode === 'function' ? getSelectedPayMode() : 'none';
    if (mode === 'none') {
      updatePayPreview();
      return;
    }
    syncPayAmountWithAnnual();
  }
  $('#cPrice')?.addEventListener('input', () => {
    syncPayAmountIfPaying();
  });
  ['cAnnualFee', 'cSwimFee', 'cExtraAvaliacao', 'cExtraAvulsas'].forEach(id => {
    $('#' + id)?.addEventListener('change', () => syncPayAmountIfPaying());
  });
  $('#cArea')?.addEventListener('change', () => {
    updateClientAddonVisibility();
    // Keep annual-fee auto-check + banner in sync when Área changes on an open modal
    const reenrollBanner = $('#cReenrollBanner');
    const c = editingClientId
      ? (store.clients || []).find(x => x.id === editingClientId)
      : null;
    const needsRe = needsReenrollment(c);
    const areaNow = ($('#cArea') && $('#cArea').value) || 'ginasio';
    const isGymNow = areaNow === 'ginasio' || areaNow === 'ambos';
    if (needsRe && isGymNow && $('#cAnnualFee')) {
      $('#cAnnualFee').checked = true;
    } else if (!isGymNow && $('#cAnnualFee')) {
      // Don't leave a hidden checked box that would still flag includesAnnualFee
      $('#cAnnualFee').checked = false;
    }
    if (reenrollBanner) {
      reenrollBanner.style.display = needsRe ? '' : 'none';
      if (needsRe && isGymNow) {
        reenrollBanner.innerHTML =
          '<strong>Precisa inscrição</strong> — sem pagamento há 90+ dias (ou nunca pagou). A inscrição anual foi pré-seleccionada.';
      } else if (needsRe) {
        reenrollBanner.innerHTML =
          '<strong>Precisa inscrição</strong> — sem pagamento há 90+ dias (ou nunca pagou).';
      }
    }
    syncPayAmountIfPaying();
  });
  $('#cBirthDate')?.addEventListener('change', () => {
    const bd = $('#cBirthDate') && $('#cBirthDate').value;
    const a = ageFromBirthDate(bd);
    if ($('#cAge') && a != null) $('#cAge').value = a;
  });

  // Quick actions
  $('#cQaWhatsApp')?.addEventListener('click', () => {
    const phone = ($('#cPhone') && $('#cPhone').value) || '';
    const wa = whatsappUrl(phone);
    if (!wa) return toast('Telefone em falta');
    window.open(wa, '_blank', 'noopener');
  });
  $('#cQaCopyPhone')?.addEventListener('click', async () => {
    const phone = (($('#cPhone') && $('#cPhone').value) || '').trim();
    if (!phone) return toast('Telefone em falta');
    try {
      await navigator.clipboard.writeText(phone);
      toast('Telefone copiado');
    } catch (e) {
      toast('Não foi possível copiar');
    }
  });
  $('#cQaRenew')?.addEventListener('click', () => {
    setClientTab('pagamento');
    const renew = $('#cPayModeRenew');
    if (renew) renew.checked = true;
    updatePayPreview();
    const scroll = document.querySelector('#clientModal .client-modal-scroll');
    if (scroll) scroll.scrollTop = 0;
    $('#cPayAmount')?.focus();
  });

  $('#clientSearch')?.addEventListener('input', (e) => {
    clientsSearch = e.target.value.trim();
    renderClients();
  });
  $('#clientAgeFilter')?.addEventListener('change', (e) => {
    clientsAgeFilter = e.target.value || '';
    renderClients();
  });
  $('#clientSort')?.addEventListener('change', (e) => {
    clientsSort = e.target.value || 'priority';
    renderClients();
  });
  $('#cPhone')?.addEventListener('input', (e) => {
    updateDupWarn(e.target.value, editingClientId);
  });

  $('#clientFilters')?.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      setClientsFilterUI(btn.dataset.filter);
      renderClients();
    });
  });

  // Clickable stats → same filters as the chip row
  $('#clientsSummary')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-stat-filter]');
    if (!btn || btn.disabled) return;
    const f = btn.getAttribute('data-stat-filter');
    if (!f) return;
    setClientsFilterUI(f);
    renderClients();
  });

  $('#inboxSearch')?.addEventListener('input', (e) => {
    inboxSearch = (e.target.value || '').trim();
    renderInbox();
  });
  $('#inboxFilters')?.querySelectorAll('[data-inbox-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      inboxFilter = btn.dataset.inboxFilter;
      $('#inboxFilters').querySelectorAll('[data-inbox-filter]').forEach(b => {
        b.classList.toggle('active', b.dataset.inboxFilter === inboxFilter);
      });
      renderInbox();
    });
  });

  window._prodFilter = 'all';
  $('#prodFilters')?.querySelectorAll('[data-prod-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      window._prodFilter = btn.dataset.prodFilter || 'all';
      $('#prodFilters').querySelectorAll('[data-prod-filter]').forEach(b => {
        b.classList.toggle('active', b.dataset.prodFilter === window._prodFilter);
      });
      renderProducts();
    });
  });

  $('#contactsFilters')?.querySelectorAll('[data-contacts-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      contactsFilter = btn.dataset.contactsFilter || 'all';
      $('#contactsFilters').querySelectorAll('[data-contacts-filter]').forEach(b => {
        b.classList.toggle('active', b.dataset.contactsFilter === contactsFilter);
      });
      renderContacts();
    });
  });

  function getSelectedPayMode() {
    const checked = document.querySelector('input[name="cPayMode"]:checked');
    const v = (checked && checked.value) || 'only';
    // Legacy 'none' no longer exists in UI — treat as data-only (no payment)
    return v === 'none' ? 'only' : v;
  }

  /** When staff chooses to register a payment, prefill amount/date if still empty. */
  function ensurePayFieldsForMode(mode) {
    if (!mode || mode === 'none') {
      updatePayPreview();
      return;
    }
    const payEl = $('#cPayAmount');
    if (payEl && (payEl.value === '' || payEl.value == null)) {
      const total = planPriceFromForm() + addonsTotalFromForm();
      if (total > 0) payEl.value = total;
    }
    if ($('#cPayDate') && !$('#cPayDate').value) $('#cPayDate').value = todayISO();
    updatePayPreview();
  }

  document.querySelectorAll('input[name="cPayMode"]').forEach(radio => {
    radio.addEventListener('change', () => {
      ensurePayFieldsForMode(getSelectedPayMode());
      updatePlanDateHint();
    });
  });

  /** Default payment mode after data-only save or opening an existing client. */
  function resetPayModeToDefault() {
    const only = $('#cPayModeOnly');
    if (only) only.checked = true;
  }
  // Back-compat alias (older call sites)
  function resetPayModeToNone() {
    resetPayModeToDefault();
  }

  /**
   * Merge a payment into client data from the open form.
   * mode: 'only' | 'activate' | 'renew'
   * Mutates form fields for activate/renew (dates/status) so read values stay consistent.
   * Returns { ok:false, error } or { ok:true, data, summary }
   */
  function buildClientDataWithPayment(existing, mode) {
    const amountStr = ($('#cPayAmount') && $('#cPayAmount').value) || '';
    const amount = amountStr === ''
      ? (existing && existing.price != null ? Number(existing.price) : 0)
      : Number(amountStr);
    if (amountStr !== '' && Number.isNaN(amount)) {
      return { ok: false, error: 'Valor de pagamento inválido' };
    }
    const paidAt = paidAtFromForm();
    const payDateLabel = (paidAt || '').slice(0, 10) || todayISO();
    const addonLabels = addonLabelsFromForm();
    let payNote = ($('#cPayNote') && $('#cPayNote').value.trim()) || '';
    if (addonLabels.length) {
      const feeLabel = addonLabels.join(' · ');
      payNote = payNote ? (payNote + ' · ' + feeLabel) : feeLabel;
    }

    // First payment / new membership: keep form dates if set, else today → today+cycle.
    // Does NOT extend from an existing planEnd (unlike renew).
    if (mode === 'activate') {
      const cycle = ($('#cCycle') && $('#cCycle').value) || (existing && existing.billingCycle) || 'mensal';
      const formStart = ($('#cPlanStart') && $('#cPlanStart').value) || '';
      const formEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || '';
      const start = formStart || todayISO();
      const end = formEnd || planEndFromCycle(start, cycle);
      if ($('#cPlanStart')) $('#cPlanStart').value = start;
      if ($('#cPlanEnd')) $('#cPlanEnd').value = end;
      if ($('#cMembership')) $('#cMembership').value = 'activo';
      if ($('#cBilling')) $('#cBilling').value = 'em_dia';
      clearAddonCheckboxes();
      const payment = {
        id: 'pay-' + Date.now(),
        amount: amount,
        paidAt: paidAt,
        method: ($('#cPayMethod') && $('#cPayMethod').value) || 'cash',
        note: payNote,
        periodStart: start,
        periodEnd: end,
        includesAnnualFee: !!( $('#cAnnualFee') && $('#cAnnualFee').checked ) || undefined
      };
      const payments = ((existing && existing.payments) || []).slice();
      payments.unshift(payment);
      const sortedPay = sortPaymentsNewestFirst(payments);
      const data = readClientForm(Object.assign({}, existing || {}, {
        payments: sortedPay.slice(0, PAYMENTS_KEEP),
        lastPaymentAt: payment.paidAt
      }));
      data.planStart = start;
      data.planEnd = end;
      data.membershipStatus = 'activo';
      data.billingStatus = 'em_dia';
      data.lastPaymentAt = paymentAt(sortedPay[0]) || paidAt;
      data.payments = sortedPay.slice(0, PAYMENTS_KEEP);
      data.billingCycle = cycle;
      data.price = planPriceFromForm() || (existing && existing.price) || null;
      data.annualFee = false;
      data.swimFee = false;
      data.extras = [];
      const amtLabel = amount ? amount.toLocaleString('pt') + ' Kz' : 'sem valor';
      return {
        ok: true,
        data: data,
        summary: 'Pagamento + activação · ' + amtLabel + ' · ' + formatDatePT(start) + ' → ' + formatDatePT(end)
      };
    }

    if (mode === 'renew') {
      const cycle = ($('#cCycle') && $('#cCycle').value) || (existing && existing.billingCycle) || 'mensal';
      const currentEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || (existing && existing.planEnd);
      const start = currentEnd && daysUntil(currentEnd) >= 0 ? currentEnd : todayISO();
      const end = planEndFromCycle(start, cycle);
      if ($('#cPlanStart')) $('#cPlanStart').value = ($('#cPlanStart').value) || start;
      if ($('#cPlanEnd')) $('#cPlanEnd').value = end;
      if ($('#cMembership')) $('#cMembership').value = 'activo';
      if ($('#cBilling')) $('#cBilling').value = 'em_dia';
      clearAddonCheckboxes();
      const payment = {
        id: 'pay-' + Date.now(),
        amount: amount,
        paidAt: paidAt,
        method: ($('#cPayMethod') && $('#cPayMethod').value) || 'cash',
        note: payNote,
        periodStart: start,
        periodEnd: end,
        includesAnnualFee: !!( $('#cAnnualFee') && $('#cAnnualFee').checked ) || undefined
      };
      const payments = ((existing && existing.payments) || []).slice();
      payments.unshift(payment);
      const sortedPay = sortPaymentsNewestFirst(payments);
      const data = readClientForm(Object.assign({}, existing || {}, {
        payments: sortedPay.slice(0, PAYMENTS_KEEP),
        lastPaymentAt: payment.paidAt
      }));
      data.planStart = data.planStart || start;
      data.planEnd = end;
      data.membershipStatus = 'activo';
      data.billingStatus = 'em_dia';
      data.lastPaymentAt = paymentAt(sortedPay[0]) || paidAt;
      data.payments = sortedPay.slice(0, PAYMENTS_KEEP);
      data.billingCycle = cycle;
      data.price = planPriceFromForm() || (existing && existing.price) || null;
      data.annualFee = false;
      data.swimFee = false;
      data.extras = [];
      const amtLabel = amount ? amount.toLocaleString('pt') + ' Kz' : 'sem valor';
      return {
        ok: true,
        data: data,
        summary: 'Pagamento + renovação · ' + amtLabel + ' · válido até ' + formatDatePT(end)
      };
    }

    // mode === 'only'
    if ($('#cBilling')) $('#cBilling').value = 'em_dia';
    clearAddonCheckboxes();
    const payment = {
      id: 'pay-' + Date.now(),
      amount: amount,
      paidAt: paidAt,
      method: ($('#cPayMethod') && $('#cPayMethod').value) || 'cash',
      note: payNote,
      includesAnnualFee: !!( $('#cAnnualFee') && $('#cAnnualFee').checked ) || undefined
    };
    const payments = ((existing && existing.payments) || []).slice();
    payments.unshift(payment);
    const sortedOnly = sortPaymentsNewestFirst(payments);
    const data = readClientForm(Object.assign({}, existing || {}, {
      payments: sortedOnly.slice(0, PAYMENTS_KEEP),
      lastPaymentAt: paymentAt(sortedOnly[0]) || paidAt
    }));
    data.billingStatus = 'em_dia';
    data.lastPaymentAt = paymentAt(sortedOnly[0]) || paidAt;
    data.payments = sortedOnly.slice(0, PAYMENTS_KEEP);
    data.annualFee = false;
    data.swimFee = false;
    data.extras = [];
    const amtLabel = amount ? amount.toLocaleString('pt') + ' Kz' : 'sem valor';
    return {
      ok: true,
      data: data,
      summary: 'Pagamento registado · ' + amtLabel + ' · ' + formatDatePT(payDateLabel) + ' · em dia'
    };
  }

  async function confirmPayMode(mode, existing) {
    if (!mode || mode === 'none') return true;
    const amountStr = ($('#cPayAmount') && $('#cPayAmount').value) || '';
    const amount = amountStr === ''
      ? (existing && existing.price != null ? Number(existing.price) : 0)
      : Number(amountStr);
    const paidAt = paidAtFromForm();
    const payDateLabel = (paidAt || '').slice(0, 10) || todayISO();
    const addonLabels = addonLabelsFromForm();
    const amtLabel = amount ? amount.toLocaleString('pt') + ' Kz' : 'sem valor';
    if (mode === 'activate') {
      const cycle = ($('#cCycle') && $('#cCycle').value) || (existing && existing.billingCycle) || 'mensal';
      const formStart = ($('#cPlanStart') && $('#cPlanStart').value) || '';
      const formEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || '';
      const start = formStart || todayISO();
      const end = formEnd || planEndFromCycle(start, cycle);
      return adminConfirm(
        'Registar primeiro pagamento e activar plano?\n\n' +
        'Valor: ' + amtLabel + '\n' +
        'Data do pagamento: ' + formatDatePT(payDateLabel) + '\n' +
        (addonLabels.length ? 'Extras: ' + addonLabels.join(' · ') + '\n' : '') +
        'Plano: ' + formatDatePT(start) + ' → ' + formatDatePT(end) + '\n' +
        'Estado → Activo · Faturação → Em dia\n\n' +
        'As datas do formulário são mantidas se já estiverem preenchidas; caso contrário usam-se a partir de hoje (mensal = 30 dias).',
        { title: 'Pagar e activar', confirmLabel: 'Registar' }
      );
    }
    if (mode === 'renew') {
      const cycle = ($('#cCycle') && $('#cCycle').value) || (existing && existing.billingCycle) || 'mensal';
      const currentEnd = ($('#cPlanEnd') && $('#cPlanEnd').value) || (existing && existing.planEnd);
      const start = currentEnd && daysUntil(currentEnd) >= 0 ? currentEnd : todayISO();
      const end = planEndFromCycle(start, cycle);
      return adminConfirm(
        'Registar pagamento e renovar plano?\n\n' +
        'Valor: ' + amtLabel + '\n' +
        'Data do pagamento: ' + formatDatePT(payDateLabel) + '\n' +
        (addonLabels.length ? 'Extras: ' + addonLabels.join(' · ') + '\n' : '') +
        'Novo fim do plano: ' + formatDatePT(end) + '\n' +
        'Estado → Activo · Faturação → Em dia',
        { title: 'Pagar e renovar', confirmLabel: 'Registar' }
      );
    }
    return adminConfirm(
      'Registar pagamento?\n\n' +
      'Valor: ' + amtLabel + '\n' +
      'Data: ' + formatDatePT(payDateLabel) + '\n' +
      (addonLabels.length ? 'Extras: ' + addonLabels.join(' · ') + '\n' : '') +
      'Faturação → Em dia\n' +
      'Datas do plano e membership não são alterados.',
      { title: 'Registar pagamento', confirmLabel: 'Registar' }
    );
  }

  /**
   * Save plan + identity + photo only (no payment side-effect).
   * @param {{ close?: boolean }} opts
   */
  async function saveClientDataOnly(opts) {
    const closeAfter = !!(opts && opts.close);
    const existing = editingClientId
      ? (store.clients || []).find(x => x.id === editingClientId)
      : null;

    // Data-only: ignore payment mode for date validation (treat as none)
    const dateCheck = validateClientPlanDates('none');
    if (!dateCheck.ok) {
      updatePlanDateHint();
      return toast(dateCheck.error);
    }

    const data = readClientForm(existing);
    if (!data.name) return toast('Nome obrigatório');
    const dup = findDuplicatePhone(data.phone, data.id);
    if (dup && !(await adminConfirm(
      'Já existe cliente com este telefone (' + (dup.name || dup.phone) + '). Guardar na mesma?',
      { title: 'Telefone duplicado', confirmLabel: 'Guardar mesmo assim', danger: true }
    ))) return;

    const btn = $('#saveClientBtn');
    const btnClose = $('#saveCloseClientBtn');
    if (btn) btn.disabled = true;
    if (btnClose) btnClose.disabled = true;
    const ok = await adminAction('update_client', data);
    if (btn) btn.disabled = false;
    if (btnClose) btnClose.disabled = false;
    if (!ok) return;

    // New client: adopt the id assigned by readClientForm
    if (!editingClientId && data.id) {
      editingClientId = data.id;
    }
    pendingClientPhotoUrl = null;
    clearPendingClientDocs();
    clearClientFormDirty();

    const saved = (store.clients || []).find(x => String(x.id) === String(editingClientId));
    if (saved) {
      updateClientStatusChips(saved);
      updatePlanSummaryLine(saved);
      renderClientPhoto(saved);
      // Show archive/delete for newly created clients
      const archBtn = $('#archiveClientBtn');
      const delBtn = $('#deleteClientBtn');
      if (archBtn) archBtn.style.display = '';
      if (delBtn) delBtn.style.display = '';
      const qa = $('#cQuickActions');
      if (qa) qa.style.display = 'flex';
    }

    if (closeAfter) {
      $('#clientModal').classList.remove('open');
    }
    toast('Cliente guardado');
  }

  /** Refresh modal UI after a payment was registered (modal stays open). */
  function refreshModalAfterPayment(clientId) {
    const saved = (store.clients || []).find(x => String(x.id) === String(clientId));
    if (!saved) return;
    // Sync plan / status fields that activate|renew may have changed
    if ($('#cPlanStart') && saved.planStart) $('#cPlanStart').value = saved.planStart;
    if ($('#cPlanEnd') && saved.planEnd) $('#cPlanEnd').value = saved.planEnd;
    if ($('#cMembership') && saved.membershipStatus) $('#cMembership').value = saved.membershipStatus;
    if ($('#cBilling') && saved.billingStatus) $('#cBilling').value = saved.billingStatus;
    if ($('#cPrice') && saved.price != null) $('#cPrice').value = saved.price;
    updateClientStatusChips(saved);
    updatePlanSummaryLine(saved);
    renderPayHistory(saved.payments);
    renderClientPhoto(saved);
    const archBtn = $('#archiveClientBtn');
    const delBtn = $('#deleteClientBtn');
    if (archBtn) archBtn.style.display = '';
    if (delBtn) delBtn.style.display = '';
    const qa = $('#cQuickActions');
    if (qa) qa.style.display = 'flex';
  }

  $('#saveClientBtn')?.addEventListener('click', async () => {
    await saveClientDataOnly({ close: false });
  });

  $('#saveCloseClientBtn')?.addEventListener('click', async () => {
    await saveClientDataOnly({ close: true });
  });

  $('#registerPayBtn')?.addEventListener('click', async () => {
    const payMode = getSelectedPayMode();
    if (!payMode || payMode === 'none') {
      return toast('Escolha o tipo de registo');
    }

    // Hard block on plan dates when activate/renew will change them
    const dateCheck = validateClientPlanDates(payMode);
    if (!dateCheck.ok) {
      updatePlanDateHint();
      return toast(dateCheck.error);
    }

    // New client: auto-save identity first, then register payment
    if (!editingClientId) {
      const name = (($('#cName') && $('#cName').value) || '').trim();
      if (!name) return toast('Nome obrigatório — preencha antes de registar o pagamento');

      const draftExisting = null;
      const identity = readClientForm(draftExisting);
      if (!identity.name) return toast('Nome obrigatório');
      const dup = findDuplicatePhone(identity.phone, identity.id);
      if (dup && !(await adminConfirm(
        'Já existe cliente com este telefone (' + (dup.name || dup.phone) + '). Continuar na mesma?',
        { title: 'Telefone duplicado', confirmLabel: 'Continuar', danger: true }
      ))) return;

      const regBtn = $('#registerPayBtn');
      if (regBtn) regBtn.disabled = true;
      const created = await adminAction('update_client', identity);
      if (!created) {
        if (regBtn) regBtn.disabled = false;
        return;
      }
      editingClientId = identity.id;
      pendingClientPhotoUrl = null;
      clearPendingClientDocs();
    }

    const existing = (store.clients || []).find(x => String(x.id) === String(editingClientId));
    if (!(await confirmPayMode(payMode, existing))) {
      const regBtn = $('#registerPayBtn');
      if (regBtn) regBtn.disabled = false;
      return;
    }

    const built = buildClientDataWithPayment(existing, payMode);
    if (!built.ok) {
      const regBtn = $('#registerPayBtn');
      if (regBtn) regBtn.disabled = false;
      return toast(built.error || 'Erro no pagamento');
    }

    const regBtn = $('#registerPayBtn');
    if (regBtn) regBtn.disabled = true;
    const ok = await adminAction('update_client', built.data);
    if (regBtn) regBtn.disabled = false;
    if (!ok) return;

    if ($('#cPayAmount')) $('#cPayAmount').value = '';
    if ($('#cPayNote')) $('#cPayNote').value = '';
    // Keep method + date for convenience on a second payment
    clearAddonCheckboxes();
    updatePayPreview();
    clearClientFormDirty();
    pendingClientPhotoUrl = null;
    clearPendingClientDocs();
    refreshModalAfterPayment(editingClientId);
    toast(built.summary || 'Pagamento registado');
  });

  $('#archiveClientBtn')?.addEventListener('click', async () => {
    if (!editingClientId) return;
    const existing = (store.clients || []).find(x => String(x.id) === String(editingClientId));
    if (!existing) return;
    if (!(await adminConfirm('Arquivar ' + (existing.name || 'este cliente') + '?', {
      title: 'Arquivar cliente', confirmLabel: 'Arquivar'
    }))) return;
    const ok = await adminAction('delete_client', { id: editingClientId, hard: false });
    if (ok) {
      clearClientFormDirty();
      $('#clientModal').classList.remove('open');
      toast('Cliente arquivado');
    }
  });

  $('#deleteClientBtn')?.addEventListener('click', async () => {
    if (!editingClientId) return;
    const existing = (store.clients || []).find(x => String(x.id) === String(editingClientId));
    if (!existing) return;
    if (!(await adminConfirm(
      'Mover ' + (existing.name || 'este cliente') + ' para a lixeira?\nPode restaurar nos próximos 30 dias.\n(Prefira Arquivar se só quiser esconder da lista principal.)',
      { title: 'Lixeira', confirmLabel: 'Mover para lixeira', danger: true }
    ))) return;
    const ok = await adminAction('delete_client', { id: editingClientId, hard: true });
    if (ok) {
      clearClientFormDirty();
      $('#clientModal').classList.remove('open');
      toast('Cliente na lixeira (30 dias)');
    }
  });

  async function restoreEditingClient() {
    if (!editingClientId) return;
    const existing = (store.clients || []).find(x => String(x.id) === String(editingClientId));
    if (!existing) return toast('Cliente não encontrado');
    if (!isInTrash(existing)) return toast('Cliente já não está na lixeira');
    const ok = await adminAction('restore_client', { id: editingClientId });
    if (ok) {
      toast('Cliente restaurado');
      if (clientsFilter === 'lixeira') {
        clientsFilter = 'all';
        $('#clientFilters')?.querySelectorAll('[data-filter]').forEach(b => {
          b.classList.toggle('active', b.dataset.filter === 'all');
        });
        if (typeof syncClientsBulkActionsForFilter === 'function') syncClientsBulkActionsForFilter();
      }
      openClientModal(editingClientId);
    }
  }
  $('#restoreClientBtn')?.addEventListener('click', () => restoreEditingClient());
  $('#cTrashRestoreBtn')?.addEventListener('click', () => restoreEditingClient());

  // Payment modes are handled by Guardar cliente (cPayMode radios).
  // Legacy payRenewBtn / payOnlyBtn removed from UI.

  // —— Trainings / attendance ——
  let trainingsSummaryCache = { date: '', todayByClient: {}, monthByClient: {}, daySessions: [], todayTotal: 0, monthTotal: 0 };
  let trainingsLoading = false;

  function trainingSelectedDate() {
    const el = $('#trainingDate');
    if (el && el.value) return el.value;
    return todayISO();
  }

  function shiftISODate(iso, days) {
    const base = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : todayISO();
    // Anchor at noon Angola so day arithmetic is stable
    const d = new Date(base + 'T12:00:00' + AO_OFFSET);
    d.setDate(d.getDate() + days);
    return d.toLocaleDateString('en-CA', { timeZone: AO_TZ });
  }

  function updateTrainingDayHint() {
    const hint = $('#trainingDayHint');
    if (!hint) return;
    const date = trainingSelectedDate();
    const today = todayISO();
    if (date === today) {
      hint.style.display = 'none';
      hint.textContent = '';
      return;
    }
    const label = formatDatePT(date);
    const isPast = date < today;
    hint.style.display = '';
    hint.textContent = isPast
      ? 'A ver ' + label + ' (dia passado). «+ Neste dia» regista o treino nessa data — útil se alguém esqueceu de marcar ontem.'
      : 'A ver ' + label + ' (dia futuro). Os novos registos ficam neste dia.';
  }

  async function loadTrainingsPanel() {
    const dateInput = $('#trainingDate');
    // Always show a concrete day after reload (never leave the empty dd/mm/yyyy placeholder)
    if (dateInput && !dateInput.value) dateInput.value = todayISO();
    updateTrainingDayHint();
    await refreshTrainingsSummary();
    renderTrainingsPanel();
  }

  /** Normalize D1 client_id keys to string so list badges match store.clients ids. */
  function normalizeClientCountMap(obj) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(k => {
      out[String(k)] = Number(obj[k]) || 0;
    });
    return out;
  }

  function monthTrainingsForClient(clientId) {
    const map = trainingsSummaryCache && trainingsSummaryCache.monthByClient;
    if (!map || clientId == null) return 0;
    return Number(map[String(clientId)]) || 0;
  }

  async function refreshTrainingsSummary(opts) {
    const silent = !!(opts && opts.silent);
    const date = trainingSelectedDate();
    trainingsLoading = true;
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action: 'trainings_summary',
          adminName: getAdminName(),
          data: { date }
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) throw new Error('status ' + res.status);
      const data = await res.json();
      if (data && data.ok) {
        trainingsSummaryCache = {
          date: data.date || date,
          month: data.month || date.slice(0, 7),
          todayByClient: normalizeClientCountMap(data.todayByClient),
          monthByClient: normalizeClientCountMap(data.monthByClient),
          daySessions: data.daySessions || [],
          todayTotal: data.todayTotal || 0,
          monthTotal: data.monthTotal || 0
        };
      } else if (!silent) {
        toast('Erro ao carregar treinos');
      }
    } catch (e) {
      console.warn('trainings_summary failed', e);
      if (!silent) {
        toast(isTimeoutError(e) ? 'Servidor não respondeu (treinos)' : 'Erro ao carregar treinos');
      }
    } finally {
      trainingsLoading = false;
    }
  }


  /* —— Contas de membros (portal online) —— */
  function formatLastLogin(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '—';
      return d.toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return '—';
    }
  }

  // —— Receitas (revenue from registered payments) ——
  let receitasPeriod = 'month'; // day | week | month | year
  let receitasAreaFilter = 'all'; // all | ginasio | natacao
  let _receitasLastAgg = null;
  let _receitasLastSeries = null;
  // Lista de pagamentos (independent of chart period)
  let receitasListPeriod = 'month'; // week | month | year
  let receitasListSearch = '';
  let receitasListVisible = 50;
  const RECEITAS_LIST_PAGE = 50;
  let _receitasLastListRows = null; // filtered + sorted for export / load-more

  function receitasTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function receitasAddDaysISO(iso, delta) {
    const parts = String(iso).slice(0, 10).split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    dt.setDate(dt.getDate() + delta);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  /** Monday of the week containing iso (YYYY-MM-DD), local. */
  function receitasWeekStartISO(iso) {
    const parts = String(iso).slice(0, 10).split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    const day = dt.getDay(); // 0 Sun … 6 Sat
    const offset = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + offset);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function receitasPrevMonthKey(monthKey) {
    const parts = String(monthKey).split('-').map(Number);
    let y = parts[0];
    let m = parts[1] - 1;
    if (m < 1) { m = 12; y -= 1; }
    return y + '-' + String(m).padStart(2, '0');
  }

  /** Valid calendar day YYYY-MM-DD with year in [2000, current+1]. */
  function receitasValidDay(day) {
    if (!day || day.length < 10) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const y = Number(day.slice(0, 4));
    const mo = Number(day.slice(5, 7));
    const d = Number(day.slice(8, 10));
    if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return false;
    const maxY = new Date().getFullYear() + 1;
    if (y < 2000 || y > maxY) return false;
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    return true;
  }

  /** Display-only plan label normalisation (does not rewrite stored data). */
  function normalizeReceitasPlanLabel(raw) {
    const s = String(raw || '').trim();
    if (!s || s === 'Sem plano') return 'Sem plano';
    const n = s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
    // Strip common prefixes: P. / Plano / Pacote
    const core = n
      .replace(/^(p\.|plano|pacote)\s*/i, '')
      .trim();
    if (/^bronze\b/.test(core) || core === 'bronze') return 'Bronze';
    if (/^prata\b/.test(core) || core === 'prata') return 'Prata';
    if (/^platina\b/.test(core) || core === 'platina') return 'Platina';
    if (/personalizado/.test(core)) return 'Personalizado';
    // Keep original casing for everything else (swim schedules, etc.)
    return s;
  }

  function receitasAreaMatchesFilter(area, filter) {
    if (!filter || filter === 'all') return true;
    const a = area || 'outro';
    if (filter === 'ginasio') return a === 'ginasio' || a === 'ambos';
    if (filter === 'natacao') return a === 'natacao' || a === 'ambos';
    return true;
  }

  function receitasAreaDisplayLabel(areaKey) {
    if (!areaKey || areaKey === 'outro') return 'Sem área';
    return formatAreaLabel(areaKey) || 'Sem área';
  }

  function flattenClientPayments(clients, areaFilter) {
    const out = [];
    const filter = areaFilter || 'all';
    (clients || []).forEach(c => {
      const area = c.area || 'outro';
      if (!receitasAreaMatchesFilter(area, filter)) return;
      const list = Array.isArray(c.payments) ? c.payments : [];
      list.forEach(p => {
        const at = paymentAt(p);
        const day = at ? String(at).slice(0, 10) : '';
        if (!receitasValidDay(day)) return;
        const amount = Number(p.amount);
        if (!Number.isFinite(amount) || amount === 0) return;
        const rawPlan = (p.planName || c.planName || c.planId || '').trim() || 'Sem plano';
        out.push({
          amount: amount,
          day: day,
          at: at,
          area: area,
          planLabel: normalizeReceitasPlanLabel(rawPlan),
          method: p.method || '',
          note: (p.note || p.notes || '').trim(),
          clientId: c.id || null,
          clientName: (c.name || '').trim() || '—',
          clientPhone: (c.phone || '').trim(),
          memberNumber: c.memberNumber != null && c.memberNumber !== '' ? String(c.memberNumber) : ''
        });
      });
    });
    return out;
  }

  function aggregateReceitas(clients, areaFilter) {
    const rows = flattenClientPayments(clients, areaFilter);
    const today = receitasTodayISO();
    const weekStart = receitasWeekStartISO(today);
    const monthKey = today.slice(0, 7);
    const prevMonthKey = receitasPrevMonthKey(monthKey);
    const yearKey = today.slice(0, 4);
    const prevYearKey = String(Number(yearKey) - 1);

    const sum = {
      today: 0, week: 0, month: 0, year: 0, all: 0,
      prevMonth: 0, prevYear: 0
    };
    const count = {
      today: 0, week: 0, month: 0, year: 0, all: 0,
      prevMonth: 0, prevYear: 0
    };
    const byDay = Object.create(null);
    const byWeek = Object.create(null);
    const byMonth = Object.create(null);
    const byYear = Object.create(null);
    const byArea = Object.create(null);
    const byPlan = Object.create(null);

    rows.forEach(r => {
      sum.all += r.amount;
      count.all += 1;
      byDay[r.day] = (byDay[r.day] || 0) + r.amount;
      const wk = receitasWeekStartISO(r.day);
      byWeek[wk] = (byWeek[wk] || 0) + r.amount;
      const mk = r.day.slice(0, 7);
      byMonth[mk] = (byMonth[mk] || 0) + r.amount;
      const yk = r.day.slice(0, 4);
      byYear[yk] = (byYear[yk] || 0) + r.amount;

      if (r.day === today) { sum.today += r.amount; count.today += 1; }
      if (r.day >= weekStart && r.day <= today) { sum.week += r.amount; count.week += 1; }
      if (mk === monthKey) { sum.month += r.amount; count.month += 1; }
      if (mk === prevMonthKey) { sum.prevMonth += r.amount; count.prevMonth += 1; }
      if (yk === yearKey) { sum.year += r.amount; count.year += 1; }
      if (yk === prevYearKey) { sum.prevYear += r.amount; count.prevYear += 1; }

      const areaKey = r.area || 'outro';
      if (!byArea[areaKey]) byArea[areaKey] = { amount: 0, count: 0 };
      byArea[areaKey].amount += r.amount;
      byArea[areaKey].count += 1;

      const planKey = r.planLabel;
      if (!byPlan[planKey]) byPlan[planKey] = { amount: 0, count: 0 };
      byPlan[planKey].amount += r.amount;
      byPlan[planKey].count += 1;
    });

    return {
      sum, count, byDay, byWeek, byMonth, byYear, byArea, byPlan,
      totalRows: rows.length, monthKey, prevMonthKey, yearKey, prevYearKey
    };
  }

  function receitasSeriesForPeriod(agg, period) {
    const today = receitasTodayISO();
    const series = [];
    if (period === 'day') {
      for (let i = 29; i >= 0; i--) {
        const d = receitasAddDaysISO(today, -i);
        series.push({ key: d, label: d.slice(8, 10) + '/' + d.slice(5, 7), value: agg.byDay[d] || 0 });
      }
    } else if (period === 'week') {
      let ws = receitasWeekStartISO(today);
      const keys = [];
      for (let i = 0; i < 12; i++) {
        keys.unshift(ws);
        ws = receitasAddDaysISO(ws, -7);
      }
      keys.forEach(k => {
        series.push({
          key: k,
          label: k.slice(8, 10) + '/' + k.slice(5, 7),
          value: agg.byWeek[k] || 0
        });
      });
    } else if (period === 'month') {
      const parts = today.split('-').map(Number);
      let y = parts[0];
      let m = parts[1];
      const keys = [];
      for (let i = 0; i < 12; i++) {
        keys.unshift(y + '-' + String(m).padStart(2, '0'));
        m -= 1;
        if (m < 1) { m = 12; y -= 1; }
      }
      keys.forEach(k => {
        series.push({
          key: k,
          label: k.slice(5, 7) + '/' + k.slice(2, 4),
          value: agg.byMonth[k] || 0
        });
      });
    } else {
      const years = Object.keys(agg.byYear).filter(y => receitasValidDay(y + '-01-01')).sort();
      if (!years.length) {
        series.push({ key: today.slice(0, 4), label: today.slice(0, 4), value: 0 });
      } else {
        years.forEach(k => {
          series.push({ key: k, label: k, value: agg.byYear[k] || 0 });
        });
      }
    }
    return series;
  }

  function receitasPeriodSubtitle(period, seriesTotal) {
    const totalBit = formatKzLabel(seriesTotal);
    if (period === 'day') return 'Últimos 30 dias · total ' + totalBit;
    if (period === 'week') return 'Últimas 12 semanas · total ' + totalBit;
    if (period === 'month') return 'Últimos 12 meses · total ' + totalBit;
    return 'Por ano · total ' + totalBit;
  }

  function receitasDeltaPct(current, previous) {
    if (!Number.isFinite(previous) || previous <= 0) return null;
    if (!Number.isFinite(current)) return null;
    return ((current - previous) / previous) * 100;
  }

  function setReceitasDelta(elId, current, previous, priorLabel) {
    const el = $('#' + elId);
    if (!el) return;
    const pct = receitasDeltaPct(current, previous);
    if (pct == null) {
      el.hidden = true;
      el.textContent = '';
      el.className = 'receitas-card-delta';
      return;
    }
    const rounded = Math.round(pct);
    const sign = rounded > 0 ? '+' : '';
    el.hidden = false;
    el.textContent = sign + rounded + '% vs ' + priorLabel;
    el.className = 'receitas-card-delta' +
      (rounded > 0 ? ' is-up' : rounded < 0 ? ' is-down' : ' is-flat');
  }

  /** Compact axis labels so Y-scale stays readable (tooltips still use full formatKzLabel). */
  function formatKzAxis(n) {
    const v = Number(n) || 0;
    if (v >= 1000000) {
      const m = v / 1000000;
      const s = (m >= 10 ? m.toFixed(0) : m.toFixed(1)).replace('.', ',');
      return s + ' M';
    }
    if (v >= 1000) {
      const k = v / 1000;
      const s = (k >= 100 ? k.toFixed(0) : k.toFixed(k >= 10 ? 0 : 1)).replace('.', ',');
      return s + ' mil';
    }
    return String(Math.round(v));
  }

  function renderReceitasChart(series) {
    const host = $('#receitasChart');
    const empty = $('#receitasChartEmpty');
    if (!host) return;
    const hasData = series.some(s => s.value > 0);
    if (empty) empty.hidden = hasData;
    if (!hasData) {
      host.innerHTML = '';
      return;
    }
    const max = Math.max.apply(null, series.map(s => s.value)) || 1;
    const maxLabel = formatKzAxis(max);
    const midLabel = formatKzAxis(max / 2);
    // ~6.2px per char at font-size 9 + gap before axis line
    const longest = Math.max(maxLabel.length, midLabel.length, 1);
    const padL = Math.max(56, Math.ceil(longest * 6.2) + 14);
    const padR = 14;
    const padT = 18;
    const padB = 36;
    const w = Math.max(360, padL + padR + series.length * 32);
    const h = 200;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;
    const gap = 5;
    const barW = Math.max(8, (innerW / series.length) - gap);
    const axis =
      '<text x="' + (padL - 8) + '" y="' + (padT + 4) + '" text-anchor="end" font-size="9" fill="#6b7c86">' +
      escapeHtml(maxLabel) + '</text>' +
      '<text x="' + (padL - 8) + '" y="' + (padT + innerH / 2 + 3) + '" text-anchor="end" font-size="9" fill="#6b7c86">' +
      escapeHtml(midLabel) + '</text>' +
      '<text x="' + (padL - 8) + '" y="' + (padT + innerH + 3) + '" text-anchor="end" font-size="9" fill="#6b7c86">0</text>' +
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (padT + innerH) + '" stroke="#e2e8eb" stroke-width="1"/>' +
      '<line x1="' + padL + '" y1="' + (padT + innerH) + '" x2="' + (w - padR) + '" y2="' + (padT + innerH) + '" stroke="#e2e8eb" stroke-width="1"/>';
    const bars = series.map((s, i) => {
      const bh = Math.round((s.value / max) * innerH);
      const x = padL + i * (barW + gap) + gap / 2;
      const y = padT + innerH - bh;
      const title = escapeHtml(s.key) + ': ' + formatKzLabel(s.value);
      return '<rect x="' + x + '" y="' + y + '" width="' + barW + '" height="' + Math.max(bh, s.value > 0 ? 2 : 0) +
        '" rx="3" fill="#1a7a42" opacity="' + (s.value > 0 ? '0.9' : '0.15') + '"><title>' + title + '</title></rect>' +
        '<text x="' + (x + barW / 2) + '" y="' + (h - 12) + '" text-anchor="middle" font-size="9" fill="#6b7c86">' +
        escapeHtml(s.label) + '</text>';
    }).join('');
    host.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="xMidYMid meet" role="presentation">' +
      axis + bars + '</svg>';
  }

  function renderReceitasBreakdownTable(host, map, labelFn, opts) {
    if (!host) return;
    const clickableArea = !!(opts && opts.clickableArea);
    const entries = Object.keys(map).map(k => ({
      key: k,
      amount: map[k].amount,
      count: map[k].count
    })).sort((a, b) => b.amount - a.amount);
    if (!entries.length) {
      host.innerHTML = '<p class="receitas-empty" style="margin:0.5rem 0">Sem dados</p>';
      return;
    }
    const max = entries[0].amount || 1;
    const rows = entries.map(e => {
      const pct = Math.round((e.amount / max) * 100);
      const label = labelFn ? labelFn(e.key) : e.key;
      const rowAttrs = clickableArea
        ? ' class="receitas-area-row" tabindex="0" role="button" data-area-key="' + escapeHtml(e.key) + '"' +
          ' aria-label="Ver clientes: ' + escapeHtml(label) + '"'
        : '';
      return '<tr' + rowAttrs + '><td>' + escapeHtml(label) +
        '<span class="receitas-bar-inline" aria-hidden="true"><i style="width:' + pct + '%"></i></span></td>' +
        '<td class="num">' + escapeHtml(formatKzLabel(e.amount)) + '</td>' +
        '<td class="num">' + e.count + '</td></tr>';
    }).join('');
    host.innerHTML = '<table class="receitas-table"><thead><tr><th>Nome</th><th class="num">Total</th><th class="num">Pag.</th></tr></thead><tbody>' +
      rows + '</tbody></table>';
  }

  /** Normalized area key used in Receitas breakdown (outro = Sem área). */
  function clientAreaKey(c) {
    const a = (c && c.area != null) ? String(c.area).trim() : '';
    if (!a || a === 'outro') return 'outro';
    return a;
  }

  /**
   * Clients tagged with areaKey (ginasio | natacao | ambos | outro).
   * Excludes trash and arquivado — same useful set as Clientes "Todos".
   */
  function clientsForAreaKey(areaKey) {
    const key = areaKey || 'outro';
    return (store.clients || []).filter(c => {
      if (isInTrash(c)) return false;
      if (c.membershipStatus === 'arquivado') return false;
      return clientAreaKey(c) === key;
    }).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt'));
  }

  function closeReceitasAreaClientsModal() {
    const modal = $('#receitasAreaClientsModal');
    if (modal) modal.classList.remove('open');
  }

  function openReceitasAreaClientsModal(areaKey) {
    const modal = $('#receitasAreaClientsModal');
    const titleEl = $('#receitasAreaClientsTitle');
    const subEl = $('#receitasAreaClientsSub');
    const listEl = $('#receitasAreaClientsList');
    if (!modal || !listEl) return;

    const key = areaKey || 'outro';
    const label = receitasAreaDisplayLabel(key);
    const clients = clientsForAreaKey(key);
    const n = clients.length;

    if (titleEl) titleEl.textContent = label;
    if (subEl) {
      subEl.textContent = n === 0
        ? 'Nenhum cliente com esta área.'
        : (n === 1 ? '1 cliente' : n + ' clientes') + ' — clique para abrir e editar a área.';
    }

    if (!n) {
      listEl.innerHTML = '<p class="receitas-area-clients-empty">Nenhum cliente encontrado nesta área.</p>';
    } else {
      listEl.innerHTML = clients.map(c => {
        const id = c.id != null ? String(c.id) : '';
        const name = (c.name || '').trim() || '—';
        const member = c.memberNumber != null && c.memberNumber !== '' ? String(c.memberNumber) : '';
        const phone = (c.phone || '').trim();
        const metaBits = [member ? 'Nº ' + member : '', phone].filter(Boolean);
        return '<button type="button" class="receitas-area-client-row" role="listitem" data-client-id="' +
          escapeHtml(id) + '">' +
          '<span class="receitas-area-client-name">' + escapeHtml(name) + '</span>' +
          (metaBits.length
            ? '<span class="receitas-area-client-meta">' + escapeHtml(metaBits.join(' · ')) + '</span>'
            : '') +
          '</button>';
      }).join('');
    }

    modal.classList.add('open');
  }

  const RECEITAS_METHOD_LABEL = { cash: 'Numerário', transfer: 'Transferência', multicaixa: 'Multicaixa', other: 'Outro' };

  function receitasListMethodLabel(method) {
    if (!method) return '—';
    return RECEITAS_METHOD_LABEL[method] || method;
  }

  /** Inclusive day range for lista period (calendar week / month / year). */
  function receitasListDayRange(period) {
    const today = receitasTodayISO();
    if (period === 'week') {
      return { from: receitasWeekStartISO(today), to: today };
    }
    if (period === 'year') {
      const y = today.slice(0, 4);
      return { from: y + '-01-01', to: today };
    }
    // month (default)
    const mk = today.slice(0, 7);
    return { from: mk + '-01', to: today };
  }

  /** Strip accents/diacritics for accent-insensitive search (joao ≡ joão). */
  function receitasFold(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function buildReceitasListRows(clients, areaFilter, listPeriod, searchQ) {
    const range = receitasListDayRange(listPeriod || 'month');
    let rows = flattenClientPayments(clients, areaFilter).filter(r => r.day >= range.from && r.day <= range.to);
    rows.sort((a, b) => {
      const ca = String(b.at || b.day).localeCompare(String(a.at || a.day));
      if (ca !== 0) return ca;
      return String(b.clientName || '').localeCompare(String(a.clientName || ''), 'pt');
    });
    const qRaw = String(searchQ || '').trim();
    const q = receitasFold(qRaw);
    if (q) {
      rows = rows.filter(r => {
        // Exact membership number match (staff often type only the number)
        if (r.memberNumber && (r.memberNumber === qRaw || receitasFold(r.memberNumber) === q)) return true;
        const amountStr = String(Math.round(r.amount));
        const method = receitasListMethodLabel(r.method);
        const hay = receitasFold([
          r.clientName, r.clientPhone, r.memberNumber, r.planLabel, r.note, method, amountStr, r.day
        ].join(' '));
        return hay.indexOf(q) !== -1;
      });
    }
    return rows;
  }

  function renderReceitasPaymentList() {
    const host = $('#receitasListHost');
    const countEl = $('#receitasListCount');
    const moreWrap = $('#receitasListMoreWrap');
    const moreBtn = $('#receitasListMoreBtn');
    if (!host) return;

    $$('.receitas-list-period-btn').forEach(btn => {
      const on = btn.getAttribute('data-receitas-list-period') === receitasListPeriod;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    const rows = buildReceitasListRows(store.clients || [], receitasAreaFilter, receitasListPeriod, receitasListSearch);
    _receitasLastListRows = rows;
    const total = rows.length;
    const visible = Math.min(receitasListVisible, total);
    const slice = rows.slice(0, visible);

    if (countEl) {
      if (!total) countEl.textContent = '0 pagamentos';
      else countEl.textContent = 'A mostrar ' + visible + ' de ' + total + ' pagamento' + (total === 1 ? '' : 's');
    }

    if (!total) {
      host.innerHTML = '<p class="receitas-empty" style="margin:0.75rem 0">Nenhum pagamento neste período.</p>';
      if (moreWrap) moreWrap.hidden = true;
      return;
    }

    const body = slice.map(r => {
      const when = formatDatePT(r.day) || r.day;
      const method = receitasListMethodLabel(r.method);
      const cid = r.clientId ? String(r.clientId) : '';
      const clickable = cid ? ' class="receitas-list-row is-clickable" tabindex="0" data-client-id="' + escapeHtml(cid) + '"' : ' class="receitas-list-row"';
      const numBit = r.memberNumber
        ? '<span class="receitas-list-member">Nº ' + escapeHtml(r.memberNumber) + '</span> '
        : '';
      const phoneBit = r.clientPhone
        ? '<span class="receitas-list-phone">' + escapeHtml(r.clientPhone) + '</span>'
        : '';
      return '<tr' + clickable + '>' +
        '<td class="receitas-list-date">' + escapeHtml(when) + '</td>' +
        '<td class="receitas-list-client">' + numBit + escapeHtml(r.clientName) + phoneBit + '</td>' +
        '<td>' + escapeHtml(r.planLabel) + '</td>' +
        '<td class="num">' + escapeHtml(formatKzLabel(r.amount)) + '</td>' +
        '<td>' + escapeHtml(method) + '</td>' +
        '</tr>';
    }).join('');

    host.innerHTML =
      '<table class="receitas-table receitas-list-table">' +
      '<thead><tr>' +
      '<th>Data</th><th>Cliente</th><th>Plano</th><th class="num">Valor</th><th>Método</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table>';

    if (moreWrap && moreBtn) {
      if (visible < total) {
        moreWrap.hidden = false;
        moreBtn.textContent = 'Carregar mais (' + (total - visible) + ' restantes)';
      } else {
        moreWrap.hidden = true;
      }
    }
  }

  function openClientFromReceitasList(clientId) {
    if (!clientId) return;
    const exists = (store.clients || []).some(c => String(c.id) === String(clientId));
    if (!exists) {
      toast('Cliente não encontrado');
      return;
    }
    openClientModal(clientId);
    setClientTab('pagamento');
  }

  function renderReceitasPanel() {
    const panel = $('#panel-receitas');
    if (!panel) return;
    const agg = aggregateReceitas(store.clients || [], receitasAreaFilter);
    _receitasLastAgg = agg;

    const setCard = (valId, countId, amount, n) => {
      const v = $('#' + valId);
      const c = $('#' + countId);
      if (v) v.textContent = formatKzLabel(amount);
      if (c) c.textContent = n ? (n + (n === 1 ? ' pagamento' : ' pagamentos')) : '0 pagamentos';
    };
    setCard('receitasToday', 'receitasTodayCount', agg.sum.today, agg.count.today);
    setCard('receitasWeek', 'receitasWeekCount', agg.sum.week, agg.count.week);
    setCard('receitasMonth', 'receitasMonthCount', agg.sum.month, agg.count.month);
    setCard('receitasYear', 'receitasYearCount', agg.sum.year, agg.count.year);
    setReceitasDelta('receitasMonthDelta', agg.sum.month, agg.sum.prevMonth, 'mês ant.');
    setReceitasDelta('receitasYearDelta', agg.sum.year, agg.sum.prevYear, 'ano ant.');

    $$('.receitas-period-btn').forEach(btn => {
      const on = btn.getAttribute('data-receitas-period') === receitasPeriod;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.receitas-filter-btn').forEach(btn => {
      const on = btn.getAttribute('data-receitas-area') === receitasAreaFilter;
      btn.classList.toggle('active', on);
    });

    const series = receitasSeriesForPeriod(agg, receitasPeriod);
    _receitasLastSeries = series;
    const seriesTotal = series.reduce((s, x) => s + x.value, 0);
    const sub = $('#receitasChartSub');
    if (sub) sub.textContent = receitasPeriodSubtitle(receitasPeriod, seriesTotal);
    renderReceitasChart(series);

    const semAreaAmt = (agg.byArea.outro && agg.byArea.outro.amount) || 0;
    const areaNote = $('#receitasAreaNote');
    if (areaNote) {
      if (agg.sum.all > 0 && semAreaAmt / agg.sum.all > 0.4) {
        areaNote.hidden = false;
        areaNote.textContent = 'Muitos pagamentos sem área definida no cliente — preencha a área em Clientes para melhorar este resumo.';
      } else {
        areaNote.hidden = true;
        areaNote.textContent = '';
      }
    }

    renderReceitasBreakdownTable($('#receitasByArea'), agg.byArea, receitasAreaDisplayLabel, { clickableArea: true });
    renderReceitasBreakdownTable($('#receitasByPlan'), agg.byPlan, null);
    renderReceitasPaymentList();
  }

  function exportReceitasCsv() {
    const agg = _receitasLastAgg || aggregateReceitas(store.clients || [], receitasAreaFilter);
    const series = _receitasLastSeries || receitasSeriesForPeriod(agg, receitasPeriod);
    const listRows = _receitasLastListRows || buildReceitasListRows(store.clients || [], receitasAreaFilter, receitasListPeriod, receitasListSearch);
    const lines = [];
    const periodLabel = { day: 'Dia', week: 'Semana', month: 'Mes', year: 'Ano' }[receitasPeriod] || receitasPeriod;
    const listPeriodLabel = { week: 'Semana', month: 'Mes', year: 'Ano' }[receitasListPeriod] || receitasListPeriod;
    const areaLabel = { all: 'Todos', ginasio: 'Ginasio', natacao: 'Natacao' }[receitasAreaFilter] || receitasAreaFilter;
    lines.push('Receitas Buzios');
    lines.push('Periodo grafico;' + periodLabel);
    lines.push('Periodo lista;' + listPeriodLabel);
    lines.push('Filtro area;' + areaLabel);
    lines.push('Exportado em;' + receitasTodayISO());
    lines.push('');
    lines.push('Resumo');
    lines.push('Metrica;Total Kz;Pagamentos');
    lines.push('Hoje;' + Math.round(agg.sum.today) + ';' + agg.count.today);
    lines.push('Esta semana;' + Math.round(agg.sum.week) + ';' + agg.count.week);
    lines.push('Este mes;' + Math.round(agg.sum.month) + ';' + agg.count.month);
    lines.push('Mes anterior;' + Math.round(agg.sum.prevMonth) + ';' + agg.count.prevMonth);
    lines.push('Este ano;' + Math.round(agg.sum.year) + ';' + agg.count.year);
    lines.push('Ano anterior;' + Math.round(agg.sum.prevYear) + ';' + agg.count.prevYear);
    lines.push('');
    lines.push('Serie (' + periodLabel + ')');
    lines.push('Chave;Total Kz');
    series.forEach(s => {
      lines.push(s.key + ';' + Math.round(s.value));
    });
    lines.push('');
    lines.push('Por area');
    lines.push('Area;Total Kz;Pagamentos');
    Object.keys(agg.byArea).sort((a, b) => agg.byArea[b].amount - agg.byArea[a].amount).forEach(k => {
      lines.push(receitasAreaDisplayLabel(k) + ';' + Math.round(agg.byArea[k].amount) + ';' + agg.byArea[k].count);
    });
    lines.push('');
    lines.push('Por plano');
    lines.push('Plano;Total Kz;Pagamentos');
    Object.keys(agg.byPlan).sort((a, b) => agg.byPlan[b].amount - agg.byPlan[a].amount).forEach(k => {
      lines.push(k + ';' + Math.round(agg.byPlan[k].amount) + ';' + agg.byPlan[k].count);
    });
    lines.push('');
    lines.push('Pagamentos (lista ' + listPeriodLabel + ')');
    lines.push('Data;Nº sócio;Cliente;Telefone;Plano;Valor Kz;Metodo;Nota');
    listRows.forEach(r => {
      const method = receitasListMethodLabel(r.method);
      const note = String(r.note || '').replace(/;/g, ',').replace(/\n/g, ' ');
      const name = String(r.clientName || '').replace(/;/g, ',');
      const phone = String(r.clientPhone || '').replace(/;/g, ',');
      const plan = String(r.planLabel || '').replace(/;/g, ',');
      const member = String(r.memberNumber || '').replace(/;/g, ',');
      lines.push([
        r.day,
        member,
        name,
        phone,
        plan,
        Math.round(r.amount),
        method,
        note
      ].join(';'));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'receitas-' + receitasTodayISO() + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  $$('.receitas-period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.getAttribute('data-receitas-period');
      if (!p) return;
      if (p !== receitasPeriod) receitasPeriod = p;
      renderReceitasPanel();
    });
  });

  $$('.receitas-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const a = btn.getAttribute('data-receitas-area');
      if (!a) return;
      if (a !== receitasAreaFilter) {
        receitasAreaFilter = a;
        receitasListVisible = RECEITAS_LIST_PAGE;
      }
      renderReceitasPanel();
    });
  });

  $$('.receitas-list-period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.getAttribute('data-receitas-list-period');
      if (!p) return;
      if (p !== receitasListPeriod) {
        receitasListPeriod = p;
        receitasListVisible = RECEITAS_LIST_PAGE;
      }
      renderReceitasPaymentList();
    });
  });

  let _receitasListSearchTimer = null;
  $('#receitasListSearch')?.addEventListener('input', () => {
    const el = $('#receitasListSearch');
    const next = el ? el.value : '';
    if (_receitasListSearchTimer) clearTimeout(_receitasListSearchTimer);
    _receitasListSearchTimer = setTimeout(() => {
      receitasListSearch = next;
      receitasListVisible = RECEITAS_LIST_PAGE;
      renderReceitasPaymentList();
    }, 180);
  });

  $('#receitasListMoreBtn')?.addEventListener('click', () => {
    receitasListVisible += RECEITAS_LIST_PAGE;
    renderReceitasPaymentList();
  });

  $('#receitasListHost')?.addEventListener('click', (e) => {
    const row = e.target && e.target.closest && e.target.closest('tr[data-client-id]');
    if (!row) return;
    openClientFromReceitasList(row.getAttribute('data-client-id'));
  });

  // POR ÁREA rows → list clients tagged with that area
  function handleReceitasAreaRowActivate(el) {
    const key = el && el.getAttribute && el.getAttribute('data-area-key');
    if (!key) return;
    openReceitasAreaClientsModal(key);
  }
  $('#receitasByArea')?.addEventListener('click', (e) => {
    const row = e.target && e.target.closest && e.target.closest('tr[data-area-key]');
    if (!row) return;
    handleReceitasAreaRowActivate(row);
  });
  $('#receitasByArea')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target && e.target.closest && e.target.closest('tr[data-area-key]');
    if (!row) return;
    e.preventDefault();
    handleReceitasAreaRowActivate(row);
  });

  $('#closeReceitasAreaClientsModal')?.addEventListener('click', () => closeReceitasAreaClientsModal());
  bindModalBackdropClose('receitasAreaClientsModal');
  $('#receitasAreaClientsList')?.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest && e.target.closest('[data-client-id]');
    if (!btn) return;
    const cid = btn.getAttribute('data-client-id');
    if (!cid) return;
    closeReceitasAreaClientsModal();
    const exists = (store.clients || []).some(c => String(c.id) === String(cid));
    if (!exists) {
      toast('Cliente não encontrado');
      return;
    }
    openClientModal(cid);
  });
  $('#receitasListHost')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target && e.target.closest && e.target.closest('tr[data-client-id]');
    if (!row) return;
    e.preventDefault();
    openClientFromReceitasList(row.getAttribute('data-client-id'));
  });

  $('#receitasExportBtn')?.addEventListener('click', () => {
    exportReceitasCsv();
  });

  function accountStatusLabel(c) {
    const st = String((c && c.accountStatus) || '').toLowerCase();
    if (st === 'suspended') return { text: 'Suspensa', cls: 'is-warn' };
    if (st === 'active' || (c && c.hasOnlineAccount)) return { text: 'Activa', cls: 'is-ok' };
    return { text: '—', cls: '' };
  }

  function listMemberAccounts() {
    const all = (store.clients || []).filter(c => !c.deletedAt);
    return all.filter(c => {
      if (c.hasOnlineAccount) return true;
      const st = String(c.accountStatus || '').toLowerCase();
      return st === 'active' || st === 'suspended';
    });
  }

  function renderAccountsPanel() {
    const host = $('#accountsList');
    if (!host) return;
    const q = (($('#accountsSearch') && $('#accountsSearch').value) || '').trim().toLowerCase();
    const filter = ($('#accountsFilter') && $('#accountsFilter').value) || 'all';
    let rows = listMemberAccounts();
    if (filter === 'active') {
      rows = rows.filter(c => String(c.accountStatus || '').toLowerCase() !== 'suspended');
    } else if (filter === 'suspended') {
      rows = rows.filter(c => String(c.accountStatus || '').toLowerCase() === 'suspended');
    }
    if (q) {
      rows = rows.filter(c => {
        const blob = [c.name, c.email, c.memberNumber, c.phone].map(x => String(x || '').toLowerCase()).join(' ');
        return blob.indexOf(q) >= 0;
      });
    }
    rows.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt'));

    if (!rows.length) {
      host.innerHTML = '<p class="muted" style="padding:1rem 0">Nenhuma conta online' + (q || filter !== 'all' ? ' com estes filtros' : ' ainda') + '.</p>';
      return;
    }

    let html = '<div class="accounts-table-wrap"><table class="accounts-table"><thead><tr>';
    html += '<th>Nome</th><th>Nº</th><th>Email</th><th>Estado</th><th>Último login</th><th>Acções</th>';
    html += '</tr></thead><tbody>';
    rows.forEach(c => {
      const st = accountStatusLabel(c);
      const suspended = String(c.accountStatus || '').toLowerCase() === 'suspended';
      html += '<tr data-account-id="' + escapeHtml(c.id) + '">';
      html += '<td><strong>' + escapeHtml(c.name || '—') + '</strong></td>';
      html += '<td>' + escapeHtml(c.memberNumber != null ? String(c.memberNumber) : '—') + '</td>';
      html += '<td class="accounts-email">' + escapeHtml(c.email || '—') + '</td>';
      html += '<td><span class="account-status-pill ' + st.cls + '">' + escapeHtml(st.text) + '</span></td>';
      html += '<td>' + escapeHtml(formatLastLogin(c.lastLoginAt)) + '</td>';
      html += '<td class="accounts-actions">';
      html += '<button type="button" class="btn-secondary btn-sm" data-account-action="reset" data-id="' + escapeHtml(c.id) + '" title="Limpar palavra-passe para o cliente criar conta de novo">Repor</button>';
      if (suspended) {
        html += '<button type="button" class="btn-secondary btn-sm" data-account-action="reactivate" data-id="' + escapeHtml(c.id) + '">Reactivar</button>';
      } else {
        html += '<button type="button" class="btn-secondary btn-sm" data-account-action="suspend" data-id="' + escapeHtml(c.id) + '">Suspender</button>';
      }
      html += '<button type="button" class="btn-secondary btn-sm btn-danger-text" data-account-action="delete" data-id="' + escapeHtml(c.id) + '" title="Apagar conta online (mantém o cliente)">Apagar</button>';
      html += '</td></tr>';
    });
    html += '</tbody></table></div>';
    host.innerHTML = html;
  }

  async function runMemberAccountAction(action, clientId) {
    const labels = {
      reset: 'Repor a palavra-passe desta conta? O sócio poderá criar conta de novo com o mesmo email.',
      suspend: 'Suspender o acesso online deste sócio?',
      reactivate: 'Reactivar o acesso online deste sócio?',
      delete: 'Apagar a conta online? O registo em Clientes mantém-se; o sócio deixa de conseguir entrar até criar conta de novo.'
    };
    const msg = labels[action];
    if (!msg || !clientId) return;
    if (!window.confirm(msg)) return;
    const map = {
      reset: 'member_account_reset',
      suspend: 'member_account_suspend',
      reactivate: 'member_account_reactivate',
      delete: 'member_account_delete'
    };
    const apiAction = map[action];
    try {
      const ok = await adminAction(apiAction, { clientId: clientId });
      if (!ok) {
        toast('Não foi possível actualizar a conta');
        return;
      }
      // Reflect locally for instant UI
      const c = (store.clients || []).find(x => x.id === clientId);
      if (c) {
        if (action === 'reset' || action === 'delete') {
          c.hasOnlineAccount = false;
          c.accountStatus = null;
        } else if (action === 'suspend') {
          c.accountStatus = 'suspended';
        } else if (action === 'reactivate') {
          c.accountStatus = 'active';
        }
      }
      toast(action === 'reset' ? 'Palavra-passe reposta' : action === 'suspend' ? 'Conta suspensa' : action === 'reactivate' ? 'Conta reactivada' : 'Conta online apagada');
      renderAccountsPanel();
      // Pull fresh from D1 when possible
      try {
        await overlayClientsFromD1({ force: true });
        if (isPanelActive('accounts')) renderAccountsPanel();
      } catch (_) {}
    } catch (e) {
      toast(isTimeoutError(e) ? 'Servidor não respondeu' : 'Erro ao actualizar conta');
    }
  }

  $('#accountsSearch')?.addEventListener('input', () => renderAccountsPanel());
  $('#accountsFilter')?.addEventListener('change', () => renderAccountsPanel());
  $('#accountsList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-account-action]');
    if (!btn) return;
    runMemberAccountAction(btn.getAttribute('data-account-action'), btn.getAttribute('data-id'));
  });


  function renderTrainingsPanel() {
    const list = $('#trainingsList');
    const summaryEl = $('#trainingsSummary');
    if (!list) return;

    // Keep the date input filled so reload never shows an empty dd/mm/yyyy field
    const dateInput = $('#trainingDate');
    if (dateInput && !dateInput.value) dateInput.value = todayISO();

    const date = trainingSelectedDate();
    const q = (($('#trainingSearch') && $('#trainingSearch').value) || '').trim();
    const filter = ($('#trainingFilter') && $('#trainingFilter').value) || 'activo';
    const cache = trainingsSummaryCache;

    if (summaryEl) {
      const whoToday = Object.keys(cache.todayByClient || {}).length;
      summaryEl.innerHTML =
        '<span class="sum-pill"><strong>' + (cache.todayTotal || 0) + '</strong> sessões neste dia</span>' +
        '<span class="sum-pill"><strong>' + whoToday + '</strong> clientes treinam hoje</span>' +
        '<span class="sum-pill"><strong>' + (cache.monthTotal || 0) + '</strong> sessões no mês</span>' +
        (trainingsLoading ? '<span class="sum-pill muted">A actualizar…</span>' : '');
    }

    let clients = (store.clients || []).map(enrichClient).filter(c => !isInTrash(c));
    if (filter === 'activo') {
      clients = clients.filter(c => c.membershipStatus === 'activo' && !c._expired);
    } else if (filter === 'trained') {
      clients = clients.filter(c => (cache.todayByClient[c.id] || 0) > 0);
    } else if (filter === 'not_trained') {
      clients = clients.filter(c =>
        c.membershipStatus === 'activo' && !c._expired && !(cache.todayByClient[c.id] || 0)
      );
    }

    if (q) {
      clients = clients.filter(c => clientMatchesSearch(c, q));
    }

    clients.sort((a, b) => {
      const ta = cache.todayByClient[a.id] || 0;
      const tb = cache.todayByClient[b.id] || 0;
      if (tb !== ta) return tb - ta;
      return String(a.name || '').localeCompare(String(b.name || ''), 'pt');
    });

    if (!clients.length) {
      list.innerHTML = '<p class="empty-hint" style="color:#888;padding:1rem 0">Nenhum cliente para mostrar.</p>';
      return;
    }

    const sessionsByClient = {};
    (cache.daySessions || []).forEach(s => {
      if (!sessionsByClient[s.clientId]) sessionsByClient[s.clientId] = [];
      sessionsByClient[s.clientId].push(s);
    });

    list.innerHTML = clients.map(c => {
      const todayN = cache.todayByClient[c.id] || 0;
      const monthN = cache.monthByClient[c.id] || 0;
      const sessions = sessionsByClient[c.id] || [];
      const mem = c.membershipStatus || 'pendente';
      const sessionsHtml = sessions.length
        ? '<ul class="training-session-list">' + sessions.map(s => {
            const t = s.trainedAt ? formatTimeAO(s.trainedAt) : '';
            const by = s.recordedBy ? ' · ' + escapeHtml(s.recordedBy) : '';
            const note = s.note ? ' — ' + escapeHtml(s.note) : '';
            return '<li>' +
              '<span>' + escapeHtml(t) + by + note + '</span>' +
              '<span class="training-session-actions">' +
              '<button type="button" class="pay-icon-btn" data-edit-training="' + escapeHtml(s.id) + '" data-trained-at="' + escapeHtml(s.trainedAt || '') + '" data-note="' + escapeHtml(s.note || '') + '" title="Editar sessão" aria-label="Editar sessão">' +
              '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
              '</button>' +
              '<button type="button" class="pay-icon-btn pay-icon-danger" data-del-training="' + escapeHtml(s.id) + '" title="Apagar sessão" aria-label="Apagar sessão">' +
              '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>' +
              '</button></span></li>';
          }).join('') + '</ul>'
        : '';

      const photoUrl = c.photoUrl ? String(c.photoUrl) : '';
      const av = photoUrl
        ? '<span class="row-avatar has-photo training-avatar"><img src="' + escapeHtml(photoUrl) + '" alt="" loading="lazy"></span>'
        : '<span class="row-avatar training-avatar"><span class="row-avatar-initials">' + escapeHtml(clientInitials(c.name)) + '</span></span>';
      return '<div class="training-row' + (todayN ? ' training-row--done' : '') + '" data-client-id="' + escapeHtml(c.id) + '">' +
        av +
        '<div class="training-main">' +
          '<span class="row-name" data-edit-cli="' + escapeHtml(c.id) + '">' +
            (c.memberNumber != null ? '<span class="member-n">Nº ' + escapeHtml(String(c.memberNumber)) + '</span> ' : '') +
            escapeHtml(c.name || '—') +
          '</span>' +
          '<span class="row-badges">' +
            '<span class="status-badge status-' + mem + '">' + mem + '</span>' +
            (c.schedule ? '<span class="status-badge status-card">' + escapeHtml(c.schedule) + '</span>' : '') +
          '</span>' +
          '<div class="row-contact">' + escapeHtml([c.phone, c.planName || c.planId].filter(Boolean).join(' · ') || '—') + '</div>' +
        '</div>' +
        '<div class="training-counts">' +
          '<span class="t-count" title="Sessões neste dia"><strong>' + todayN + '</strong> ' + (date === todayISO() ? 'hoje' : 'neste dia') + '</span>' +
          '<span class="t-count" title="Sessões neste mês"><strong>' + monthN + '</strong> mês</span>' +
        '</div>' +
        '<div class="training-actions">' +
          '<button type="button" class="btn-train" data-add-training="' + escapeHtml(c.id) + '" title="Registo rápido neste dia. Clique longo / Alt para escolher data, hora e nota.">' +
            (date === todayISO() ? '+ Treino' : '+ Neste dia') +
          '</button>' +
        '</div>' +
        (sessionsHtml ? '<div class="training-sessions">' + sessionsHtml + '</div>' : '') +
      '</div>';
    }).join('');

    updateTrainingDayHint();

    list.querySelectorAll('[data-add-training]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = btn.getAttribute('data-add-training');
        // Alt/Option or Shift = open full form (date/time/note); plain click = fast register for selected day
        if (e && (e.altKey || e.shiftKey)) {
          openTrainingAddModal(id, { date: trainingSelectedDate() });
        } else {
          addTrainingForClient(id, { quick: true });
        }
      });
    });
    list.querySelectorAll('[data-del-training]').forEach(btn => {
      btn.addEventListener('click', () => deleteTrainingSession(btn.getAttribute('data-del-training')));
    });
    list.querySelectorAll('[data-edit-training]').forEach(btn => {
      btn.addEventListener('click', () => {
        editTrainingSession(btn.getAttribute('data-edit-training'), {
          trainedAt: btn.getAttribute('data-trained-at') || '',
          note: btn.getAttribute('data-note') || ''
        });
      });
    });
    list.querySelectorAll('[data-edit-cli]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        // Treinos page: open training sheet instead of normal client profile
        openTrainingSheetModal(btn.getAttribute('data-edit-cli'));
      });
    });
  }

  /* —— Training sheet modal (Treinos → client name) —— */
  let _sheetClientId = null;
  let _sheetData = null;

  function closeTrainingSheetModal() {
    const modal = $('#trainingSheetModal');
    if (modal) modal.classList.remove('open');
    _sheetClientId = null;
    _sheetData = null;
  }

  async function openTrainingSheetModal(clientId) {
    if (!clientId) return;
    _sheetClientId = String(clientId);
    const c = (store.clients || []).find(x => String(x.id) === _sheetClientId);
    const title = $('#trainingSheetTitle');
    const sub = $('#trainingSheetSubtitle');
    if (title) title.textContent = 'Ficha de treino' + (c && c.name ? ' — ' + c.name : '');
    if (sub) {
      sub.textContent = c
        ? ((c.memberNumber != null ? 'Nº ' + c.memberNumber + ' · ' : '') + (c.email || c.phone || ''))
        : '';
    }
    const body = $('#trainingSheetBody');
    if (body) body.innerHTML = '<p class="muted" style="font-size:0.85rem">A carregar ficha…</p>';
    const modal = $('#trainingSheetModal');
    if (modal) modal.classList.add('open');

    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action: 'get_training_sheet',
          data: { clientId: _sheetClientId },
          adminName: getAdminName()
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      const json = res.ok ? await res.json() : null;
      const sheet = json && json.sheet;
      _sheetData = (sheet && sheet.data) ? JSON.parse(JSON.stringify(sheet.data)) : null;
      if (!_sheetData) {
        _sheetData = {
          header: {
            title: 'HIPERTROFIA FEMENINO 1',
            name: (c && c.name) || '',
            memberNumber: c && c.memberNumber != null ? String(c.memberNumber) : '',
            schedule: (c && c.schedule) || '',
            age: c && c.age != null ? c.age : null,
            sex: 'F',
            weight: null,
            height: null,
            objective: '',
            obs: ''
          },
          methods: { month1: '', month2: '', month3: '', month4: '', linear: '', dosage: '3 R: 12,10,8', speed: '', maxStrength: '', rest: '', level: '' },
          frequency: '3 DIAS',
          blocks: [
            { id: 'B1', label: 'PERNAS', dayHint: '', exercises: [], totalTime: '' },
            { id: 'B2', label: 'BRAÇOS/COSTAS/PEITO', dayHint: '', exercises: [], totalTime: '' },
            { id: 'B3', label: 'GLÚTEOS', dayHint: '', exercises: [], totalTime: '' }
          ],
          notes: [],
          evaluations: []
        };
      }
      // Pre-fill name / number from client if blank
      if (c) {
        if (!_sheetData.header) _sheetData.header = {};
        if (!_sheetData.header.name) _sheetData.header.name = c.name || '';
        if (!_sheetData.header.memberNumber && c.memberNumber != null) {
          _sheetData.header.memberNumber = String(c.memberNumber);
        }
      }
      renderTrainingSheetForm();
    } catch (e) {
      if (body) body.innerHTML = '<p class="muted">Não foi possível carregar a ficha. Tente novamente.</p>';
      toast(isTimeoutError(e) ? 'Servidor não respondeu' : 'Erro ao carregar ficha');
    }
  }

  function renderTrainingSheetForm() {
    const body = $('#trainingSheetBody');
    if (!body || !_sheetData) return;
    const h = _sheetData.header || {};
    const m = _sheetData.methods || {};
    const blocks = Array.isArray(_sheetData.blocks) ? _sheetData.blocks : [];
    const notes = Array.isArray(_sheetData.notes) ? _sheetData.notes : [];
    const evals = Array.isArray(_sheetData.evaluations) ? _sheetData.evaluations : [];

    let html = '';
    html += '<div class="form-row"><label>Título</label><input type="text" id="tsTitle" value="' + escapeHtml(h.title || '') + '"></div>';
    html += '<div class="form-grid-2">';
    html += '<div class="form-row"><label>Nome</label><input type="text" id="tsName" value="' + escapeHtml(h.name || '') + '"></div>';
    html += '<div class="form-row"><label>Nº utente</label><input type="text" id="tsMember" value="' + escapeHtml(h.memberNumber || '') + '"></div>';
    html += '</div>';
    html += '<div class="form-row"><label>Objectivo</label><input type="text" id="tsObjective" value="' + escapeHtml(h.objective || '') + '"></div>';
    html += '<div class="form-grid-2">';
    html += '<div class="form-row"><label>Dosagem</label><input type="text" id="tsDosage" value="' + escapeHtml(m.dosage || '') + '"></div>';
    html += '<div class="form-row"><label>Frequência</label><input type="text" id="tsFrequency" value="' + escapeHtml(_sheetData.frequency || '') + '"></div>';
    html += '</div>';

    blocks.forEach((b, bi) => {
      html += '<div class="ts-block" data-bi="' + bi + '" style="border:1px solid #e5e5e5;border-radius:8px;padding:0.75rem;margin:0.85rem 0">';
      html += '<div class="form-row"><label>Bloco ' + escapeHtml(b.id || String(bi + 1)) + ' — rótulo</label>';
      html += '<input type="text" class="ts-block-label" data-bi="' + bi + '" value="' + escapeHtml(b.label || '') + '"></div>';
      html += '<div class="form-row"><label>Dia / dica</label><input type="text" class="ts-block-hint" data-bi="' + bi + '" value="' + escapeHtml(b.dayHint || '') + '"></div>';
      const exs = Array.isArray(b.exercises) ? b.exercises : [];
      html += '<div class="ts-ex-list">';
      exs.forEach((ex, ei) => {
        const imgUrl = (ex && ex.imageUrl) ? String(ex.imageUrl) : '';
        html += '<div class="ts-ex-row" data-bi="' + bi + '" data-ei="' + ei + '" data-image-url="' + escapeHtml(imgUrl) + '">';
        html += '<div class="ts-ex-img-wrap">';
        if (imgUrl) {
          html += '<button type="button" class="ts-ex-avatar has-photo" data-lightbox-src="' + escapeHtml(imgUrl) + '" data-lightbox-name="' + escapeHtml(ex.name || 'Exercício') + '" title="Ver imagem">';
          html += '<img src="' + escapeHtml(imgUrl) + '" alt="" loading="lazy">';
          html += '</button>';
          html += '<button type="button" class="ts-ex-img-clear" data-bi="' + bi + '" data-ei="' + ei + '" title="Remover imagem">×</button>';
        } else {
          html += '<label class="ts-ex-avatar ts-ex-avatar--empty" title="Adicionar imagem">';
          html += '<span aria-hidden="true">+</span>';
          html += '<input type="file" class="ts-ex-img-input" accept="image/*" data-bi="' + bi + '" data-ei="' + ei + '" hidden>';
          html += '</label>';
        }
        html += '</div>';
        html += '<input type="text" class="ts-ex-name" placeholder="Exercício" value="' + escapeHtml(ex.name || '') + '">';
        html += '<div class="ts-ex-meta">';
        html += '<input type="text" class="ts-ex-sets" placeholder="Séries" value="' + escapeHtml(ex.sets || '') + '">';
        html += '<input type="text" class="ts-ex-reps" placeholder="Reps" value="' + escapeHtml(ex.reps || '') + '">';
        html += '<button type="button" class="icon-btn ts-ex-del" data-bi="' + bi + '" data-ei="' + ei + '" title="Remover">×</button>';
        html += '</div></div>';
      });
      html += '</div>';
      html += '<button type="button" class="btn-ghost ts-add-ex" data-bi="' + bi + '" style="margin-top:0.35rem;font-size:0.8rem">+ Exercício</button>';
      html += '</div>';
    });

    html += '<div class="form-row"><label>Observações (uma por linha)</label>';
    html += '<textarea id="tsNotes" rows="3" style="width:100%">' + escapeHtml(notes.map(n => typeof n === 'string' ? n : (n.text || '')).join('\n')) + '</textarea></div>';

    // Evaluations (style B)
    html += '<div style="margin-top:1rem"><strong style="font-size:0.9rem">Avaliações físicas</strong></div>';
    if (!evals.length) {
      html += '<p class="muted" style="font-size:0.8rem;margin:0.35rem 0">Ainda sem avaliações.</p>';
    } else {
      evals.forEach((ev, ei) => {
        html += '<div class="ts-eval-card" data-ei="' + ei + '" style="border:1px solid #e5e5e5;border-radius:8px;padding:0.65rem;margin:0.5rem 0;background:#fafafa">';
        html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.35rem">';
        html += '<strong style="font-size:0.85rem">' + escapeHtml(ev.date || '—') + '</strong>';
        html += '<button type="button" class="icon-btn ts-eval-del" data-ei="' + ei + '" title="Remover">×</button>';
        html += '</div>';
        html += '<div class="form-grid-2" style="gap:0.4rem">';
        html += '<div class="form-row"><label>Peso (kg)</label><input type="text" class="ts-ev-kg" data-ei="' + ei + '" value="' + escapeHtml(ev.kg != null ? String(ev.kg) : '') + '"></div>';
        html += '<div class="form-row"><label>IMC</label><input type="text" class="ts-ev-imc" data-ei="' + ei + '" value="' + escapeHtml(ev.imc != null ? String(ev.imc) : '') + '"></div>';
        html += '<div class="form-row"><label>Massa gorda %</label><input type="text" class="ts-ev-mg" data-ei="' + ei + '" value="' + escapeHtml(ev.mg != null ? String(ev.mg) : '') + '"></div>';
        html += '<div class="form-row"><label>Pulso</label><input type="text" class="ts-ev-pulse" data-ei="' + ei + '" value="' + escapeHtml(ev.pulse != null ? String(ev.pulse) : '') + '"></div>';
        html += '</div></div>';
      });
    }
    html += '<button type="button" id="tsAddEval" class="btn-ghost" style="margin-top:0.5rem;font-size:0.85rem">+ Avaliação</button>';

    body.innerHTML = html;

    // Bind dynamic controls
    body.querySelectorAll('.ts-add-ex').forEach(btn => {
      btn.addEventListener('click', () => {
        collectSheetFormIntoData();
        const bi = parseInt(btn.getAttribute('data-bi'), 10);
        if (!_sheetData.blocks[bi]) return;
        if (!Array.isArray(_sheetData.blocks[bi].exercises)) _sheetData.blocks[bi].exercises = [];
        _sheetData.blocks[bi].exercises.push({ name: '', sets: '', reps: '', rest: '', temp: '', imageUrl: '' });
        renderTrainingSheetForm();
      });
    });
    body.querySelectorAll('.ts-ex-del').forEach(btn => {
      btn.addEventListener('click', () => {
        collectSheetFormIntoData();
        const bi = parseInt(btn.getAttribute('data-bi'), 10);
        const ei = parseInt(btn.getAttribute('data-ei'), 10);
        if (_sheetData.blocks[bi] && Array.isArray(_sheetData.blocks[bi].exercises)) {
          _sheetData.blocks[bi].exercises.splice(ei, 1);
        }
        renderTrainingSheetForm();
      });
    });
    body.querySelectorAll('.ts-eval-del').forEach(btn => {
      btn.addEventListener('click', () => {
        collectSheetFormIntoData();
        const ei = parseInt(btn.getAttribute('data-ei'), 10);
        if (Array.isArray(_sheetData.evaluations)) _sheetData.evaluations.splice(ei, 1);
        renderTrainingSheetForm();
      });
    });
    const addEval = $('#tsAddEval');
    if (addEval) {
      addEval.addEventListener('click', () => {
        collectSheetFormIntoData();
        if (!Array.isArray(_sheetData.evaluations)) _sheetData.evaluations = [];
        const today = new Date().toISOString().slice(0, 10);
        _sheetData.evaluations.unshift({ date: today, kg: null, imc: null, mg: null, pulse: null, pas: null, pad: null, fcMax: null });
        renderTrainingSheetForm();
      });
    }
    body.querySelectorAll('.ts-ex-img-input').forEach(input => {
      input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const bi = parseInt(input.getAttribute('data-bi'), 10);
        const ei = parseInt(input.getAttribute('data-ei'), 10);
        collectSheetFormIntoData();
        try {
          toast('A carregar imagem…');
          const url = await uploadToCloudinary(file);
          if (!_sheetData.blocks[bi] || !Array.isArray(_sheetData.blocks[bi].exercises)) return;
          if (!_sheetData.blocks[bi].exercises[ei]) return;
          _sheetData.blocks[bi].exercises[ei].imageUrl = url;
          renderTrainingSheetForm();
          toast('Imagem adicionada');
        } catch (err) {
          console.warn('exercise image upload failed', err);
          toast('Erro no upload: ' + ((err && err.message) || err));
        }
      });
    });
    body.querySelectorAll('.ts-ex-img-clear').forEach(btn => {
      btn.addEventListener('click', () => {
        const bi = parseInt(btn.getAttribute('data-bi'), 10);
        const ei = parseInt(btn.getAttribute('data-ei'), 10);
        collectSheetFormIntoData();
        if (_sheetData.blocks[bi] && Array.isArray(_sheetData.blocks[bi].exercises) && _sheetData.blocks[bi].exercises[ei]) {
          _sheetData.blocks[bi].exercises[ei].imageUrl = '';
        }
        renderTrainingSheetForm();
      });
    });
  }

  function collectSheetFormIntoData() {
    if (!_sheetData) return;
    if (!_sheetData.header) _sheetData.header = {};
    if (!_sheetData.methods) _sheetData.methods = {};
    const g = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
    _sheetData.header.title = g('tsTitle');
    _sheetData.header.name = g('tsName');
    _sheetData.header.memberNumber = g('tsMember');
    _sheetData.header.objective = g('tsObjective');
    _sheetData.methods.dosage = g('tsDosage');
    _sheetData.frequency = g('tsFrequency');

    const notesRaw = g('tsNotes');
    _sheetData.notes = String(notesRaw || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);

    if (!Array.isArray(_sheetData.blocks)) _sheetData.blocks = [];
    _sheetData.blocks.forEach((b, bi) => {
      const labelEl = document.querySelector('.ts-block-label[data-bi="' + bi + '"]');
      const hintEl = document.querySelector('.ts-block-hint[data-bi="' + bi + '"]');
      if (labelEl) b.label = labelEl.value;
      if (hintEl) b.dayHint = hintEl.value;
      const rows = document.querySelectorAll('.ts-ex-row[data-bi="' + bi + '"]');
      const exs = [];
      rows.forEach(row => {
        const name = (row.querySelector('.ts-ex-name') || {}).value || '';
        const sets = (row.querySelector('.ts-ex-sets') || {}).value || '';
        const reps = (row.querySelector('.ts-ex-reps') || {}).value || '';
        const imageUrl = (row.getAttribute('data-image-url') || '').trim();
        if (name || sets || reps || imageUrl) {
          exs.push({ name, sets, reps, rest: '', temp: '', imageUrl: imageUrl || '' });
        }
      });
      b.exercises = exs;
    });

    if (!Array.isArray(_sheetData.evaluations)) _sheetData.evaluations = [];
    _sheetData.evaluations.forEach((ev, ei) => {
      const kg = document.querySelector('.ts-ev-kg[data-ei="' + ei + '"]');
      const imc = document.querySelector('.ts-ev-imc[data-ei="' + ei + '"]');
      const mg = document.querySelector('.ts-ev-mg[data-ei="' + ei + '"]');
      const pulse = document.querySelector('.ts-ev-pulse[data-ei="' + ei + '"]');
      if (kg) ev.kg = kg.value !== '' ? kg.value : null;
      if (imc) ev.imc = imc.value !== '' ? imc.value : null;
      if (mg) ev.mg = mg.value !== '' ? mg.value : null;
      if (pulse) ev.pulse = pulse.value !== '' ? pulse.value : null;
    });
  }

  async function saveTrainingSheetModal() {
    if (!_sheetClientId || !_sheetData) return;
    collectSheetFormIntoData();
    const btn = $('#trainingSheetSave');
    if (btn) btn.disabled = true;
    try {
      const ok = await adminAction('save_training_sheet', {
        clientId: _sheetClientId,
        data: _sheetData
      });
      if (ok) {
        toast('Ficha de treino guardada');
        closeTrainingSheetModal();
      } else {
        toast('Não foi possível guardar a ficha');
      }
    } catch (e) {
      toast(isTimeoutError(e) ? 'Servidor não respondeu' : 'Erro ao guardar ficha');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  $('#closeTrainingSheetModal')?.addEventListener('click', closeTrainingSheetModal);
  $('#trainingSheetCancel')?.addEventListener('click', closeTrainingSheetModal);
  $('#trainingSheetSave')?.addEventListener('click', () => { saveTrainingSheetModal(); });
  $('#trainingSheetModal')?.addEventListener('click', (e) => {
    if (e.target === $('#trainingSheetModal')) closeTrainingSheetModal();
  });

  let _trainingAddClientId = null;

  function closeTrainingAddModal() {
    const modal = $('#trainingAddModal');
    if (modal) modal.classList.remove('open');
    _trainingAddClientId = null;
  }

  function openTrainingAddModal(clientId, opts) {
    if (!clientId) return;
    _trainingAddClientId = clientId;
    const client = (store.clients || []).find(c => String(c.id) === String(clientId));
    const label = $('#trainingAddClientLabel');
    if (label) {
      label.textContent = client
        ? ((client.memberNumber != null ? 'Nº ' + client.memberNumber + ' · ' : '') + (client.name || ''))
        : '';
    }
    const preferDate = (opts && opts.date) || trainingSelectedDate() || todayISO();
    const nowParts = toLocalDateAndTime(new Date());
    if ($('#trainingAddDate')) $('#trainingAddDate').value = preferDate;
    if ($('#trainingAddTime')) {
      // Same day as "now" → current time; other day → 12:00
      $('#trainingAddTime').value = preferDate === todayISO() ? nowParts.time : '12:00';
    }
    if ($('#trainingAddNote')) $('#trainingAddNote').value = (opts && opts.note) || '';
    const modal = $('#trainingAddModal');
    if (modal) modal.classList.add('open');
    setTimeout(() => {
      try { $('#trainingAddDate') && $('#trainingAddDate').focus(); } catch (_) {}
    }, 40);
  }

  async function saveTrainingAddModal() {
    if (!_trainingAddClientId) return closeTrainingAddModal();
    const dateVal = ($('#trainingAddDate') && $('#trainingAddDate').value) || '';
    const timeVal = ($('#trainingAddTime') && $('#trainingAddTime').value) || '12:00';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      toast('Escolha a data do treino');
      return;
    }
    const timeNorm = /^\d{2}:\d{2}/.test(timeVal) ? timeVal.slice(0, 5) : '12:00';
    let trainedAt;
    try {
      trainedAt = angolaDateTimeISO(dateVal, timeNorm);
      if (!trainedAt) {
        toast('Data/hora inválida');
        return;
      }
    } catch (_) {
      toast('Data/hora inválida');
      return;
    }
    const note = ($('#trainingAddNote') && $('#trainingAddNote').value.trim()) || '';
    const clientId = _trainingAddClientId;
    closeTrainingAddModal();
    await persistNewTraining(clientId, trainedAt, note);
  }

  /** Patch clientHistoryCache after add/delete/edit so the Treinos tab updates without a full reload. */
  function bumpMonthCount(monthCounts, monthKey, delta) {
    if (!monthKey || !delta) return monthCounts || [];
    const list = Array.isArray(monthCounts) ? monthCounts.slice() : [];
    const idx = list.findIndex(r => r && r.month === monthKey);
    if (idx >= 0) {
      const next = (Number(list[idx].n) || 0) + delta;
      if (next <= 0) list.splice(idx, 1);
      else list[idx] = Object.assign({}, list[idx], { n: next });
    } else if (delta > 0) {
      list.push({ month: monthKey, n: delta });
      list.sort((a, b) => String(b.month || '').localeCompare(String(a.month || '')));
    }
    return list;
  }

  function applyTrainingCacheAdd(row) {
    if (!row || !row.id) return;
    const clientId = row.clientId || editingClientId;
    if (!clientId) return;
    if (clientHistoryCache.clientId && clientHistoryCache.clientId !== clientId) return;
    if (!clientHistoryCache.clientId) clientHistoryCache.clientId = clientId;
    const list = Array.isArray(clientHistoryCache.trainings) ? clientHistoryCache.trainings.slice() : [];
    if (list.some(t => t && t.id === row.id)) return;
    list.unshift(row);
    clientHistoryCache.trainings = list;
    const monthKey = (row.trainedDate || (row.trainedAt || '').slice(0, 10) || '').slice(0, 7);
    clientHistoryCache.monthCounts = bumpMonthCount(clientHistoryCache.monthCounts, monthKey, 1);
  }

  function applyTrainingCacheDelete(id) {
    if (!id) return;
    const list = Array.isArray(clientHistoryCache.trainings) ? clientHistoryCache.trainings : [];
    const existing = list.find(t => t && t.id === id);
    if (!existing) {
      clientHistoryCache.trainings = list.filter(t => t && t.id !== id);
      return;
    }
    const monthKey = (existing.trainedDate || (existing.trainedAt || '').slice(0, 10) || '').slice(0, 7);
    clientHistoryCache.trainings = list.filter(t => t && t.id !== id);
    clientHistoryCache.monthCounts = bumpMonthCount(clientHistoryCache.monthCounts, monthKey, -1);
  }

  function applyTrainingCacheUpdate(row) {
    if (!row || !row.id) return;
    const list = Array.isArray(clientHistoryCache.trainings) ? clientHistoryCache.trainings.slice() : [];
    const idx = list.findIndex(t => t && t.id === row.id);
    if (idx < 0) {
      list.unshift(row);
      clientHistoryCache.trainings = list;
      const monthKey = (row.trainedDate || (row.trainedAt || '').slice(0, 10) || '').slice(0, 7);
      clientHistoryCache.monthCounts = bumpMonthCount(clientHistoryCache.monthCounts, monthKey, 1);
      return;
    }
    const prev = list[idx];
    const prevMonth = (prev.trainedDate || (prev.trainedAt || '').slice(0, 10) || '').slice(0, 7);
    const nextMonth = (row.trainedDate || (row.trainedAt || '').slice(0, 10) || '').slice(0, 7);
    list[idx] = Object.assign({}, prev, row);
    clientHistoryCache.trainings = list;
    if (prevMonth && nextMonth && prevMonth !== nextMonth) {
      let counts = bumpMonthCount(clientHistoryCache.monthCounts, prevMonth, -1);
      counts = bumpMonthCount(counts, nextMonth, 1);
      clientHistoryCache.monthCounts = counts;
    }
  }

  function refreshClientTrainingsUi(clientId) {
    const host = $('#cTrainingsHost');
    if (!host || !clientId) return;
    if (clientHistoryCache.clientId === clientId) {
      renderClientTrainingsOnly(host, clientId);
    }
  }

  /** Background refresh of global Treinos panel + client list badges (does not touch modal tab). */
  function refreshTrainingsSideEffects() {
    refreshTrainingsSummary({ silent: true }).then(() => {
      if (isPanelActive('trainings')) renderTrainingsPanel();
      if (isPanelActive('clients')) renderClients();
    }).catch(() => {});
  }

  async function persistNewTraining(clientId, trainedAt, note) {
    const day = (trainedAt || '').slice(0, 10);
    const tempId = 'opt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const optimisticRow = {
      id: tempId,
      clientId: clientId,
      trainedAt: trainedAt,
      trainedDate: day,
      recordedBy: getAdminName() || '',
      note: String(note || '').trim()
    };

    // Optimistic: paint immediately, then confirm with server
    applyTrainingCacheAdd(optimisticRow);
    if (editingClientId === clientId || editingClientId) {
      refreshClientTrainingsUi(editingClientId || clientId);
    }
    toast(day && day !== todayISO()
      ? 'Treino registado em ' + formatDatePT(day)
      : 'Treino registado');

    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action: 'add_training',
          adminName: getAdminName(),
          data: { clientId, trainedAt, note: String(note || '').trim() }
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) throw new Error('status ' + res.status);
      const data = await res.json();
      if (!data || !data.ok) throw new Error((data && data.error) || 'fail');

      // Swap temp row for the real server row (stable id)
      applyTrainingCacheDelete(tempId);
      if (data.training) {
        applyTrainingCacheAdd(data.training);
      } else {
        applyTrainingCacheAdd(Object.assign({}, optimisticRow, { id: 'local-' + Date.now() }));
      }
      if (editingClientId === clientId || editingClientId) {
        refreshClientTrainingsUi(editingClientId || clientId);
      }
      refreshTrainingsSideEffects();
    } catch (e) {
      console.warn('add_training failed', e);
      applyTrainingCacheDelete(tempId);
      if (editingClientId === clientId || editingClientId) {
        refreshClientTrainingsUi(editingClientId || clientId);
      }
      toast(isTimeoutError(e) ? 'Servidor não respondeu' : 'Erro ao registar treino');
    }
  }

  async function addTrainingForClient(clientId, opts) {
    if (!clientId) return;
    // From client card without "quick": open form so staff can pick yesterday if needed
    if (!(opts && opts.quick)) {
      openTrainingAddModal(clientId, { date: todayISO() });
      return;
    }
    const date = trainingSelectedDate();
    let trainedAt = new Date().toISOString();
    // Viewing another day → noon in Angola on that day
    if (date !== todayISO()) {
      trainedAt = angolaDateTimeISO(date, '12:00');
    }
    await persistNewTraining(clientId, trainedAt, '');
  }

  async function deleteTrainingSession(id) {
    if (!id) return;
    if (!(await adminConfirm('Apagar esta sessão de treino?', {
      title: 'Apagar treino', confirmLabel: 'Apagar', danger: true
    }))) return;

    // Snapshot for rollback, then optimistic remove
    const list = Array.isArray(clientHistoryCache.trainings) ? clientHistoryCache.trainings : [];
    const snapshot = list.find(t => t && t.id === id) || null;
    applyTrainingCacheDelete(id);
    if (editingClientId) refreshClientTrainingsUi(editingClientId);
    toast('Sessão apagada');

    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action: 'delete_training',
          adminName: getAdminName(),
          data: { id }
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) throw new Error('status ' + res.status);
      refreshTrainingsSideEffects();
    } catch (e) {
      console.warn('delete_training failed', e);
      if (snapshot) {
        applyTrainingCacheAdd(snapshot);
        if (editingClientId) refreshClientTrainingsUi(editingClientId);
      }
      toast('Erro ao apagar sessão');
    }
  }

  let _trainingEditId = null;

  function closeTrainingEditModal() {
    const modal = $('#trainingEditModal');
    if (modal) modal.classList.remove('open');
    _trainingEditId = null;
  }

  /** Extract civil date + time in Angola from an ISO instant (or Date). */
  function toLocalDateAndTime(isoOrDate) {
    let d;
    try {
      d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
    } catch (_) {
      d = new Date();
    }
    if (isNaN(d.getTime())) d = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: AO_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(d);
    const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
    return {
      date: get('year') + '-' + get('month') + '-' + get('day'),
      time: get('hour') + ':' + get('minute')
    };
  }

  /** Edit date/time + note for an existing training session. */
  function editTrainingSession(id, current) {
    if (!id) return;
    const cur = current || {};
    _trainingEditId = id;
    let parts = { date: todayISO(), time: '12:00' };
    try {
      const src = cur.trainedAt || (cur.trainedDate ? cur.trainedDate + 'T12:00:00' + AO_OFFSET : null);
      if (src) parts = toLocalDateAndTime(src);
    } catch (_) {}
    if ($('#trainingEditDate')) $('#trainingEditDate').value = parts.date;
    if ($('#trainingEditTime')) $('#trainingEditTime').value = parts.time;
    if ($('#trainingEditNote')) $('#trainingEditNote').value = cur.note || '';
    const modal = $('#trainingEditModal');
    if (modal) modal.classList.add('open');
    setTimeout(() => {
      try { $('#trainingEditDate') && $('#trainingEditDate').focus(); } catch (_) {}
    }, 40);
  }

  async function saveTrainingEditModal() {
    if (!_trainingEditId) return closeTrainingEditModal();
    const dateVal = ($('#trainingEditDate') && $('#trainingEditDate').value) || '';
    const timeVal = ($('#trainingEditTime') && $('#trainingEditTime').value) || '12:00';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      toast('Escolha a data do treino');
      return;
    }
    const timeNorm = /^\d{2}:\d{2}/.test(timeVal) ? timeVal.slice(0, 5) : '12:00';
    let trainedAt;
    try {
      trainedAt = angolaDateTimeISO(dateVal, timeNorm);
      if (!trainedAt) {
        toast('Data/hora inválida');
        return;
      }
    } catch (_) {
      toast('Data/hora inválida');
      return;
    }
    const note = ($('#trainingEditNote') && $('#trainingEditNote').value.trim()) || '';
    const id = _trainingEditId;
    closeTrainingEditModal();
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action: 'update_training',
          adminName: getAdminName(),
          data: { id, trainedAt, note: note }
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) throw new Error('status ' + res.status);
      const data = await res.json();
      if (!data || !data.ok) throw new Error((data && data.error) || 'fail');
      toast('Treino actualizado');
      // Local cache update → instant UI, no full tab reload
      if (data.training) {
        applyTrainingCacheUpdate(data.training);
      } else {
        applyTrainingCacheUpdate({
          id: id,
          trainedAt: trainedAt,
          trainedDate: (trainedAt || '').slice(0, 10),
          note: note
        });
      }
      if (editingClientId) refreshClientTrainingsUi(editingClientId);
      refreshTrainingsSideEffects();
    } catch (e) {
      console.warn('update_training failed', e);
      toast(isTimeoutError(e) ? 'Servidor não respondeu' : 'Erro ao actualizar treino');
    }
  }

  let clientHistoryCache = { clientId: '', trainings: [], monthCounts: [], audit: [], payments: [] };
  let clientHistoryYear = '';
  let clientTrainingsVisible = 80;

  async function loadClientTrainings(clientId) {
    const host = $('#cTrainingsHost');
    if (!host || !clientId) return;
    const hasCache = clientHistoryCache.clientId === clientId && Array.isArray(clientHistoryCache.trainings);
    // Instant paint from cache; only show loading on first open for this client
    if (hasCache) {
      renderClientTrainingsOnly(host, clientId);
    } else {
      host.innerHTML = '<p class="muted" style="font-size:0.8rem">A carregar treinos…</p>';
      clientTrainingsVisible = 80;
    }
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action: 'get_client_history',
          adminName: getAdminName(),
          data: { clientId, limit: 1000 }
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) throw new Error('status ' + res.status);
      const data = await res.json();
      clientHistoryCache = Object.assign({}, clientHistoryCache, {
        clientId,
        trainings: (data && data.trainings) || [],
        monthCounts: (data && data.monthCounts) || []
      });
      renderClientTrainingsOnly(host, clientId);
    } catch (e) {
      if (!hasCache) {
        clientHistoryCache = Object.assign({}, clientHistoryCache, { clientId, trainings: [], monthCounts: [] });
        renderClientTrainingsOnly(host, clientId);
        host.insertAdjacentHTML('beforeend', '<p class="muted" style="font-size:0.75rem">Não foi possível carregar treinos do servidor.</p>');
      }
      // If we already painted from cache, keep it on network error
    }
  }

  async function loadClientHistory(clientId) {
    const host = ensureClientHistoryHost();
    if (!host || !clientId) return;
    host.innerHTML = '<p class="muted" style="font-size:0.8rem">A carregar histórico do cliente…</p>';
    clientTrainingsVisible = 80;
    const existing = (store.clients || []).find(x => x.id === clientId);
    const payments = (existing && existing.payments) || [];
    try {
      const res = await fetchWithTimeout(ADMIN_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          action: 'get_client_history',
          adminName: getAdminName(),
          data: { clientId, limit: 1000 }
        }),
        cache: 'no-store'
      }, WORKER_FETCH_MS);
      if (!res.ok) throw new Error('status ' + res.status);
      const data = await res.json();
      clientHistoryCache = {
        clientId,
        trainings: (data && data.trainings) || [],
        monthCounts: (data && data.monthCounts) || [],
        audit: (data && data.audit) || [],
        payments: payments,
        historyNotes: (existing && Array.isArray(existing.historyNotes)) ? existing.historyNotes : [],
        createdAt: existing && existing.createdAt
      };
      renderClientHistory(host, clientId);
      // Also refresh trainings panel if present
      const tHost = $('#cTrainingsHost');
      if (tHost) renderClientTrainingsOnly(tHost, clientId);
    } catch (e) {
      clientHistoryCache = {
        clientId,
        trainings: [],
        monthCounts: [],
        audit: [],
        payments: payments,
        historyNotes: (existing && Array.isArray(existing.historyNotes)) ? existing.historyNotes : [],
        createdAt: existing && existing.createdAt
      };
      renderClientHistory(host, clientId);
      const status = host.querySelector('.client-history-status');
      if (status) status.textContent = 'Histórico parcial (servidor indisponível).';
    }
  }

  function renderClientTrainingsOnly(host, clientId) {
    if (!host) return;
    const cache = clientHistoryCache.clientId === clientId ? clientHistoryCache : { trainings: [], monthCounts: [] };
    const trainings = (cache.trainings || []).slice().sort((a, b) =>
      String(b.trainedAt || b.trainedDate || '').localeCompare(String(a.trainedAt || a.trainedDate || ''))
    );
    const monthCounts = Array.isArray(cache.monthCounts) ? cache.monthCounts : [];
    const totalAll = monthCounts.reduce((s, r) => s + (Number(r.n) || 0), 0) || trainings.length;
    const month = todayISO().slice(0, 7);
    const todayN = trainings.filter(t => t.trainedDate === todayISO()).length;
    // Prefer full monthCounts for current month; fall back to filtered recent list
    const monthFromAgg = monthCounts.find(r => r.month === month);
    const monthN = monthFromAgg ? (Number(monthFromAgg.n) || 0) : trainings.filter(t => (t.trainedDate || '').startsWith(month)).length;

    // Monthly chips from complete aggregation (not limited recent list)
    let monthRows = '';
    if (monthCounts.length) {
      monthRows = monthCounts.slice(0, 24).map(r => {
        const m = r.month || '';
        const [y, mo] = m.split('-');
        const label = (mo || '') + '/' + (y || '');
        return '<div class="t-month-row"><span>' + escapeHtml(label) + '</span><strong>' + (Number(r.n) || 0) + '×</strong></div>';
      }).join('');
    } else {
      // Fallback if older worker has no monthCounts
      const byMonth = {};
      trainings.forEach(t => {
        const m = (t.trainedDate || '').slice(0, 7);
        if (!m) return;
        byMonth[m] = (byMonth[m] || 0) + 1;
      });
      monthRows = Object.keys(byMonth).sort().reverse().slice(0, 18).map(m => {
        const [y, mo] = m.split('-');
        const label = (mo || '') + '/' + (y || '');
        return '<div class="t-month-row"><span>' + escapeHtml(label) + '</span><strong>' + byMonth[m] + '×</strong></div>';
      }).join('');
    }

    const visible = Math.min(clientTrainingsVisible, trainings.length);
    const hasMore = visible < trainings.length;
    const truncatedNote = totalAll > trainings.length
      ? '<p class="muted" style="font-size:0.75rem;margin:0.35rem 0 0">A mostrar os ' + trainings.length + ' mais recentes · totais por mês incluem todo o histórico.</p>'
      : '';

    function rowHtml(t) {
      const when = t.trainedAt
        ? new Date(t.trainedAt).toLocaleString('pt', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : formatDatePT(t.trainedDate);
      const by = t.recordedBy ? ' · ' + escapeHtml(t.recordedBy) : '';
      const note = t.note ? ' — ' + escapeHtml(t.note) : '';
      return '<li>' +
        '<span class="client-training-text">' + escapeHtml(when) + by + note + '</span>' +
        '<span class="training-session-actions">' +
        '<button type="button" class="pay-icon-btn" data-edit-training="' + escapeHtml(t.id) + '" data-trained-at="' + escapeHtml(t.trainedAt || '') + '" data-note="' + escapeHtml(t.note || '') + '" title="Editar" aria-label="Editar treino">' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
        '</button>' +
        '<button type="button" class="pay-icon-btn pay-icon-danger" data-del-training="' + escapeHtml(t.id) + '" title="Apagar" aria-label="Apagar treino">' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>' +
        '</button></span></li>';
    }

    host.innerHTML =
      '<div class="client-trainings-head">' +
        '<div class="client-history-stats">' +
          '<strong>' + todayN + '</strong> hoje · <strong>' + monthN + '</strong> este mês · <strong>' + totalAll + '</strong> no total' +
        '</div>' +
        '<button type="button" class="btn-train" id="cAddTrainingBtn" title="Registar treino em qualquer dia">+ Treino</button>' +
      '</div>' +
      (monthRows
        ? '<div class="t-month-summary"><div class="t-month-title">Por mês</div>' + monthRows + '</div>'
        : '') +
      truncatedNote +
      (trainings.length
        ? '<ul class="client-training-list">' + trainings.slice(0, visible).map(rowHtml).join('') + '</ul>' +
          (hasMore
            ? '<div style="text-align:center;margin-top:0.5rem"><button type="button" class="btn-ghost" id="cLoadMoreTrainings">Carregar mais (' + (trainings.length - visible) + ' restantes)</button></div>'
            : '')
        : '<p class="muted" style="font-size:0.85rem">Ainda sem treinos registados. Use <strong>+ Treino</strong> (pode escolher ontem) ou o painel Treinos.</p>');

    const addBtn = host.querySelector('#cAddTrainingBtn');
    if (addBtn) addBtn.addEventListener('click', () => openTrainingAddModal(clientId, { date: todayISO() }));
    const moreBtn = host.querySelector('#cLoadMoreTrainings');
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        clientTrainingsVisible = Math.min(clientTrainingsVisible + 80, trainings.length);
        renderClientTrainingsOnly(host, clientId);
      });
    }
    host.querySelectorAll('[data-edit-training]').forEach(btn => {
      btn.addEventListener('click', () => {
        editTrainingSession(btn.getAttribute('data-edit-training'), {
          trainedAt: btn.getAttribute('data-trained-at') || '',
          note: btn.getAttribute('data-note') || ''
        });
      });
    });
    host.querySelectorAll('[data-del-training]').forEach(btn => {
      btn.addEventListener('click', () => deleteTrainingSession(btn.getAttribute('data-del-training')));
    });
  }

  function buildClientTimeline(cache, yearFilter) {
    const events = [];
    const methodLabel = { cash: 'Numerário', transfer: 'Transferência', multicaixa: 'Multicaixa', other: 'Outro' };

    sortPaymentsNewestFirst(cache.payments || []).forEach((p, idx) => {
      const at = paymentAt(p);
      const method = methodLabel[p.method] || p.method || '';
      events.push({
        at,
        sortKey: at || '1970-01-01',
        type: 'payment',
        title: 'Pagamento',
        body:
          (p.amount != null ? Number(p.amount).toLocaleString('pt') + ' Kz' : '—') +
          (method ? ' · ' + method : '') +
          (p.note ? ' — ' + p.note : '') +
          (p.periodEnd ? ' · válido até ' + formatDatePT(p.periodEnd) : ''),
        id: p.id || ('idx-' + idx),
        payId: p.id || ('idx-' + idx)
      });
    });

    // Manual notes created in Histórico do cliente
    const noteTypeLabel = { nota: 'Nota', contacto: 'Contacto', aviso: 'Aviso', outro: 'Outro' };
    (cache.historyNotes || []).forEach((n, idx) => {
      const at = n.at || '';
      events.push({
        at,
        sortKey: at || '1970-01-01',
        type: 'note',
        title: noteTypeLabel[n.type] || n.type || 'Nota',
        body: n.text || '',
        who: n.recordedBy || '',
        id: n.id || ('note-' + idx),
        noteId: n.id || ('note-idx-' + idx)
      });
    });

    // Trainings are shown only in "Histórico de treinos" — not here

    (cache.audit || []).forEach(a => {
      // Skip training add/delete noise
      if (a.entity === 'training' && (a.action === 'add_training' || a.action === 'delete_training' || a.action === 'import_trainings_bulk')) return;
      const at = a.at || '';
      const actionLabels = {
        save_client: 'Cliente actualizado',
        delete_client: 'Cliente apagado / lixeira',
        restore_client: 'Cliente restaurado',
        save_submission: 'Inscrição actualizada'
      };
      events.push({
        at,
        sortKey: at || '1970-01-01',
        type: 'audit',
        title: actionLabels[a.action] || a.action || 'Acção',
        body: (a.detail || '').replace(/^\[.*?\]\s*/, '') || '',
        who: ((a.detail || '').match(/^\[([^\]]+)\]/) || [])[1] || '',
        id: 'audit-' + a.id
      });
    });

    if (cache.createdAt) {
      events.push({
        at: cache.createdAt,
        sortKey: cache.createdAt,
        type: 'created',
        title: 'Cliente criado',
        body: '',
        id: 'created'
      });
    }

    events.sort((a, b) => String(b.sortKey).localeCompare(String(a.sortKey)));

    if (yearFilter) {
      return events.filter(ev => String(ev.at || '').startsWith(String(yearFilter)));
    }
    return events;
  }

  function renderClientHistory(host, clientId) {
    if (!host) return;
    const cache = clientHistoryCache.clientId === clientId ? clientHistoryCache : { trainings: [], audit: [], payments: [] };
    const years = new Set();
    buildClientTimeline(cache, '').forEach(ev => {
      const y = String(ev.at || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    });
    const yearList = Array.from(years).sort().reverse();
    if (clientHistoryYear && yearList.indexOf(clientHistoryYear) < 0) clientHistoryYear = '';

    const timeline = buildClientTimeline(cache, clientHistoryYear);

    const yearOptions =
      '<option value="">Todos os anos</option>' +
      yearList.map(y =>
        '<option value="' + y + '"' + (clientHistoryYear === y ? ' selected' : '') + '>' + y + '</option>'
      ).join('');

    const typeClass = {
      payment: 'hist-pay',
      training: 'hist-train',
      audit: 'hist-audit',
      created: 'hist-created',
      note: 'hist-note'
    };

    host.innerHTML =
      '<div class="client-history-head">' +
        '<h3>Histórico do cliente</h3>' +
        '<div class="client-history-tools">' +
          '<select id="cHistoryYear" aria-label="Filtrar por ano">' + yearOptions + '</select>' +
          '<button type="button" class="btn-train" id="cAddHistNoteBtn" title="Adicionar nota ao histórico">+ Nota</button>' +
        '</div>' +
      '</div>' +
      '<p class="client-history-stats">' +
        '<strong>' + (cache.payments || []).length + '</strong> pagamentos · ' +
        '<strong>' + (cache.historyNotes || []).length + '</strong> notas · ' +
        '<strong>' + timeline.length + '</strong> eventos' +
        (clientHistoryYear ? ' em ' + clientHistoryYear : '') +
      '</p>' +
      '<p class="client-history-status muted" style="font-size:0.75rem;min-height:1em"></p>' +
      (timeline.length
        ? '<ul class="client-history-timeline">' + timeline.map(ev => {
            const when = ev.at
              ? (ev.at.length > 12
                  ? formatDateTimeAO(ev.at)
                  : formatDatePT(ev.at.slice(0, 10)))
              : '—';
            const cls = typeClass[ev.type] || '';
            const who = ev.who ? ' · ' + escapeHtml(ev.who) : '';
            let actions = '';
            if (ev.type === 'payment' && ev.payId) {
              actions =
                '<span class="hist-actions">' +
                  '<button type="button" class="pay-icon-btn" data-hist-pay-edit="' + escapeHtml(String(ev.payId)) + '" title="Editar" aria-label="Editar pagamento">' +
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
                  '</button>' +
                  '<button type="button" class="pay-icon-btn pay-icon-danger" data-hist-pay-del="' + escapeHtml(String(ev.payId)) + '" title="Apagar" aria-label="Apagar pagamento">' +
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>' +
                  '</button>' +
                '</span>';
            } else if (ev.type === 'note' && ev.noteId) {
              actions =
                '<span class="hist-actions">' +
                  '<button type="button" class="pay-icon-btn" data-hist-note-edit="' + escapeHtml(String(ev.noteId)) + '" title="Editar" aria-label="Editar nota">' +
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
                  '</button>' +
                  '<button type="button" class="pay-icon-btn pay-icon-danger" data-hist-note-del="' + escapeHtml(String(ev.noteId)) + '" title="Apagar" aria-label="Apagar nota">' +
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>' +
                  '</button>' +
                '</span>';
            }
            return '<li class="hist-item ' + cls + '">' +
              '<span class="hist-dot" aria-hidden="true"></span>' +
              '<div class="hist-body">' +
                '<div class="hist-top"><span class="hist-title">' + escapeHtml(ev.title) + '</span>' +
                '<span class="hist-when">' + escapeHtml(when) + who + '</span>' + actions + '</div>' +
                (ev.body ? '<div class="hist-detail">' + escapeHtml(ev.body) + '</div>' : '') +
              '</div>' +
            '</li>';
          }).join('') + '</ul>'
        : '<p class="muted" style="font-size:0.85rem">Ainda sem eventos neste filtro. Use <strong>+ Nota</strong> para registar um contacto ou observação.</p>');

    host.querySelectorAll('[data-hist-pay-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        editPayment(btn.getAttribute('data-hist-pay-edit'));
      });
    });
    host.querySelectorAll('[data-hist-pay-del]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        deletePayment(btn.getAttribute('data-hist-pay-del'));
      });
    });
    host.querySelectorAll('[data-hist-note-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openHistNoteModal(btn.getAttribute('data-hist-note-edit'));
      });
    });
    host.querySelectorAll('[data-hist-note-del]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        deleteHistNote(btn.getAttribute('data-hist-note-del'));
      });
    });
    const addNoteBtn = host.querySelector('#cAddHistNoteBtn');
    if (addNoteBtn) {
      addNoteBtn.addEventListener('click', (e) => {
        e.preventDefault();
        openHistNoteModal(null);
      });
    }

    const yearSel = host.querySelector('#cHistoryYear');
    if (yearSel) {
      yearSel.addEventListener('change', () => {
        clientHistoryYear = yearSel.value || '';
        renderClientHistory(host, clientId);
      });
    }
  }

  let _histNoteCtx = null; // { noteId|null }

  function closeHistNoteModal() {
    const modal = $('#histNoteModal');
    if (modal) modal.classList.remove('open');
    _histNoteCtx = null;
  }

  function openHistNoteModal(noteId) {
    if (!editingClientId) return toast('Guarde o cliente primeiro');
    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) return;
    _histNoteCtx = { noteId: noteId || null };

    const notes = Array.isArray(existing.historyNotes) ? existing.historyNotes : [];
    let note = null;
    if (noteId) {
      note = notes.find(n => String(n.id) === String(noteId));
      if (!note && String(noteId).startsWith('note-idx-')) {
        const n = Number(String(noteId).slice(9));
        if (!Number.isNaN(n) && n >= 0 && n < notes.length) note = notes[n];
      }
    }

    if ($('#histNoteTitle')) {
      $('#histNoteTitle').textContent = note ? 'Editar nota' : 'Nota no histórico';
    }
    if ($('#histNoteType')) {
      const t = (note && note.type) || 'nota';
      $('#histNoteType').value = ['nota', 'contacto', 'aviso', 'outro'].includes(t) ? t : 'nota';
    }
    if ($('#histNoteText')) $('#histNoteText').value = (note && note.text) || '';

    const nowParts = toLocalDateAndTime(new Date());
    if (note && note.at) {
      const parts = toLocalDateAndTime(note.at);
      if ($('#histNoteDate')) $('#histNoteDate').value = parts.date || todayISO();
      if ($('#histNoteTime')) $('#histNoteTime').value = parts.time || '';
    } else {
      if ($('#histNoteDate')) $('#histNoteDate').value = nowParts.date || todayISO();
      if ($('#histNoteTime')) $('#histNoteTime').value = nowParts.time || '';
    }

    const modal = $('#histNoteModal');
    if (modal) modal.classList.add('open');
    setTimeout(() => { try { $('#histNoteText') && $('#histNoteText').focus(); } catch (_) {} }, 40);
  }

  async function saveHistNoteModal() {
    if (!_histNoteCtx || !editingClientId) return closeHistNoteModal();
    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) return closeHistNoteModal();

    const text = (($('#histNoteText') && $('#histNoteText').value) || '').trim();
    if (!text) return toast('Escreva o texto da nota');

    const type = ($('#histNoteType') && $('#histNoteType').value) || 'nota';
    const dateRaw = ($('#histNoteDate') && $('#histNoteDate').value) || todayISO();
    let timeRaw = ($('#histNoteTime') && $('#histNoteTime').value) || '';
    if (!timeRaw) {
      const nowParts = toLocalDateAndTime(new Date());
      timeRaw = nowParts.time || '12:00';
    }
    const timeNorm = timeRaw.length === 5 ? timeRaw : String(timeRaw).slice(0, 5);
    const at = angolaDateTimeISO(dateRaw, timeNorm);
    const recordedBy = getAdminName() || '';

    const notes = (Array.isArray(existing.historyNotes) ? existing.historyNotes : []).slice();
    const noteId = _histNoteCtx.noteId;

    if (noteId) {
      let idx = notes.findIndex(n => String(n.id) === String(noteId));
      if (idx < 0 && String(noteId).startsWith('note-idx-')) {
        const n = Number(String(noteId).slice(9));
        if (!Number.isNaN(n) && n >= 0 && n < notes.length) idx = n;
      }
      if (idx < 0) {
        toast('Nota não encontrada');
        return closeHistNoteModal();
      }
      const prev = notes[idx];
      notes[idx] = Object.assign({}, prev, {
        id: prev.id || ('note-' + Date.now()),
        type: type,
        text: text,
        at: at,
        recordedBy: recordedBy || prev.recordedBy || '',
        updatedAt: new Date().toISOString(),
        updatedBy: recordedBy || ''
      });
    } else {
      notes.unshift({
        id: 'note-' + Date.now(),
        type: type,
        text: text,
        at: at,
        recordedBy: recordedBy,
        createdAt: new Date().toISOString()
      });
    }

    notes.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    const data = enrichClient(Object.assign({}, existing, {
      historyNotes: notes.slice(0, 100)
    }));
    closeHistNoteModal();
    await adminAction('update_client', data);
    toast(noteId ? 'Nota actualizada' : 'Nota adicionada ao histórico');
    openClientModal(editingClientId);
  }

  async function deleteHistNote(noteId) {
    if (!editingClientId || !noteId) return;
    const existing = (store.clients || []).find(x => x.id === editingClientId);
    if (!existing) return;
    const notes = (Array.isArray(existing.historyNotes) ? existing.historyNotes : []).slice();
    let idx = notes.findIndex(n => String(n.id) === String(noteId));
    if (idx < 0 && String(noteId).startsWith('note-idx-')) {
      const n = Number(String(noteId).slice(9));
      if (!Number.isNaN(n) && n >= 0 && n < notes.length) idx = n;
    }
    if (idx < 0) return toast('Nota não encontrada');
    const n = notes[idx];
    const preview = (n.text || '').slice(0, 80);
    if (!(await adminConfirm('Apagar esta nota?\n' + preview, {
      title: 'Apagar nota', confirmLabel: 'Apagar', danger: true
    }))) return;
    notes.splice(idx, 1);
    const data = enrichClient(Object.assign({}, existing, { historyNotes: notes }));
    await adminAction('update_client', data);
    toast('Nota apagada');
    openClientModal(editingClientId);
  }

  $('#closeHistNoteModal')?.addEventListener('click', closeHistNoteModal);
  $('#histNoteCancel')?.addEventListener('click', closeHistNoteModal);
  $('#histNoteSave')?.addEventListener('click', () => { saveHistNoteModal(); });
  $('#histNoteModal')?.addEventListener('click', (e) => {
    if (e.target === $('#histNoteModal')) closeHistNoteModal();
  });

  function ensureClientHistoryHost() {
    let host = $('#cHistoryHost');
    if (host) return host;
    host = document.createElement('div');
    host.id = 'cHistoryHost';
    host.className = 'client-history-block';
    const section = $('#cHistorySection') || $('#panelHistorico');
    if (section) section.appendChild(host);
    return host;
  }

  async function setTrainingDateAndRefresh(iso) {
    const el = $('#trainingDate');
    if (el) el.value = iso;
    updateTrainingDayHint();
    // Day change leaves the daily list in focus — close month report if it was open
    // (avoids scrollIntoView jumping the user back to the report after ‹ › / Hoje / Ontem).
    closeTrainingMonthReport();
    await refreshTrainingsSummary();
    renderTrainingsPanel();
  }

  $('#trainingDate')?.addEventListener('change', async () => {
    updateTrainingDayHint();
    closeTrainingMonthReport();
    await refreshTrainingsSummary();
    renderTrainingsPanel();
  });
  $('#trainingDayPrev')?.addEventListener('click', () => {
    setTrainingDateAndRefresh(shiftISODate(trainingSelectedDate(), -1));
  });
  $('#trainingDayNext')?.addEventListener('click', () => {
    setTrainingDateAndRefresh(shiftISODate(trainingSelectedDate(), 1));
  });
  $('#trainingDayToday')?.addEventListener('click', () => setTrainingDateAndRefresh(todayISO()));
  $('#trainingDayYesterday')?.addEventListener('click', () => setTrainingDateAndRefresh(shiftISODate(todayISO(), -1)));
  $('#trainingSearch')?.addEventListener('input', () => renderTrainingsPanel());
  $('#trainingFilter')?.addEventListener('change', () => renderTrainingsPanel());

  $('#closeTrainingAddModal')?.addEventListener('click', closeTrainingAddModal);
  $('#trainingAddCancel')?.addEventListener('click', closeTrainingAddModal);
  $('#trainingAddSave')?.addEventListener('click', () => { saveTrainingAddModal(); });
  $('#trainingAddModal')?.addEventListener('click', (e) => {
    if (e.target === $('#trainingAddModal')) closeTrainingAddModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('#trainingAddModal') && $('#trainingAddModal').classList.contains('open')) {
      closeTrainingAddModal();
    }
  });

  function closeTrainingMonthReport() {
    const host = $('#trainingMonthReport');
    const list = $('#trainingsList');
    if (host) {
      host.classList.remove('is-open');
      host.setAttribute('hidden', '');
      host.innerHTML = '';
    }
    if (list) {
      list.removeAttribute('hidden');
      list.hidden = false;
    }
  }

  function renderTrainingMonthReport() {
    const host = $('#trainingMonthReport');
    const list = $('#trainingsList');
    if (!host) {
      toast('Área do relatório não encontrada');
      return;
    }
    const cache = trainingsSummaryCache || {};
    const dateVal = trainingSelectedDate();
    const month = cache.month || (dateVal && dateVal.slice(0, 7)) || todayISO().slice(0, 7);
    const counts = cache.monthByClient || {};
    const trainedIds = Object.keys(counts).filter(id => (counts[id] || 0) > 0);

    let clients = (store.clients || []).map(enrichClient).filter(c => !isInTrash(c));
    // Prefer everyone who trained this month + active members
    clients = clients.filter(c =>
      (counts[c.id] || 0) > 0 ||
      c.membershipStatus === 'activo' ||
      trainedIds.indexOf(c.id) >= 0
    );
    clients.sort((a, b) => {
      const d = (counts[b.id] || 0) - (counts[a.id] || 0);
      if (d) return d;
      return String(a.name || '').localeCompare(String(b.name || ''), 'pt');
    });

    const totalSessions = Object.keys(counts).reduce((s, id) => s + (Number(counts[id]) || 0), 0);
    const withTraining = clients.filter(c => (counts[c.id] || 0) > 0).length;

    const rows = clients.map(c => {
      const n = counts[c.id] || 0;
      return '<tr' + (n ? '' : ' class="is-zero"') + '>' +
        '<td>' + (c.memberNumber != null ? escapeHtml(String(c.memberNumber)) : '—') + '</td>' +
        '<td>' + escapeHtml(c.name || '—') + '</td>' +
        '<td>' + escapeHtml(c.planName || c.planId || '—') + '</td>' +
        '<td class="num">' + n + '</td>' +
        '</tr>';
    }).join('');

    host.innerHTML =
      '<div class="training-report-head">' +
        '<div>' +
          '<strong>Relatório de treinos — ' + escapeHtml(month) + '</strong>' +
          '<p class="training-report-sub">' +
            '<strong>' + totalSessions + '</strong> sessões · ' +
            '<strong>' + withTraining + '</strong> clientes com treino · ' +
            clients.length + ' na lista' +
          '</p>' +
        '</div>' +
        '<button type="button" class="btn-secondary" id="trainingReportClose">Fechar</button>' +
      '</div>' +
      (clients.length
        ? '<div class="training-report-scroll"><table class="training-report-table">' +
            '<thead><tr><th>Nº</th><th>Nome</th><th>Plano</th><th>Treinos</th></tr></thead>' +
            '<tbody>' + rows + '</tbody>' +
          '</table></div>'
        : '<p class="muted" style="padding:1rem 0">Sem clientes para este mês. Verifique se os clientes estão carregados e tente de novo.</p>');

    host.classList.add('is-open');
    host.removeAttribute('hidden');
    host.hidden = false;
    if (list) {
      list.setAttribute('hidden', '');
      list.hidden = true;
    }
    host.querySelector('#trainingReportClose')?.addEventListener('click', closeTrainingMonthReport);
    // Scroll report into view (sticky header can hide it)
    try { host.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {}
  }

  function exportTrainingMonthCsv() {
    const cache = trainingsSummaryCache || {};
    const dateVal = trainingSelectedDate();
    const month = cache.month || (dateVal && dateVal.slice(0, 7)) || todayISO().slice(0, 7);
    const counts = cache.monthByClient || {};
    let clients = (store.clients || []).map(enrichClient).filter(c => !isInTrash(c));
    clients.sort((a, b) => {
      const d = (counts[b.id] || 0) - (counts[a.id] || 0);
      if (d) return d;
      return String(a.name || '').localeCompare(String(b.name || ''), 'pt');
    });
    const headers = ['Nº', 'Nome', 'Telefone', 'Plano', 'Treinos no mês'];
    const rows = clients.map(c => [
      c.memberNumber, c.name, c.phone, c.planName || c.planId, counts[c.id] || 0
    ].map(v => {
      const s = v == null ? '' : String(v);
      return '"' + s.replace(/"/g, '""') + '"';
    }).join(','));
    const csv = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'buzios-treinos-' + month + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('CSV do mês ' + month + ' exportado');
  }

  async function openTrainingMonthReport() {
    try {
      toast('A carregar relatório…');
      await refreshTrainingsSummary();
      renderTrainingMonthReport();
      toast('Relatório do mês aberto');
    } catch (e) {
      console.warn('month report failed', e);
      toast('Erro ao abrir relatório');
    }
  }

  // Direct binds + delegation (backup if DOM timing differs)
  document.getElementById('trainingMonthReportBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    openTrainingMonthReport();
  });
  document.getElementById('trainingExportMonthBtn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      await refreshTrainingsSummary();
      exportTrainingMonthCsv();
    } catch (err) {
      toast('Erro ao exportar CSV');
    }
  });
  document.getElementById('panel-trainings')?.addEventListener('click', (e) => {
    const t = e.target && e.target.closest && e.target.closest('#trainingMonthReportBtn, #trainingExportMonthBtn, #trainingReportClose');
    if (!t) return;
    if (t.id === 'trainingReportClose') {
      e.preventDefault();
      closeTrainingMonthReport();
    }
  });

  // —— Products ——
  function formatAreaLabel(area) {
    if (area === 'ginasio') return 'Ginásio';
    if (area === 'natacao') return 'Natação';
    if (area === 'ambos') return 'Ginásio + Natação';
    return area || '';
  }

  function friendlyPlanName(id) {
    if (!id) return '';
    const p = (products || []).find(x => x.id === id);
    if (p && p.name) return p.name;
    return String(id);
  }

  function renderEnrollmentLines(s) {
    const lines = Array.isArray(s.lineItems) ? s.lineItems : [];
    if (!lines.length) return '';
    const rows = lines.map(l => {
      const name = escapeHtml(l.name || friendlyPlanName(l.id) || l.id || 'Item');
      const price = l.price != null ? Number(l.price).toLocaleString('pt') + ' Kz' : '';
      const suf = l.period === 'mensal' ? '/mês' : '';
      return `<div class="meta" style="padding-left:0.35rem">• ${name}${price ? ' — ' + price + suf : ''}</div>`;
    }).join('');
    return `<div class="meta" style="margin-top:0.25rem"><strong>Itens</strong></div>${rows}`;
  }

  function productGroupKey(p) {
    const id = p.id || '';
    if (p.category === 'ginasio') {
      if (id.startsWith('plano-')) return 'gym-plans';
      return 'gym-fees';
    }
    if (p.category === 'natacao') {
      if (p.period === 'pacote' || id === 'natacao-10' || id === 'natacao-15' || id === 'natacao-25') return 'swim-ferias';
      if (id === 'natacao-inscricao') return 'swim-fee';
      if (id.startsWith('natacao-bebes-')) return 'swim-bebes';
      if (id.startsWith('natacao-especial-')) return 'swim-especial';
      if (id.startsWith('natacao-hidro-')) return 'swim-hidro';
      if (id.startsWith('natacao-mensal-')) return 'swim-adult';
      return 'swim-other';
    }
    return 'other';
  }

  const PRODUCT_GROUPS = [
    { key: 'gym-plans', title: 'Ginásio — Mensalidades' },
    { key: 'gym-fees', title: 'Ginásio — Inscrição e extras' },
    { key: 'swim-fee', title: 'Natação — Inscrição' },
    { key: 'swim-adult', title: 'Natação — Mensalidades · 6–99 anos' },
    { key: 'swim-bebes', title: 'Natação — Mensalidades · Bebés' },
    { key: 'swim-especial', title: 'Natação — Mensalidades · Especial' },
    { key: 'swim-hidro', title: 'Natação — Mensalidades · Hidroginástica' },
    { key: 'swim-ferias', title: 'Natação — Planos de férias' },
    { key: 'swim-other', title: 'Natação — Outros' },
    { key: 'other', title: 'Outros' }
  ];

  /**
   * One-shot: align Natação / Especial products + related site texts with DEFAULT_PRODUCTS / DEFAULT_TEXTS
   * All swim modules: 1×–5× only; product ids …-5x/…-6x keep prices. Marks local draft dirty — user must Publish.
   */
  function applySwimAgeFreqUpdate() {
    const defaults = window.DEFAULT_PRODUCTS || [];
    const byId = {};
    defaults.forEach(p => { byId[p.id] = p; });
    // Product IDs still use legacy …-5x (display 4×) and …-6x (display 5×)
    const targetIds = [
      'natacao-mensal-1x', 'natacao-mensal-2x', 'natacao-mensal-3x', 'natacao-mensal-5x', 'natacao-mensal-6x',
      'natacao-especial-1x', 'natacao-especial-2x', 'natacao-especial-3x', 'natacao-especial-5x', 'natacao-especial-6x',
      'natacao-bebes-1x', 'natacao-bebes-2x', 'natacao-bebes-3x', 'natacao-bebes-5x', 'natacao-bebes-6x',
      'natacao-hidro-1x', 'natacao-hidro-2x', 'natacao-hidro-3x', 'natacao-hidro-5x', 'natacao-hidro-6x'
    ];
    let nProd = 0;
    products = products.map(p => {
      if (!targetIds.includes(p.id) || !byId[p.id]) return p;
      const d = byId[p.id];
      nProd += 1;
      return Object.assign({}, p, {
        name: d.name,
        name_en: d.name_en,
        description: d.description,
        description_en: d.description_en,
        features: (d.features || []).slice(),
        features_en: (d.features_en || []).slice()
        // price, id, order, active unchanged
      });
    });

    if (!texts.pt) texts.pt = {};
    if (!texts.en) texts.en = {};

    // Remove all legacy 6× keys from the draft so the admin panel stays clean
    const legacy6xKeys = [
      'swim.freq.6x',
      'swim.mod.bebes.6x', 'swim.mod.especial.6x', 'swim.mod.hidro.6x', 'swim.mod.natacao699.6x',
      'inscricao.opt.freq.6x'
    ];
    legacy6xKeys.forEach(k => {
      delete texts.pt[k];
      if (texts.en) delete texts.en[k];
    });

    // Full current price grid + titles (1×–5× only)
    const priceMapPt = {
      'swim.freq.1x': '1× / semana',
      'swim.freq.2x': '2× / semana',
      'swim.freq.3x': '3× / semana',
      'swim.freq.4x': '4× / semana',
      'swim.freq.5x': '5× / semana',
      'swim.mod.bebes.title': 'Bebés',
      'swim.mod.bebes.desc': '6 meses–5 anos · 45 min · acompanhamento personalizado',
      'swim.mod.bebes.1x': '20.000 Kz',
      'swim.mod.bebes.2x': '30.000 Kz',
      'swim.mod.bebes.3x': '40.000 Kz',
      'swim.mod.bebes.4x': '60.000 Kz',
      'swim.mod.bebes.5x': '80.000 Kz',
      'swim.mod.especial.title': 'Especial — Crianças',
      'swim.mod.especial.desc': '2–14 anos · 60 min · sob recomendação médica quando aplicável',
      'swim.mod.especial.1x': '25.000 Kz',
      'swim.mod.especial.2x': '35.000 Kz',
      'swim.mod.especial.3x': '45.000 Kz',
      'swim.mod.especial.4x': '65.000 Kz',
      'swim.mod.especial.5x': '85.000 Kz',
      'swim.mod.hidro.title': 'Hidroginástica',
      'swim.mod.hidro.desc': 'Adultos e adolescentes · 60 min',
      'swim.mod.hidro.1x': '20.000 Kz',
      'swim.mod.hidro.2x': '30.000 Kz',
      'swim.mod.hidro.3x': '40.000 Kz',
      'swim.mod.hidro.4x': '60.000 Kz',
      'swim.mod.hidro.5x': '80.000 Kz',
      'swim.mod.natacao699.title': 'Natação — 6 aos 99 anos',
      'swim.mod.natacao699.desc': 'Crianças a partir dos 6 anos, adolescentes e adultos · 60 min',
      'swim.mod.natacao699.1x': '15.000 Kz',
      'swim.mod.natacao699.2x': '25.000 Kz',
      'swim.mod.natacao699.3x': '35.000 Kz',
      'swim.mod.natacao699.4x': '45.000 Kz',
      'swim.mod.natacao699.5x': '55.000 Kz',
      'inscricao.opt.mod.natacao699': 'Natação 6–99 anos (60 min)',
      'inscricao.opt.mod.especial': 'Especial — Crianças (2–14 anos · 60 min)',
      'inscricao.opt.freq.1x': '1× por semana',
      'inscricao.opt.freq.2x': '2× por semana',
      'inscricao.opt.freq.3x': '3× por semana',
      'inscricao.opt.freq.4x': '4× por semana',
      'inscricao.opt.freq.5x': '5× por semana',
      'natacao.plans.desc': 'Inscrição na escola: 10.500 Kz (única). Escolha o módulo e a frequência (1× a 5× por semana). Desconto de 20% a partir do 3.º membro da mesma família.',
      'natacao.hours.desc': 'Segunda, quarta e sexta: 06h00–19h00. Terça e quinta: acordar com o professor. Em acordo, as aulas podem prolongar-se até às 20h00.',
      'natacao.hours.monVal': '06h00 – 19h00',
      'natacao.hours.tueVal': 'Acordar com o professor',
      'natacao.hours.wedVal': '06h00 – 19h00',
      'natacao.hours.thuVal': 'Acordar com o professor',
      'natacao.hours.friVal': '06h00 – 19h00',
      'natacao.hours.note': 'Por acordo com o professor, as aulas podem prolongar-se até às 20h00.'
    };
    const priceMapEn = {
      'swim.freq.1x': '1× / week',
      'swim.freq.2x': '2× / week',
      'swim.freq.3x': '3× / week',
      'swim.freq.4x': '4× / week',
      'swim.freq.5x': '5× / week',
      'swim.mod.bebes.title': 'Babies',
      'swim.mod.bebes.desc': '6 months–5 years · 45 min · personal coaching',
      'swim.mod.bebes.1x': '20,000 Kz',
      'swim.mod.bebes.2x': '30,000 Kz',
      'swim.mod.bebes.3x': '40,000 Kz',
      'swim.mod.bebes.4x': '60,000 Kz',
      'swim.mod.bebes.5x': '80,000 Kz',
      'swim.mod.especial.title': 'Special — Children',
      'swim.mod.especial.desc': '2–14 years · 60 min · medical recommendation when applicable',
      'swim.mod.especial.1x': '25,000 Kz',
      'swim.mod.especial.2x': '35,000 Kz',
      'swim.mod.especial.3x': '45,000 Kz',
      'swim.mod.especial.4x': '65,000 Kz',
      'swim.mod.especial.5x': '85,000 Kz',
      'swim.mod.hidro.title': 'Aqua aerobics',
      'swim.mod.hidro.desc': 'Adults and teens · 60 min',
      'swim.mod.hidro.1x': '20,000 Kz',
      'swim.mod.hidro.2x': '30,000 Kz',
      'swim.mod.hidro.3x': '40,000 Kz',
      'swim.mod.hidro.4x': '60,000 Kz',
      'swim.mod.hidro.5x': '80,000 Kz',
      'swim.mod.natacao699.title': 'Swimming — ages 6 to 99',
      'swim.mod.natacao699.desc': 'Children from 6, teens and adults · 60 min',
      'swim.mod.natacao699.1x': '15,000 Kz',
      'swim.mod.natacao699.2x': '25,000 Kz',
      'swim.mod.natacao699.3x': '35,000 Kz',
      'swim.mod.natacao699.4x': '45,000 Kz',
      'swim.mod.natacao699.5x': '55,000 Kz',
      'inscricao.opt.mod.natacao699': 'Swimming ages 6–99 (60 min)',
      'inscricao.opt.mod.especial': 'Special — Children (2–14 years · 60 min)',
      'inscricao.opt.freq.1x': '1× per week',
      'inscricao.opt.freq.2x': '2× per week',
      'inscricao.opt.freq.3x': '3× per week',
      'inscricao.opt.freq.4x': '4× per week',
      'inscricao.opt.freq.5x': '5× per week',
      'natacao.plans.desc': 'School registration: 10,500 Kz (one-time). Choose module and frequency (1× to 5× per week). 20% off from the 3rd family member.'
    };
    Object.assign(texts.pt, priceMapPt);
    if (texts.en) Object.assign(texts.en, priceMapEn);

    markDirty();
    renderProducts();
    if (typeof renderTexts === 'function') {
      try { renderTexts(); } catch (e) {}
    }
    toast(`Actualizado: ${nProd} planos + textos (1×–5× apenas). Clique «Publicar no website».`);
  }

  // Immediate apply — no confirmation. The button exists precisely to force
  // the latest values from source code into the local draft after a deploy.
  $('#applySwimAgeUpdateBtn')?.addEventListener('click', () => {
    applySwimAgeFreqUpdate();
  });
  $('#reloadTextsFromCodeBtn')?.addEventListener('click', () => {
    applySwimAgeFreqUpdate();
  });

  function renderProducts() {
    const list = $('#prodList');
    if (!list) return;
    const sorted = products.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const byGroup = {};
    sorted.forEach(p => {
      const g = productGroupKey(p);
      (byGroup[g] = byGroup[g] || []).push(p);
    });

    const filter = (window._prodFilter || 'all');
    let html = '';
    PRODUCT_GROUPS.forEach(g => {
      const items = byGroup[g.key] || [];
      if (!items.length) return;
      if (filter === 'ginasio' && !g.key.startsWith('gym')) return;
      if (filter === 'natacao' && !g.key.startsWith('swim')) return;
      if (filter === 'ferias' && g.key !== 'swim-ferias') return;
      if (filter === 'mensal' && !['swim-adult', 'swim-bebes', 'swim-especial', 'swim-hidro', 'gym-plans'].includes(g.key)) return;

      html += `<div class="prod-group"><h4 class="prod-group-title">${escapeHtml(g.title)} <span class="prod-group-count">${items.length}</span></h4>`;
      html += items.map(p => `
        <div class="prod-card ${p.active === false ? 'prod-inactive' : ''}">
          <h3>${escapeHtml(p.name)} ${p.featured ? '★' : ''}</h3>
          <div class="meta">${Number(p.price).toLocaleString('pt')} Kz · ${escapeHtml(p.period || '—')}${p.active === false ? ' · <em>inactivo</em>' : ''}</div>
          <div class="actions">
            <button type="button" data-edit="${escapeHtml(p.id)}">Editar</button>
            <button type="button" class="danger" data-del="${escapeHtml(p.id)}">Apagar</button>
          </div>
        </div>
      `).join('');
      html += '</div>';
    });

    list.innerHTML = html || '<p style="color:#666;font-size:0.9rem">Nenhum plano neste filtro.</p>';
    list.querySelectorAll('[data-edit]').forEach(btn => {
      btn.addEventListener('click', () => openProductModal(btn.dataset.edit));
    });
    list.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!(await adminConfirm('Apagar este plano?', {
          title: 'Apagar plano', confirmLabel: 'Apagar', danger: true
        }))) return;
        products = products.filter(x => x.id !== btn.dataset.del);
        markDirty();
        renderProducts();
      });
    });
  }

  function openProductModal(id) {
    editingId = id || null;
    const p = id ? products.find(x => x.id === id) : null;
    $('#prodModalTitle').textContent = p ? 'Editar plano' : 'Novo plano';
    $('#fName').value = p?.name || '';
    $('#fNameEn').value = p?.name_en || '';
    $('#fCategory').value = p?.category || 'ginasio';
    $('#fPrice').value = p?.price ?? '';
    const periodEl = $('#fPeriod');
    if (periodEl) {
      const per = p?.period || 'mensal';
      if (periodEl.tagName === 'SELECT') {
        periodEl.value = ['mensal', 'única', 'pacote', 'cartão'].includes(per) ? per : 'mensal';
      } else {
        periodEl.value = per;
      }
    }
    $('#fDesc').value = p?.description || '';
    $('#fDescEn').value = p?.description_en || '';
    $('#fFeatures').value = (p?.features || []).join('\n');
    $('#fFeatured').checked = !!p?.featured;
    $('#fActive').checked = p ? p.active !== false : true;
    $('#prodModal').classList.add('open');
  }
  $('#closeProdModal')?.addEventListener('click', () => $('#prodModal').classList.remove('open'));
  $('#addProductBtn')?.addEventListener('click', () => openProductModal(null));
  $('#saveProdBtn')?.addEventListener('click', () => {
    const name = $('#fName').value.trim();
    if (!name) return toast('Nome obrigatório');
    const data = {
      id: editingId || ('p-' + Date.now()),
      name,
      name_en: $('#fNameEn').value.trim(),
      category: $('#fCategory').value,
      price: Number($('#fPrice').value) || 0,
      currency: 'KZ',
      period: $('#fPeriod').value.trim() || 'mensal',
      description: $('#fDesc').value.trim(),
      description_en: $('#fDescEn').value.trim(),
      features: $('#fFeatures').value.split('\n').map(s => s.trim()).filter(Boolean),
      features_en: [],
      image: '',
      featured: $('#fFeatured').checked,
      active: $('#fActive').checked,
      order: editingId ? (products.find(x => x.id === editingId)?.order || 99) : 99
    };
    if (editingId) {
      const idx = products.findIndex(x => x.id === editingId);
      if (idx >= 0) products[idx] = Object.assign({}, products[idx], data);
    } else {
      products.push(data);
    }
    markDirty();
    $('#prodModal').classList.remove('open');
    renderProducts();
    toast('Plano actualizado (ainda rascunho — publique para o site)');
  });

  // —— Images ——
  function renderImageSlots() {
    const el = $('#imgSlots');
    if (!el) return;
    el.innerHTML = SITE_IMAGE_SLOTS.map(slot => {
      const url = images[slot.key] || '';
      const picking = pendingSlotKey === slot.key;
      return `
        <div class="img-slot" data-key="${slot.key}" style="${picking ? 'outline:2px solid #c45c26;outline-offset:2px' : ''}">
          <strong style="font-size:0.85rem">${slot.label}${picking ? ' — toque numa foto da biblioteca ↓' : ''}</strong>
          ${url ? `<img src="${url}" alt="">` : '<div style="height:80px;background:#eee;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#999;font-size:0.8rem">Sem imagem</div>'}
          <div class="slot-actions">
            <button type="button" data-upload="${slot.key}">Carregar</button>
            <button type="button" data-pick="${slot.key}">Da biblioteca</button>
            <button type="button" data-clear="${slot.key}">Original</button>
          </div>
        </div>`;
    }).join('');
    el.querySelectorAll('[data-upload]').forEach(btn => {
      btn.addEventListener('click', () => {
        pendingSlotKey = null;
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          toast('A carregar…');
          try {
            const url = await uploadToCloudinary(file);
            images[btn.dataset.upload] = url;
            mediaLibrary.unshift({ url, name: file.name, at: Date.now() });
            markDirty();
            localStorage.setItem(LS.media, JSON.stringify(mediaLibrary));
            renderImageSlots();
            renderMediaLibrary();
            toast('Imagem carregada — publique para todos verem');
          } catch (err) {
            toast('Erro no upload: ' + (err.message || err));
          }
        };
        input.click();
      });
    });
    el.querySelectorAll('[data-pick]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!mediaLibrary.length) {
          toast('Biblioteca vazia — carregue fotos primeiro');
          return;
        }
        pendingSlotKey = btn.dataset.pick;
        renderImageSlots();
        renderMediaLibrary();
        toast('Toque numa foto da biblioteca para atribuir');
        const lib = $('#mediaLibrary');
        if (lib) lib.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
    el.querySelectorAll('[data-clear]').forEach(btn => {
      btn.addEventListener('click', () => {
        delete images[btn.dataset.clear];
        markDirty();
        renderImageSlots();
      });
    });
  }

  function renderMediaLibrary() {
    const el = $('#mediaLibrary');
    if (!el) return;
    const picking = !!pendingSlotKey;
    el.innerHTML = mediaLibrary.map((m, i) => `
      <div style="position:relative;cursor:${picking ? 'pointer' : 'default'}" data-use="${i}" title="${picking ? 'Usar neste slot' : m.name || ''}">
        <img src="${m.url}" alt="" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;${picking ? 'box-shadow:0 0 0 2px #c45c26' : ''}">
        <button type="button" data-rm="${i}" style="position:absolute;top:2px;right:2px;width:22px;height:22px;border:none;border-radius:50%;background:rgba(0,0,0,0.6);color:#fff;font-size:12px;cursor:pointer">×</button>
      </div>
    `).join('');
    el.querySelectorAll('[data-use]').forEach(wrap => {
      wrap.addEventListener('click', (e) => {
        if (e.target.closest('[data-rm]')) return;
        if (!pendingSlotKey) return;
        const m = mediaLibrary[Number(wrap.dataset.use)];
        if (!m) return;
        images[pendingSlotKey] = m.url;
        pendingSlotKey = null;
        markDirty();
        renderImageSlots();
        renderMediaLibrary();
        toast('Imagem atribuída — publique para todos verem');
      });
    });
    el.querySelectorAll('[data-rm]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        mediaLibrary.splice(Number(btn.dataset.rm), 1);
        localStorage.setItem(LS.media, JSON.stringify(mediaLibrary));
        renderMediaLibrary();
      });
    });
  }

  const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // ~12 MB soft limit

  function setUploadStatus(msg) {
    const el = $('#uploadStatus');
    if (el) el.textContent = msg || '';
  }

  async function ingestFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f && f.type && f.type.startsWith('image/'));
    if (!files.length) {
      toast('Seleccione ficheiros de imagem (JPG, PNG, WebP…)');
      return;
    }
    let ok = 0;
    let fail = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > MAX_IMAGE_BYTES) {
        toast(file.name + ' é demasiado grande (máx. ~12 MB)');
        fail++;
        continue;
      }
      setUploadStatus(`A carregar ${i + 1}/${files.length}: ${file.name}…`);
      toast(`A carregar ${i + 1}/${files.length}…`);
      try {
        const url = await uploadToCloudinary(file);
        mediaLibrary.unshift({ url, name: file.name, at: Date.now() });
        localStorage.setItem(LS.media, JSON.stringify(mediaLibrary));
        ok++;
        renderMediaLibrary();
      } catch (err) {
        fail++;
        console.error('Upload failed', file.name, err);
        toast('Erro: ' + file.name + ' — ' + (err.message || err));
      }
    }
    setUploadStatus(
      ok
        ? `${ok} imagem(ns) na biblioteca${fail ? ` · ${fail} falhou(aram)` : ''}. Atribua aos slots e publique.`
        : (fail ? 'Nenhuma imagem carregada. Verifique o preset Cloudinary ou tente de novo.' : '')
    );
    if (ok) toast(ok === 1 ? 'Imagem adicionada à biblioteca' : ok + ' imagens adicionadas à biblioteca');
  }

  const mediaInput = $('#mediaUpload');
  const uploadZone = $('#uploadZone');
  const mediaUploadBtn = $('#mediaUploadBtn');

  mediaInput?.addEventListener('change', async (e) => {
    await ingestFiles(e.target.files);
    e.target.value = '';
  });

  mediaUploadBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    mediaInput?.click();
  });

  uploadZone?.addEventListener('click', (e) => {
    if (e.target === mediaUploadBtn || mediaUploadBtn?.contains(e.target)) return;
    mediaInput?.click();
  });

  uploadZone?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      mediaInput?.click();
    }
  });

  ;['dragenter', 'dragover'].forEach(ev => {
    uploadZone?.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      uploadZone.classList.add('dragover');
    });
  });
  ;['dragleave', 'drop'].forEach(ev => {
    uploadZone?.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      uploadZone.classList.remove('dragover');
    });
  });
  uploadZone?.addEventListener('drop', async (e) => {
    const dt = e.dataTransfer;
    if (dt?.files?.length) await ingestFiles(dt.files);
  });

  async function uploadToCloudinary(file) {
    const isPdf = (file && (/\.pdf$/i.test(file.name || '') || file.type === 'application/pdf'));
    // PDFs must go through /raw/upload (or /auto); /image/upload often rejects them
    // and even when accepted, serving via /image/upload returns 401.
    const resourceType = isPdf ? 'raw' : 'image';

    async function post(withFolder) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('upload_preset', UPLOAD_PRESET);
      if (withFolder) fd.append('folder', CATALOG_FOLDER);
      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resourceType}/upload`,
        { method: 'POST', body: fd }
      );
      const data = await res.json().catch(() => ({}));
      return { res, data };
    }

    // Try with folder first; some unsigned presets reject folder overrides
    let { res, data } = await post(true);
    if (!res.ok) {
      const msg = (data.error && data.error.message) || data.message || '';
      if (/folder|preset|not allowed|invalid/i.test(String(msg))) {
        ({ res, data } = await post(false));
      }
    }
    // Fallback: try auto resource type if image/raw failed (e.g. HEIC, odd MIME)
    if (!res.ok && resourceType !== 'auto') {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('upload_preset', UPLOAD_PRESET);
      fd.append('folder', CATALOG_FOLDER);
      try {
        const autoRes = await fetch(
          `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/auto/upload`,
          { method: 'POST', body: fd }
        );
        const autoData = await autoRes.json().catch(() => ({}));
        if (autoRes.ok && autoData.secure_url) {
          return autoData.secure_url;
        }
      } catch (_) { /* ignore auto fallback errors */ }
    }
    if (!res.ok) {
      const msg = data.error?.message || data.message || res.statusText || 'upload failed';
      throw new Error(msg);
    }
    if (!data.secure_url) throw new Error('Resposta Cloudinary sem URL');
    return data.secure_url;
  }

  // —— Texts (grouped; published via catalog) ——
  const TEXT_GROUPS = [
    {
      title: 'Início — Hero',
      keys: [
        { key: 'hero.eyebrow', label: 'Eyebrow', rows: 1 },
        { key: 'hero.title', label: 'Título (use Enter para quebra de linha)', rows: 2 },
        { key: 'hero.sub', label: 'Subtítulo', rows: 2 },
        { key: 'hero.cta1', label: 'Botão 1', rows: 1 },
        { key: 'hero.cta2', label: 'Botão 2', rows: 1 }
      ]
    },
    {
      title: 'Início — Sobre nós',
      keys: [
        { key: 'intro.eyebrow', label: 'Eyebrow', rows: 1 },
        { key: 'intro.title', label: 'Título', rows: 1 },
        { key: 'intro.desc', label: 'Descrição', rows: 3 },
        { key: 'intro.f1', label: 'Ponto 1', rows: 1 },
        { key: 'intro.f2', label: 'Ponto 2', rows: 1 },
        { key: 'intro.f3', label: 'Ponto 3', rows: 1 },
        { key: 'intro.f4', label: 'Ponto 4', rows: 1 },
        { key: 'intro.f5', label: 'Ponto 5', rows: 1 },
        { key: 'intro.cta', label: 'Botão', rows: 1 }
      ]
    },
    {
      title: 'Início — Serviços',
      keys: [
        { key: 'services.eyebrow', label: 'Eyebrow', rows: 1 },
        { key: 'services.title', label: 'Título', rows: 1 },
        { key: 'services.desc', label: 'Descrição', rows: 2 },
        { key: 'services.gymTitle', label: 'Ginásio — título', rows: 1 },
        { key: 'services.gymText', label: 'Ginásio — texto', rows: 3 },
        { key: 'services.gymCta', label: 'Ginásio — botão', rows: 1 },
        { key: 'services.swimTitle', label: 'Natação — título', rows: 1 },
        { key: 'services.swimText', label: 'Natação — texto', rows: 3 },
        { key: 'services.swimCta', label: 'Natação — botão', rows: 1 }
      ]
    },
    {
      title: 'Início — O ginásio (cards)',
      keys: [
        { key: 'home.gym.eyebrow', label: 'Eyebrow', rows: 1 },
        { key: 'home.gym.title', label: 'Título', rows: 1 },
        { key: 'home.gym.desc', label: 'Descrição', rows: 3 },
        { key: 'home.gym.trainer.label', label: 'PT Garcia — etiqueta', rows: 1 },
        { key: 'home.gym.trainer.title', label: 'PT Garcia — título', rows: 1 },
        { key: 'home.gym.trainer.text', label: 'PT Garcia — texto', rows: 3 },
        { key: 'home.gym.legs.label', label: 'Pernas — etiqueta', rows: 1 },
        { key: 'home.gym.legs.title', label: 'Pernas — título', rows: 1 },
        { key: 'home.gym.legs.text', label: 'Pernas — texto', rows: 3 },
        { key: 'home.gym.chest.label', label: 'Peito — etiqueta', rows: 1 },
        { key: 'home.gym.chest.title', label: 'Peito — título', rows: 1 },
        { key: 'home.gym.chest.text', label: 'Peito — texto', rows: 3 },
        { key: 'home.gym.core.label', label: 'Core — etiqueta', rows: 1 },
        { key: 'home.gym.core.title', label: 'Core — título', rows: 1 },
        { key: 'home.gym.core.text', label: 'Core — texto', rows: 3 },
        { key: 'home.gym.dumbbells.label', label: 'Halteres — etiqueta', rows: 1 },
        { key: 'home.gym.dumbbells.title', label: 'Halteres — título', rows: 1 },
        { key: 'home.gym.dumbbells.text', label: 'Halteres — texto', rows: 3 },
        { key: 'home.gym.treadmill.label', label: 'Tapetes — etiqueta', rows: 1 },
        { key: 'home.gym.treadmill.title', label: 'Tapetes — título', rows: 1 },
        { key: 'home.gym.treadmill.text', label: 'Tapetes — texto', rows: 3 },
        { key: 'home.gym.spinning.label', label: 'Spinning — etiqueta', rows: 1 },
        { key: 'home.gym.spinning.title', label: 'Spinning — título', rows: 1 },
        { key: 'home.gym.spinning.text', label: 'Spinning — texto', rows: 3 },
        { key: 'home.gym.glutes.label', label: 'Glúteos — etiqueta', rows: 1 },
        { key: 'home.gym.glutes.title', label: 'Glúteos — título', rows: 1 },
        { key: 'home.gym.glutes.text', label: 'Glúteos — texto', rows: 3 },
        { key: 'home.gym.racks.label', label: 'Racks — etiqueta', rows: 1 },
        { key: 'home.gym.racks.title', label: 'Racks — título', rows: 1 },
        { key: 'home.gym.racks.text', label: 'Racks — texto', rows: 3 },
      ]
    },
    {
      title: 'Início — Escola de natação (cards)',
      keys: [
        { key: 'home.pool.eyebrow', label: 'Eyebrow', rows: 1 },
        { key: 'home.pool.title', label: 'Título', rows: 1 },
        { key: 'home.pool.desc', label: 'Descrição', rows: 3 },
        { key: 'home.pool.coach.label', label: 'Monitor — etiqueta', rows: 1 },
        { key: 'home.pool.coach.title', label: 'Monitor — título', rows: 1 },
        { key: 'home.pool.coach.text', label: 'Monitor — texto', rows: 3 },
        { key: 'home.pool.heated.label', label: 'Piscina aquecida — etiqueta', rows: 1 },
        { key: 'home.pool.heated.title', label: 'Piscina aquecida — título', rows: 1 },
        { key: 'home.pool.heated.text', label: 'Piscina aquecida — texto', rows: 3 },
        { key: 'home.pool.gear.label', label: 'Material — etiqueta', rows: 1 },
        { key: 'home.pool.gear.title', label: 'Material — título', rows: 1 },
        { key: 'home.pool.gear.text', label: 'Material — texto', rows: 3 },
        { key: 'home.pool.method.label', label: 'Turmas — etiqueta', rows: 1 },
        { key: 'home.pool.method.title', label: 'Turmas — título', rows: 1 },
        { key: 'home.pool.method.text', label: 'Turmas — texto', rows: 3 },
        { key: 'home.pool.lockers.label', label: 'Balneários — etiqueta', rows: 1 },
        { key: 'home.pool.lockers.title', label: 'Balneários — título', rows: 1 },
        { key: 'home.pool.lockers.text', label: 'Balneários — texto', rows: 3 },
        { key: 'home.pool.bring.label', label: 'Material aluno — etiqueta', rows: 1 },
        { key: 'home.pool.bring.title', label: 'Material aluno — título', rows: 1 },
        { key: 'home.pool.bring.text', label: 'Material aluno — texto', rows: 3 },
        { key: 'home.pool.water.label', label: 'Água — etiqueta', rows: 1 },
        { key: 'home.pool.water.title', label: 'Água — título', rows: 1 },
        { key: 'home.pool.water.text', label: 'Água — texto', rows: 3 },
        { key: 'home.pool.office.label', label: 'Gabinete — etiqueta', rows: 1 },
        { key: 'home.pool.office.title', label: 'Gabinete — título', rows: 1 },
        { key: 'home.pool.office.text', label: 'Gabinete — texto', rows: 3 },
        { key: 'home.pool.patio.label', label: 'Pátio — etiqueta', rows: 1 },
        { key: 'home.pool.patio.title', label: 'Pátio — título', rows: 1 },
        { key: 'home.pool.patio.text', label: 'Pátio — texto', rows: 3 },
      ]
    },
    {
      title: 'Início — Planos (teaser)',
      keys: [
        { key: 'plans.eyebrow', label: 'Eyebrow', rows: 1 },
        { key: 'plans.title', label: 'Título', rows: 1 },
        { key: 'plans.desc', label: 'Descrição', rows: 2 },
        { key: 'plans.cta', label: 'Botão', rows: 1 }
      ]
    },
    {
      title: 'Início — CTA final',
      keys: [
        { key: 'cta.title', label: 'Título', rows: 1 },
        { key: 'cta.desc', label: 'Texto', rows: 2 },
        { key: 'cta.btn', label: 'Botão', rows: 1 }
      ]
    },
    {
      title: 'Início — Localização & rodapé',
      keys: [
        { key: 'loc.eyebrow', label: 'Local — eyebrow', rows: 1 },
        { key: 'loc.title', label: 'Local — título', rows: 1 },
        { key: 'loc.addressTitle', label: 'Bloco morada — título', rows: 1 },
        { key: 'loc.addressBody', label: 'Bloco morada — texto', rows: 2 },
        { key: 'loc.hoursTitle', label: 'Bloco horário — título', rows: 1 },
        { key: 'loc.hoursBody', label: 'Bloco horário — texto (Ginásio + Natação, HTML)', rows: 5 },
        { key: 'loc.contactTitle', label: 'Bloco contacto — título', rows: 1 },
        { key: 'loc.contactBody', label: 'Bloco contacto — texto (sem links)', rows: 4 },
        { key: 'footer.newsletter', label: 'Newsletter — etiqueta', rows: 1 },
        { key: 'footer.subscribe', label: 'Newsletter — botão', rows: 1 },
        { key: 'footer.note', label: 'Newsletter — nota', rows: 2 }
      ]
    },
    {
      title: 'Página Ginásio',
      keys: [
        { key: 'ginasio.hero.eyebrow', label: 'Hero — eyebrow', rows: 1 },
        { key: 'ginasio.hero.title', label: 'Hero — título', rows: 1 },
        { key: 'ginasio.hero.sub', label: 'Hero — subtítulo', rows: 2 },
        { key: 'ginasio.equip.eyebrow', label: 'Equipamento — eyebrow', rows: 1 },
        { key: 'ginasio.equip.title', label: 'Equipamento — título', rows: 1 },
        { key: 'ginasio.equip.desc', label: 'Equipamento — descrição', rows: 2 },
        { key: 'ginasio.plans.eyebrow', label: 'Planos — eyebrow', rows: 1 },
        { key: 'ginasio.plans.title', label: 'Planos — título', rows: 1 },
        { key: 'ginasio.plans.desc', label: 'Planos — descrição', rows: 2 },
        { key: 'ginasio.hours.eyebrow', label: 'Horário — eyebrow', rows: 1 },
        { key: 'ginasio.hours.title', label: 'Horário — título', rows: 1 },
        { key: 'ginasio.hours.morning', label: 'Horário — Manhã (rótulo)', rows: 1 },
        { key: 'ginasio.hours.morningVal', label: 'Horário — Manhã (valor)', rows: 1 },
        { key: 'ginasio.hours.afternoon', label: 'Horário — Tarde (rótulo)', rows: 1 },
        { key: 'ginasio.hours.afternoonVal', label: 'Horário — Tarde (valor)', rows: 1 },
        { key: 'ginasio.hours.saturday', label: 'Horário — Sábados (rótulo)', rows: 1 },
        { key: 'ginasio.hours.saturdayVal', label: 'Horário — Sábados (valor)', rows: 1 },
        { key: 'ginasio.hours.sunday', label: 'Horário — Domingos (rótulo)', rows: 1 },
        { key: 'ginasio.hours.sundayVal', label: 'Horário — Domingos (valor)', rows: 1 },
        { key: 'ginasio.hours.extras', label: 'Horário — nota extras', rows: 2 },
        { key: 'ginasio.cta.title', label: 'CTA — título', rows: 1 },
        { key: 'ginasio.cta.desc', label: 'CTA — texto', rows: 2 },
        { key: 'ginasio.cta.btn', label: 'CTA — botão', rows: 1 }
      ]
    },
    {
      title: 'Página Natação',
      keys: [
        { key: 'natacao.hero.eyebrow', label: 'Hero — eyebrow', rows: 1 },
        { key: 'natacao.hero.title', label: 'Hero — título', rows: 1 },
        { key: 'natacao.hero.sub', label: 'Hero — subtítulo', rows: 3 },
        { key: 'natacao.inst.eyebrow', label: 'Instalações — eyebrow', rows: 1 },
        { key: 'natacao.inst.title', label: 'Instalações — título', rows: 1 },
        { key: 'natacao.inst.desc', label: 'Instalações — descrição', rows: 2 },
        { key: 'natacao.team.eyebrow', label: 'Equipa — eyebrow', rows: 1 },
        { key: 'natacao.team.title', label: 'Equipa — título', rows: 1 },
        { key: 'natacao.plans.eyebrow', label: 'Mensalidades — eyebrow', rows: 1 },
        { key: 'natacao.plans.title', label: 'Mensalidades — título', rows: 1 },
        { key: 'natacao.ferias.eyebrow', label: 'Férias — eyebrow', rows: 1 },
        { key: 'natacao.ferias.title', label: 'Férias — título', rows: 1 },
        { key: 'natacao.cta.title', label: 'CTA — título', rows: 1 },
        { key: 'natacao.cta.desc', label: 'CTA — texto (documentos / inscrição)', rows: 3 },
        { key: 'natacao.cta.btn', label: 'CTA — botão', rows: 1 }
      ]
    },
    {
      title: 'Página Planos',
      keys: [
        { key: 'planos.hero.eyebrow', label: 'Hero — eyebrow', rows: 1 },
        { key: 'planos.hero.title', label: 'Hero — título', rows: 1 },
        { key: 'planos.hero.desc', label: 'Hero — descrição', rows: 2 },
        { key: 'planos.gym.eyebrow', label: 'Ginásio — eyebrow', rows: 1 },
        { key: 'planos.gym.title', label: 'Ginásio — título', rows: 1 },
        { key: 'planos.swim.eyebrow', label: 'Natação — eyebrow', rows: 1 },
        { key: 'planos.swim.title', label: 'Natação — título', rows: 1 },
        { key: 'planos.monthly.eyebrow', label: 'Mensalidades — eyebrow', rows: 1 },
        { key: 'planos.monthly.title', label: 'Mensalidades — título', rows: 1 },
        { key: 'planos.ferias.eyebrow', label: 'Férias — eyebrow', rows: 1 },
        { key: 'planos.ferias.title', label: 'Férias — título', rows: 1 },
        { key: 'planos.info.eyebrow', label: 'Info — eyebrow', rows: 1 },
        { key: 'planos.info.title', label: 'Info — título', rows: 1 },
        { key: 'planos.info.gymFee', label: 'Info — inscrição ginásio', rows: 3 },
        { key: 'planos.info.swimFee', label: 'Info — inscrição natação', rows: 1 },
        { key: 'planos.info.docsTitle', label: 'Info — documentos (título)', rows: 1 },
        { key: 'planos.info.docs', label: 'Info — documentos (lista, uma por linha)', rows: 3 },
        { key: 'planos.info.transferTitle', label: 'Info — transferências (título)', rows: 1 },
        { key: 'planos.info.transfer', label: 'Info — transferências (lista, uma por linha)', rows: 3 },
        { key: 'planos.info.note', label: 'Info — nota final', rows: 2 },
        { key: 'planos.gym.desc', label: 'Ginásio — descrição', rows: 2 },
        { key: 'planos.swim.desc', label: 'Natação — descrição', rows: 2 },
        { key: 'planos.monthly.desc', label: 'Mensalidades — descrição', rows: 2 },
        { key: 'planos.cta.title', label: 'CTA — título', rows: 1 },
        { key: 'planos.cta.desc', label: 'CTA — texto', rows: 2 },
        { key: 'planos.cta.btn', label: 'CTA — botão', rows: 1 }
      ]
    },
    {
      title: 'Página Contacto',
      keys: [
        { key: 'contacto.hero.eyebrow', label: 'Hero — eyebrow', rows: 1 },
        { key: 'contacto.hero.title', label: 'Hero — título', rows: 1 },
        { key: 'contacto.hero.desc', label: 'Hero — descrição', rows: 2 },
        { key: 'contacto.form.title', label: 'Formulário — título', rows: 1 },
        { key: 'contacto.form.desc', label: 'Formulário — descrição', rows: 2 },
        { key: 'contacto.label.name', label: 'Etiqueta — Nome', rows: 1 },
        { key: 'contacto.label.phone', label: 'Etiqueta — Telefone', rows: 1 },
        { key: 'contacto.label.email', label: 'Etiqueta — Email', rows: 1 },
        { key: 'contacto.label.subject', label: 'Etiqueta — Assunto', rows: 1 },
        { key: 'contacto.label.prefer', label: 'Etiqueta — Preferência contacto', rows: 1 },
        { key: 'contacto.label.message', label: 'Etiqueta — Mensagem', rows: 1 },
        { key: 'contacto.submit', label: 'Botão enviar', rows: 1 },
        { key: 'contacto.success.title', label: 'Sucesso — título', rows: 1 },
        { key: 'contacto.success.desc', label: 'Sucesso — texto', rows: 2 }
      ]
    },

    {
      title: 'Natação — grelhas de preços',
      keys: [
        { key: 'swim.freq.1x', label: 'Frequência 1×', rows: 1 },
        { key: 'swim.freq.2x', label: 'Frequência 2×', rows: 1 },
        { key: 'swim.freq.3x', label: 'Frequência 3×', rows: 1 },
        { key: 'swim.freq.4x', label: 'Frequência 4×', rows: 1 },
        { key: 'swim.freq.5x', label: 'Frequência 5×', rows: 1 },
        { key: 'swim.mod.bebes.title', label: 'Bebés — título', rows: 1 },
        { key: 'swim.mod.bebes.desc', label: 'Bebés — descrição', rows: 2 },
        { key: 'swim.mod.bebes.1x', label: 'Bebés — preço 1×', rows: 1 },
        { key: 'swim.mod.bebes.2x', label: 'Bebés — preço 2×', rows: 1 },
        { key: 'swim.mod.bebes.3x', label: 'Bebés — preço 3×', rows: 1 },
        { key: 'swim.mod.bebes.4x', label: 'Bebés — preço 4×', rows: 1 },
        { key: 'swim.mod.bebes.5x', label: 'Bebés — preço 5×', rows: 1 },
        { key: 'swim.mod.especial.title', label: 'Especial — Crianças — título', rows: 1 },
        { key: 'swim.mod.especial.desc', label: 'Especial — descrição (2–14 anos)', rows: 2 },
        { key: 'swim.mod.especial.1x', label: 'Especial — preço 1×', rows: 1 },
        { key: 'swim.mod.especial.2x', label: 'Especial — preço 2×', rows: 1 },
        { key: 'swim.mod.especial.3x', label: 'Especial — preço 3×', rows: 1 },
        { key: 'swim.mod.especial.4x', label: 'Especial — preço 4×', rows: 1 },
        { key: 'swim.mod.especial.5x', label: 'Especial — preço 5×', rows: 1 },
        { key: 'swim.mod.hidro.title', label: 'Hidroginástica — título', rows: 1 },
        { key: 'swim.mod.hidro.desc', label: 'Hidroginástica — descrição', rows: 2 },
        { key: 'swim.mod.hidro.1x', label: 'Hidroginástica — preço 1×', rows: 1 },
        { key: 'swim.mod.hidro.2x', label: 'Hidroginástica — preço 2×', rows: 1 },
        { key: 'swim.mod.hidro.3x', label: 'Hidroginástica — preço 3×', rows: 1 },
        { key: 'swim.mod.hidro.4x', label: 'Hidroginástica — preço 4×', rows: 1 },
        { key: 'swim.mod.hidro.5x', label: 'Hidroginástica — preço 5×', rows: 1 },
        { key: 'swim.mod.natacao699.title', label: 'Natação 6–99 — título', rows: 1 },
        { key: 'swim.mod.natacao699.desc', label: 'Natação 6–99 — descrição', rows: 2 },
        { key: 'swim.mod.natacao699.1x', label: 'Natação 6–99 — preço 1×', rows: 1 },
        { key: 'swim.mod.natacao699.2x', label: 'Natação 6–99 — preço 2×', rows: 1 },
        { key: 'swim.mod.natacao699.3x', label: 'Natação 6–99 — preço 3×', rows: 1 },
        { key: 'swim.mod.natacao699.4x', label: 'Natação 6–99 — preço 4×', rows: 1 },
        { key: 'swim.mod.natacao699.5x', label: 'Natação 6–99 — preço 5×', rows: 1 },
        { key: 'swim.mod.hidroterapia.title', label: 'Hidroterapia — título', rows: 1 },
        { key: 'swim.mod.hidroterapia.desc', label: 'Hidroterapia — texto', rows: 3 },
        { key: 'swim.ferias.desc', label: 'Planos de férias — descrição (página Planos)', rows: 2 },
        { key: 'natacao.plans.desc', label: 'Natação página — descrição mensalidades', rows: 2 },
        { key: 'natacao.ferias.desc', label: 'Natação página — descrição férias', rows: 2 },
        { key: 'natacao.hours.eyebrow', label: 'Horário natação — eyebrow', rows: 1 },
        { key: 'natacao.hours.title', label: 'Horário natação — título', rows: 1 },
        { key: 'natacao.hours.desc', label: 'Horário natação — descrição', rows: 2 },
        { key: 'natacao.hours.mon', label: 'Horário — Segunda (rótulo)', rows: 1 },
        { key: 'natacao.hours.monVal', label: 'Horário — Segunda (valor)', rows: 1 },
        { key: 'natacao.hours.tue', label: 'Horário — Terça (rótulo)', rows: 1 },
        { key: 'natacao.hours.tueVal', label: 'Horário — Terça (valor)', rows: 1 },
        { key: 'natacao.hours.wed', label: 'Horário — Quarta (rótulo)', rows: 1 },
        { key: 'natacao.hours.wedVal', label: 'Horário — Quarta (valor)', rows: 1 },
        { key: 'natacao.hours.thu', label: 'Horário — Quinta (rótulo)', rows: 1 },
        { key: 'natacao.hours.thuVal', label: 'Horário — Quinta (valor)', rows: 1 },
        { key: 'natacao.hours.fri', label: 'Horário — Sexta (rótulo)', rows: 1 },
        { key: 'natacao.hours.friVal', label: 'Horário — Sexta (valor)', rows: 1 },
        { key: 'natacao.hours.note', label: 'Horário natação — nota (até 20h)', rows: 2 }
      ]
    },
    {
      title: 'Página Inscrição',
      keys: [
        { key: 'inscricao.hero.eyebrow', label: 'Hero — eyebrow', rows: 1 },
        { key: 'inscricao.hero.title', label: 'Hero — título', rows: 1 },
        { key: 'inscricao.hero.desc', label: 'Hero — descrição', rows: 2 },
        { key: 'inscricao.section.what', label: 'Secção — O que pretende', rows: 1 },
        { key: 'inscricao.label.area', label: 'Etiqueta — Área', rows: 1 },
        { key: 'inscricao.label.planGym', label: 'Etiqueta — Plano ginásio', rows: 1 },
        { key: 'inscricao.annual.title', label: 'Inscrição anual ginásio — título', rows: 1 },
        { key: 'inscricao.annual.help', label: 'Inscrição anual ginásio — ajuda', rows: 2 },
        { key: 'inscricao.swimFee.title', label: 'Inscrição natação — título', rows: 1 },
        { key: 'inscricao.swimFee.help', label: 'Inscrição natação — ajuda', rows: 2 },
        { key: 'inscricao.success.title', label: 'Sucesso — título', rows: 1 },
        { key: 'inscricao.success.desc', label: 'Sucesso — texto', rows: 2 },
        { key: 'inscricao.label.swimType', label: 'Etiqueta — tipo plano natação', rows: 1 },
        { key: 'inscricao.label.module', label: 'Etiqueta — módulo', rows: 1 },
        { key: 'inscricao.label.freq', label: 'Etiqueta — frequência', rows: 1 },
        { key: 'inscricao.label.schedGym', label: 'Etiqueta — horário ginásio', rows: 1 },
        { key: 'inscricao.label.schedSwim', label: 'Etiqueta — horário natação', rows: 1 },
        { key: 'inscricao.hint.schedGym', label: 'Dica — horário ginásio', rows: 1 },
        { key: 'inscricao.hint.schedSwim', label: 'Dica — horário natação', rows: 1 },
        { key: 'inscricao.label.package', label: 'Etiqueta — pacote férias', rows: 1 },
        { key: 'inscricao.label.extras', label: 'Etiqueta — extras ginásio', rows: 1 },
        { key: 'inscricao.opt.select', label: 'Opção — Seleccione…', rows: 1 },
        { key: 'inscricao.opt.unknown', label: 'Opção — Ainda não sei', rows: 1 },
        { key: 'inscricao.opt.moduleSelect', label: 'Opção — Seleccione o módulo', rows: 1 },
        { key: 'inscricao.opt.area.ginasio', label: 'Área — Ginásio', rows: 1 },
        { key: 'inscricao.opt.area.natacao', label: 'Área — Natação', rows: 1 },
        { key: 'inscricao.opt.area.ambos', label: 'Área — Ambos', rows: 1 },
        { key: 'inscricao.opt.swim.mensal', label: 'Tipo — Mensalidade', rows: 1 },
        { key: 'inscricao.opt.swim.ferias', label: 'Tipo — Férias', rows: 1 },
        { key: 'inscricao.opt.mod.bebes', label: 'Módulo — Bebés', rows: 1 },
        { key: 'inscricao.opt.mod.especial', label: 'Módulo — Especial (2–14)', rows: 1 },
        { key: 'inscricao.opt.mod.hidro', label: 'Módulo — Hidroginástica', rows: 1 },
        { key: 'inscricao.opt.mod.natacao699', label: 'Módulo — Natação 6–99', rows: 1 },
        { key: 'inscricao.opt.freq.1x', label: 'Freq. formulário — 1×', rows: 1 },
        { key: 'inscricao.opt.freq.2x', label: 'Freq. formulário — 2×', rows: 1 },
        { key: 'inscricao.opt.freq.3x', label: 'Freq. formulário — 3×', rows: 1 },
        { key: 'inscricao.opt.freq.4x', label: 'Freq. formulário — 4×', rows: 1 },
        { key: 'inscricao.opt.freq.5x', label: 'Freq. formulário — 5×', rows: 1 },
        { key: 'inscricao.opt.pkg.10', label: 'Pacote 10 aulas', rows: 1 },
        { key: 'inscricao.opt.pkg.15', label: 'Pacote 15 aulas', rows: 1 },
        { key: 'inscricao.opt.pkg.25', label: 'Pacote 25 aulas', rows: 1 }
      ]
    }
  ];

  function renderTexts() {
    const el = $('#textsForm');
    if (!el) return;
    const pt = texts.pt || {};
    const defaults = (window.DEFAULT_TEXTS && window.DEFAULT_TEXTS.pt) || {};
    el.innerHTML = TEXT_GROUPS.map(group => {
      const fields = group.keys.map(t => {
        const val = pt[t.key] != null && pt[t.key] !== '' ? pt[t.key] : (defaults[t.key] || '');
        const rows = t.rows || 2;
        return `
          <div class="form-row text-field" data-text-group-key="${t.key}">
            <label>${t.label} <span class="muted" style="font-weight:400;font-size:0.72rem">(${t.key})</span></label>
            <textarea data-text-key="${t.key}" rows="${rows}">${String(val).replace(/</g, '&lt;')}</textarea>
          </div>`;
      }).join('');
      return `
        <details class="text-group" open>
          <summary class="text-group-summary">${group.title}</summary>
          <div class="text-group-body">${fields}</div>
        </details>`;
    }).join('');
    el.querySelectorAll('[data-text-key]').forEach(ta => {
      const save = () => {
        if (!texts.pt) texts.pt = {};
        texts.pt[ta.dataset.textKey] = ta.value;
        markDirty();
      };
      ta.addEventListener('change', save);
      ta.addEventListener('input', save);
    });
  }

  // —— Publish ——
  async function publish() {
    if (!(await adminConfirm(
      'Publicar no website?\n\nActualiza planos, textos e imagens para todos os visitantes.',
      { title: 'Publicar', confirmLabel: 'Publicar' }
    ))) return;
    $$('[data-text-key]').forEach(ta => {
      if (!texts.pt) texts.pt = {};
      texts.pt[ta.dataset.textKey] = ta.value;
    });
    // Drop empty slots so we don't publish "" over a good image
    const imagesClean = {};
    Object.keys(images || {}).forEach(k => {
      if (images[k]) imagesClean[k] = images[k];
    });
    images = imagesClean;
    const catalog = {
      updatedAt: new Date().toISOString(),
      products, zones: [], texts, images: imagesClean
    };
    try {
      toast('A publicar…');
      const res = await fetchWithTimeout(PUBLISH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: getAdminPassword(),
          adminName: getAdminName(),
          catalog
        })
      }, WORKER_FETCH_MS);
      if (!res.ok) throw new Error(await res.text());
      syncLocalFromState();
      toast('Publicado no website — visitantes verão após refresh');
    } catch (err) {
      toast(
        isTimeoutError(err)
          ? 'Publicar: servidor não respondeu (rede?). Tente de novo.'
          : 'Erro ao publicar: ' + (err.message || err)
      );
    }
  }

  /** Drop unpublished local catalog edits and reload what is live on the site. */
  async function discardLocalDraft() {
    const dirty = localStorage.getItem(LS.dirty) === '1';
    if (!dirty) {
      toast('Não há rascunho local neste browser');
      return;
    }
    if (!(await adminConfirm(
      'Descartar rascunho local?\n\nAs alterações de planos, imagens ou textos deste browser (ainda não publicadas) serão apagadas. O site continua como está.',
      { title: 'Descartar rascunho', confirmLabel: 'Descartar', danger: true }
    ))) return;
    try {
      localStorage.removeItem(LS.dirty);
      localStorage.removeItem(LS.products);
      localStorage.removeItem(LS.texts);
      localStorage.removeItem(LS.images);
    } catch (e) {}
    await loadState();
    renderAll();
    toast('Rascunho descartado — a mostrar o que está no site');
  }

  $('#publishBtn')?.addEventListener('click', publish);
  $('#discardDraftBtn')?.addEventListener('click', discardLocalDraft);

  function renderAll() {
    renderProducts();
    renderImageSlots();
    renderMediaLibrary();
    renderTexts();
    renderInbox();
    renderContacts();
    renderNewsletters();
    renderClients();
  }

  // —— Install admin PWA ——
  let deferredInstallPrompt = null;

  function isAdminAppInstalled() {
    try {
      if (window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.navigator.standalone === true) return true; // iOS Safari
    } catch (e) {}
    return false;
  }

  function isIosDevice() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function updateInstallButton() {
    const btn = $('#installAdminAppBtn');
    if (!btn) return;
    if (isAdminAppInstalled()) {
      btn.classList.add('is-installed');
      const label = btn.querySelector('.nav-label');
      if (label) label.textContent = 'App instalada';
      btn.title = 'Búzios Admin já está instalado neste dispositivo';
    } else {
      btn.classList.remove('is-installed');
      const label = btn.querySelector('.nav-label');
      if (label) label.textContent = 'Instalar app';
      btn.title = 'Instalar app no dispositivo';
    }
  }

  function openInstallHelp() {
    const modal = $('#installAppModal');
    const steps = $('#installAppSteps');
    const confirmBtn = $('#installAppConfirmBtn');
    const body = $('#installAppBody');
    if (!modal) return;

    if (isAdminAppInstalled()) {
      body.textContent = 'O painel já está a correr como aplicação neste dispositivo.';
      steps.innerHTML = '';
      if (confirmBtn) confirmBtn.style.display = 'none';
      modal.classList.add('open');
      return;
    }

    if (deferredInstallPrompt) {
      body.textContent = 'Instale o Búzios Admin no ecrã inicial para abrir mais rápido, como uma app.';
      steps.innerHTML = '<li>Toque em <strong>Instalar agora</strong> e confirme no diálogo do browser.</li>';
      if (confirmBtn) confirmBtn.style.display = 'block';
      modal.classList.add('open');
      return;
    }

    if (isIosDevice()) {
      body.textContent = 'No iPhone ou iPad, use o Safari:';
      steps.innerHTML = [
        '<li>Abra este painel no <strong>Safari</strong>.</li>',
        '<li>Toque no botão <strong>Partilhar</strong> (quadrado com seta).</li>',
        '<li>Escolha <strong>Adicionar ao Ecrã Principal</strong>.</li>',
        '<li>Confirme o nome <strong>Búzios Admin</strong> e toque em Adicionar.</li>'
      ].join('');
      if (confirmBtn) confirmBtn.style.display = 'none';
    } else {
      body.textContent = 'Para instalar no telemóvel ou computador:';
      steps.innerHTML = [
        '<li>No Chrome / Edge: menu (⋮) → <strong>Instalar aplicação</strong> ou <strong>Adicionar ao ecrã inicial</strong>.</li>',
        '<li>No Android Chrome: menu → <strong>Instalar app</strong> / <strong>Adicionar à página inicial</strong>.</li>',
        '<li>Se o browser ainda não mostrar a opção, use este site algumas vezes e tente de novo (é necessário HTTPS).</li>'
      ].join('');
      if (confirmBtn) confirmBtn.style.display = 'none';
    }
    modal.classList.add('open');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButton();
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallButton();
    toast('App instalada neste dispositivo');
    $('#installAppModal')?.classList.remove('open');
  });

  $('#installAdminAppBtn')?.addEventListener('click', () => {
    openInstallHelp();
  });
  $('#installAppConfirmBtn')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      const choice = await deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        toast('A instalar…');
      }
    } catch (e) {}
    deferredInstallPrompt = null;
    $('#installAppModal')?.classList.remove('open');
    updateInstallButton();
  });
  $('#closeInstallAppModal')?.addEventListener('click', () => $('#installAppModal')?.classList.remove('open'));
  $('#installAppDismissBtn')?.addEventListener('click', () => $('#installAppModal')?.classList.remove('open'));
  updateInstallButton();

  // Subscription reminder — session dismiss only
  $('#subRemindDismissBtn')?.addEventListener('click', closeSubRemind);
  $('#subRemindModal')?.addEventListener('click', function (e) {
    if (e.target === this) closeSubRemind();
  });

  checkAuth();
})();
