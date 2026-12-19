/**
 * Búzios — Client portal (conta)
 * Auth: email + password via Worker POST /client/auth
 */
(function () {
  'use strict';

  var WORKER = 'https://buzios-publish.gymngola.workers.dev';
  var TOKEN_KEY = 'buzios_client_token';
  var CLIENT_KEY = 'buzios_client_cache';
  var STAY_KEY = 'buzios_client_stay';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function persistStore() {
    try {
      if (localStorage.getItem(STAY_KEY) === '0') return sessionStorage;
    } catch (_) {}
    return localStorage;
  }

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';
    } catch (_) { return ''; }
  }
  function setToken(t, stayLoggedIn) {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      if (!t) {
        localStorage.removeItem(STAY_KEY);
        return;
      }
      if (stayLoggedIn === false) {
        localStorage.setItem(STAY_KEY, '0');
        sessionStorage.setItem(TOKEN_KEY, t);
      } else {
        localStorage.setItem(STAY_KEY, '1');
        localStorage.setItem(TOKEN_KEY, t);
      }
    } catch (_) {}
  }
  function cacheClient(c) {
    try {
      localStorage.removeItem(CLIENT_KEY);
      sessionStorage.removeItem(CLIENT_KEY);
      if (!c) return;
      persistStore().setItem(CLIENT_KEY, JSON.stringify(c));
    } catch (_) {}
  }
  function readCachedClient() {
    try {
      var raw = localStorage.getItem(CLIENT_KEY) || sessionStorage.getItem(CLIENT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function toast(msg) {
    var el = $('#clientToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('is-visible'); }, 2800);
  }

  async function api(action, payload) {
    payload = payload || {};
    payload.action = action;
    if (action === 'me' || action === 'change_password') {
      payload.token = getToken();
    }
    var res = await fetch(WORKER + '/client/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    var data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      var err = new Error((data && data.error) || 'Erro de rede');
      err.status = res.status;
      err.code = data && data.code;
      throw err;
    }
    return data;
  }

  function daysLeft(planEnd) {
    if (!planEnd) return null;
    var end = new Date(planEnd);
    if (isNaN(end.getTime())) return null;
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    return Math.round((end - today) / 86400000);
  }

  function formatDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    var dd = String(d.getDate()).padStart(2, '0');
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var yyyy = d.getFullYear();
    return dd + '/' + mm + '/' + yyyy;
  }

  function formatMoney(n) {
    if (n == null || n === '') return '—';
    var num = Number(n);
    if (isNaN(num)) return String(n);
    return num.toLocaleString('pt-AO') + ' Kz';
  }

  function statusBadge(status) {
    var s = String(status || '').toLowerCase();
    var label = status || '—';
    var cls = 'badge';
    if (s === 'activo' || s === 'ativo' || s === 'em_dia') cls += ' is-active';
    else if (s === 'a expirar' || s === 'pendente') cls += ' is-warn';
    else if (s === 'expirado' || s === 'suspenso' || s === 'cancelado') cls += ' is-danger';
    return '<span class="' + cls + '">' + escapeHtml(label) + '</span>';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /* ——— Views ——— */

  var SECTION_TITLES = {
    plan: 'Plano',
    treino: 'Treino',
    account: 'Minha conta',
    payments: 'Pagamentos'
  };

  var MONTHS_PT = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  function showAuth() {
    document.body.classList.remove('is-dash');
    $('#viewAuth').classList.remove('dash-hidden');
    $('#viewDash').classList.add('dash-hidden');
    $$('.dash-only').forEach(function (el) { el.classList.add('dash-hidden'); });
    $$('.auth-only').forEach(function (el) { el.classList.remove('dash-hidden'); });
  }

  function showDash() {
    document.body.classList.add('is-dash');
    $('#viewAuth').classList.add('dash-hidden');
    $('#viewDash').classList.remove('dash-hidden');
    $$('.dash-only').forEach(function (el) { el.classList.remove('dash-hidden'); });
    $$('.auth-only').forEach(function (el) { el.classList.add('dash-hidden'); });
    showSection('plan');
  }

  function showSection(id) {
    if (!SECTION_TITLES[id]) id = 'plan';
    $$('.dash-section').forEach(function (sec) {
      var active = sec.getAttribute('data-section') === id;
      sec.classList.toggle('is-active', active);
      if (active) sec.removeAttribute('hidden');
      else sec.setAttribute('hidden', '');
    });
    $$('.client-nav-link[data-section]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-section') === id);
    });
    var title = $('#dashPageTitle');
    if (title) title.textContent = SECTION_TITLES[id];
    try {
      if (history.replaceState) {
        var url = new URL(window.location.href);
        url.hash = id === 'plan' ? '' : id;
        history.replaceState(null, '', url.pathname + url.search + (url.hash || ''));
      }
    } catch (_) {}
  }

  function renderClient(c) {
    if (!c) return;
    cacheClient(c);

    var avatar = $('#profileAvatar');
    if (c.photoUrl) {
      avatar.outerHTML = '<img id="profileAvatar" class="profile-avatar" src="' + escapeHtml(c.photoUrl) + '" alt="">';
    } else {
      avatar.outerHTML = '<div id="profileAvatar" class="profile-avatar placeholder" aria-hidden="true">' +
        escapeHtml(initials(c.name)) + '</div>';
    }

    $('#profileName').textContent = c.name || 'Membro';
    var sub = [];
    if (c.memberNumber) sub.push('Nº ' + c.memberNumber);
    if (c.email) sub.push(c.email);
    $('#profileSub').textContent = sub.join(' · ') || (c.phone || '');

    $('#planName').textContent = c.planName || 'Sem plano atribuído';
    var badges = $('#planBadges');
    badges.innerHTML = statusBadge(c.membershipStatus) +
      (c.billingStatus ? ' ' + statusBadge(c.billingStatus) : '');

    $('#planPrice').textContent = formatMoney(c.price);
    $('#planCycle').textContent = c.billingCycle || '—';
    $('#planStart').textContent = formatDate(c.planStart);
    $('#planEnd').textContent = formatDate(c.planEnd);

    var left = daysLeft(c.planEnd);
    var pill = $('#daysPill');
    if (left == null) {
      pill.hidden = true;
    } else {
      pill.hidden = false;
      pill.className = 'days-pill';
      if (left < 0) {
        pill.classList.add('is-danger');
        pill.textContent = 'Expirado há ' + Math.abs(left) + ' dia' + (Math.abs(left) === 1 ? '' : 's');
      } else if (left <= 7) {
        pill.classList.add('is-warn');
        pill.textContent = left === 0 ? 'Expira hoje' : (left === 1 ? 'Expira amanhã' : 'Expira em ' + left + ' dias');
      } else {
        pill.classList.add('is-ok');
        pill.textContent = left + ' dias restantes';
      }
    }

    // Monthly training count (from Worker me payload)
    var tPill = $('#trainingsPill');
    if (tPill) {
      var n = c.trainingsThisMonth;
      if (n == null || n === '') {
        tPill.hidden = true;
      } else {
        var now = new Date();
        var monthLabel = MONTHS_PT[now.getMonth()] + ' ' + now.getFullYear();
        var count = Number(n) || 0;
        tPill.hidden = false;
        tPill.className = 'days-pill trainings-pill';
        if (count === 0) {
          tPill.textContent = 'Ainda sem treinos registados em ' + monthLabel;
        } else {
          tPill.classList.add('is-ok');
          tPill.textContent = count + ' treino' + (count === 1 ? '' : 's') + ' em ' + monthLabel;
        }
      }
    }

    $('#infoPhone').textContent = c.phone || '—';
    $('#infoEmail').textContent = c.email || '—';
    $('#infoArea').textContent = c.area || '—';
    $('#infoEmergency').textContent = c.emergencyName
      ? (c.emergencyName + (c.emergencyPhone ? ' · ' + c.emergencyPhone : ''))
      : '—';

    var payEl = $('#paymentsList');
    var pays = Array.isArray(c.payments) ? c.payments.slice() : [];
    if (!pays.length) {
      payEl.innerHTML = '<p class="empty-note">Nenhum pagamento registado ainda.</p>';
    } else {
      pays.sort(function (a, b) {
        return String(b.date || b.at || '').localeCompare(String(a.date || a.at || ''));
      });
      var html = '<dl class="info-list">';
      pays.slice(0, 8).forEach(function (p) {
        var label = formatDate(p.date || p.at) + (p.note ? ' · ' + p.note : '');
        var amount = p.amount != null ? formatMoney(p.amount) : (p.value != null ? formatMoney(p.value) : '—');
        html += '<div class="info-row"><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(amount) + '</dd></div>';
      });
      html += '</dl>';
      payEl.innerHTML = html;
    }

    renderTrainingSheetReadonly(c.trainingSheet);
  }


  function openExLightbox(url, name) {
    if (!url) return;
    var box = $('#exLightbox');
    var img = $('#exLightboxImg');
    var cap = $('#exLightboxCaption');
    if (!box || !img) return;
    img.src = url;
    img.alt = name || 'Exercício';
    if (cap) {
      cap.textContent = name || '';
      cap.hidden = !name;
    }
    box.hidden = false;
    box.removeAttribute('hidden');
    box.classList.add('open');
  }

  function closeExLightbox() {
    var box = $('#exLightbox');
    var img = $('#exLightboxImg');
    if (!box) return;
    box.classList.remove('open');
    box.hidden = true;
    box.setAttribute('hidden', '');
    if (img) img.src = '';
  }

  function bindExLightboxClicks(root) {
    var host = root || document;
    host.querySelectorAll('[data-ex-lightbox]').forEach(function (btn) {
      if (btn._exLbBound) return;
      btn._exLbBound = true;
      btn.addEventListener('click', function () {
        openExLightbox(btn.getAttribute('data-ex-lightbox'), btn.getAttribute('data-ex-name') || '');
      });
    });
  }

  function renderTrainingSheetReadonly(sheet) {
    var host = $('#treinoSheetHost');
    if (!host) return;
    if (!sheet || typeof sheet !== 'object') {
      host.innerHTML = '<p class="empty-note" id="treinoEmpty">Ainda não há ficha de treino associada à sua conta. O personal trainer preenche-a no ginásio.</p>';
      return;
    }
    var h = sheet.header || {};
    var methods = sheet.methods || {};
    var blocks = Array.isArray(sheet.blocks) ? sheet.blocks : [];
    var notes = Array.isArray(sheet.notes) ? sheet.notes : [];
    var evals = Array.isArray(sheet.evaluations) ? sheet.evaluations.slice() : [];
    evals.sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || ''));
    });

    var html = '';
    html += '<div class="sheet-paper">';
    html += '<div class="sheet-header">';
    html += '<div class="sheet-title">' + escapeHtml(h.title || 'Ficha de treino') + '</div>';
    html += '<div class="sheet-meta">';
    if (h.name) html += '<span><strong>Nome</strong> ' + escapeHtml(h.name) + '</span>';
    if (h.memberNumber) html += '<span><strong>Nº</strong> ' + escapeHtml(String(h.memberNumber)) + '</span>';
    if (h.schedule) html += '<span><strong>Horário</strong> ' + escapeHtml(h.schedule) + '</span>';
    if (h.objective) html += '<span><strong>Objectivo</strong> ' + escapeHtml(h.objective) + '</span>';
    html += '</div></div>';

    var methodBits = [];
    if (methods.dosage) methodBits.push('Dosagem: ' + methods.dosage);
    if (methods.linear) methodBits.push('Linear: ' + methods.linear);
    if (sheet.frequency) methodBits.push('Frequência: ' + sheet.frequency);
    if (methodBits.length) {
      html += '<div class="sheet-methods">' + escapeHtml(methodBits.join(' · ')) + '</div>';
    }

    blocks.forEach(function (b) {
      html += '<div class="sheet-block">';
      html += '<div class="sheet-block-label">' + escapeHtml(b.label || b.id || 'Bloco');
      if (b.dayHint) html += ' <span class="sheet-day-hint">' + escapeHtml(b.dayHint) + '</span>';
      html += '</div>';
      var exs = Array.isArray(b.exercises) ? b.exercises : [];
      if (!exs.length) {
        html += '<p class="empty-note" style="padding:0.35rem 0">Sem exercícios neste bloco.</p>';
      } else {
        html += '<ul class="sheet-ex-list">';
        exs.forEach(function (ex) {
          var line = (ex.name || '—');
          var detail = [];
          if (ex.sets) detail.push(ex.sets + ' séries');
          if (ex.reps) detail.push(ex.reps + ' reps');
          if (ex.rest) detail.push('descanso ' + ex.rest);
          if (ex.temp) detail.push('temp ' + ex.temp);
          var imgUrl = (ex && ex.imageUrl) ? String(ex.imageUrl) : '';
          html += '<li class="sheet-ex-item">';
          if (imgUrl) {
            html += '<button type="button" class="ex-avatar" data-ex-lightbox="' + escapeHtml(imgUrl) + '" data-ex-name="' + escapeHtml(line) + '" title="Ver exercício">';
            html += '<img src="' + escapeHtml(imgUrl) + '" alt="" loading="lazy">';
            html += '</button>';
          }
          html += '<span class="ex-text"><span class="ex-name">' + escapeHtml(line) + '</span>';
          if (detail.length) html += '<span class="ex-detail">' + escapeHtml(detail.join(' · ')) + '</span>';
          html += '</span></li>';
        });
        html += '</ul>';
      }
      if (b.totalTime) {
        html += '<div class="sheet-block-time">Tempo total: ' + escapeHtml(b.totalTime) + '</div>';
      }
      html += '</div>';
    });

    if (notes.length) {
      html += '<div class="sheet-notes"><strong>Observações</strong><ul>';
      notes.forEach(function (n) {
        html += '<li>' + escapeHtml(typeof n === 'string' ? n : (n.text || '')) + '</li>';
      });
      html += '</ul></div>';
    }

    html += '<div class="sheet-evals">';
    html += '<div class="sheet-block-label">Avaliações físicas</div>';
    if (!evals.length) {
      html += '<p class="empty-note" style="padding:0.35rem 0">Ainda sem avaliações registadas.</p>';
    } else {
      evals.forEach(function (ev) {
        html += '<div class="sheet-eval-card">';
        html += '<div class="sheet-eval-date">' + escapeHtml(formatDate(ev.date)) + '</div>';
        html += '<dl class="sheet-eval-metrics">';
        var pairs = [
          ['Peso', ev.kg != null ? ev.kg + ' kg' : null],
          ['IMC', ev.imc],
          ['Massa gorda', ev.mg != null ? ev.mg + '%' : null],
          ['PAS', ev.pas],
          ['PAD', ev.pad],
          ['Pulso', ev.pulse],
          ['FC máx', ev.fcMax]
        ];
        pairs.forEach(function (p) {
          if (p[1] == null || p[1] === '') return;
          html += '<div class="info-row"><dt>' + escapeHtml(p[0]) + '</dt><dd>' + escapeHtml(String(p[1])) + '</dd></div>';
        });
        html += '</dl></div>';
      });
    }
    html += '</div></div>';
    host.innerHTML = html;
    bindExLightboxClicks(host);
  }

  /* ——— Auth forms ——— */

  function setAuthError(msg) {
    var el = $('#authError');
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = msg;
  }

  function switchTab(tab) {
    $$('.auth-tab').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tab);
    });
    $('#formLogin').hidden = tab !== 'login';
    $('#formRegister').hidden = tab !== 'register';
    setAuthError('');
    var forgotPanel = $('#forgotPanel');
    if (forgotPanel) forgotPanel.hidden = true;
    $('#authTitle').textContent = tab === 'login' ? 'Área do membro' : 'Criar conta';
    $('#authSub').textContent = tab === 'login'
      ? 'Entre com o email registado no clube.'
      : 'Use o mesmo email que está no seu registo de sócio.';
  }

  async function onLogin(e) {
    e.preventDefault();
    setAuthError('');
    var btn = $('#btnLogin');
    var email = $('#loginEmail').value.trim();
    var password = $('#loginPassword').value;
    btn.disabled = true;
    try {
      var stay = true;
      var stayEl = $('#loginStay');
      if (stayEl) stay = !!stayEl.checked;
      var data = await api('login', { email: email, password: password });
      setToken(data.token, stay);
      renderClient(data.client);
      showDash();
      toast('Sessão iniciada');
    } catch (err) {
      setAuthError(err.message || 'Não foi possível entrar');
    } finally {
      btn.disabled = false;
    }
  }

  async function onRegister(e) {
    e.preventDefault();
    setAuthError('');
    var btn = $('#btnRegister');
    var email = $('#regEmail').value.trim();
    var password = $('#regPassword').value;
    var confirm = $('#regConfirm').value;
    if (password !== confirm) {
      setAuthError('As palavras-passe não coincidem');
      return;
    }
    btn.disabled = true;
    try {
      var data = await api('register', { email: email, password: password });
      setToken(data.token, true);
      renderClient(data.client);
      showDash();
      toast('Conta criada com sucesso');
    } catch (err) {
      setAuthError(err.message || 'Não foi possível criar a conta');
    } finally {
      btn.disabled = false;
    }
  }

  function logout() {
    setToken('');
    cacheClient(null);
    showAuth();
    switchTab('login');
    toast('Sessão terminada');
  }

  async function deleteAccount() {
    var ok = window.confirm(
      'Eliminar a sua conta online?\n\nIsto remove o acesso com email e palavra-passe. O registo de sócio no ginásio não é apagado.'
    );
    if (!ok) return;
    var btn = $('#btnDeleteAccount');
    if (btn) btn.disabled = true;
    try {
      await api('delete_account', { token: getToken() });
      setToken('');
      cacheClient(null);
      showAuth();
      switchTab('login');
      toast('Conta online eliminada');
    } catch (err) {
      toast(err.message || 'Não foi possível eliminar a conta');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function setCpError(msg) {
    var el = $('#cpError');
    if (!el) return;
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = msg;
  }

  async function onChangePassword(e) {
    e.preventDefault();
    setCpError('');
    var current = ($('#cpCurrent') && $('#cpCurrent').value) || '';
    var next = ($('#cpNew') && $('#cpNew').value) || '';
    var confirm = ($('#cpConfirm') && $('#cpConfirm').value) || '';
    if (!current || !next) {
      setCpError('Preencha a palavra-passe actual e a nova.');
      return;
    }
    if (next.length < 6) {
      setCpError('A nova palavra-passe deve ter pelo menos 6 caracteres.');
      return;
    }
    if (next !== confirm) {
      setCpError('A confirmação não coincide com a nova palavra-passe.');
      return;
    }
    var btn = $('#btnChangePassword');
    if (btn) btn.disabled = true;
    try {
      await api('change_password', {
        token: getToken(),
        currentPassword: current,
        newPassword: next
      });
      if ($('#cpCurrent')) $('#cpCurrent').value = '';
      if ($('#cpNew')) $('#cpNew').value = '';
      if ($('#cpConfirm')) $('#cpConfirm').value = '';
      toast('Palavra-passe actualizada');
    } catch (err) {
      setCpError(err.message || 'Não foi possível alterar a palavra-passe');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function toggleForgotPanel() {
    var panel = $('#forgotPanel');
    if (!panel) return;
    panel.hidden = !panel.hidden;
  }

  async function bootstrap() {
    var token = getToken();
    if (!token) {
      var cached = readCachedClient();
      if (cached) renderClient(cached);
      showAuth();
      return;
    }
    // Optimistic paint from cache
    var cached = readCachedClient();
    if (cached) {
      renderClient(cached);
      showDash();
    }
    try {
      var data = await api('me');
      renderClient(data.client);
      showDash();
    } catch (err) {
      setToken('');
      showAuth();
      if (err.status === 401) {
        /* session expired — silent */
      }
    }
  }

  function bindPasswordToggles() {
    $$('.password-toggle').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-target');
        var input = id ? document.getElementById(id) : null;
        if (!input) return;
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Ocultar' : 'Mostrar';
        btn.setAttribute('aria-label', show ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe');
      });
    });
  }

  function bind() {
    $$('.auth-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });
    bindPasswordToggles();
    $('#formLogin').addEventListener('submit', onLogin);
    $('#formRegister').addEventListener('submit', onRegister);

    var forgotBtn = $('#btnForgotPassword');
    if (forgotBtn) forgotBtn.addEventListener('click', toggleForgotPanel);

    var cpForm = $('#formChangePassword');
    if (cpForm) cpForm.addEventListener('submit', onChangePassword);

    var logoutIds = ['btnLogout', 'btnLogoutDash'];
    logoutIds.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', logout);
    });

    var delBtn = $('#btnDeleteAccount');
    if (delBtn) delBtn.addEventListener('click', deleteAccount);

    $$('.client-nav-link[data-section]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showSection(btn.getAttribute('data-section'));
      });
    });
  }

  
  document.addEventListener('click', function (e) {
    var box = $('#exLightbox');
    if (!box || box.hidden) return;
    if (e.target === box || e.target.id === 'exLightboxClose' || e.target.id === 'exLightboxCaption') {
      closeExLightbox();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeExLightbox();
  });

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    var params = new URLSearchParams(window.location.search || '');
    var tab = params.get('tab') || '';
    var hash = (window.location.hash || '').replace(/^#/, '');
    if (tab === 'register' || hash === 'register') {
      switchTab('register');
    } else {
      switchTab('login');
    }
    bootstrap().then(function () {
      if (document.body.classList.contains('is-dash') && SECTION_TITLES[hash]) {
        showSection(hash);
      }
    });
  });
})();
