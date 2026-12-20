import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const content = await readFile(new URL('../prompt-templates-extension/content.js', import.meta.url), 'utf8');
const popup = await readFile(new URL('../prompt-templates-extension/popup.js', import.meta.url), 'utf8');
const manifest = JSON.parse(await readFile(new URL('../prompt-templates-extension/manifest.json', import.meta.url), 'utf8'));

test('content script tidak menjalankan polling atau observer permanen', () => {
  assert.doesNotMatch(content, /setInterval\s*\(/);
  assert.doesNotMatch(content, /new\s+MutationObserver\s*\(/);
  assert.doesNotMatch(content, /requestAnimationFrame\s*\(/);
});

test('content script tidak menjalankan kode dinamis atau request jaringan sendiri', () => {
  assert.doesNotMatch(content, /\beval\s*\(/);
  assert.doesNotMatch(content, /new\s+Function\s*\(/);
  assert.doesNotMatch(content, /\bfetch\s*\(/);
  assert.doesNotMatch(content, /XMLHttpRequest/);
});

test('listener dan timer halaman memiliki jalur pembersihan', () => {
  assert.match(content, /clearTimeout\(toastTimer\)/);
  assert.match(content, /removeListener\(onStorageChanged\)/);
  assert.match(content, /removeEventListener\('keydown', onKeyDown/);
  assert.match(content, /removeEventListener\('focusin', onFocusIn/);
  assert.match(content, /addEventListener\('pagehide', onPageHide/);
  assert.match(content, /if \(!event\.persisted\) cleanup\(\)/);
});

test('ekstensi tidak mendeklarasikan background worker yang selalu aktif', () => {
  assert.equal(manifest.background, undefined);
  assert.equal(manifest.permissions.includes('unlimitedStorage'), false);
});

test('popup hanya menjadi launcher dan tidak menduplikasi pengelolaan template', () => {
  assert.doesNotMatch(popup, /normalizeTemplates|btnExport|btnImport|btnReset|btnAdd/);
  assert.match(popup, /chrome\\.permissions\\.request/);
  assert.match(popup, /chrome\\.scripting\\.registerContentScripts/);
});

test('injeksi dapat digunakan di domain web baru dengan izin spesifik situs', () => {
  assert.match(popup, /chrome\.permissions\.request\(\{ origins: \[originPattern\] \}\)/);
  assert.match(popup, /chrome\.scripting\.registerContentScripts/);
  assert.match(popup, /persistAcrossSessions: true/);
  assert.match(popup, /world: 'ISOLATED'/);
  assert.match(popup, /files: \['content\.js'\], world: 'ISOLATED'/);
  assert.doesNotMatch(popup, /ALLOWED_INJECTION_HOSTS/);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*']);
  const injectionHandler = popup.slice(popup.indexOf("getElementById('btnInject').addEventListener"));
  assert.match(injectionHandler, /setBusy\(true\);\s*try\s*\{\s*const permissionGranted = await chrome\.permissions\.request/);
  assert.match(injectionHandler, /currentTab\.id/);
});

test('deteksi input composer mencakup editor HTML generik', () => {
  assert.match(content, /textarea:not\(\[disabled\]\):not\(\[readonly\]\)/);
  assert.match(content, /\[contenteditable="plaintext-only"\]/);
  assert.match(content, /input\[type="search"\]/);
});

test('panel tunggal stabil, scrollable, dan memuat seluruh alat pengelolaan', () => {
  for (const tab of ['prompt', 'note', 'options']) assert.match(content, new RegExp('data-tab="' + tab + '"'));
  assert.match(content, /NOTE_STORAGE_KEY = 'pt_note:' \\+ location\\.origin/);
  assert.match(content, /ptAddTemplate/);
  assert.match(content, /ptExportTemplates/);
  assert.match(content, /ptImportTemplates/);
  assert.match(content, /ptResetTemplates/);
  assert.match(content, /file\\.size > 1024 \\* 1024/);
  assert.match(content, /overflow-y:auto/);
  assert.match(content, /height:min\\(600px/);
  assert.match(content, /dragHandle\\.setPointerCapture/);
  assert.match(content, /removeEventListener\\('pointerdown', onPointerDown/);
});

test('content script tetap aman jika Chrome storage API tidak tersedia', () => {
  assert.match(content, /globalThis\.chrome\?\.storage/);
  assert.match(content, /if \(storageChangeEvents\?\.addListener\)/);
  assert.match(content, /if \(!extensionLocalStorage\?\.get\)/);
});

test('identitas verifier tidak menyimpan alamat email pribadi', async () => {
  const verifier = await readFile(new URL('../scripts/verify-git-identity.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(verifier, /anakkostbgusop2@gmail\.com/i);
  assert.match(verifier, /users\.noreply\.github\.com/);
});

test('workflow CI menggunakan action yang dipin ke commit SHA', async () => {
  const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  assert.match(workflow, /actions\/checkout@[a-f0-9]{40}/);
  assert.match(workflow, /actions\/setup-node@[a-f0-9]{40}/);
  assert.doesNotMatch(workflow, /actions\/(?:checkout|setup-node)@v\d/);
});
