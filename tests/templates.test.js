import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTemplates, MAX_TEMPLATES, MAX_PROMPT_LENGTH } from '../prompt-templates-extension/templates.js';

test('menerima array kosong agar pengguna dapat menghapus semua template', () => {
  assert.deepEqual(normalizeTemplates([]), []);
});

test('menormalisasi template lama dan membuat ID unik', () => {
  const result = normalizeTemplates([{ title: '  Judul ', prompt: ' Isi ' }, { title: 'Kedua', prompt: 'Prompt' }]);
  assert.equal(result[0].title, 'Judul');
  assert.equal(result[0].prompt, 'Isi');
  assert.ok(result[0].id);
  assert.notEqual(result[0].id, result[1].id);
});

test('menolak data bukan array dan struktur tidak valid', () => {
  assert.throws(() => normalizeTemplates({}), /array/);
  assert.throws(() => normalizeTemplates([{ title: 'x' }]), /format/);
});

test('membatasi jumlah, panjang judul, dan panjang prompt', () => {
  assert.throws(() => normalizeTemplates(Array.from({ length: MAX_TEMPLATES + 1 }, () => ({ title: 'x', prompt: 'y' }))), /Maksimal/);
  assert.throws(() => normalizeTemplates([{ title: 'x'.repeat(121), prompt: 'y' }]), /120/);
  assert.throws(() => normalizeTemplates([{ title: 'x', prompt: 'y'.repeat(MAX_PROMPT_LENGTH + 1) }]), /20.000/);
});

test('menolak judul atau prompt kosong', () => {
  assert.throws(() => normalizeTemplates([{ title: '  ', prompt: 'isi' }]), /wajib/);
  assert.throws(() => normalizeTemplates([{ title: 'judul', prompt: '  ' }]), /wajib/);
});

test('memperbaiki ID duplikat', () => {
  const result = normalizeTemplates([
    { id: 'same', title: 'A', prompt: 'a' },
    { id: 'same', title: 'B', prompt: 'b' }
  ]);
  assert.notEqual(result[0].id, result[1].id);
});
