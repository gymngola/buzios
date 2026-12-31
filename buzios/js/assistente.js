/**
 * Búzios Health Club — Assistente público (floating chat)
 * Vanilla JS, zero framework. Public pages only.
 */
(function () {
  'use strict';

  var WORKER_AI = 'https://buzios-publish.gymngola.workers.dev/ai';
  var WA_LINK = 'https://wa.me/244941390517';
  var MAX_HISTORY = 6;
  var history = [];

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        } else if (attrs[k] != null) node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatReply(text) {
    // Simple markdown-ish: **bold**, newlines → <br>, - lists
    var html = escapeHtml(text);
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\n- /g, '\n• ');
    html = html.replace(/\n/g, '<br>');
    return html;
  }

  function buildUI() {
    if (document.getElementById('buzios-assistente')) return;

    var root = el('div', { id: 'buzios-assistente', className: 'bz-ai' });

    var bubble = el('button', {
      type: 'button',
      className: 'bz-ai-bubble',
      'aria-label': 'Abrir Assistente Búzios',
      title: 'Assistente Búzios'
    }, [
      el('span', { className: 'bz-ai-bubble-icon', 'aria-hidden': 'true', text: '💬' }),
      el('span', { className: 'bz-ai-bubble-label', text: 'Assistente' })
    ]);

    var panel = el('div', {
      className: 'bz-ai-panel',
      role: 'dialog',
      'aria-label': 'Assistente Búzios',
      'aria-hidden': 'true'
    });

    var header = el('div', { className: 'bz-ai-header' }, [
      el('div', { className: 'bz-ai-header-text' }, [
        el('strong', { text: 'Assistente Búzios' }),
        el('span', { className: 'bz-ai-header-sub', text: 'Ginásio & Natação · Kifica' })
      ]),
      el('button', {
        type: 'button',
        className: 'bz-ai-close',
        'aria-label': 'Fechar',
        text: '×'
      })
    ]);

    var messages = el('div', {
      className: 'bz-ai-messages',
      role: 'log',
      'aria-live': 'polite'
    });

    var welcome = el('div', { className: 'bz-ai-msg bz-ai-msg-bot' }, [
      el('div', {
        className: 'bz-ai-bubble-text',
        html: 'Olá! Sou o assistente do <strong>Búzios Health Club</strong>. Posso ajudar com planos, horários, natação e inscrição.<br><br>Em que posso ajudar?'
      })
    ]);
    messages.appendChild(welcome);

    var suggestions = el('div', { className: 'bz-ai-suggestions' }, [
      chip('Planos do ginásio'),
      chip('Horários'),
      chip('Natação / piscina'),
      chip('Como me inscrevo?')
    ]);

    function chip(label) {
      return el('button', {
        type: 'button',
        className: 'bz-ai-chip',
        text: label,
        onClick: function () {
          input.value = label;
          send();
        }
      });
    }

    var form = el('form', { className: 'bz-ai-form' });
    var input = el('textarea', {
      className: 'bz-ai-input',
      rows: '1',
      placeholder: 'Escreva a sua pergunta…',
      maxlength: '800',
      'aria-label': 'Mensagem para o assistente'
    });
    var sendBtn = el('button', {
      type: 'submit',
      className: 'bz-ai-send',
      'aria-label': 'Enviar',
      text: 'Enviar'
    });
    form.appendChild(input);
    form.appendChild(sendBtn);

    var handoff = el('div', { className: 'bz-ai-handoff', hidden: true }, [
      el('a', {
        className: 'bz-ai-handoff-btn bz-ai-wa',
        href: WA_LINK,
        target: '_blank',
        rel: 'noopener',
        text: 'WhatsApp 941 390 517'
      }),
      el('a', {
        className: 'bz-ai-handoff-btn',
        href: 'inscricao.html',
        text: 'Inscrição'
      }),
      el('a', {
        className: 'bz-ai-handoff-btn',
        href: 'contacto.html',
        text: 'Contacto'
      })
    ]);

    panel.appendChild(header);
    panel.appendChild(messages);
    panel.appendChild(suggestions);
    panel.appendChild(handoff);
    panel.appendChild(form);

    root.appendChild(panel);
    root.appendChild(bubble);
    document.body.appendChild(root);

    var open = false;
    var loading = false;

    function setOpen(v) {
      open = v;
      root.classList.toggle('bz-ai-open', open);
      panel.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (open) {
        setTimeout(function () { input.focus(); }, 120);
      }
    }

    bubble.addEventListener('click', function () { setOpen(!open); });
    header.querySelector('.bz-ai-close').addEventListener('click', function () { setOpen(false); });

    // Escape to close
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && open) setOpen(false);
    });

    input.addEventListener('input', function () {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      send();
    });

    function appendMsg(role, text) {
      var msg = el('div', {
        className: 'bz-ai-msg ' + (role === 'user' ? 'bz-ai-msg-user' : 'bz-ai-msg-bot')
      }, [
        el('div', {
          className: 'bz-ai-bubble-text',
          html: role === 'user' ? escapeHtml(text) : formatReply(text)
        })
      ]);
      messages.appendChild(msg);
      messages.scrollTop = messages.scrollHeight;
      return msg;
    }

    function showLoading() {
      var msg = el('div', { className: 'bz-ai-msg bz-ai-msg-bot bz-ai-loading' }, [
        el('div', { className: 'bz-ai-bubble-text', text: 'A pensar…' })
      ]);
      messages.appendChild(msg);
      messages.scrollTop = messages.scrollHeight;
      return msg;
    }

    function showHandoff(show) {
      if (show) handoff.removeAttribute('hidden');
      else handoff.setAttribute('hidden', '');
    }

    async function send() {
      var text = (input.value || '').trim();
      if (!text || loading) return;

      suggestions.style.display = 'none';
      input.value = '';
      input.style.height = 'auto';
      appendMsg('user', text);
      history.push({ role: 'user', content: text });
      if (history.length > MAX_HISTORY * 2) {
        history = history.slice(-MAX_HISTORY * 2);
      }

      loading = true;
      sendBtn.disabled = true;
      var loader = showLoading();

      try {
        var res = await fetch(WORKER_AI, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: history.slice(0, -1) // previous turns only
          })
        });

        var data = {};
        try { data = await res.json(); } catch (e) { data = {}; }

        loader.remove();

        if (!res.ok && !data.reply) {
          var errText = data.reply || data.error || 'Não foi possível obter resposta.';
          appendMsg('bot', errText + ' Pode falar connosco no WhatsApp 941 390 517.');
          showHandoff(true);
        } else {
          var reply = data.reply || 'Sem resposta.';
          appendMsg('bot', reply);
          history.push({ role: 'assistant', content: reply });
          if (data.handoff || res.status === 429 || res.status === 503) {
            showHandoff(true);
          }
        }
      } catch (err) {
        loader.remove();
        var offline = !navigator.onLine;
        appendMsg(
          'bot',
          offline
            ? 'Parece que está offline. Verifique a ligação e tente de novo, ou use o WhatsApp 941 390 517.'
            : 'Não consegui contactar o assistente. Tente novamente ou fale connosco no WhatsApp 941 390 517.'
        );
        showHandoff(true);
      } finally {
        loading = false;
        sendBtn.disabled = false;
        messages.scrollTop = messages.scrollHeight;
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildUI);
  } else {
    buildUI();
  }
})();
