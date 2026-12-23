import { openDB, type DBSchema } from 'idb';
import type { Run } from './types';

const DB_NAME = 'five-of-me';
const DB_VERSION = 1;

interface Schema extends DBSchema {
  runs: { key: string; value: Run; indexes: { board: [string, number] } };
}

/** Where runs are kept between visits. Every method may fail. */
export interface RunStorage {
  /** Whatever is stored for one board. The caller has to check every item. */
  load(mapId: string, simVersion: number): Promise<unknown[]>;
  save(run: Run): Promise<void>;
  /** Deletes for good. Unknown ids are fine. */
  remove(ids: readonly string[]): Promise<void>;
}

/** May take long, or never answer: another tab can hold the database, or the computer is busy. */
export async function openStorage(): Promise<RunStorage> {
  const db = await openDB<Schema>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      const runs = db.createObjectStore('runs', { keyPath: 'id' });
      runs.createIndex('board', ['mapId', 'simVersion']);
    },
    // Let another tab delete or upgrade the database.
    blocking: (_from, _to, event) => (event.target as IDBDatabase).close(),
  });
  return {
    load: (mapId, simVersion) => db.getAllFromIndex('runs', 'board', [mapId, simVersion]),
    save: async (run) => {
      await db.put('runs', run);
    },
    remove: async (ids) => {
      const tx = db.transaction('runs', 'readwrite');
      await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
    },
  };
}
