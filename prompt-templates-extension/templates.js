export const MAX_TEMPLATES = 50;
export const MAX_TITLE_LENGTH = 120;
export const MAX_PROMPT_LENGTH = 20000;
export const MAX_TOTAL_CHARACTERS = 300000;

export function createTemplateId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'tpl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function normalizeTemplates(value) {
  if (!Array.isArray(value)) throw new TypeError('Data template harus berupa array.');
  if (value.length > MAX_TEMPLATES) throw new RangeError('Maksimal 50 template.');
  let total = 0;
  const ids = new Set();
  const normalized = value.map((item, index) => {
    if (!item || typeof item !== 'object' || typeof item.title !== 'string' || typeof item.prompt !== 'string') {
      throw new TypeError('Template ke-' + (index + 1) + ' memiliki format yang tidak valid.');
    }
    const title = item.title.trim();
    const prompt = item.prompt.trim();
    if (!title || !prompt) throw new TypeError('Judul dan isi setiap template wajib diisi.');
    if (title.length > MAX_TITLE_LENGTH) throw new RangeError('Judul maksimal 120 karakter.');
    if (prompt.length > MAX_PROMPT_LENGTH) throw new RangeError('Isi prompt maksimal 20.000 karakter.');
    total += title.length + prompt.length;
    let id = typeof item.id === 'string' && item.id.length <= 64 ? item.id : '';
    if (!id || ids.has(id)) id = createTemplateId();
    ids.add(id);
    return { id, title, prompt };
  });
  if (total > MAX_TOTAL_CHARACTERS) throw new RangeError('Total isi template terlalu besar.');
  return normalized;
}
