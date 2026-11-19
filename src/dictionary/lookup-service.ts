import { db } from '../db/database';
import type { DictionarySense } from '../types/domain';
import { lemmatize } from './lemmatizer';

export interface LookupResult {
  word: string;
  lemma: string;
  phonetics: string | null;
  audioUrl: string | null;
  senses: DictionarySense[];
  source: 'cache' | 'offline_pack' | 'online_api' | 'fallback';
}

export class DictionaryLookupService {
  /**
   * Three-Tier Dictionary Lookup (ADR-010):
   * 1. Check local IndexedDB cache & offline WordNet pack
   * 2. When online, query Free Dictionary API and cache result
   * 3. Graceful offline fallback
   */
  public static async lookup(word: string): Promise<LookupResult | null> {
    const cleaned = word.trim().toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
    if (!cleaned) return null;

    const lemma = lemmatize(cleaned);

    // 1. Check local cache
    const cached = await db.dictionary_cache.get(lemma);
    if (cached) {
      return {
        word,
        lemma,
        phonetics: cached.phonetics,
        audioUrl: cached.audioUrl,
        senses: cached.senses,
        source: 'cache',
      };
    }

    // 2. Check offline pack
    const offlineEntry = await db.dictionary_entries.get(lemma);
    if (offlineEntry) {
      return {
        word,
        lemma,
        phonetics: null,
        audioUrl: null,
        senses: offlineEntry.senses,
        source: 'offline_pack',
      };
    }

    // 3. Online Free Dictionary API
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (isOnline) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);

        const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(lemma)}`, {
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            const entry = data[0];
            let phonetics: string | null = entry.phonetic || null;
            let audioUrl: string | null = null;

            if (Array.isArray(entry.phonetics)) {
              for (const p of entry.phonetics) {
                if (!phonetics && p.text) phonetics = p.text;
                if (!audioUrl && p.audio) audioUrl = p.audio;
              }
            }

            const senses: DictionarySense[] = [];
            if (Array.isArray(entry.meanings)) {
              for (const m of entry.meanings) {
                const defs = Array.isArray(m.definitions)
                  ? m.definitions.map((d: { definition: string; example?: string }) => ({
                      definition: d.definition,
                      example: d.example,
                    }))
                  : [];

                if (defs.length > 0) {
                  senses.push({
                    partOfSpeech: m.partOfSpeech || 'general',
                    definitions: defs,
                  });
                }
              }
            }

            // Cache result in IndexedDB
            const now = new Date().toISOString();
            await db.dictionary_cache.put({
              lemma,
              phonetics,
              audioUrl,
              senses,
              source: 'online',
              cachedAt: now,
            });

            return {
              word,
              lemma,
              phonetics,
              audioUrl,
              senses,
              source: 'online_api',
            };
          }
        }
      } catch {
        // network error / timeout, proceed to fallback
      }
    }

    // 4. Fallback definition
    return {
      word,
      lemma,
      phonetics: null,
      audioUrl: null,
      senses: [
        {
          partOfSpeech: 'noun / verb',
          definitions: [
            {
              definition: `No online definition found for "${lemma}". You can save this word to your vocabulary deck with custom notes.`,
            },
          ],
        },
      ],
      source: 'fallback',
    };
  }
}
