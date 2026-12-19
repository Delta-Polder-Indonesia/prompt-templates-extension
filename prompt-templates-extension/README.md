# 📋 Notepad Template Prompt — AI Chat

Extension Chrome (Manifest V3) untuk menyimpan template prompt bernomor, lalu memasukkannya ke kolom chat AI dengan **satu klik**.

## Cara pakai

1. Buka situs AI chat (ChatGPT, Claude, Gemini, DeepSeek, Copilot, Grok, dll).
2. Panel **📋 Template Prompt** muncul di pojok kanan bawah.
3. Klik nomor template (mis. **1. Review & Audit**) → isi prompt langsung masuk ke kolom chat.
4. Tekan tombol kirim seperti biasa. (Prompt tidak otomatis terkirim, jadi kamu bisa mengedit dulu.)
5. Shortcut keyboard: **Alt+1** s/d **Alt+9** untuk memasukkan template ke-1 s/d ke-9.
6. Panel bisa diseret (drag) dari judulnya, diminimize (–), atau ditutup (×) — kalau ditutup, klik tombol 📋 melayang untuk membukanya lagi.

## Cara install (Load unpacked)

1. Download & ekstrak file `prompt-templates-extension.zip`.
2. Buka `chrome://extensions` (di Edge: `edge://extensions`, di Brave: `brave://extensions`).
3. Aktifkan **Developer mode** (pojok kanan atas).
4. Klik **Load unpacked** → pilih folder `prompt-templates-extension`.
5. Selesai! Buka ChatGPT/Claude/Gemini, panel akan muncul otomatis.

## Mengelola template

Klik ikon extension di toolbar Chrome untuk membuka pengelola template:

- **+ Tambah Template** — buat template baru (judul + isi prompt).
- **✏️ Edit** — ubah template yang ada.
- **↑ / ↓** — ubah urutan nomor.
- **🗑 Hapus** — hapus template.
- **Tampilkan panel di situs ini** — memunculkan panel di situs apa pun (tidak hanya situs AI yang didukung otomatis).
- **Ekspor / Impor JSON** — backup & pindahkan daftar template antar perangkat.
- **Reset ke bawaan** — kembalikan 5 template default.

Template tersimpan otomatis di browser (chrome.storage) dan langsung tampil di panel tanpa perlu refresh.

## Template bawaan

1. **Review & Audit** — audit kode: bug, keamanan, performa, best practice.
2. **Commit & Push** — pesan commit Conventional Commits + perintah git.
3. **Jelaskan Kode** — penjelasan baris per baris dengan bahasa sederhana.
4. **Buat Dokumentasi** — README Markdown rapi.
5. **Debug Error** — penyebab error + solusi langkah demi langkah.

## File-file

| File | Fungsi |
|---|---|
| `manifest.json` | Konfigurasi extension |
| `popup.html` / `popup.css` / `popup.js` | Jendela pengelola template (klik ikon extension) |
| `content.js` | Panel melayang di halaman AI chat + logika memasukkan prompt |
| `icons/` | Ikon extension (16/48/128 px) |
