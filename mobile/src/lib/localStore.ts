/**
 * On-device persistence (expo-sqlite): parcel drafts, the GPS walk track (every accepted fix
 * is written immediately, so a crash or a killed app doesn't lose a half-walked boundary), and
 * payment sessions (so the app never calls /pay twice for one analysis).
 */
import type { Fix } from '../geo/gpsWalk';

export interface LocalStore {
  getDraft<T>(key: string): Promise<T | null>;
  setDraft(key: string, value: unknown): Promise<void>;
  deleteDraft(key: string): Promise<void>;
  appendFix(walkId: string, fix: Fix): Promise<void>;
  loadFixes(walkId: string): Promise<Fix[]>;
  clearFixes(walkId: string): Promise<void>;
}

export function createMemoryStore(): LocalStore {
  const drafts = new Map<string, string>();
  const fixes = new Map<string, Fix[]>();
  return {
    getDraft: async <T,>(k: string) => (drafts.has(k) ? (JSON.parse(drafts.get(k)!) as T) : null),
    setDraft: async (k, v) => { drafts.set(k, JSON.stringify(v)); },
    deleteDraft: async k => { drafts.delete(k); },
    appendFix: async (w, f) => { fixes.set(w, [...(fixes.get(w) ?? []), f]); },
    loadFixes: async w => fixes.get(w) ?? [],
    clearFixes: async w => { fixes.delete(w); },
  };
}

type Db = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: unknown[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]>;
};

export function createSqliteStore(open: () => Promise<Db>): LocalStore {
  let ready: Promise<Db> | null = null;
  const db = () => {
    if (!ready) {
      ready = open().then(async d => {
        await d.execAsync(`
          PRAGMA journal_mode = WAL;
          CREATE TABLE IF NOT EXISTS draft (key TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updated_at INTEGER NOT NULL);
          CREATE TABLE IF NOT EXISTS walk_fix (
            id INTEGER PRIMARY KEY AUTOINCREMENT, walk_id TEXT NOT NULL,
            lat REAL NOT NULL, lng REAL NOT NULL, accuracy REAL, ts INTEGER NOT NULL);
          CREATE INDEX IF NOT EXISTS idx_walk_fix ON walk_fix(walk_id, id);`);
        return d;
      });
    }
    return ready;
  };
  return {
    async getDraft<T>(key: string) {
      const row = await (await db()).getFirstAsync<{ json: string }>('SELECT json FROM draft WHERE key = ?', key);
      return row ? (JSON.parse(row.json) as T) : null;
    },
    async setDraft(key, value) {
      await (await db()).runAsync(
        'INSERT INTO draft (key, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at',
        key, JSON.stringify(value), Date.now());
    },
    async deleteDraft(key) {
      await (await db()).runAsync('DELETE FROM draft WHERE key = ?', key);
    },
    async appendFix(walkId, f) {
      await (await db()).runAsync('INSERT INTO walk_fix (walk_id, lat, lng, accuracy, ts) VALUES (?, ?, ?, ?, ?)',
        walkId, f.lat, f.lng, f.accuracy, f.timestamp);
    },
    async loadFixes(walkId) {
      const rows = await (await db()).getAllAsync<{ lat: number; lng: number; accuracy: number | null; ts: number }>(
        'SELECT lat, lng, accuracy, ts FROM walk_fix WHERE walk_id = ? ORDER BY id', walkId);
      return rows.map(r => ({ lat: r.lat, lng: r.lng, accuracy: r.accuracy, timestamp: r.ts }));
    },
    async clearFixes(walkId) {
      await (await db()).runAsync('DELETE FROM walk_fix WHERE walk_id = ?', walkId);
    },
  };
}
