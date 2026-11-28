import { DEFAULT_CONFIG } from '../data/defaultConfig.js';
import { DEFAULT_MENUS } from '../data/defaultMenus.js';
import { DEFAULT_DOCUMENTS } from '../data/defaultDocuments.js';
import { MARKET_PRICES } from '../data/marketPrices.js';
import { THAI_MONTHS } from './money.js';

const LS_KEYS = {
  config: 'banpapai_lunch_config_v6',
  menus: 'banpapai_lunch_menus_v6',
  prices: 'banpapai_lunch_prices_v6',
  docs: 'banpapai_lunch_docs_v6',
};

export async function hashPin(pin) {
  const bytes = new TextEncoder().encode(String(pin ?? '').trim());
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sortDocuments(docs) {
  const mIdx = Object.fromEntries(THAI_MONTHS.map((m, i) => [m, i + 1]));
  return [...docs].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    if ((mIdx[b.month] || 0) !== (mIdx[a.month] || 0)) return (mIdx[b.month] || 0) - (mIdx[a.month] || 0);
    if (b.day !== a.day) return b.day - a.day;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}

function isFirebaseConfigured(cfg) {
  return Boolean(cfg && cfg.apiKey && cfg.projectId && !String(cfg.apiKey).startsWith('YOUR_'));
}

export function createStore(firebaseConfig = null, storageBackend = globalThis.localStorage) {
  const useCloud = isFirebaseConfigured(firebaseConfig);
  let firestoreDb = null;

  async function getDb() {
    if (!useCloud) return null;
    if (firestoreDb) return firestoreDb;
    const { initializeApp, getApps } = await import('firebase/app');
    const { getFirestore } = await import('firebase/firestore');
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    firestoreDb = getFirestore(app);
    return firestoreDb;
  }

  function readLS(key, fallback) {
    try {
      const raw = storageBackend?.getItem(key);
      return raw ? JSON.parse(raw) : structuredClone(fallback);
    } catch {
      return structuredClone(fallback);
    }
  }

  function writeLS(key, value) {
    storageBackend?.setItem(key, JSON.stringify(value));
  }

  async function getConfig() {
    if (useCloud) {
      try {
        const db = await getDb();
        const { doc, getDoc } = await import('firebase/firestore');
        const snap = await getDoc(doc(db, 'config', 'school'));
        if (snap.exists()) return { ...DEFAULT_CONFIG, ...snap.data() };
      } catch (err) {
        console.warn('Firestore getConfig fallback:', err);
      }
    }
    return { ...DEFAULT_CONFIG, ...readLS(LS_KEYS.config, DEFAULT_CONFIG) };
  }

  async function saveConfig(nextConfig) {
    const merged = { ...(await getConfig()), ...nextConfig };
    writeLS(LS_KEYS.config, merged);
    if (useCloud) {
      const db = await getDb();
      const { doc, setDoc } = await import('firebase/firestore');
      await setDoc(doc(db, 'config', 'school'), merged, { merge: true });
    }
    return merged;
  }

  async function getMenus() {
    if (useCloud) {
      try {
        const db = await getDb();
        const { collection, getDocs } = await import('firebase/firestore');
        const snap = await getDocs(collection(db, 'menus'));
        if (!snap.empty) return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      } catch (err) {
        console.warn('Firestore getMenus fallback:', err);
      }
    }
    return readLS(LS_KEYS.menus, DEFAULT_MENUS);
  }

  async function saveMenu(menu) {
    const id = menu.id || `menu-${Date.now()}`;
    const item = { ...menu, id };
    const menus = await getMenus();
    const idx = menus.findIndex((m) => m.id === id);
    if (idx >= 0) menus[idx] = item;
    else menus.push(item);
    writeLS(LS_KEYS.menus, menus);

    if (useCloud) {
      const db = await getDb();
      const { doc, setDoc } = await import('firebase/firestore');
      await setDoc(doc(db, 'menus', id), item);
    }
    return item;
  }

  async function deleteMenu(menuId) {
    const menus = (await getMenus()).filter((m) => m.id !== menuId);
    writeLS(LS_KEYS.menus, menus);
    if (useCloud) {
      const db = await getDb();
      const { doc, deleteDoc } = await import('firebase/firestore');
      await deleteDoc(doc(db, 'menus', menuId));
    }
  }

  async function getMarketPrices() {
    if (useCloud) {
      try {
        const db = await getDb();
        const { doc, getDoc } = await import('firebase/firestore');
        const snap = await getDoc(doc(db, 'config', 'market_prices'));
        if (snap.exists()) return { ...MARKET_PRICES, ...snap.data() };
      } catch (err) {
        console.warn('Firestore getMarketPrices fallback:', err);
      }
    }
    return { ...MARKET_PRICES, ...readLS(LS_KEYS.prices, MARKET_PRICES) };
  }

  async function saveMarketPrices(prices) {
    writeLS(LS_KEYS.prices, prices);
    if (useCloud) {
      const db = await getDb();
      const { doc, setDoc } = await import('firebase/firestore');
      await setDoc(doc(db, 'config', 'market_prices'), prices);
    }
    return prices;
  }

  async function getDocuments() {
    if (useCloud) {
      try {
        const db = await getDb();
        const { collection, getDocs } = await import('firebase/firestore');
        const snap = await getDocs(collection(db, 'documents'));
        return sortDocuments(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.warn('Firestore getDocuments fallback:', err);
      }
    }
    return sortDocuments(readLS(LS_KEYS.docs, DEFAULT_DOCUMENTS));
  }

  async function saveDocument(record) {
    const id = record.id || `${record.year}_${record.month}_${record.day}`;
    const entry = {
      ...record,
      id,
      director_checked: Boolean(record.director_checked),
      created_at: record.created_at || new Date().toISOString(),
    };

    const docs = (await getDocuments()).filter(
      (d) => d.id !== id && !(d.day === entry.day && d.month === entry.month && d.year === entry.year)
    );
    docs.unshift(entry);
    writeLS(LS_KEYS.docs, sortDocuments(docs));

    if (useCloud) {
      const db = await getDb();
      const { doc, setDoc } = await import('firebase/firestore');
      await setDoc(doc(db, 'documents', id), entry);
    }
    return entry;
  }

  async function deleteDocument(docId) {
    const docs = (await getDocuments()).filter((d) => d.id !== docId);
    writeLS(LS_KEYS.docs, docs);
    if (useCloud) {
      const db = await getDb();
      const { doc, deleteDoc } = await import('firebase/firestore');
      await deleteDoc(doc(db, 'documents', docId));
    }
  }

  async function markDirectorChecked(docId, checked = true) {
    const docs = await getDocuments();
    const target = docs.find((d) => d.id === docId);
    if (!target) return null;
    target.director_checked = Boolean(checked);
    target.director_checked_at = checked ? new Date().toISOString() : null;
    writeLS(LS_KEYS.docs, docs);
    if (useCloud) {
      const db = await getDb();
      const { doc, setDoc } = await import('firebase/firestore');
      await setDoc(
        doc(db, 'documents', docId),
        { director_checked: target.director_checked, director_checked_at: target.director_checked_at },
        { merge: true }
      );
    }
    return target;
  }

  async function verifyPin(pin) {
    const cfg = await getConfig();
    const hashed = await hashPin(pin);
    if (hashed === cfg.teacher_pin_hash) return 'teacher';
    if (hashed === cfg.director_pin_hash) return 'director';
    return null;
  }

  return {
    mode: useCloud ? 'firestore' : 'local',
    getConfig,
    saveConfig,
    getMenus,
    saveMenu,
    deleteMenu,
    getMarketPrices,
    saveMarketPrices,
    getDocuments,
    saveDocument,
    deleteDocument,
    markDirectorChecked,
    verifyPin,
  };
}
