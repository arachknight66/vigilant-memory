import { describe, expect, it } from 'vitest';
import { VocabularyRepository } from '../../src/db/repositories/VocabularyRepository';

describe('Vocabulary Deck & Anki Exporter (ADR-010)', () => {
  it('saves contextual vocabulary cards and transitions mastery status', async () => {
    const userId = 'vocab-user';
    const card = await VocabularyRepository.saveWord({
      userId,
      bookId: 'book-1',
      bookTitle: "Alice's Adventures in Wonderland",
      word: 'curiouser',
      lemma: 'curious',
      partOfSpeech: 'adjective',
      phonetics: '/ˈkjʊəriəs/',
      definition: 'Eager to know or learn something.',
      contextSentence: "'Curiouser and curiouser!' cried Alice.",
      anchor: {
        cfi: 'epubcfi(/6/2!/4/2:0)',
        spineIndex: 1,
        startCharOffset: 1,
        endCharOffset: 10,
        quote: { exact: 'Curiouser', prefix: "'", suffix: ' and curiouser' },
      },
    });

    expect(card.status).toBe('learning');
    expect(card.reviewCount).toBe(0);

    // Transition to reviewing
    await VocabularyRepository.updateStatus(card.id, 'reviewing');
    const all = await VocabularyRepository.getAll(userId);
    expect(all[0].status).toBe('reviewing');
    expect(all[0].reviewCount).toBe(1);

    // Export to Anki TSV
    const tsv = VocabularyRepository.exportAnkiTsv(all);
    expect(tsv).toContain('#separator:tab');
    expect(tsv).toContain('curiouser');
    expect(tsv).toContain('{{c1::curiouser}}');
    expect(tsv).toContain('Eager to know or learn something.');
  });
});
