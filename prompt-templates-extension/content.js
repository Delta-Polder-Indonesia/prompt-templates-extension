(() => {
  if (window.__ptPanelInjected) return;
  window.__ptPanelInjected = true;

  const STORAGE_KEY = 'pt_templates';

  const DEFAULT_TEMPLATES = [
    {
      title: 'Review & Audit',
      prompt: 'Bertindaklah sebagai senior software engineer. Review dan audit kode berikut secara menyeluruh. Fokus pada: bug/logika, keamanan, performa, dan best practice. Tulis temuan dalam daftar prioritas (Kritis / Sedang / Rendah) dan berikan saran perbaikan untuk tiap temuan.\n\nKode:\n```\n\n```'
    },
    {
      title: 'Commit & Push',
      prompt: 'Buatkan pesan commit Git yang baik mengikuti konvensi Conventional Commits untuk perubahan berikut. Berikan juga urutan perintah git add, git commit, dan git push yang siap dijalankan.\n\nPerubahan:\n```\n\n```'
    },
    {
      title: 'Jelaskan Kode',
      prompt: 'Jelaskan kode berikut dengan bahasa sederhana, baris per baris. Jelaskan juga fungsi keseluruhan, variabel penting, dan potensi masalahnya.\n\nKode:\n```\n\n```'
    },
    {
      title: 'Buat Dokumentasi',
      prompt: 'Buatkan dokumentasi README yang rapi untuk proyek berikut: deskripsi, fitur, cara instalasi, cara penggunaan, dan contoh. Gunakan format Markdown.\n\nDetail proyek:\n\n'
    },
    {
      title: 'Debug Error',
      prompt: 'Bantu saya memperbaiki error berikut. Jelaskan penyebabnya, lalu berikan solusi langkah demi langkah beserta kode perbaikannya.\n\nError:\n```\n\n```\n\nKode terkait:\n```\n\n```'
    }
  ];

  let templates = DEFAULT_TEMPLATES;

  // ---------- Bangun panel (Shadow DOM agar tidak bentrok dengan CSS situs) ----------
  const host = document.createElement('div');
  host.id = 'pt-panel-host';
  (document.documentElement || document.body).appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = [
    ':host { all: initial; }',
    '.pt-panel { position: fixed; right: 16px; bottom: 16px; width: 310px; max-width: calc(100vw - 32px); z-index: 2147483647; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; background: #1e2433; color: #eef1f8; border-radius: 16px; box-shadow: 0 12px 40px rgba(0,0,0,.45); border: 1px solid rgba(255,255,255,.08); overflow: hidden; user-select: none; }',
    '.pt-header { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; background: #262d42; cursor: move; }',
    '.pt-title { font-size: 13.5px; font-weight: 700; }',
    '.pt-actions { display: flex; gap: 6px; }',
    '.pt-btn { width: 26px; height: 26px; border-radius: 8px; border: none; background: rgba(255,255,255,.08); color: #eef1f8; cursor: pointer; font-size: 15px; line-height: 1; }',
    '.pt-btn:hover { background: rgba(255,255,255,.18); }',
    '.pt-body { padding: 10px; }',
    '.pt-panel.min .pt-body { display: none; }',
    '.pt-list { display: flex; flex-direction: column; gap: 6px; max-height: 320px; overflow-y: auto; }',
    '.pt-item { display: flex; gap: 10px; align-items: flex-start; width: 100%; text-align: left; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.07); border-radius: 12px; padding: 9px 10px; color: #eef1f8; cursor: pointer; font-family: inherit; }',
    '.pt-item:hover { background: rgba(99,102,241,.25); border-color: rgba(99,102,241,.6); }',
    '.pt-num { flex: 0 0 auto; width: 24px; height: 24px; border-radius: 50%; background: #6366f1; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 12px; }',
    '.pt-item-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }',
    '.pt-item-title { font-size: 13px; font-weight: 600; }',
    '.pt-item-preview { font-size: 11.5px; color: #aab3c8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.pt-hint { margin-top: 9px; font-size: 11px; color: #8b94ab; line-height: 1.5; }',
    '.pt-fab { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 52px; height: 52px; border-radius: 50%; border: none; background: #6366f1; color: #fff; font-size: 24px; cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,.4); }',
    '.pt-fab:hover { background: #4f52d8; }',
    '.pt-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483647; background: #111827; color: #fff; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; font-size: 13px; padding: 10px 16px; border-radius: 999px; box-shadow: 0 8px 24px rgba(0,0,0,.4); }'
  ].join('\n');
  shadow.appendChild(style);

  const panel = document.createElement('div');
  panel.className = 'pt-panel';
  panel.innerHTML =
    '<div class="pt-header">' +
      '<span class="pt-title">📋 Template Prompt</span>' +
      '<div class="pt-actions">' +
        '<button class="pt-btn" id="ptMin" title="Sembunyikan">–</button>' +
        '<button class="pt-btn" id="ptClose" title="Tutup">×</button>' +
      '</div>' +
    '</div>' +
    '<div class="pt-body">' +
      '<div class="pt-list"></div>' +
      '<div class="pt-hint">Klik nomor untuk memasukkan prompt ke kolom chat • Alt+1 s/d Alt+9 • Seret judul untuk memindahkan panel</div>' +
    '</div>';
  shadow.appendChild(panel);

  const fab = document.createElement('button');
  fab.className = 'pt-fab';
  fab.textContent = '📋';
  fab.title = 'Tampilkan Template Prompt';
  fab.hidden = true;
  shadow.appendChild(fab);

  const toastEl = document.createElement('div');
  toastEl.className = 'pt-toast';
  toastEl.hidden = true;
  shadow.appendChild(toastEl);

  const listEl = panel.querySelector('.pt-list');
  const header = panel.querySelector('.pt-header');

  // ---------- Render daftar template ----------
  function render() {
    listEl.innerHTML = '';
    templates.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'pt-item';
      b.innerHTML =
        '<span class="pt-num">' + (i + 1) + '</span>' +
        '<span class="pt-item-text">' +
          '<span class="pt-item-title"></span>' +
          '<span class="pt-item-preview"></span>' +
        '</span>';
      b.querySelector('.pt-item-title').textContent = t.title;
      b.querySelector('.pt-item-preview').textContent = t.prompt;
      b.addEventListener('click', () => insertPrompt(t.prompt));
      listEl.appendChild(b);
    });
    if (!templates.length) {
      const p = document.createElement('div');
      p.className = 'pt-hint';
      p.textContent = 'Belum ada template. Klik ikon extension untuk menambah.';
      listEl.appendChild(p);
    }
  }

  // ---------- Cari kolom chat & masukkan prompt ----------
  function findChatInput() {
    const candidates = [];
    document.querySelectorAll('textarea, [contenteditable="true"], input[type="text"]').forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      // Skor: utamakan yang paling bawah di layar (biasanya composer chat)
      candidates.push({ el, score: r.top + r.width / 10 });
    });
    candidates.sort((a, b) => b.score - a.score);
    return candidates.length ? candidates[0].el : null;
  }

  function insertPrompt(text) {
    const el = findChatInput();
    if (!el) {
      toast('Kolom chat tidak ditemukan di halaman ini.');
      return;
    }
    el.focus();

    if (el.isContentEditable) {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      const ok = document.execCommand('insertText', false, text);
      if (!ok) {
        range.insertNode(document.createTextNode(text));
        range.collapse(false);
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
    } else {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value') && Object.getOwnPropertyDescriptor(proto, 'value').set;
      const current = el.value || '';
      const sep = current && !current.endsWith('\n') ? '\n' : '';
      if (setter) setter.call(el, current + sep + text);
      else el.value = current + sep + text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      try { el.selectionStart = el.selectionEnd = el.value.length; } catch (e) {}
    }

    if (el.animate) {
      el.animate(
        [{ boxShadow: '0 0 0 3px rgba(99,102,241,.9)' }, { boxShadow: '0 0 0 0 rgba(99,102,241,0)' }],
        { duration: 900, easing: 'ease-out' }
      );
    }
    toast('Prompt dimasukkan ke kolom chat ✓');
  }

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2400);
  }

  // ---------- Tombol panel ----------
  panel.querySelector('#ptMin').addEventListener('click', () => panel.classList.toggle('min'));
  panel.querySelector('#ptClose').addEventListener('click', () => { panel.hidden = true; fab.hidden = false; });
  fab.addEventListener('click', () => { panel.hidden = false; fab.hidden = true; });

  // ---------- Seret panel ----------
  let drag = null;
  header.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.pt-btn')) return;
    const r = panel.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    header.setPointerCapture(e.pointerId);
  });
  header.addEventListener('pointermove', (e) => {
    if (!drag) return;
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.left = (e.clientX - drag.dx) + 'px';
    panel.style.top = (e.clientY - drag.dy) + 'px';
  });
  header.addEventListener('pointerup', () => { drag = null; });

  // ---------- Shortcut Alt+1..Alt+9 ----------
  document.addEventListener('keydown', (e) => {
    if (!e.altKey) return;
    const m = /^Digit([1-9])$/.exec(e.code || '');
    if (!m) return;
    const idx = parseInt(m[1], 10) - 1;
    if (templates[idx]) {
      e.preventDefault();
      insertPrompt(templates[idx].prompt);
    }
  });

  // ---------- Muat & sinkron template ----------
  chrome.storage.local.get(STORAGE_KEY, (res) => {
    const t = res[STORAGE_KEY];
    templates = Array.isArray(t) && t.length ? t : DEFAULT_TEMPLATES;
    render();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes[STORAGE_KEY]) {
      const t = changes[STORAGE_KEY].newValue;
      templates = Array.isArray(t) && t.length ? t : DEFAULT_TEMPLATES;
      render();
    }
  });
})();
