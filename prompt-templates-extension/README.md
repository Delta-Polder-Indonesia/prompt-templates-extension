# Notepad Template Prompt — AI Chat

Ekstensi Chrome Manifest V3 untuk menyimpan template prompt dan memasukkannya ke kolom chat AI. Prompt **tidak dikirim otomatis**; pengguna tetap memeriksa dan menekan tombol kirim sendiri.

## Fitur
- Panel ringan di situs web HTTP(S) pilihan setelah izin domain diberikan.
- Tambah, edit, hapus, urutkan, impor, dan ekspor template.
- Shortcut Alt+1 sampai Alt+9.
- Satu panel menggabungkan tab **Prompt**, **Note**, dan **Options**.
- Tab Note menyimpan catatan secara otomatis secara lokal per origin situs; tab Options dapat menambah, mengedit, menghapus, dan mengurutkan template.
- Panel dapat dipindahkan melalui ikon tangan genggam, diminimalkan, ditutup, dan dibuka kembali.
- Template dan catatan tersimpan lokal melalui `chrome.storage.local`.

## Dukungan lintas situs AI
Ekstensi tidak lagi dikunci ke daftar domain AI tertentu. Untuk memakai panel di situs AI atau halaman web lain:
1. Buka situs tersebut, lalu klik ikon ekstensi.
2. Pilih **Aktifkan panel di situs ini**.
3. Setujui izin untuk domain yang sedang dibuka di dialog browser.

Izin diberikan per domain dan baru diminta setelah Anda menekan tombol; ekstensi tidak meminta akses ke semua situs sekaligus. Setelah diizinkan, panel tersedia pada halaman domain tersebut berikutnya. Ini juga bekerja untuk situs AI baru yang belum dikenal, misalnya ChatGPT, Claude, Gemini, DeepSeek, Copilot, Grok, Perplexity, dan lainnya. Jika domain/subdomain berbeda, aktifkan akses pada domain itu juga.

Pemasangan panel mencoba mendeteksi kolom `textarea` dan editor `contenteditable` secara umum. Situs yang memakai editor khusus atau iframe lintas-domain mungkin tetap memerlukan penyesuaian; halaman internal browser, Chrome Web Store, dan halaman `chrome://` tidak mengizinkan ekstensi menyisipkan skrip.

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
