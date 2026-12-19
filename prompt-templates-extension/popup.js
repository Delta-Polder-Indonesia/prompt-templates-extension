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

let templates = [];
let editingIndex = -1;

const listEl = document.getElementById('list');
const editorEl = document.getElementById('editor');
const fTitle = document.getElementById('fTitle');
const fPrompt = document.getElementById('fPrompt');
const btnAdd = document.getElementById('btnAdd');

async function load() {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  const stored = res[STORAGE_KEY];
  templates = Array.isArray(stored) && stored.length ? stored : structuredClone(DEFAULT_TEMPLATES);
  await save();
  render();
}

async function save() {
  await chrome.storage.local.set({ [STORAGE_KEY]: templates });
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function render() {
  listEl.innerHTML = '';
  templates.forEach((t, i) => {
    const div = document.createElement('div');
    div.className = 'item';
    div.innerHTML =
      '<span class="num">' + (i + 1) + '</span>' +
      '<div class="meta">' +
        '<div class="title">' + escapeHtml(t.title) + '</div>' +
        '<div class="preview">' + escapeHtml(t.prompt.slice(0, 90)) + (t.prompt.length > 90 ? '…' : '') + '</div>' +
      '</div>' +
      '<div class="ops">' +
        '<button data-action="up" data-index="' + i + '" title="Naik">↑</button>' +
        '<button data-action="down" data-index="' + i + '" title="Turun">↓</button>' +
        '<button data-action="edit" data-index="' + i + '" title="Edit">✏️</button>' +
        '<button data-action="del" data-index="' + i + '" title="Hapus">🗑</button>' +
      '</div>';
    listEl.appendChild(div);
  });
  if (!templates.length) {
    listEl.innerHTML = '<p class="empty">Belum ada template. Klik "+ Tambah Template".</p>';
  }
}

listEl.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const i = Number(btn.dataset.index);
  const action = btn.dataset.action;

  if (action === 'up' && i > 0) {
    [templates[i - 1], templates[i]] = [templates[i], templates[i - 1]];
    await save(); render();
  } else if (action === 'down' && i < templates.length - 1) {
    [templates[i + 1], templates[i]] = [templates[i], templates[i + 1]];
    await save(); render();
  } else if (action === 'edit') {
    openEditor(i);
  } else if (action === 'del') {
    if (confirm('Hapus template "' + templates[i].title + '"?')) {
      templates.splice(i, 1);
      await save(); render();
    }
  }
});

function openEditor(i) {
  editingIndex = i;
  fTitle.value = templates[i].title;
  fPrompt.value = templates[i].prompt;
  editorEl.hidden = false;
  btnAdd.hidden = true;
  fTitle.focus();
}

btnAdd.addEventListener('click', () => {
  editingIndex = -1;
  fTitle.value = '';
  fPrompt.value = '';
  editorEl.hidden = false;
  btnAdd.hidden = true;
  fTitle.focus();
});

document.getElementById('btnCancel').addEventListener('click', () => {
  editorEl.hidden = true;
  btnAdd.hidden = false;
});

document.getElementById('btnSave').addEventListener('click', async () => {
  const title = fTitle.value.trim();
  const prompt = fPrompt.value.trim();
  if (!title || !prompt) {
    alert('Judul dan isi prompt wajib diisi.');
    return;
  }
  if (editingIndex >= 0) templates[editingIndex] = { title, prompt };
  else templates.push({ title, prompt });
  await save();
  render();
  editorEl.hidden = true;
  btnAdd.hidden = false;
});

document.getElementById('btnExport').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(templates, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'template-prompt.json';
  a.click();
  URL.revokeObjectURL(a.href);
});

const fileImport = document.getElementById('fileImport');
document.getElementById('btnImport').addEventListener('click', () => fileImport.click());
fileImport.addEventListener('change', async () => {
  const file = fileImport.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data) || !data.every((d) => d && typeof d.title === 'string' && typeof d.prompt === 'string')) {
      throw new Error('Format tidak valid');
    }
    templates = data;
    await save();
    render();
    alert('Template berhasil diimpor.');
  } catch {
    alert('Gagal mengimpor: file harus JSON berisi daftar {title, prompt}.');
  }
  fileImport.value = '';
});

document.getElementById('btnReset').addEventListener('click', async () => {
  if (confirm('Kembalikan template ke bawaan? Template buatanmu akan terhapus.')) {
    templates = structuredClone(DEFAULT_TEMPLATES);
    await save();
    render();
  }
});

document.getElementById('btnInject').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    window.close();
  } catch {
    alert('Tidak bisa menampilkan panel di halaman ini (mis. halaman internal Chrome). Coba di situs ChatGPT/Claude/Gemini.');
  }
});

load();
