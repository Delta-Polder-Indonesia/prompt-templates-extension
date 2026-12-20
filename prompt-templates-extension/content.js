(() => {
  const CONTROLLER_KEY = '__ptPanelController';
  const existing = window[CONTROLLER_KEY];
  if (existing && typeof existing.open === 'function') {
    existing.open();
    return;
  }

  const STORAGE_KEY = 'pt_templates';
  const extensionStorage = globalThis.chrome?.storage;
  const extensionLocalStorage = extensionStorage?.local;
  const storageChangeEvents = extensionStorage?.onChanged;
  const MAX_TEMPLATES = 50;
  const MAX_TITLE_LENGTH = 120;
  const MAX_PROMPT_LENGTH = 20000;
  const MAX_NOTE_LENGTH = 20000;
  const NOTE_STORAGE_KEY = 'pt_note:' + location.origin;
  const DEFAULT_TEMPLATES = [
    { title: 'Review & Audit', prompt: 'Bertindaklah sebagai senior software engineer. Review dan audit kode berikut secara menyeluruh. Fokus pada: bug/logika, keamanan, performa, dan best practice. Tulis temuan dalam daftar prioritas (Kritis / Sedang / Rendah) dan berikan saran perbaikan untuk tiap temuan.\n\nKode:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
    { title: 'Commit & Push', prompt: 'Buatkan pesan commit Git yang baik mengikuti konvensi Conventional Commits untuk perubahan berikut. Berikan juga urutan perintah git add, git commit, dan git push yang siap dijalankan.\n\nPerubahan:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
    { title: 'Jelaskan Kode', prompt: 'Jelaskan kode berikut dengan bahasa sederhana, baris per baris. Jelaskan juga fungsi keseluruhan, variabel penting, dan potensi masalahnya.\n\nKode:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
    { title: 'Buat Dokumentasi', prompt: 'Buatkan dokumentasi README yang rapi untuk proyek berikut: deskripsi, fitur, cara instalasi, cara penggunaan, dan contoh. Gunakan format Markdown.\n\nDetail proyek:\n\n' },
    { title: 'Debug Error', prompt: 'Bantu saya memperbaiki error berikut. Jelaskan penyebabnya, lalu berikan solusi langkah demi langkah beserta kode perbaikannya.\n\nError:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060\n\nKode terkait:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' }
  ];

  let templates = DEFAULT_TEMPLATES.map((template, index) => ({ id: 'default-' + (index + 1), ...template }));
  let toastTimer = null;
  let noteSaveTimer = null;
  let drag = null;
  let lastFocusedInput = null;
  let activeTab = 'prompt';
  let editingTemplateId = null;
  let destroyed = false;

  const host = document.createElement('div');
  host.id = 'pt-panel-host';
  (document.documentElement || document.body).appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .pt-panel { position:fixed; right:16px; bottom:16px; display:flex; flex-direction:column; width:380px; height:min(600px,calc(100vh - 32px)); max-width:calc(100vw - 32px); z-index:2147483647; font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif; background:#1e2433; color:#eef1f8; border:1px solid rgba(255,255,255,.08); border-radius:14px; box-shadow:0 8px 28px rgba(0,0,0,.32); overflow:hidden; user-select:none; }
    .pt-header { display:flex; align-items:center; gap:9px; padding:9px 11px; flex:0 0 auto; background:#262d42; }
    .pt-drag { width:29px; height:29px; flex:0 0 auto; border:0; border-radius:8px; background:rgba(255,255,255,.08); color:#eef1f8; cursor:grab; touch-action:none; font:18px/1 "Segoe UI Emoji","Apple Color Emoji",sans-serif; }
    .pt-drag:active { cursor:grabbing; }
    .pt-title { flex:1; min-width:0; font-size:13.5px; font-weight:700; }
    .pt-actions { display:flex; gap:6px; }
    .pt-btn { width:27px; height:27px; border-radius:7px; border:0; background:rgba(255,255,255,.08); color:#eef1f8; cursor:pointer; font-size:15px; }
    .pt-btn:focus-visible, .pt-drag:focus-visible, .pt-item:focus-visible, .pt-action:focus-visible, .pt-tab:focus-visible, .pt-fab:focus-visible { outline:2px solid #a5b4fc; outline-offset:2px; }
    .pt-btn:hover, .pt-drag:hover { background:rgba(255,255,255,.18); }
    .pt-body { flex:1 1 auto; min-height:0; padding:14px; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; scrollbar-gutter:stable; }
    .pt-panel.min .pt-body, .pt-panel.min .pt-tabs { display:none; }
    .pt-view[hidden], .pt-editor[hidden], .pt-panel[hidden], .pt-fab[hidden], .pt-toast[hidden] { display:none !important; }
    .pt-list { display:flex; flex-direction:column; gap:8px; overflow:visible; }
    .pt-item { display:flex; gap:10px; align-items:flex-start; width:100%; text-align:left; background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.07); border-radius:10px; padding:9px 10px; color:#eef1f8; cursor:pointer; font-family:inherit; }
    .pt-item:hover { background:rgba(99,102,241,.2); }
    .pt-num { flex:0 0 auto; width:24px; height:24px; border-radius:50%; background:#6366f1; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:12px; }
    .pt-item-text { flex:1; min-width:0; display:flex; flex-direction:column; }
    .pt-item-title { font-size:13px; font-weight:600; }
    .pt-item-preview { font-size:11.5px; color:#aab3c8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pt-hint, .pt-empty { margin:8px 0 0; font-size:11px; color:#aab3c8; line-height:1.5; }
    .pt-view > .pt-hint { display:block; margin:0 0 8px; }
    .pt-tabs { display:flex; flex:0 0 auto; padding:5px 8px calc(5px + env(safe-area-inset-bottom,0px)); background:#262d42; border-top:1px solid rgba(255,255,255,.08); }
    .pt-tab { flex:1; border:0; border-radius:8px; padding:9px 5px; background:transparent; color:#aab3c8; font:inherit; font-size:12px; font-weight:600; cursor:pointer; }
    .pt-tab[aria-selected="true"] { background:rgba(99,102,241,.25); color:#fff; }
    .pt-note { display:block; width:100%; min-height:220px; max-height:none; resize:vertical; padding:10px; border:1px solid rgba(255,255,255,.14); border-radius:9px; background:#171c29; color:#eef1f8; font:13px/1.5 -apple-system,"Segoe UI",Roboto,Arial,sans-serif; user-select:text; }
    .pt-note:focus-visible, .pt-field:focus-visible { outline:2px solid #a5b4fc; outline-offset:1px; }
    .pt-note-actions, .pt-editor-actions, .pt-option-top { display:flex; gap:7px; align-items:center; margin-top:8px; }
    .pt-note-status, .pt-option-status { flex:1; min-width:0; overflow:hidden; color:#aab3c8; font-size:11px; text-overflow:ellipsis; white-space:nowrap; }
    .pt-note-status[data-error="true"], .pt-option-status[data-error="true"] { color:#fca5a5; }
    .pt-option-list[aria-disabled="true"] { opacity:.55; pointer-events:none; }
    .pt-action:disabled { opacity:.45; cursor:not-allowed; }
    .pt-action { border:1px solid rgba(255,255,255,.12); border-radius:7px; padding:6px 9px; background:rgba(255,255,255,.07); color:#eef1f8; font:inherit; font-size:12px; cursor:pointer; }
    .pt-action:hover { background:rgba(255,255,255,.15); }
    .pt-action.primary { border-color:#6366f1; background:#5558d9; color:#fff; }
    .pt-option-top { justify-content:space-between; flex-wrap:wrap; margin:0 0 8px; }
    .pt-option-tools { display:flex; flex-wrap:wrap; gap:6px; margin:10px 0; padding:10px 0; border-top:1px solid rgba(255,255,255,.09); border-bottom:1px solid rgba(255,255,255,.09); }
    .pt-option-tools .pt-action { flex:1 1 auto; }
    .pt-panel, .pt-panel *, .pt-panel *::before, .pt-panel *::after { box-sizing:border-box; }
    @media (max-width:480px) { .pt-panel { right:8px; bottom:8px; width:calc(100vw - 16px); height:min(600px,calc(100vh - 16px)); max-width:none; } }
    .pt-option-list { display:flex; flex-direction:column; gap:7px; overflow:visible; }
    .pt-option-row { display:flex; align-items:center; gap:7px; padding:8px; border:1px solid rgba(255,255,255,.08); border-radius:9px; background:rgba(255,255,255,.04); }
    .pt-option-meta { flex:1; min-width:0; }
    .pt-option-title { display:block; overflow:hidden; color:#eef1f8; font-size:12px; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
    .pt-option-preview { display:block; overflow:hidden; color:#aab3c8; font-size:10.5px; text-overflow:ellipsis; white-space:nowrap; }
    .pt-option-ops { display:flex; gap:3px; }
    .pt-option-ops .pt-action { padding:5px 6px; font-size:11px; }
    .pt-editor { margin-top:9px; padding:9px; border:1px solid rgba(255,255,255,.1); border-radius:9px; background:#171c29; }
    .pt-editor label { display:block; margin:5px 0 4px; color:#c5cee0; font-size:11px; font-weight:600; }
    .pt-field { width:100%; border:1px solid rgba(255,255,255,.15); border-radius:7px; padding:8px; background:#101521; color:#eef1f8; font:12px/1.4 -apple-system,"Segoe UI",Roboto,Arial,sans-serif; user-select:text; }
    .pt-field.prompt { min-height:105px; resize:vertical; }
    .pt-fab { position:fixed; right:16px; bottom:16px; z-index:2147483647; width:48px; height:48px; border:0; border-radius:50%; background:#5558d9; color:#fff; font-size:22px; cursor:pointer; box-shadow:0 5px 18px rgba(0,0,0,.3); }
    .pt-toast { position:fixed; left:50%; bottom:22px; transform:translateX(-50%); z-index:2147483647; background:#111827; color:#fff; font:13px -apple-system,"Segoe UI",Roboto,Arial,sans-serif; padding:9px 14px; border-radius:999px; box-shadow:0 5px 18px rgba(0,0,0,.3); max-width:calc(100vw - 32px); }
    @media (prefers-reduced-motion: reduce) { .pt-panel, .pt-fab, .pt-toast { scroll-behavior:auto; } }
  `;
  shadow.appendChild(style);

  const panel = document.createElement('section');
  panel.className = 'pt-panel';
  panel.setAttribute('aria-label', 'Template Prompt');
  panel.innerHTML = `
    <div class="pt-header">
      <button class="pt-drag" id="ptDrag" type="button" aria-label="Pegangan untuk menggeser panel" title="Geser panel">✊</button>
      <span class="pt-title">Template Prompt</span>
      <div class="pt-actions">
        <button class="pt-btn" id="ptMin" type="button" aria-label="Minimalkan panel">−</button>
        <button class="pt-btn" id="ptClose" type="button" aria-label="Tutup panel">×</button>
      </div>
    </div>
    <div class="pt-body">
      <section class="pt-view" id="ptViewPrompt" data-view="prompt" aria-label="Daftar prompt">
        <div class="pt-list" role="list"></div>
        <p class="pt-hint">Klik prompt untuk memasukkannya. Shortcut Alt+1 sampai Alt+9.</p>
      </section>
      <section class="pt-view" id="ptViewNote" data-view="note" aria-label="Catatan" hidden>
        <label class="pt-hint" for="ptNote">Catatan pribadi untuk situs ini · tersimpan otomatis lokal</label>
        <textarea class="pt-note" id="ptNote" maxlength="20000" placeholder="Tulis catatan di sini..."></textarea>
        <div class="pt-note-actions">
          <span class="pt-note-status" id="ptNoteStatus" role="status" aria-live="polite">Memuat catatan…</span>
          <button class="pt-action" id="ptNoteClear" type="button">Hapus</button>
          <button class="pt-action primary" id="ptNoteSave" type="button">Simpan</button>
        </div>
      </section>
      <section class="pt-view" id="ptViewOptions" data-view="options" aria-label="Pengaturan template" hidden>
        <div class="pt-option-top">
          <span class="pt-note-status" id="ptOptionStatus" role="status" aria-live="polite">Kelola template prompt</span>
          <button class="pt-action primary" id="ptAddTemplate" type="button">+ Tambah</button>
        </div>
        <div class="pt-option-list" role="list"></div>
        <div class="pt-option-tools"><button class="pt-action" id="ptExportTemplates" type="button">Ekspor JSON</button><button class="pt-action" id="ptImportTemplates" type="button">Impor JSON</button><button class="pt-action" id="ptResetTemplates" type="button">Reset bawaan</button><input id="ptImportFile" type="file" accept="application/json,.json" hidden></div>
        <div class="pt-editor" hidden>
          <label for="ptTemplateTitle">Judul template</label>
          <input class="pt-field" id="ptTemplateTitle" type="text" maxlength="120" placeholder="Judul">
          <label for="ptTemplatePrompt">Isi prompt</label>
          <textarea class="pt-field prompt" id="ptTemplatePrompt" maxlength="20000" placeholder="Tulis prompt..."></textarea>
          <div class="pt-editor-actions">
            <button class="pt-action primary" id="ptTemplateSave" type="button">Simpan</button>
            <button class="pt-action" id="ptTemplateCancel" type="button">Batal</button>
          </div>
        </div>
        <p class="pt-hint">Maksimal 50 template. Shortcut Alt+1 sampai Alt+9.</p>
      </section>
    </div>
    <div class="pt-tabs" role="tablist" aria-label="Bagian panel">
      <button class="pt-tab" id="ptTabPrompt" type="button" role="tab" aria-selected="true" aria-controls="ptViewPrompt" tabindex="0" data-tab="prompt">Prompt</button>
      <button class="pt-tab" id="ptTabNote" type="button" role="tab" aria-selected="false" aria-controls="ptViewNote" tabindex="-1" data-tab="note">Note</button>
      <button class="pt-tab" id="ptTabOptions" type="button" role="tab" aria-selected="false" aria-controls="ptViewOptions" tabindex="-1" data-tab="options">Options</button>
    </div>`;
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
  const optionListEl = panel.querySelector('.pt-option-list');
  const dragHandle = panel.querySelector('#ptDrag');
  const noteEl = panel.querySelector('#ptNote');
  const noteStatusEl = panel.querySelector('#ptNoteStatus');
  const optionStatusEl = panel.querySelector('#ptOptionStatus');
  const editorEl = panel.querySelector('.pt-editor');
  const templateTitleEl = panel.querySelector('#ptTemplateTitle');
  const templatePromptEl = panel.querySelector('#ptTemplatePrompt');

  function setOptionListDisabled(disabled) {
    optionListEl.setAttribute('aria-disabled', String(disabled));
    for (const button of optionListEl.querySelectorAll('button[data-action]')) {
      button.disabled = disabled || button.dataset.edgeDisabled === 'true';
    }
  }

  function createTemplateId() {
    return globalThis.crypto?.randomUUID?.() || 'tpl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function defaultTemplates() {
    return DEFAULT_TEMPLATES.map((template) => ({ id: createTemplateId(), ...template }));
  }

  function normalizeStored(value) {
    if (!Array.isArray(value) || value.length > MAX_TEMPLATES || !value.every((item) =>
      item && typeof item.title === 'string' && typeof item.prompt === 'string' &&
      item.title.trim().length > 0 && item.prompt.trim().length > 0 &&
      item.title.length <= MAX_TITLE_LENGTH && item.prompt.length <= MAX_PROMPT_LENGTH
    )) return defaultTemplates();

    const usedIds = new Set();
    return value.map((item) => {
      let id = typeof item.id === 'string' && item.id.length <= 64 ? item.id : '';
      if (!id || usedIds.has(id)) id = createTemplateId();
      usedIds.add(id);
      return { id, title: item.title, prompt: item.prompt };
    });
  }

  function renderPromptList() {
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
      empty.className = 'pt-empty';
      empty.textContent = 'Belum ada prompt. Buka tab Options untuk menambahkan.';
      listEl.appendChild(empty);
    }
  }

  function renderOptions() {
    optionListEl.replaceChildren();
    templates.forEach((template, index) => {
      const row = document.createElement('div');
      row.className = 'pt-option-row';
      row.setAttribute('role', 'listitem');
      const meta = document.createElement('div');
      meta.className = 'pt-option-meta';
      const title = document.createElement('span');
      title.className = 'pt-option-title';
      title.textContent = (index + 1) + '. ' + template.title;
      const preview = document.createElement('span');
      preview.className = 'pt-option-preview';
      preview.textContent = template.prompt;
      meta.append(title, preview);
      const actions = document.createElement('div');
      actions.className = 'pt-option-ops';
      const operations = [
        ['up', '↑', 'Naikkan'], ['down', '↓', 'Turunkan'],
        ['edit', 'Edit', 'Edit'], ['delete', '×', 'Hapus']
      ];
      for (const [action, label, accessibleLabel] of operations) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'pt-action';
        button.dataset.action = action;
        button.dataset.id = template.id;
        button.textContent = label;
        button.setAttribute('aria-label', accessibleLabel + ' template ' + template.title);
        if ((action === 'up' && index === 0) || (action === 'down' && index === templates.length - 1)) button.dataset.edgeDisabled = 'true';
        actions.appendChild(button);
      }
      row.append(meta, actions);
      optionListEl.appendChild(row);
    });
    if (!templates.length) {
      const empty = document.createElement('p');
      empty.className = 'pt-empty';
      empty.textContent = 'Belum ada template. Tekan “+ Tambah”.';
      optionListEl.appendChild(empty);
    }
    setOptionListDisabled(!editorEl.hidden);
  }

  function render() {
    renderPromptList();
    renderOptions();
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

  function setActiveTab(name, focusTab = false) {
    activeTab = name;
    for (const tab of panel.querySelectorAll('.pt-tab')) {
      const selected = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    }
    for (const view of panel.querySelectorAll('.pt-view')) view.hidden = view.dataset.view !== name;
  }

  function onTabClick(event) {
    const tab = event.target.closest('.pt-tab[data-tab]');
    if (tab) setActiveTab(tab.dataset.tab);
  }

  function onTabKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = [...panel.querySelectorAll('.pt-tab')];
    const current = tabs.findIndex((tab) => tab.dataset.tab === activeTab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : (current + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
    event.preventDefault();
    setActiveTab(tabs[next].dataset.tab, true);
  }

  function setOptionStatus(message, isError = false) {
    optionStatusEl.textContent = message;
    optionStatusEl.dataset.error = String(isError);
  }

  function openTemplateEditor(template = null) {
    editingTemplateId = template?.id ?? null;
    templateTitleEl.value = template?.title ?? '';
    templatePromptEl.value = template?.prompt ?? '';
    editorEl.hidden = false;
    setOptionListDisabled(true);
    panel.querySelector('#ptAddTemplate').hidden = true;
    setOptionStatus(editingTemplateId ? 'Edit template' : 'Template baru');
    templateTitleEl.focus();
  }

  function closeTemplateEditor() {
    editorEl.hidden = true;
    setOptionListDisabled(false);
    panel.querySelector('#ptAddTemplate').hidden = false;
    editingTemplateId = null;
    templateTitleEl.value = '';
    templatePromptEl.value = '';
    setOptionStatus(templates.length + ' template tersedia.');
  }

  async function persistTemplates(next, message) {
    const normalized = normalizeStored(next);
    if (!extensionLocalStorage?.set) {
      setOptionStatus('Chrome storage tidak tersedia di konteks ini.', true);
      return false;
    }
    try {
      await extensionLocalStorage.set({ [STORAGE_KEY]: normalized });
      templates = normalized;
      render();
      setOptionStatus(message);
      return true;
    } catch (error) {
      setOptionStatus('Gagal menyimpan: ' + (error?.message || 'penyimpanan tidak tersedia.'), true);
      return false;
    }
  }

  async function onOptionListClick(event) {
    const button = event.target.closest('button[data-action][data-id]');
    if (!button || !optionListEl.contains(button)) return;
    const index = templates.findIndex((item) => item.id === button.dataset.id);
    if (index < 0) return;
    const action = button.dataset.action;
    if (action === 'edit') {
      openTemplateEditor(templates[index]);
    } else if (action === 'delete') {
      if (!window.confirm('Hapus template “' + templates[index].title + '”?')) return;
      await persistTemplates(templates.filter((item) => item.id !== button.dataset.id), 'Template dihapus.');
    } else if ((action === 'up' && index > 0) || (action === 'down' && index < templates.length - 1)) {
      const next = [...templates];
      const adjacent = action === 'up' ? index - 1 : index + 1;
      [next[index], next[adjacent]] = [next[adjacent], next[index]];
      await persistTemplates(next, 'Urutan template diperbarui.');
    }
  }

  async function onTemplateSave() {
    const title = templateTitleEl.value.trim();
    const prompt = templatePromptEl.value.trim();
    if (!title || !prompt) {
      setOptionStatus('Judul dan isi prompt wajib diisi.', true);
      return;
    }
    if (title.length > MAX_TITLE_LENGTH || prompt.length > MAX_PROMPT_LENGTH) {
      setOptionStatus('Judul atau isi prompt melewati batas karakter.', true);
      return;
    }
    let next;
    if (editingTemplateId) {
      if (!templates.some((item) => item.id === editingTemplateId)) {
        setOptionStatus('Template sudah berubah. Muat ulang panel lalu coba lagi.', true);
        return;
      }
      next = templates.map((item) => item.id === editingTemplateId ? { ...item, title, prompt } : item);
    } else {
      if (templates.length >= MAX_TEMPLATES) {
        setOptionStatus('Maksimal 50 template.', true);
        return;
      }
      next = [...templates, { id: createTemplateId(), title, prompt }];
    }
    if (await persistTemplates(next, 'Template tersimpan.')) closeTemplateEditor();
  }

  function onAddTemplate() {
    if (templates.length >= MAX_TEMPLATES) {
      setOptionStatus('Maksimal 50 template.', true);
      return;
    }
    openTemplateEditor();
  }

  const importFileEl = panel.querySelector('#ptImportFile');
  function exportTemplates() {
    try {
      const blob = new Blob([JSON.stringify(templates, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'template-prompt.json'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setOptionStatus('Ekspor template dimulai.');
    } catch (error) { setOptionStatus('Gagal mengekspor: ' + (error?.message || 'kesalahan.'), true); }
  }
  function requestTemplateImport() { importFileEl.click(); }
  async function importTemplates() {
    const file = importFileEl.files?.[0];
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new RangeError('Ukuran file maksimal 1 MB.');
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed) || parsed.length > MAX_TEMPLATES) throw new TypeError('Format atau jumlah template tidak valid.');
      const imported = normalizeStored(parsed);
      if (imported.length !== parsed.length) throw new TypeError('Data template tidak valid.');
      await persistTemplates(imported, imported.length + ' template berhasil diimpor.');
    } catch (error) { setOptionStatus('Impor ditolak: ' + (error?.message || 'format tidak valid.'), true); }
    finally { importFileEl.value = ''; }
  }
  async function resetTemplates() {
    if (!window.confirm('Kembalikan template ke bawaan? Template buatan akan diganti.')) return;
    if (await persistTemplates(defaultTemplates(), 'Template bawaan dipulihkan.')) closeTemplateEditor();
  }

  function setNoteStatus(message, isError = false) {
    noteStatusEl.textContent = message;
    noteStatusEl.dataset.error = String(isError);
  }

  function onNoteInput() {
    setNoteStatus('Menyimpan catatan…');
    if (noteSaveTimer !== null) clearTimeout(noteSaveTimer);
    noteSaveTimer = window.setTimeout(onNoteSave, 450);
  }

  function onNoteSave() {
    if (noteSaveTimer !== null) clearTimeout(noteSaveTimer);
    noteSaveTimer = null;
    const value = noteEl.value.slice(0, MAX_NOTE_LENGTH);
    if (!extensionLocalStorage?.set) {
      setNoteStatus('Chrome storage tidak tersedia di konteks ini.', true);
      return;
    }
    extensionLocalStorage.set({ [NOTE_STORAGE_KEY]: value }, () => {
      if (globalThis.chrome?.runtime?.lastError) {
        setNoteStatus('Gagal menyimpan catatan.', true);
        return;
      }
      setNoteStatus('Catatan tersimpan untuk ' + location.hostname + '.');
    });
  }

  function onNoteClear() {
    if (!window.confirm('Hapus catatan untuk situs ini?')) return;
    if (noteSaveTimer !== null) clearTimeout(noteSaveTimer);
    noteSaveTimer = null;
    if (!extensionLocalStorage?.remove) {
      setNoteStatus('Chrome storage tidak tersedia di konteks ini.', true);
      return;
    }
    extensionLocalStorage.remove(NOTE_STORAGE_KEY, () => {
      if (globalThis.chrome?.runtime?.lastError) {
        setNoteStatus('Gagal menghapus catatan.', true);
        return;
      }
      noteEl.value = '';
      setNoteStatus('Catatan dihapus.');
    });
  }

  function loadStoredData() {
    if (!extensionLocalStorage?.get) {
      templates = defaultTemplates();
      render();
      setOptionStatus('Chrome storage tidak tersedia di konteks ini.', true);
      setNoteStatus('Catatan tidak dapat dimuat atau disimpan.', true);
      return;
    }
    extensionLocalStorage.get([STORAGE_KEY, NOTE_STORAGE_KEY], (result) => {
      if (destroyed) return;
      if (globalThis.chrome?.runtime?.lastError) {
        templates = defaultTemplates();
        setOptionStatus('Penyimpanan tidak dapat dibaca.', true);
        setNoteStatus('Catatan belum dapat dimuat.', true);
      } else {
        templates = Array.isArray(result[STORAGE_KEY]) ? normalizeStored(result[STORAGE_KEY]) : defaultTemplates();
        noteEl.value = typeof result[NOTE_STORAGE_KEY] === 'string' ? result[NOTE_STORAGE_KEY].slice(0, MAX_NOTE_LENGTH) : '';
        setOptionStatus(templates.length + ' template tersedia.');
        setNoteStatus('Catatan untuk ' + location.hostname + '.');
      }
      render();
    });
  }

  function onMinimize() { panel.classList.toggle('min'); }
  function onClose() { panel.hidden = true; fab.hidden = false; }
  function onFab() { openPanel(); }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    const rect = panel.getBoundingClientRect();
    drag = { pointerId: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    try { dragHandle.setPointerCapture(event.pointerId); } catch { drag = null; }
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
    const active = shadow.activeElement || document.activeElement;
    if (active && (isEditable(active) || active.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]'))) return;
    const template = templates[Number(match[1]) - 1];
    if (!template) return;
    event.preventDefault();
    insertPrompt(template.prompt);
  }

  const onStorageChanged = (changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes[STORAGE_KEY]) {
      templates = normalizeStored(changes[STORAGE_KEY].newValue);
      render();
      setOptionStatus(templates.length + ' template tersedia.');
    }
    if (changes[NOTE_STORAGE_KEY]) {
      const storedValue = changes[NOTE_STORAGE_KEY].newValue;
      const value = typeof storedValue === 'string' ? storedValue.slice(0, MAX_NOTE_LENGTH) : '';
      if (shadow.activeElement !== noteEl && value !== noteEl.value) {
        noteEl.value = value;
        setNoteStatus('Catatan diperbarui dari tab lain.');
      }
    }
  };
  function onPageHide(event) {
    if (noteSaveTimer !== null) onNoteSave();
    // Keep the controller intact when the browser stores this page in BFCache.
    if (!event.persisted) cleanup();
  }

  function cleanup() {
    if (destroyed) return;
    destroyed = true;
    if (toastTimer !== null) clearTimeout(toastTimer);
    if (noteSaveTimer !== null) clearTimeout(noteSaveTimer);
    if (storageChangeEvents?.removeListener) storageChangeEvents.removeListener(onStorageChanged);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('focusin', onFocusIn, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', onPageHide);
    dragHandle.removeEventListener('pointerdown', onPointerDown);
    dragHandle.removeEventListener('pointermove', onPointerMove);
    dragHandle.removeEventListener('pointerup', stopDrag);
    dragHandle.removeEventListener('pointercancel', stopDrag);
    dragHandle.removeEventListener('lostpointercapture', stopDrag);
    listEl.removeEventListener('click', onListClick);
    optionListEl.removeEventListener('click', onOptionListClick);
    panel.querySelector('.pt-tabs').removeEventListener('click', onTabClick);
    panel.querySelector('.pt-tabs').removeEventListener('keydown', onTabKeyDown);
    panel.querySelector('#ptMin').removeEventListener('click', onMinimize);
    panel.querySelector('#ptClose').removeEventListener('click', onClose);
    panel.querySelector('#ptNoteSave').removeEventListener('click', onNoteSave);
    panel.querySelector('#ptNoteClear').removeEventListener('click', onNoteClear);
    noteEl.removeEventListener('input', onNoteInput);
    panel.querySelector('#ptAddTemplate').removeEventListener('click', onAddTemplate);
    panel.querySelector('#ptTemplateSave').removeEventListener('click', onTemplateSave);
    panel.querySelector('#ptTemplateCancel').removeEventListener('click', closeTemplateEditor);
    panel.querySelector('#ptExportTemplates').removeEventListener('click', exportTemplates);
    panel.querySelector('#ptImportTemplates').removeEventListener('click', requestTemplateImport);
    panel.querySelector('#ptResetTemplates').removeEventListener('click', resetTemplates);
    importFileEl.removeEventListener('change', importTemplates);
    fab.removeEventListener('click', onFab);
    host.remove();
    if (window[CONTROLLER_KEY]?.cleanup === cleanup) delete window[CONTROLLER_KEY];
  }

  listEl.addEventListener('click', onListClick);
  optionListEl.addEventListener('click', onOptionListClick);
  panel.querySelector('.pt-tabs').addEventListener('click', onTabClick);
  panel.querySelector('.pt-tabs').addEventListener('keydown', onTabKeyDown);
  panel.querySelector('#ptMin').addEventListener('click', onMinimize);
  panel.querySelector('#ptClose').addEventListener('click', onClose);
  panel.querySelector('#ptNoteSave').addEventListener('click', onNoteSave);
  panel.querySelector('#ptNoteClear').addEventListener('click', onNoteClear);
  noteEl.addEventListener('input', onNoteInput);
  panel.querySelector('#ptAddTemplate').addEventListener('click', onAddTemplate);
  panel.querySelector('#ptTemplateSave').addEventListener('click', onTemplateSave);
  panel.querySelector('#ptTemplateCancel').addEventListener('click', closeTemplateEditor);
  panel.querySelector('#ptExportTemplates').addEventListener('click', exportTemplates);
  panel.querySelector('#ptImportTemplates').addEventListener('click', requestTemplateImport);
  panel.querySelector('#ptResetTemplates').addEventListener('click', resetTemplates);
  importFileEl.addEventListener('change', importTemplates);
  fab.addEventListener('click', onFab);
  dragHandle.addEventListener('pointerdown', onPointerDown);
  dragHandle.addEventListener('pointermove', onPointerMove);
  dragHandle.addEventListener('pointerup', stopDrag);
  dragHandle.addEventListener('pointercancel', stopDrag);
  dragHandle.addEventListener('lostpointercapture', stopDrag);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('focusin', onFocusIn, true);
  window.addEventListener('resize', onResize);
  window.addEventListener('pagehide', onPageHide);
  if (storageChangeEvents?.addListener) storageChangeEvents.addListener(onStorageChanged);

  window[CONTROLLER_KEY] = { open: openPanel, cleanup };
  loadStoredData();
  render();
})();