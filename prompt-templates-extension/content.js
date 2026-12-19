(() => {
  const CONTROLLER_KEY = '__ptPanelController';
  const existing = window[CONTROLLER_KEY];
  if (existing && typeof existing.open === 'function') {
    existing.open();
    return;
  }

  const STORAGE_KEY = 'pt_templates';
  const MAX_TEMPLATES = 50;
  const DEFAULT_TEMPLATES = [
    { title: 'Review & Audit', prompt: 'Bertindaklah sebagai senior software engineer. Review dan audit kode berikut secara menyeluruh. Fokus pada: bug/logika, keamanan, performa, dan best practice. Tulis temuan dalam daftar prioritas (Kritis / Sedang / Rendah) dan berikan saran perbaikan untuk tiap temuan.\n\nKode:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
    { title: 'Commit & Push', prompt: 'Buatkan pesan commit Git yang baik mengikuti konvensi Conventional Commits untuk perubahan berikut. Berikan juga urutan perintah git add, git commit, dan git push yang siap dijalankan.\n\nPerubahan:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
    { title: 'Jelaskan Kode', prompt: 'Jelaskan kode berikut dengan bahasa sederhana, baris per baris. Jelaskan juga fungsi keseluruhan, variabel penting, dan potensi masalahnya.\n\nKode:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
    { title: 'Buat Dokumentasi', prompt: 'Buatkan dokumentasi README yang rapi untuk proyek berikut: deskripsi, fitur, cara instalasi, cara penggunaan, dan contoh. Gunakan format Markdown.\n\nDetail proyek:\n\n' },
    { title: 'Debug Error', prompt: 'Bantu saya memperbaiki error berikut. Jelaskan penyebabnya, lalu berikan solusi langkah demi langkah beserta kode perbaikannya.\n\nError:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060\n\nKode terkait:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' }
  ];

  let templates = DEFAULT_TEMPLATES;
  let toastTimer = null;
  let drag = null;
  let lastFocusedInput = null;
  let destroyed = false;

  const host = document.createElement('div');
  host.id = 'pt-panel-host';
  (document.documentElement || document.body).appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .pt-panel { position: fixed; right: 16px; bottom: 16px; width: 310px; max-width: calc(100vw - 32px); max-height: min(470px, calc(100vh - 32px)); z-index: 2147483647; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; background: #1e2433; color: #eef1f8; border-radius: 14px; box-shadow: 0 8px 28px rgba(0,0,0,.32); border: 1px solid rgba(255,255,255,.08); overflow: hidden; user-select: none; }
    .pt-header { display:flex; align-items:center; justify-content:space-between; padding:10px 12px; background:#262d42; cursor:move; touch-action:none; }
    .pt-title { font-size:13.5px; font-weight:700; }
    .pt-actions { display:flex; gap:6px; }
    .pt-btn { width:26px; height:26px; border-radius:7px; border:0; background:rgba(255,255,255,.08); color:#eef1f8; cursor:pointer; font-size:15px; }
    .pt-btn:focus-visible, .pt-item:focus-visible, .pt-fab:focus-visible { outline:2px solid #a5b4fc; outline-offset:2px; }
    .pt-btn:hover { background:rgba(255,255,255,.18); }
    .pt-body { padding:10px; }
    .pt-panel.min .pt-body { display:none; }
    .pt-list { display:flex; flex-direction:column; gap:6px; max-height:320px; overflow:auto; overscroll-behavior:contain; }
    .pt-item { display:flex; gap:10px; align-items:flex-start; width:100%; text-align:left; background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.07); border-radius:10px; padding:9px 10px; color:#eef1f8; cursor:pointer; font-family:inherit; }
    .pt-item:hover { background:rgba(99,102,241,.2); }
    .pt-num { flex:0 0 auto; width:24px; height:24px; border-radius:50%; background:#6366f1; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:12px; }
    .pt-item-text { flex:1; min-width:0; display:flex; flex-direction:column; }
    .pt-item-title { font-size:13px; font-weight:600; }
    .pt-item-preview { font-size:11.5px; color:#aab3c8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pt-hint { margin-top:9px; font-size:11px; color:#aab3c8; line-height:1.5; }
    .pt-fab { position:fixed; right:16px; bottom:16px; z-index:2147483647; width:48px; height:48px; border:0; border-radius:50%; background:#5558d9; color:#fff; font-size:22px; cursor:pointer; box-shadow:0 5px 18px rgba(0,0,0,.3); }
    .pt-toast { position:fixed; left:50%; bottom:22px; transform:translateX(-50%); z-index:2147483647; background:#111827; color:#fff; font:13px -apple-system,"Segoe UI",Roboto,Arial,sans-serif; padding:9px 14px; border-radius:999px; box-shadow:0 5px 18px rgba(0,0,0,.3); max-width:calc(100vw - 32px); }
    @media (prefers-reduced-motion: reduce) { .pt-panel, .pt-fab, .pt-toast { scroll-behavior:auto; } }
  `;
  shadow.appendChild(style);

  const panel = document.createElement('section');
  panel.className = 'pt-panel';
  panel.setAttribute('aria-label', 'Template Prompt');
  panel.innerHTML = '<div class="pt-header"><span class="pt-title">Template Prompt</span><div class="pt-actions"><button class="pt-btn" id="ptMin" type="button" aria-label="Minimalkan panel">−</button><button class="pt-btn" id="ptClose" type="button" aria-label="Tutup panel">×</button></div></div><div class="pt-body"><div class="pt-list" role="list"></div><div class="pt-hint">Klik template untuk memasukkan prompt. Shortcut Alt+1 sampai Alt+9.</div></div>';
  shadow.appendChild(panel);

  const fab = document.createElement('button');
  fab.className = 'pt-fab';
  fab.type = 'button';
  fab.textContent = 'P';
  fab.setAttribute('aria-label', 'Tampilkan Template Prompt');
  fab.hidden = true;
  shadow.appendChild(fab);

  const toastEl = document.createElement('div');
  toastEl.className = 'pt-toast';
  toastEl.setAttribute('role', 'status');
  toastEl.hidden = true;
  shadow.appendChild(toastEl);

  const listEl = panel.querySelector('.pt-list');
  const header = panel.querySelector('.pt-header');

  function normalizeStored(value) {
    if (!Array.isArray(value) || value.length > MAX_TEMPLATES) return DEFAULT_TEMPLATES;
    return value.every((item) =>
      item && typeof item.title === 'string' && typeof item.prompt === 'string' &&
      item.title.length <= 120 && item.prompt.length <= 20000
    ) ? value : DEFAULT_TEMPLATES;
  }

  function render() {
    listEl.replaceChildren();
    templates.forEach((template, index) => {
      const button = document.createElement('button');
      button.className = 'pt-item';
      button.type = 'button';
      button.setAttribute('role', 'listitem');
      button.dataset.index = String(index);
      const number = document.createElement('span');
      number.className = 'pt-num';
      number.textContent = String(index + 1);
      const textWrap = document.createElement('span');
      textWrap.className = 'pt-item-text';
      const title = document.createElement('span');
      title.className = 'pt-item-title';
      title.textContent = template.title;
      const preview = document.createElement('span');
      preview.className = 'pt-item-preview';
      preview.textContent = template.prompt;
      textWrap.append(title, preview);
      button.append(number, textWrap);
      button.setAttribute('aria-label', 'Masukkan template ' + (index + 1) + ': ' + template.title);
      listEl.appendChild(button);
    });
    if (!templates.length) {
      const empty = document.createElement('p');
      empty.className = 'pt-hint';
      empty.textContent = 'Belum ada template. Tambahkan melalui menu ekstensi.';
      listEl.appendChild(empty);
    }
  }

  function isVisible(el) {
    if (!el || !el.isConnected || el.disabled || el.readOnly) return false;
    if (el.closest('#pt-panel-host')) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 80 && rect.height > 16 && rect.bottom > 0 && rect.top < window.innerHeight;
  }

  function isEditable(el) {
    return Boolean(el && el.nodeType === Node.ELEMENT_NODE && (
      el.isContentEditable || el.matches('textarea, input[type="text"], input[type="search"], input:not([type])')
    ));
  }

  function isClearlyNonChatInput(el) {
    if (!el || typeof el.getAttribute !== 'function') return false;
    const label = [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.getAttribute('data-placeholder'), el.getAttribute('data-testid')].join(' ').toLowerCase();
    return /search|cari|filter|comment|komentar/.test(label);
  }

  function onFocusIn(event) {
    const target = event.target;
    if (host.contains(target)) return;
    const editable = isEditable(target) ? target : target?.closest?.('textarea, input[type="text"], input[type="search"], input:not([type]), [contenteditable="true"], [contenteditable="plaintext-only"]');
    if (editable && isEditable(editable) && isVisible(editable) && !isClearlyNonChatInput(editable)) {
      lastFocusedInput = editable;
    }
  }

  function findChatInput() {
    if (lastFocusedInput && isEditable(lastFocusedInput) && isVisible(lastFocusedInput) && !isClearlyNonChatInput(lastFocusedInput)) {
      return lastFocusedInput;
    }
    const hostName = location.hostname;
    const siteSelectors = [
      ['chatgpt.com', '#prompt-textarea', 'textarea[data-testid*="prompt"]', '[contenteditable="true"][data-placeholder]'],
      ['chat.openai.com', '#prompt-textarea', 'textarea[data-testid*="prompt"]', '[contenteditable="true"][data-placeholder]'],
      ['claude.ai', '[contenteditable="true"][data-placeholder]', '[contenteditable="true"][data-testid]', 'textarea'],
      ['gemini.google.com', 'rich-textarea [contenteditable="true"]', 'rich-textarea textarea', '[contenteditable="true"]'],
      ['aistudio.google.com', 'textarea', '[contenteditable="true"]'],
      ['chat.deepseek.com', 'textarea', '[contenteditable="true"]'],
      ['www.deepseek.com', 'textarea', '[contenteditable="true"]'],
      ['copilot.microsoft.com', '[contenteditable="true"]', 'textarea'],
      ['grok.com', '[contenteditable="true"]', 'textarea'],
      ['www.perplexity.ai', 'textarea', '[contenteditable="true"]'],
      ['chat.mistral.ai', 'textarea', '[contenteditable="true"]'],
      ['www.kimi.com', 'textarea', '[contenteditable="true"]']
    ];
    const config = siteSelectors.find(([domain]) => hostName === domain);
    const selectors = config ? config.slice(1) : [];
    selectors.push('textarea:not([disabled]):not([readonly])', 'input[type="search"]:not([disabled]):not([readonly])', '[contenteditable="true"]', '[contenteditable="plaintext-only"]', '[role="textbox"][contenteditable]');
    const seen = new Set();
    const candidates = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        if (seen.has(el) || !isEditable(el) || !isVisible(el)) continue;
        seen.add(el);
        if (isClearlyNonChatInput(el)) continue;
        const rect = el.getBoundingClientRect();
        const score = (document.activeElement === el ? 100000 : 0) + rect.bottom * 10 + Math.min(rect.width, 1200) / 20;
        candidates.push({ el, score });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0]?.el || null;
  }

  function dispatchInput(el, data) {
    let event;
    try {
      event = new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data });
    } catch {
      event = new Event('input', { bubbles: true, composed: true });
    }
    el.dispatchEvent(event);
  }

  function insertIntoTextControl(el, text) {
    const start = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
    const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
    const value = el.value || '';
    const insertion = (start > 0 && value[start - 1] !== '\n' ? '\n' : '') + text;
    const nextValue = value.slice(0, start) + insertion + value.slice(end);
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
    if (setter) setter.call(el, nextValue);
    else el.value = nextValue;
    const caret = start + insertion.length;
    try { el.setSelectionRange(caret, caret); } catch { /* input type may not support selection */ }
    dispatchInput(el, insertion);
    return el.value === nextValue;
  }

  function insertIntoContentEditable(el, text) {
    const selection = window.getSelection();
    let range;
    if (selection && selection.rangeCount && el.contains(selection.anchorNode)) {
      range = selection.getRangeAt(0).cloneRange();
    } else {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
    }
    el.focus();
    const beforeText = el.textContent || '';
    selection?.removeAllRanges();
    selection?.addRange(range);

    let inserted = false;
    try { inserted = document.execCommand('insertText', false, text); } catch { inserted = false; }
    if (!inserted) {
      const fallback = selection?.rangeCount ? selection.getRangeAt(0) : range;
      fallback.deleteContents();
      const node = document.createTextNode(text);
      fallback.insertNode(node);
      fallback.setStartAfter(node);
      fallback.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(fallback);
      dispatchInput(el, text);
    }
    const afterText = el.textContent || '';
    return afterText !== beforeText && afterText.includes(text);
  }

  function insertPrompt(text) {
    if (destroyed || typeof text !== 'string' || !text) return;
    const el = findChatInput();
    if (!el) {
      toast('Kolom chat tidak ditemukan.');
      return;
    }
    el.focus();
    const success = el.isContentEditable
      ? insertIntoContentEditable(el, text)
      : insertIntoTextControl(el, text);
    if (!success) {
      toast('Prompt belum dapat dipastikan masuk. Periksa kolom chat.');
      return;
    }
    toast('Prompt dimasukkan. Periksa lalu kirim secara manual.');
  }

  function toast(message) {
    if (destroyed) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
      toastTimer = null;
    }, 2200);
  }

  function openPanel() {
    if (destroyed) return;
    panel.hidden = false;
    fab.hidden = true;
    panel.classList.remove('min');
  }

  function onListClick(event) {
    const button = event.target.closest('button[data-index]');
    if (!button || !listEl.contains(button)) return;
    const template = templates[Number(button.dataset.index)];
    if (template) insertPrompt(template.prompt);
  }
  function onMinimize() { panel.classList.toggle('min'); }
  function onClose() { panel.hidden = true; fab.hidden = false; }
  function onFab() { openPanel(); }

  function onPointerDown(event) {
    if (event.button !== 0 || event.target.closest('.pt-btn')) return;
    const rect = panel.getBoundingClientRect();
    drag = { pointerId: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    try { header.setPointerCapture(event.pointerId); } catch { drag = null; }
  }
  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - panel.offsetHeight);
    const left = Math.min(maxLeft, Math.max(0, event.clientX - drag.dx));
    const top = Math.min(maxTop, Math.max(0, event.clientY - drag.dy));
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  }
  function stopDrag(event) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    drag = null;
  }
  function onResize() {
    if (!panel.style.left || panel.hidden) return;
    const left = Math.min(Math.max(0, window.innerWidth - panel.offsetWidth), parseFloat(panel.style.left) || 0);
    const top = Math.min(Math.max(0, window.innerHeight - panel.offsetHeight), parseFloat(panel.style.top) || 0);
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  }
  function onKeyDown(event) {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
    const match = /^Digit([1-9])$/.exec(event.code || '');
    if (!match) return;
    const active = document.activeElement;
    if (active && (isEditable(active) || active.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]'))) return;
    const template = templates[Number(match[1]) - 1];
    if (!template) return;
    event.preventDefault();
    insertPrompt(template.prompt);
  }

  const onStorageChanged = (changes, areaName) => {
    if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
    templates = normalizeStored(changes[STORAGE_KEY].newValue);
    render();
  };
  function onPageHide(event) {
    // Keep the controller intact when the browser stores this page in BFCache.
    if (!event.persisted) cleanup();
  }

  function cleanup() {
    if (destroyed) return;
    destroyed = true;
    if (toastTimer !== null) clearTimeout(toastTimer);
    chrome.storage.onChanged.removeListener(onStorageChanged);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('focusin', onFocusIn, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', onPageHide);
    header.removeEventListener('pointerdown', onPointerDown);
    header.removeEventListener('pointermove', onPointerMove);
    header.removeEventListener('pointerup', stopDrag);
    header.removeEventListener('pointercancel', stopDrag);
    header.removeEventListener('lostpointercapture', stopDrag);
    listEl.removeEventListener('click', onListClick);
    panel.querySelector('#ptMin').removeEventListener('click', onMinimize);
    panel.querySelector('#ptClose').removeEventListener('click', onClose);
    fab.removeEventListener('click', onFab);
    host.remove();
    if (window[CONTROLLER_KEY]?.cleanup === cleanup) delete window[CONTROLLER_KEY];
  }

  listEl.addEventListener('click', onListClick);
  panel.querySelector('#ptMin').addEventListener('click', onMinimize);
  panel.querySelector('#ptClose').addEventListener('click', onClose);
  fab.addEventListener('click', onFab);
  header.addEventListener('pointerdown', onPointerDown);
  header.addEventListener('pointermove', onPointerMove);
  header.addEventListener('pointerup', stopDrag);
  header.addEventListener('pointercancel', stopDrag);
  header.addEventListener('lostpointercapture', stopDrag);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('focusin', onFocusIn, true);
  window.addEventListener('resize', onResize);
  window.addEventListener('pagehide', onPageHide);
  chrome.storage.onChanged.addListener(onStorageChanged);

  window[CONTROLLER_KEY] = { open: openPanel, cleanup };
  chrome.storage.local.get(STORAGE_KEY, (result) => {
    if (destroyed) return;
    if (chrome.runtime.lastError) {
      templates = DEFAULT_TEMPLATES;
    } else if (Array.isArray(result[STORAGE_KEY])) {
      templates = normalizeStored(result[STORAGE_KEY]);
    }
    render();
  });
  render();
})();