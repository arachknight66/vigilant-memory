import { db } from '../database';
import { getDefaultHlc } from '../../sync/hlc';
import type { DeviceReadingStateRecord, TextAnchor } from '../../types/domain';
import { OutboxRepository } from './OutboxRepository';

export class ReadingStateRepository {
  public static async savePosition(params: {
    userId: string;
    bookId: string;
    deviceId: string;
    deviceName: string;
    anchor: TextAnchor;
    globalLocation: number;
    progressPercentage: number;
    chapterTitle: string;
  }): Promise<void> {
    const { userId, bookId, deviceId, deviceName, anchor, globalLocation, progressPercentage, chapterTitle } =
      params;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    const deviceState: DeviceReadingStateRecord = {
      userId,
      bookId,
      deviceId,
      deviceName,
      anchor,
      globalLocation,
      progressPercentage,
      chapterTitle,
      updatedAt: now,
      hlc,
    };

    await db.transaction('rw', [db.device_reading_states, db.books, db.sync_outbox], async () => {
      // 1. Put device reading state
      await db.device_reading_states.put(deviceState);

      // 2. Update canonical reading position on book
      const book = await db.books.get(bookId);
      if (book) {
        await (db.books as any).where('id').equals(bookId).modify({
          canonicalPosition: {
            anchor,
            globalLocation,
            progressPercentage,
            chapterTitle,
            deviceId,
            deviceName,
            updatedAt: now,
            hlc,
          },
          lastReadAt: now,
          readingStatus: progressPercentage >= 99 ? 'completed' : 'reading',
          updatedAt: now,
          hlc,
        });
      }

      // 3. Enqueue/coalesce outbox if authenticated
      if (userId !== 'local') {
        await OutboxRepository.enqueue(
          'device_reading_states',
          `${userId}:${bookId}:${deviceId}`,
          hlc,
        );
        await OutboxRepository.enqueue('books', bookId, hlc);
      }
    });
  }

  public static async getRemoteDeviceStates(
    userId: string,
    bookId: string,
    currentDeviceId: string,
  ): Promise<DeviceReadingStateRecord[]> {
    const all = await db.device_reading_states
      .where('[userId+bookId]')
      .equals([userId, bookId])
      .toArray();

    return all.filter((s) => s.deviceId !== currentDeviceId);
  }
}
