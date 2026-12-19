# Notepad Template Prompt — AI Chat

Ekstensi Chrome Manifest V3 untuk menyimpan template prompt dan memasukkannya ke kolom chat AI. Prompt **tidak dikirim otomatis**; pengguna tetap memeriksa dan menekan tombol kirim sendiri.

## Fitur
- Panel ringan di situs AI yang didukung.
- Tambah, edit, hapus, urutkan, impor, dan ekspor template.
- Shortcut Alt+1 sampai Alt+9.
- Panel dapat dipindahkan, diminimalkan, ditutup, dan dibuka kembali.
- Template tersimpan lokal melalui `chrome.storage.local`.

## Situs yang didukung otomatis
ChatGPT, Claude, Gemini, Google AI Studio, DeepSeek, Copilot, Grok, Perplexity, Mistral, dan Kimi. Struktur halaman situs dapat berubah; dukungan composer perlu diuji ulang bila penyedia mengubah antarmukanya.

## Instalasi
1. Buka `chrome://extensions` (Edge: `edge://extensions`, Brave: `brave://extensions`).
2. Aktifkan Developer mode.
3. Pilih **Load unpacked** dan pilih folder `prompt-templates-extension`.

## Batasan untuk menjaga stabilitas
- Maksimal 50 template.
- Judul maksimal 120 karakter.
- Isi prompt maksimal 20.000 karakter per template.
- Impor JSON maksimal 1 MB.
- Data disimpan lokal; tidak ada polling, analytics, remote script, atau service worker latar belakang.
- Listener halaman hanya dipasang sekali dan dilepas saat halaman ditutup.
- Shortcut tidak mengambil alih ketikan ketika fokus berada di input/editor.

## Pengujian
Jalankan `node --test tests/*.test.js` menggunakan Node.js 22 atau lebih baru. CI juga memeriksa sintaks, manifest, referensi file, dan tes unit. Tes otomatis ini belum menggantikan pengujian manual pada setiap situs AI.
