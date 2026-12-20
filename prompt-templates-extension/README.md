# Notepad Template Prompt — AI Chat

Ekstensi Chrome Manifest V3 untuk menyimpan template prompt dan memasukkannya ke kolom chat AI. Prompt tidak dikirim otomatis; pengguna tetap memeriksa dan menekan tombol kirim sendiri.

## Workspace satu panel
- Popup ekstensi hanya menjadi launcher untuk membuka panel di situs aktif.
- Panel utama menyatukan tab Prompt, Note, dan Options.
- Options mengelola tambah, edit, hapus, urutkan, impor, ekspor, dan reset template.
- Ukuran panel konsisten saat berpindah tab; konten panjang digulir di area konten.
- Panel dapat dipindahkan, diminimalkan, ditutup, dan dibuka kembali.

## Dukungan lintas situs AI
1. Buka situs, lalu klik ikon ekstensi.
2. Pilih **Buka panel di situs ini**.
3. Setujui izin domain pada dialog browser.

Izin diberikan per domain setelah tindakan pengguna. Panel dapat digunakan pada situs HTTP(S) yang telah diberi izin. Editor khusus atau iframe lintas-domain mungkin memerlukan penyesuaian. Halaman internal browser dan Chrome Web Store tidak mengizinkan injeksi ekstensi.

## Penyimpanan dan batasan
- Template dan catatan disimpan lokal melalui chrome.storage.local.
- Maksimal 50 template; judul 120 karakter; prompt/catatan 20.000 karakter.
- Impor JSON dibatasi 1 MB.
- Tidak ada polling, analytics, remote script, atau service worker latar belakang.
- Listener halaman dilepas saat halaman ditutup; shortcut Alt+1 sampai Alt+9 tidak mengambil alih ketikan di editor.

## Instalasi
1. Buka chrome://extensions (Edge: edge://extensions, Brave: brave://extensions).
2. Aktifkan Developer mode.
3. Pilih Load unpacked dan pilih folder prompt-templates-extension.

## Pengujian
Jalankan node --test tests/*.test.js dengan Node.js 22 atau lebih baru. CI memeriksa sintaks, manifest, referensi file, kontrak runtime, dan tes unit. Tes otomatis belum menggantikan pengujian manual pada situs AI.
