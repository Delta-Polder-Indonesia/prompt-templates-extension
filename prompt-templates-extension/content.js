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
  let activeView = 'prompt';
  let editingTemplateId = null;
  let destroyed = false;

  const host = document.createElement('div');
  host.id = 'pt-panel-host';
  (document.documentElement || document.body).appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host { all:initial; color-scheme:dark; }
    *,*::before,*::after { box-sizing:border-box; }
    .pt-panel { position:fixed; right:16px; bottom:16px; display:flex; flex-direction:column; width:356px; max-width:calc(100vw - 32px); height:min(452px,calc(100vh - 32px)); min-height:280px; z-index:2147483647; overflow:hidden; border:1px solid rgba(63,63,70,.9); border-radius:12px; background:#111114; color:#f4f4f5; box-shadow:0 20px 50px rgba(0,0,0,.75); font:13px/1.4 Inter,system-ui,-apple-system,"Segoe UI",sans-serif; user-select:none; }
    .pt-header { height:44px; min-height:44px; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:0 14px; border-bottom:1px solid rgba(39,39,42,.9); background:#111114; }
    .pt-brand { display:flex; align-items:center; gap:8px; min-width:0; }
    .pt-drag { width:24px; height:24px; display:flex; align-items:center; justify-content:center; flex:0 0 auto; padding:0; border:1px solid rgba(63,63,70,.8); border-radius:6px; background:#202026; color:#e4e4e7; cursor:grab; touch-action:none; }
    .pt-drag:hover { border-color:#52525b; background:#27272a; color:#fff; }
    .pt-drag:active { cursor:grabbing; }
    .pt-drag svg { width:20px; height:20px; }
    .pt-title { overflow:hidden; color:#f4f4f5; font-size:13px; font-weight:600; letter-spacing:-.02em; text-overflow:ellipsis; white-space:nowrap; }
    .pt-actions { display:flex; align-items:center; gap:4px; }
    .pt-btn { width:28px; height:28px; display:flex; align-items:center; justify-content:center; padding:0; border:0; border-radius:6px; background:transparent; color:#a1a1aa; cursor:pointer; transition:background .15s,color .15s; }
    .pt-btn:hover { background:rgba(39,39,42,.8); color:#fafafa; }
    .pt-btn svg { width:14px; height:14px; }
    .pt-btn:focus-visible, .pt-drag:focus-visible, .pt-item:focus-visible, .pt-action:focus-visible, .pt-tab:focus-visible, .pt-fab:focus-visible { outline:2px solid #a1a1aa; outline-offset:2px; }
    .pt-body { min-height:0; height:352px; flex:1 1 auto; overflow:hidden; background:#111114; }
    .pt-view { width:100%; height:100%; min-height:0; display:none; flex-direction:column; gap:10px; padding:12px; }
    .pt-view:not([hidden]) { display:flex; }
    .pt-view[hidden], .pt-panel[hidden], .pt-fab[hidden], .pt-toast[hidden], .pt-action[hidden] { display:none !important; }
    .pt-panel.min .pt-body, .pt-panel.min .pt-tabs { display:none; }
    .pt-list, .pt-option-list { min-height:0; flex:1 1 auto; display:flex; flex-direction:column; gap:6px; overflow-y:auto; overflow-x:hidden; padding-right:2px; overscroll-behavior:contain; }
    .pt-list::-webkit-scrollbar, .pt-option-list::-webkit-scrollbar, .pt-note::-webkit-scrollbar, .pt-field::-webkit-scrollbar { width:5px; }
    .pt-list::-webkit-scrollbar-thumb, .pt-option-list::-webkit-scrollbar-thumb, .pt-note::-webkit-scrollbar-thumb, .pt-field::-webkit-scrollbar-thumb { border-radius:999px; background:#27272a; }
    .pt-list::-webkit-scrollbar-thumb:hover, .pt-option-list::-webkit-scrollbar-thumb:hover, .pt-note::-webkit-scrollbar-thumb:hover, .pt-field::-webkit-scrollbar-thumb:hover { background:#3f3f46; }
    .pt-prompt-row { width:100%; flex:0 0 auto; }
    .pt-item { width:100%; min-height:48px; display:flex; align-items:flex-start; gap:10px; padding:10px; border:1px solid rgba(39,39,42,.9); border-radius:8px; background:rgba(24,24,28,.85); color:#f4f4f5; text-align:left; cursor:pointer; font:inherit; transition:border-color .15s,background .15s; }
    .pt-item:hover { border-color:#3f3f46; background:#202026; }
    .pt-num { width:21px; height:21px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; margin-top:1px; border:1px solid rgba(63,63,70,.8); border-radius:5px; background:#09090b; color:#a1a1aa; font:500 10.5px/1 "JetBrains Mono",ui-monospace,monospace; }
    .pt-item-text { min-width:0; flex:1; display:flex; flex-direction:column; gap:2px; }
    .pt-item-title { overflow:hidden; color:#f4f4f5; font-size:12.5px; font-weight:500; line-height:1.35; text-overflow:ellipsis; white-space:nowrap; }
    .pt-item-preview { overflow:hidden; color:#a1a1aa; font-size:11.5px; line-height:1.35; text-overflow:ellipsis; white-space:nowrap; }
    .pt-helper { min-height:22px; flex:0 0 auto; display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:4px; color:#71717a; font-size:11px; }
    .pt-kbd { flex:0 0 auto; padding:2px 6px; border:1px solid #27272a; border-radius:5px; background:#09090b; color:#a1a1aa; font:10px/1.3 "JetBrains Mono",ui-monospace,monospace; }
    .pt-empty { margin:auto; padding:22px 8px; color:#71717a; font-size:12px; text-align:center; }
    .pt-note-top { min-height:24px; flex:0 0 auto; display:flex; align-items:center; justify-content:space-between; gap:8px; color:#a1a1aa; font-size:11px; }
    .pt-domain { max-width:130px; overflow:hidden; padding:2px 6px; border:1px solid rgba(39,39,42,.9); border-radius:5px; background:#09090b; color:#71717a; font:10px/1.3 "JetBrains Mono",ui-monospace,monospace; text-overflow:ellipsis; white-space:nowrap; }
    .pt-note { width:100%; min-height:0; flex:1 1 auto; resize:none; overflow:auto; padding:10px 11px; border:1px solid #27272a; border-radius:8px; outline:none; background:#09090b; color:#e4e4e7; font:12.5px/1.55 Inter,system-ui,-apple-system,"Segoe UI",sans-serif; user-select:text; transition:border-color .15s,box-shadow .15s; }
    .pt-note::placeholder, .pt-field::placeholder { color:#52525b; }
    .pt-note:focus, .pt-field:focus { border-color:#52525b; box-shadow:0 0 0 1px rgba(82,82,91,.35); }
    .pt-note-actions, .pt-editor-actions { min-height:28px; flex:0 0 auto; display:flex; align-items:center; justify-content:space-between; gap:7px; }
    .pt-status { min-width:0; flex:1 1 auto; overflow:hidden; color:#71717a; font-size:11px; text-overflow:ellipsis; white-space:nowrap; }
    .pt-status[data-error="true"], .pt-option-count[data-error="true"] { color:#fca5a5; }
    .pt-action { min-height:28px; display:inline-flex; align-items:center; justify-content:center; gap:5px; padding:0 10px; border:1px solid #27272a; border-radius:6px; background:#09090b; color:#d4d4d8; cursor:pointer; font:500 12px/1 Inter,system-ui,-apple-system,"Segoe UI",sans-serif; transition:background .15s,color .15s; }
    .pt-action:hover { background:#202026; color:#fff; }
    .pt-action.primary { border-color:#e4e4e7; background:#e4e4e7; color:#09090b; }
    .pt-action.primary:hover { background:#fff; }
    .pt-action:disabled { opacity:.3; cursor:not-allowed; }
    .pt-note-actions #ptNoteSave, .pt-editor-actions .pt-action { padding-inline:12px; }
    .pt-options-head { min-height:28px; flex:0 0 auto; display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .pt-option-count { color:#a1a1aa; font-size:12px; }
    .pt-option-row { min-height:44px; display:flex; align-items:center; gap:8px; padding:8px; border:1px solid rgba(39,39,42,.9); border-radius:8px; background:rgba(24,24,28,.85); }
    .pt-option-meta { min-width:0; flex:1 1 auto; }
    .pt-option-title { min-width:0; display:flex; align-items:center; gap:4px; overflow:hidden; color:#f4f4f5; font-size:12.5px; font-weight:500; line-height:1.35; white-space:nowrap; }
    .pt-option-index { flex:0 0 auto; color:#71717a; font:500 11px/1.35 "JetBrains Mono",ui-monospace,monospace; }
    .pt-option-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .pt-option-preview { display:block; overflow:hidden; margin-top:2px; color:#71717a; font-size:11px; line-height:1.35; text-overflow:ellipsis; white-space:nowrap; }
    .pt-option-ops { flex:0 0 auto; display:flex; align-items:center; gap:2px; }
    .pt-option-ops .pt-action { width:24px; min-height:24px; padding:0; border-color:transparent; background:transparent; color:#a1a1aa; }
    .pt-option-ops .pt-action.edit { width:auto; padding:0 7px; border-color:#27272a; background:#09090b; color:#d4d4d8; }
    .pt-option-ops .pt-action svg { width:14px; height:14px; flex:0 0 auto; }
    .pt-option-ops .pt-action.delete { color:#71717a; }
    .pt-option-ops .pt-action.delete:hover { background:rgba(127,29,29,.25); color:#f87171; }
    .pt-option-list[aria-disabled="true"] { opacity:.5; pointer-events:none; }
    .pt-editor-head { min-height:25px; flex:0 0 auto; display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .pt-editor-heading { color:#e4e4e7; font-size:12.5px; font-weight:500; }
    .pt-editor-cancel { padding:3px 5px; border:0; background:transparent; color:#a1a1aa; cursor:pointer; font:11.5px/1 Inter,system-ui,-apple-system,"Segoe UI",sans-serif; }
    .pt-editor-cancel:hover { color:#e4e4e7; }
    .pt-editor-fields { min-height:0; flex:1 1 auto; display:flex; flex-direction:column; gap:8px; }
    .pt-field { width:100%; min-height:32px; flex:0 0 auto; padding:7px 10px; border:1px solid #27272a; border-radius:8px; outline:none; background:#09090b; color:#f4f4f5; font:12.5px/1.4 Inter,system-ui,-apple-system,"Segoe UI",sans-serif; user-select:text; }
    .pt-field.prompt { min-height:0; flex:1 1 auto; resize:none; overflow:auto; padding:8px 10px; }
    .pt-editor-actions { justify-content:flex-end; }
    .pt-tabs { flex:0 0 auto; padding:8px; border-top:1px solid rgba(39,39,42,.9); background:#111114; }
    .pt-tab-nav { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:4px; padding:4px; border:1px solid rgba(39,39,42,.9); border-radius:8px; background:#09090b; }
    .pt-tab { height:32px; display:flex; align-items:center; justify-content:center; gap:6px; padding:0 5px; border:0; border-radius:6px; background:transparent; color:#a1a1aa; cursor:pointer; font:500 12px/1 Inter,system-ui,-apple-system,"Segoe UI",sans-serif; transition:background .15s,color .15s; }
    .pt-tab:hover { color:#e4e4e7; }
    .pt-tab[aria-selected="true"] { background:rgba(39,39,42,.9); color:#f4f4f5; box-shadow:0 1px 2px rgba(0,0,0,.35); }
    .pt-tab svg { width:14px; height:14px; flex:0 0 auto; }
    .pt-fab { position:fixed; right:24px; bottom:24px; z-index:2147483647; height:36px; padding:0 14px; border:1px solid #3f3f46; border-radius:8px; background:#18181c; color:#e4e4e7; box-shadow:0 12px 30px rgba(0,0,0,.6); cursor:pointer; font:500 12px Inter,system-ui,-apple-system,"Segoe UI",sans-serif; }
    .pt-fab:hover { background:#27272a; }
    .pt-toast { position:absolute; left:50%; bottom:58px; z-index:2; max-width:calc(100% - 24px); overflow:hidden; transform:translateX(-50%); padding:6px 10px; border-radius:6px; background:#e4e4e7; color:#09090b; box-shadow:0 8px 20px rgba(0,0,0,.35); font:500 11.5px/1.3 Inter,system-ui,-apple-system,"Segoe UI",sans-serif; text-overflow:ellipsis; white-space:nowrap; }
    @media (max-height:380px) { .pt-panel { min-height:220px; } .pt-body { height:calc(100vh - 110px); } .pt-note { min-height:60px; } }
    @media (prefers-reduced-motion:reduce) { *,*::before,*::after { scroll-behavior:auto !important; transition-duration:.01ms !important; } }
  `;
  shadow.appendChild(style);

  const panel = document.createElement('section');
  panel.className = 'pt-panel';
  panel.setAttribute('aria-label', 'Template Prompt');
  panel.innerHTML = `
    <header class="pt-header">
      <div class="pt-brand">
        <button class="pt-drag" id="ptDrag" type="button" aria-label="Pegangan untuk menggeser panel" title="Geser panel">
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M9.23,18q-0.5,0-0.96-0.19T7.46,17.27L3.33,13.15L3.98,12.5q0.29-0.29 0.67-0.39t0.77,0.01L7,12.52V5.75Q7,5.43 7.21,5.22T7.75,5T8.28,5.22T8.5,5.75v8.73L6.19,13.9L8.5,16.21q0.15,0.15 0.34,0.22T9.23,16.5H12.5q0.82,0 1.41-0.59T14.5,14.5V10.75q0-0.32 0.21-0.53T15.25,10t0.54,0.22T16,10.75V14.5q0,1.46-1.02,2.48T12.5,18H9.23ZM9.5,12V8.75q0-0.32 0.21-0.53T10.25,8t0.54,0.22T11,8.75V12H9.5ZM12,12V9.76q0-0.32 0.21-0.54T12.75,9t0.54,0.22T13.5,9.75V12H12Zm-0.79,2.13ZM18,6H14V5h2.35q-1.1-1.5-2.79-2.25T10,2T6.44,2.75T3.65,5H6V6H2V2H3V4.21Q4.25,2.58 6.1,1.79T10,1t3.9,0.79T17,4.21V2h1V6Z"/></svg>
        </button>
        <span class="pt-title">Template Prompt</span>
      </div>
      <div class="pt-actions">
        <button class="pt-btn" id="ptMin" type="button" title="Kecilkan" aria-label="Kecilkan panel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg></button>
        <button class="pt-btn" id="ptClose" type="button" title="Tutup" aria-label="Tutup panel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
      </div>
    </header>

    <main class="pt-body">
      <section class="pt-view" id="ptViewPrompt" data-view="prompt" role="tabpanel" tabindex="0" aria-labelledby="ptTabPrompt">
        <div class="pt-list" role="list"></div>
        <div class="pt-helper">
          <span>Klik prompt untuk memasukkan.</span>
          <kbd class="pt-kbd">Alt+1–9</kbd>
        </div>
      </section>

      <section class="pt-view" id="ptViewNote" data-view="note" role="tabpanel" tabindex="0" aria-labelledby="ptTabNote" hidden>
        <div class="pt-note-top">
          <span>Catatan lokal untuk situs ini</span>
          <span class="pt-domain" id="ptNoteDomain"></span>
        </div>
        <textarea class="pt-note" id="ptNote" maxlength="20000" aria-label="Catatan untuk situs ini" placeholder="Tulis catatan di sini..."></textarea>
        <div class="pt-note-actions">
          <span class="pt-status" id="ptNoteStatus" role="status" aria-live="polite">Tersimpan otomatis lokal.</span>
          <button class="pt-action" id="ptNoteClear" type="button">Hapus</button>
          <button class="pt-action primary" id="ptNoteSave" type="button">Simpan</button>
        </div>
      </section>

      <section class="pt-view" id="ptViewOptions" data-view="options" role="tabpanel" tabindex="0" aria-labelledby="ptTabOptions" hidden>
        <div class="pt-options-head">
          <span class="pt-option-count" id="ptOptionStatus" role="status" aria-live="polite">Template tersedia</span>
          <button class="pt-action primary" id="ptAddTemplate" type="button" aria-label="Tambah template">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            Tambah
          </button>
        </div>
        <div class="pt-option-list" role="list"></div>
        <div class="pt-helper">
          <span>Maksimal 50 template.</span>
          <span class="pt-kbd">Alt+1 s/d Alt+9</span>
        </div>
      </section>

      <section class="pt-view pt-editor" id="ptViewEditor" data-view="editor" aria-label="Editor template" hidden>
        <div class="pt-editor-head">
          <span class="pt-editor-heading" id="ptEditorHeading">Tambah Template</span>
          <button class="pt-editor-cancel" id="ptTemplateCancel" type="button">Batal</button>
        </div>
        <div class="pt-editor-fields">
          <input class="pt-field" id="ptTemplateTitle" type="text" maxlength="120" aria-label="Judul template" placeholder="Judul template (mis. Review &amp; Audit)">
          <textarea class="pt-field prompt" id="ptTemplatePrompt" maxlength="20000" aria-label="Isi prompt template" placeholder="Isi prompt..."></textarea>
        </div>
        <div class="pt-editor-actions">
          <span class="pt-status" id="ptEditorStatus" role="status" aria-live="polite"></span>
          <button class="pt-action primary" id="ptTemplateSave" type="button">Simpan Template</button>
        </div>
      </section>
    </main>

    <footer class="pt-tabs">
      <nav class="pt-tab-nav" role="tablist" aria-label="Navigasi tab">
        <button class="pt-tab" id="ptTabPrompt" type="button" role="tab" aria-selected="true" aria-controls="ptViewPrompt" tabindex="0" data-tab="prompt">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>Prompt</span>
        </button>
        <button class="pt-tab" id="ptTabNote" type="button" role="tab" aria-selected="false" aria-controls="ptViewNote" tabindex="-1" data-tab="note">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg><span>Note</span>
        </button>
        <button class="pt-tab" id="ptTabOptions" type="button" role="tab" aria-selected="false" aria-controls="ptViewOptions" tabindex="-1" data-tab="options">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg><span>Options</span>
        </button>
      </nav>
    </footer>`;
  shadow.appendChild(panel);

  const fab = document.createElement('button');
  fab.className = 'pt-fab';
  fab.type = 'button';
  fab.textContent = 'Buka Panel';
  fab.setAttribute('aria-label', 'Buka kembali Template Prompt');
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
  const noteDomainEl = panel.querySelector('#ptNoteDomain');
  const noteStatusEl = panel.querySelector('#ptNoteStatus');
  const optionStatusEl = panel.querySelector('#ptOptionStatus');
  const editorEl = panel.querySelector('#ptViewEditor');
  const editorHeadingEl = panel.querySelector('#ptEditorHeading');
  const editorStatusEl = panel.querySelector('#ptEditorStatus');
  const templateTitleEl = panel.querySelector('#ptTemplateTitle');
  const templatePromptEl = panel.querySelector('#ptTemplatePrompt');
  noteDomainEl.textContent = location.hostname;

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
      const row = document.createElement('div');
      row.className = 'pt-prompt-row';
      row.setAttribute('role', 'listitem');
      const button = document.createElement('button');
      button.className = 'pt-item';
      button.type = 'button';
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
      row.appendChild(button);
      listEl.appendChild(row);
    });
    if (!templates.length) {
      const empty = document.createElement('p');
      empty.className = 'pt-empty';
      empty.textContent = 'Belum ada prompt. Buka tab Options untuk menambahkan.';
      listEl.appendChild(empty);
    }
  }

  function createActionIcon(action) {
    const paths = action === 'up'
      ? ['M18 15 12 9 6 15']
      : action === 'down'
        ? ['m6 9 6 6 6-6']
        : ['M3 6h18', 'M8 6V4h8v2', 'm19 6-1 14H6L5 6', 'M10 11v6', 'M14 11v6'];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const pathData of paths) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', pathData);
      svg.appendChild(path);
    }
    return svg;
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
      const number = document.createElement('span');
      number.className = 'pt-option-index';
      number.textContent = (index + 1) + '.';
      const name = document.createElement('span');
      name.className = 'pt-option-name';
      name.textContent = template.title;
      title.append(number, name);
      const preview = document.createElement('span');
      preview.className = 'pt-option-preview';
      preview.textContent = template.prompt;
      meta.append(title, preview);
      const actions = document.createElement('div');
      actions.className = 'pt-option-ops';
      const operations = [
        ['up', 'Naikkan'], ['down', 'Turunkan'], ['edit', 'Edit'], ['delete', 'Hapus']
      ];
      for (const [action, accessibleLabel] of operations) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'pt-action ' + (action === 'edit' ? 'edit' : action === 'delete' ? 'delete' : 'move');
        button.dataset.action = action;
        button.dataset.id = template.id;
        button.setAttribute('aria-label', accessibleLabel + ' template ' + template.title);
        button.title = accessibleLabel;
        if (action === 'edit') button.textContent = 'Edit';
        else button.appendChild(createActionIcon(action));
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

  function showView(name) {
    activeView = name;
    for (const view of panel.querySelectorAll('.pt-view')) view.hidden = view.dataset.view !== name;
  }

  function hasUnsavedEditorChanges() {
    const title = templateTitleEl.value.trim();
    const prompt = templatePromptEl.value.trim();
    if (!editingTemplateId) return Boolean(title || prompt);
    const original = templates.find((item) => item.id === editingTemplateId);
    return !original || title !== original.title || prompt !== original.prompt;
  }

  function setActiveTab(name, focusTab = false) {
    if (activeView === 'editor') {
      if (hasUnsavedEditorChanges() && !window.confirm('Buang perubahan template yang belum disimpan?')) return;
      closeTemplateEditor(false);
    }
    activeTab = name;
    for (const tab of panel.querySelectorAll('.pt-tab')) {
      const selected = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    }
    showView(name);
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
    if (!editorEl.hidden) {
      editorStatusEl.textContent = message;
      editorStatusEl.dataset.error = String(isError);
    }
  }

  function openTemplateEditor(template = null) {
    editingTemplateId = template?.id ?? null;
    templateTitleEl.value = template?.title ?? '';
    templatePromptEl.value = template?.prompt ?? '';
    editorHeadingEl.textContent = editingTemplateId ? 'Edit Template' : 'Tambah Template';
    editorEl.hidden = false;
    setOptionListDisabled(true);
    panel.querySelector('#ptAddTemplate').hidden = true;
    setOptionStatus(editingTemplateId ? 'Edit template' : 'Template baru');
    showView('editor');
    templateTitleEl.focus();
  }

  function closeTemplateEditor(returnToOptions = true) {
    editorEl.hidden = true;
    setOptionListDisabled(false);
    panel.querySelector('#ptAddTemplate').hidden = false;
    editingTemplateId = null;
    templateTitleEl.value = '';
    templatePromptEl.value = '';
    setOptionStatus(templates.length + ' template tersedia.');
    if (returnToOptions) setActiveTab('options');
    else showView(activeTab);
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