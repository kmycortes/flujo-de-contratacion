import { Budget, BudgetObraSummary, ObraSeleccionada } from '../types';

const DB_NAME = 'aed_contratacion_budgets_db';
const DB_VERSION = 1;
const STORE_NAME = 'budgets';
const INDEX_STORAGE_KEY = 'aed_budgets_index_v1';
const FALLBACK_PREFIX = 'aed_budget_obra_';

export function normalizeObraKey(codigo?: string | null): string {
  return String(codigo || '').trim().toUpperCase();
}

export function buildBudgetSummary(obra: ObraSeleccionada, budget: Budget): BudgetObraSummary {
  const obraCodigo = normalizeObraKey(obra.codigo);
  const totalCapPres =
    budget.meta?.totalCapPres ||
    budget.capitulos.reduce((acc, c) => acc + (c.presVal || 0), 0);
  const itemCount =
    budget.meta?.itemCount ||
    budget.capitulos.reduce((acc, c) => acc + (c.items?.length || 0), 0);
  const insumoCount =
    budget.meta?.insumoCount ||
    budget.capitulos.reduce(
      (acc, c) => acc + (c.items || []).reduce((ia, it) => ia + (it.insumos?.length || 0), 0),
      0
    );

  return {
    obraCodigo,
    obraNombre: obra.nombreObra || budget.meta?.obraNombre || obraCodigo,
    macro: obra.macro || budget.meta?.macro || '',
    etapa: obra.etapa || budget.meta?.etapa || '',
    fileName: budget.meta?.fileName || 'Presupuesto.xlsx',
    fecha: budget.meta?.fecha || '',
    fechaCarga: budget.meta?.fechaCarga || new Date().toISOString().split('T')[0],
    capitulosCount: budget.capitulos.length,
    itemCount,
    insumoCount,
    totalCapPres
  };
}

export function listBudgetSummariesSync(): Record<string, BudgetObraSummary> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(INDEX_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBudgetSummariesSync(map: Record<string, BudgetObraSummary>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(INDEX_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors on index
  }
}

function openBudgetsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise(resolve => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveBudgetForObra(
  obra: ObraSeleccionada,
  budget: Budget
): Promise<BudgetObraSummary> {
  const key = normalizeObraKey(obra.codigo);
  const fechaCarga = new Date().toISOString().split('T')[0];
  const enrichedBudget: Budget = {
    ...budget,
    meta: {
      ...budget.meta,
      obraCodigo: key,
      obraNombre: obra.nombreObra,
      macro: obra.macro,
      etapa: obra.etapa,
      fechaCarga
    }
  };

  const summary = buildBudgetSummary(obra, enrichedBudget);
  const currentIndex = listBudgetSummariesSync();
  currentIndex[key] = summary;
  saveBudgetSummariesSync(currentIndex);

  let savedToIdb = false;
  const db = await openBudgetsDb();
  if (db) {
    savedToIdb = await new Promise<boolean>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(enrichedBudget, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    try {
      db.close();
    } catch {
      // ignore
    }
  }

  // Respaldo en localStorage por obra solo si IndexedDB no estuvo disponible
  if (!savedToIdb && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(FALLBACK_PREFIX + key, JSON.stringify(enrichedBudget));
    } catch {
      // Si supera cuota de localStorage, el presupuesto igual sigue disponible en memoria durante la sesión
    }
  }

  return summary;
}

export async function loadBudgetForObra(obraCodigo: string): Promise<Budget | null> {
  const key = normalizeObraKey(obraCodigo);
  if (!key) return null;

  const db = await openBudgetsDb();
  if (db) {
    const fromIdb = await new Promise<Budget | null>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve((req.result as Budget) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    try {
      db.close();
    } catch {
      // ignore
    }
    if (fromIdb && Array.isArray(fromIdb.capitulos)) {
      return fromIdb;
    }
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(FALLBACK_PREFIX + key);
      if (raw) {
        const parsed = JSON.parse(raw) as Budget;
        if (parsed && Array.isArray(parsed.capitulos)) return parsed;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function loadAllBudgetsFromStorage(): Promise<Record<string, Budget>> {
  const result: Record<string, Budget> = {};

  const db = await openBudgetsDb();
  if (db) {
    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            const k = normalizeObraKey(String(cursor.key));
            const val = cursor.value as Budget;
            if (k && val && Array.isArray(val.capitulos)) {
              result[k] = val;
            }
            cursor.continue();
          } else {
            resolve();
          }
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    try {
      db.close();
    } catch {
      // ignore
    }
  }

  // Complementar con cualquier presupuesto guardado en respaldo localStorage
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const lsKey = window.localStorage.key(i);
        if (!lsKey || !lsKey.startsWith(FALLBACK_PREFIX)) continue;
        const code = normalizeObraKey(lsKey.slice(FALLBACK_PREFIX.length));
        if (!code || result[code]) continue;
        const raw = window.localStorage.getItem(lsKey);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as Budget;
        if (parsed && Array.isArray(parsed.capitulos)) {
          result[code] = parsed;
        }
      }
    } catch {
      // ignore
    }
  }

  return result;
}

export async function deleteBudgetForObra(obraCodigo: string): Promise<void> {
  const key = normalizeObraKey(obraCodigo);
  if (!key) return;

  const currentIndex = listBudgetSummariesSync();
  if (currentIndex[key]) {
    delete currentIndex[key];
    saveBudgetSummariesSync(currentIndex);
  }

  const db = await openBudgetsDb();
  if (db) {
    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    try {
      db.close();
    } catch {
      // ignore
    }
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(FALLBACK_PREFIX + key);
    } catch {
      // ignore
    }
  }
}
