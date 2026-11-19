import { db } from '../database';
import { getDefaultHlc } from '../../sync/hlc';
import type { AnnotationRecord, AnnotationType, HighlightColor, TextAnchor } from '../../types/domain';
import { OutboxRepository } from './OutboxRepository';

export class AnnotationRepository {
  public static async create(params: {
    userId: string;
    bookId: string;
    spineIndex: number;
    type: AnnotationType;
    color: HighlightColor | null;
    note: string | null;
    chapterTitle: string;
    globalLocation: number;
    anchor: TextAnchor;
  }): Promise<AnnotationRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    const record: AnnotationRecord = {
      id,
      userId: params.userId,
      bookId: params.bookId,
      spineIndex: params.spineIndex,
      type: params.type,
      color: params.color,
      note: params.note,
      chapterTitle: params.chapterTitle,
      globalLocation: params.globalLocation,
      anchor: params.anchor,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      hlc,
    };

    await db.transaction('rw', [db.annotations, db.sync_outbox], async () => {
      await db.annotations.put(record);

      if (params.userId !== 'local') {
        await OutboxRepository.enqueue('annotations', id, hlc);
      }
    });

    return record;
  }

  public static async updateNote(id: string, note: string | null): Promise<void> {
    const ann = await db.annotations.get(id);
    if (!ann) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.annotations, db.sync_outbox], async () => {
      await db.annotations.update(id, {
        note,
        updatedAt: now,
        hlc,
      });

      if (ann.userId !== 'local') {
        await OutboxRepository.enqueue('annotations', id, hlc);
      }
    });
  }

  public static async updateColor(id: string, color: HighlightColor): Promise<void> {
    const ann = await db.annotations.get(id);
    if (!ann) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.annotations, db.sync_outbox], async () => {
      await db.annotations.update(id, {
        color,
        updatedAt: now,
        hlc,
      });

      if (ann.userId !== 'local') {
        await OutboxRepository.enqueue('annotations', id, hlc);
      }
    });
  }

  public static async delete(id: string): Promise<void> {
    const ann = await db.annotations.get(id);
    if (!ann) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.annotations, db.sync_outbox], async () => {
      await db.annotations.update(id, {
        deletedAt: now,
        updatedAt: now,
        hlc,
      });

      if (ann.userId !== 'local') {
        await OutboxRepository.enqueue('annotations', id, hlc);
      }
    });
  }

  public static async getByBook(bookId: string): Promise<AnnotationRecord[]> {
    return db.annotations
      .where('bookId')
      .equals(bookId)
      .filter((a) => !a.deletedAt)
      .sortBy('globalLocation');
  }

  public static exportMarkdown(bookTitle: string, annotations: AnnotationRecord[]): string {
    let md = `# Highlights & Notes: ${bookTitle}\n\n`;
    md += `*Exported on ${new Date().toLocaleDateString()} — ${annotations.length} items*\n\n---\n\n`;

    for (const ann of annotations) {
      if (ann.type === 'bookmark') {
        md += `### 🔖 Bookmark: ${ann.chapterTitle} (Location ${ann.globalLocation})\n\n`;
      } else {
        md += `### 📌 Highlight [${ann.color?.toUpperCase() || 'YELLOW'}] — Location ${ann.globalLocation} (${ann.chapterTitle})\n\n`;
        md += `> "${ann.anchor.quote.exact}"\n\n`;
        if (ann.note) {
          md += `**Note**: ${ann.note}\n\n`;
        }
      }
      md += `---\n\n`;
    }

    return md;
  }

  public static exportJson(bookTitle: string, annotations: AnnotationRecord[]): string {
    return JSON.stringify(
      {
        bookTitle,
        exportedAt: new Date().toISOString(),
        count: annotations.length,
        annotations,
      },
      null,
      2,
    );
  }
}
