import { db } from '../database';
import type { SyncEntityType } from '../../types/domain';

export class OutboxRepository {
  /**
   * Enqueues or coalesces an outbox record inside an ongoing Dexie transaction (ADR-008).
   */
  public static async enqueue(entityType: SyncEntityType, entityId: string, hlc: string): Promise<void> {
    const existing = await db.sync_outbox
      .where('[entityType+entityId]')
      .equals([entityType, entityId])
      .first();

    const now = new Date().toISOString();
    if (existing && existing.seq !== undefined) {
      await db.sync_outbox.update(existing.seq, {
        hlc,
        createdAt: now,
      });
    } else {
      await db.sync_outbox.put({
        entityType,
        entityId,
        hlc,
        createdAt: now,
      });
    }
  }

  public static async getBatch(limit: number = 100) {
    return db.sync_outbox.orderBy('seq').limit(limit).toArray();
  }

  public static async removeBatch(seqs: number[]): Promise<void> {
    await db.sync_outbox.bulkDelete(seqs);
  }
}
