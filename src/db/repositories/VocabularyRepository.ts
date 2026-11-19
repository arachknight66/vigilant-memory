import { db } from '../database';
import { getDefaultHlc } from '../../sync/hlc';
import type { TextAnchor, VocabularyItemRecord, VocabularyStatus } from '../../types/domain';
import { OutboxRepository } from './OutboxRepository';

export class VocabularyRepository {
  public static async saveWord(params: {
    userId: string;
    bookId: string;
    bookTitle: string;
    word: string;
    lemma: string;
    partOfSpeech: string;
    phonetics: string | null;
    definition: string;
    contextSentence: string;
    anchor: TextAnchor;
    userNotes?: string | null;
  }): Promise<VocabularyItemRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    const record: VocabularyItemRecord = {
      id,
      userId: params.userId,
      bookId: params.bookId,
      bookTitle: params.bookTitle,
      word: params.word,
      lemma: params.lemma,
      partOfSpeech: params.partOfSpeech,
      phonetics: params.phonetics,
      definition: params.definition,
      contextSentence: params.contextSentence,
      userNotes: params.userNotes || null,
      anchor: params.anchor,
      status: 'learning',
      reviewCount: 0,
      nextReviewAt: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      hlc,
    };

    await db.transaction('rw', [db.vocabulary_items, db.sync_outbox], async () => {
      await db.vocabulary_items.put(record);

      if (params.userId !== 'local') {
        await OutboxRepository.enqueue('vocabulary_items', id, hlc);
      }
    });

    return record;
  }

  public static async updateStatus(id: string, status: VocabularyStatus): Promise<void> {
    const item = await db.vocabulary_items.get(id);
    if (!item) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();
    const reviewCount = item.reviewCount + 1;

    // Schedule next review based on status
    const nextDate = new Date();
    if (status === 'learning') nextDate.setDate(nextDate.getDate() + 1);
    else if (status === 'reviewing') nextDate.setDate(nextDate.getDate() + 3);
    else nextDate.setDate(nextDate.getDate() + 14);

    await db.transaction('rw', [db.vocabulary_items, db.sync_outbox], async () => {
      await db.vocabulary_items.update(id, {
        status,
        reviewCount,
        nextReviewAt: nextDate.toISOString(),
        updatedAt: now,
        hlc,
      });

      if (item.userId !== 'local') {
        await OutboxRepository.enqueue('vocabulary_items', id, hlc);
      }
    });
  }

  public static async delete(id: string): Promise<void> {
    const item = await db.vocabulary_items.get(id);
    if (!item) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.vocabulary_items, db.sync_outbox], async () => {
      await db.vocabulary_items.update(id, {
        deletedAt: now,
        updatedAt: now,
        hlc,
      });

      if (item.userId !== 'local') {
        await OutboxRepository.enqueue('vocabulary_items', id, hlc);
      }
    });
  }

  public static async getAll(userId: string = 'local'): Promise<VocabularyItemRecord[]> {
    return db.vocabulary_items
      .where('userId')
      .equals(userId)
      .filter((v) => !v.deletedAt)
      .reverse()
      .sortBy('createdAt');
  }

  /**
   * Exports vocabulary deck as Anki TSV format (Front, Back, Context).
   */
  public static exportAnkiTsv(items: VocabularyItemRecord[]): string {
    let tsv = '#separator:tab\n#html:true\n';
    for (const item of items) {
      const clozeSentence = item.contextSentence.replace(
        new RegExp(`\\b${escapeRegExp(item.word)}\\b`, 'gi'),
        `<b>{{c1::${item.word}}}</b>`,
      );
      const front = `${item.word} ${item.phonetics ? `<i>[${item.phonetics}]</i>` : ''}<br><br>${clozeSentence}`;
      const back = `<b>[${item.partOfSpeech}]</b> ${item.definition}<br><br><small>Book: ${item.bookTitle}</small>`;
      tsv += `${front.replace(/\t/g, ' ')}\t${back.replace(/\t/g, ' ')}\n`;
    }
    return tsv;
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
