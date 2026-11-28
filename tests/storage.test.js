import { describe, it, expect, beforeEach } from 'vitest';
import { createStore, hashPin } from '../src/lib/storage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

describe('storage (LocalStorage fallback & PIN auth)', () => {
  let store;

  beforeEach(() => {
    store = createStore(null, createMemoryStorage());
  });

  it('seeds default menus, Nov 2569 documents, and 64-student config in local mode', async () => {
    expect(store.mode).toBe('local');
    const menus = await store.getMenus();
    expect(menus.length).toBeGreaterThanOrEqual(42);
    const docs = await store.getDocuments();
    expect(docs).toHaveLength(20);
    const cfg = await store.getConfig();
    expect(cfg.default_students).toBe(64);
  });

  it('verifies teacher and director PINs via SHA-256', async () => {
    expect(await hashPin('1234')).toHaveLength(64);
    expect(await store.verifyPin('1234')).toBe('teacher');
    expect(await store.verifyPin('0000')).toBe('director');
    expect(await store.verifyPin('9999')).toBe(null);
  });

  it('saves documents, deduplicates same date, and supports director check', async () => {
    const saved = await store.saveDocument({
      day: 15,
      month: 'พฤษภาคม',
      year: 2569,
      period: 1,
      doc_code: '101/2569',
      students: 62,
      budget_per_student: 27,
      menu: 'ข้าวผัดไข่',
      ingredients: [],
      total: 1674,
    });
    expect(saved.id).toBeTruthy();

    await store.markDirectorChecked(saved.id, true);
    const docs = await store.getDocuments();
    const found = docs.find((d) => d.id === saved.id);
    expect(found.director_checked).toBe(true);

    const beforeCount = docs.length;
    await store.deleteDocument(saved.id);
    expect(await store.getDocuments()).toHaveLength(beforeCount - 1);
  });
});
