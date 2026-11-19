import 'fake-indexeddb/auto';
import { beforeEach } from 'vitest';
import { db } from '../src/db/database';

beforeEach(async () => {
  // Clear all database tables between tests
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
});
