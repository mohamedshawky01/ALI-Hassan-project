export type IdempotencyRecordStatus = 'READY' | 'IN_FLIGHT' | 'UNKNOWN_OUTCOME';

export interface IdempotencyRecord {
  operationId: string;
  idempotencyKey: string;
  payloadHash: string;
  status: IdempotencyRecordStatus;
  labelAr: string;
  createdAt: string;
  updatedAt: string;
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const STORAGE_KEY = 'erp_idempotency_store_v1';
const IDB_NAME = 'erp_resilience_db';
const IDB_STORE = 'idempotency_records';

export function hashPayload(payload: unknown): string {
  const stable = stableStringify(payload);
  let hash = 2166136261;
  for (let i = 0; i < stable.length; i += 1) {
    hash ^= stable.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .filter((k) => k !== 'idempotencyKey' && obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(',')}}`;
}

function generateKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `idem-${crypto.randomUUID()}`;
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

class MemoryStorage implements StorageAdapter {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

export class IdempotencyStore {
  private storage: StorageAdapter;
  private records = new Map<string, IdempotencyRecord>();
  private listeners = new Set<() => void>();
  private useIndexedDb: boolean;

  constructor(options?: { storage?: StorageAdapter; disableIndexedDb?: boolean }) {
    if (options?.storage) {
      this.storage = options.storage;
    } else if (typeof window !== 'undefined' && window.sessionStorage) {
      this.storage = window.sessionStorage;
    } else {
      this.storage = new MemoryStorage();
    }
    this.useIndexedDb = !options?.disableIndexedDb && typeof indexedDB !== 'undefined';
    this.hydrateFromSession();
  }

  private hydrateFromSession(): void {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as IdempotencyRecord[];
      if (Array.isArray(parsed)) {
        for (const rec of parsed) {
          this.records.set(rec.operationId, rec);
        }
      }
    } catch {
      // Ignore corrupted sessionStorage
    }
  }

  public async hydrateFromMirror(): Promise<void> {
    if (!this.useIndexedDb) return;
    try {
      const db = await this.openDb();
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      await new Promise<void>((resolve) => {
        req.onsuccess = () => {
          const rows = req.result as IdempotencyRecord[];
          let changed = false;
          for (const row of rows) {
            if (!this.records.has(row.operationId)) {
              this.records.set(row.operationId, row);
              changed = true;
            }
          }
          if (changed) {
            this.persistToSession();
            this.notify();
          }
          resolve();
        };
        req.onerror = () => resolve();
      });
      db.close();
    } catch {
      // IndexedDB unavailable in private/sandboxed modes
    }
  }

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'operationId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private persistToSession(): void {
    try {
      const arr = Array.from(this.records.values());
      this.storage.setItem(STORAGE_KEY, JSON.stringify(arr));
    } catch {
      // Ignore quota errors
    }
  }

  private mirrorRecordToIdb(record: IdempotencyRecord | null, operationId: string): void {
    if (!this.useIndexedDb) return;
    this.openDb()
      .then((db) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        if (record) {
          store.put(record);
        } else {
          store.delete(operationId);
        }
        tx.oncomplete = () => db.close();
      })
      .catch(() => {
        // Ignore IDB mirror failures
      });
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getOrCreateKey(operationId: string, payload: unknown, labelAr = 'عملية مالية'): string {
    const payloadHash = hashPayload(payload);
    const existing = this.records.get(operationId);
    if (existing && existing.payloadHash === payloadHash) {
      return existing.idempotencyKey;
    }

    const now = new Date().toISOString();
    const record: IdempotencyRecord = {
      operationId,
      idempotencyKey: generateKey(),
      payloadHash,
      status: 'READY',
      labelAr,
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(operationId, record);
    this.persistToSession();
    this.mirrorRecordToIdb(record, operationId);
    this.notify();
    return record.idempotencyKey;
  }

  public markInFlight(operationId: string): void {
    const rec = this.records.get(operationId);
    if (!rec) return;
    rec.status = 'IN_FLIGHT';
    rec.updatedAt = new Date().toISOString();
    this.persistToSession();
    this.mirrorRecordToIdb(rec, operationId);
    this.notify();
  }

  public markUnknownOutcome(operationId: string, labelAr?: string): void {
    const rec = this.records.get(operationId);
    if (!rec) return;
    rec.status = 'UNKNOWN_OUTCOME';
    if (labelAr) rec.labelAr = labelAr;
    rec.updatedAt = new Date().toISOString();
    this.persistToSession();
    this.mirrorRecordToIdb(rec, operationId);
    this.notify();
  }

  public markResolved(operationId: string): void {
    if (!this.records.has(operationId)) return;
    this.records.delete(operationId);
    this.persistToSession();
    this.mirrorRecordToIdb(null, operationId);
    this.notify();
  }

  public getRecord(operationId: string): IdempotencyRecord | undefined {
    return this.records.get(operationId);
  }

  public getUnresolvedOperations(): IdempotencyRecord[] {
    return Array.from(this.records.values()).filter(
      (r) => r.status === 'UNKNOWN_OUTCOME' || r.status === 'IN_FLIGHT',
    );
  }
}

export const idempotencyStore = new IdempotencyStore();
