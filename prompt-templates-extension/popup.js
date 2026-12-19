import { normalizeTemplates } from './templates.js';

const STORAGE_KEY = 'pt_templates';
const ALLOWED_INJECTION_HOSTS = new Set([
  'chatgpt.com', 'chat.openai.com', 'claude.ai', 'gemini.google.com',
  'aistudio.google.com', 'chat.deepseek.com', 'www.deepseek.com',
  'copilot.microsoft.com', 'grok.com', 'www.perplexity.ai',
  'chat.mistral.ai', 'www.kimi.com'
]);
const DEFAULT_TEMPLATES = [
  { title: 'Review & Audit', prompt: 'Bertindaklah sebagai senior software engineer. Review dan audit kode berikut secara menyeluruh. Fokus pada: bug/logika, keamanan, performa, dan best practice. Tulis temuan dalam daftar prioritas (Kritis / Sedang / Rendah) dan berikan saran perbaikan untuk tiap temuan.\n\nKode:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
  { title: 'Commit & Push', prompt: 'Buatkan pesan commit Git yang baik mengikuti konvensi Conventional Commits untuk perubahan berikut. Berikan juga urutan perintah git add, git commit, dan git push yang siap dijalankan.\n\nPerubahan:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
  { title: 'Jelaskan Kode', prompt: 'Jelaskan kode berikut dengan bahasa sederhana, baris per baris. Jelaskan juga fungsi keseluruhan, variabel penting, dan potensi masalahnya.\n\nKode:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' },
  { title: 'Buat Dokumentasi', prompt: 'Buatkan dokumentasi README yang rapi untuk proyek berikut: deskripsi, fitur, cara instalasi, cara penggunaan, dan contoh. Gunakan format Markdown.\n\nDetail proyek:\n\n' },
  { title: 'Debug Error', prompt: 'Bantu saya memperbaiki error berikut. Jelaskan penyebabnya, lalu berikan solusi langkah demi langkah beserta kode perbaikannya.\n\nError:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060\n\nKode terkait:\n\u0060\u0060\u0060\n\n\u0060\u0060\u0060' }
];

let templates = [];
let editingId = null;
let busy = false;

const listEl = document.getElementById('list');
const editorEl = document.getElementById('editor');
const fTitle = document.getElementById('fTitle');
const fPrompt = document.getElementById('fPrompt');
const btnAdd = document.getElementById('btnAdd');
const statusEl = document.getElementById('status');
const fileImport = document.getElementById('fileImport');

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.dataset.error = isError ? 'true' : 'false';
}
function setBusy(value) {
  busy = value;
  document.querySelectorAll('button').forEach((button) => { button.disabled = value; });
}
async function persist(next) {
  setBusy(true);
  try {
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
    templates = next;
    render();
    setStatus('Perubahan tersimpan.');
    return true;
  } catch (error) {
    setStatus('Gagal menyimpan: ' + (error?.message || 'penyimpanan tidak tersedia.'), true);
    return false;
  } finally {
    setBusy(false);
  }
}
function render() {
  listEl.replaceChildren();
  templates.forEach((template, index) => {
    const row = document.createElement('div');
    row.className = 'item';
    const number = document.createElement('span');
    number.className = 'num';
    number.textContent = String(index + 1);
    const meta = document.createElement('div');
    meta.className = 'meta';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = template.title;
    const preview = document.createElement('div');
    preview.className = 'preview';
    preview.textContent = template.prompt.slice(0, 90) + (template.prompt.length > 90 ? '…' : '');
    meta.append(title, preview);
    const ops = document.createElement('div');
    ops.className = 'ops';
    for (const [action, label, symbol] of [['up','Naik','↑'],['down','Turun','↓'],['edit','Edit','Edit'],['del','Hapus','Hapus']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.action = action;
      button.dataset.id = template.id;
      button.textContent = symbol;
      button.setAttribute('aria-label', label + ' template ' + template.title);
      ops.appendChild(button);
    }
    row.append(number, meta, ops);
    listEl.appendChild(row);
  });
  if (!templates.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'Belum ada template. Klik “Tambah Template”.';
    listEl.appendChild(empty);
  }
  listEl.setAttribute('aria-busy', 'false');
}
function openEditor(template = null) {
  editingId = template?.id ?? null;
  fTitle.value = template?.title ?? '';
  fPrompt.value = template?.prompt ?? '';
  editorEl.hidden = false;
  listEl.setAttribute('aria-disabled', 'true');
  btnAdd.hidden = true;
  fTitle.focus();
}
function closeEditor() {
  editorEl.hidden = true;
  listEl.setAttribute('aria-disabled', 'false');
  btnAdd.hidden = false;
  editingId = null;
}
async function load() {
  setBusy(true);
  try {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    const stored = result[STORAGE_KEY];
    templates = stored === undefined
      ? normalizeTemplates(DEFAULT_TEMPLATES)
      : normalizeTemplates(stored);
    if (stored === undefined) await chrome.storage.local.set({ [STORAGE_KEY]: templates });
    render();
    setStatus(templates.length + ' template tersedia.');
  } catch (error) {
    templates = normalizeTemplates(DEFAULT_TEMPLATES);
    render();
    setStatus('Data tersimpan tidak valid atau tidak dapat dibaca: ' + (error?.message || 'unknown error'), true);
  } finally {
    setBusy(false);
  }
}
listEl.addEventListener('click', async (event) => {
  if (busy || !editorEl.hidden) return;
  const button = event.target.closest('button[data-action]');
  if (!button || !listEl.contains(button)) return;
  const index = templates.findIndex((item) => item.id === button.dataset.id);
  if (index < 0) return;
  const action = button.dataset.action;
  if (action === 'edit') {
    openEditor(templates[index]);
  } else if (action === 'del') {
    if (!confirm('Hapus template "' + templates[index].title + '"?')) return;
    await persist(templates.filter((item) => item.id !== button.dataset.id));
  } else if (action === 'up' && index > 0) {
    const next = [...templates];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    await persist(next);
  } else if (action === 'down' && index < templates.length - 1) {
    const next = [...templates];
    [next[index + 1], next[index]] = [next[index], next[index + 1]];
    await persist(next);
  }
});
btnAdd.addEventListener('click', () => openEditor());
document.getElementById('btnCancel').addEventListener('click', closeEditor);
document.getElementById('btnSave').addEventListener('click', async () => {
  if (busy) return;
  try {
    const title = fTitle.value.trim();
    const prompt = fPrompt.value.trim();
    const next = editingId
      ? templates.map((item) => item.id === editingId ? { ...item, title, prompt } : item)
      : [...templates, { title, prompt }];
    const normalized = normalizeTemplates(next);
    if (await persist(normalized)) closeEditor();
  } catch (error) {
    setStatus(error.message, true);
  }
});
document.getElementById('btnExport').addEventListener('click', () => {
  try {
    const blob = new Blob([JSON.stringify(templates, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'template-prompt.json';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch (error) {
    setStatus('Gagal mengekspor: ' + error.message, true);
  }
});
document.getElementById('btnImport').addEventListener('click', () => fileImport.click());
fileImport.addEventListener('change', async () => {
  if (busy) { fileImport.value = ''; return; }
  const file = fileImport.files?.[0];
  if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw new RangeError('Ukuran file maksimal 1 MB.');
    const imported = normalizeTemplates(JSON.parse(await file.text()));
    if (await persist(imported)) setStatus(imported.length + ' template berhasil diimpor.');
  } catch (error) {
    setStatus('Impor ditolak: ' + error.message, true);
  } finally {
    fileImport.value = '';
  }
});
document.getElementById('btnReset').addEventListener('click', async () => {
  if (!confirm('Kembalikan template ke bawaan? Template buatan akan diganti.')) return;
  try {
    await persist(normalizeTemplates(DEFAULT_TEMPLATES));
  } catch (error) {
    setStatus(error.message, true);
  }
});
document.getElementById('btnInject').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url) throw new Error('Tab aktif tidak ditemukan.');
    const activeUrl = new URL(tab.url);
    if (activeUrl.protocol !== 'https:' || !ALLOWED_INJECTION_HOSTS.has(activeUrl.hostname)) {
      throw new Error('Panel hanya dapat dipasang pada situs AI yang didukung.');
    }
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    window.close();
  } catch {
    setStatus('Tidak dapat memasang panel pada halaman ini. Coba situs AI yang didukung.', true);
  }
});
load();
