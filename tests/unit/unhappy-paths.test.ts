import { describe, it, expect, beforeEach } from 'vitest';
import { unzipEpub } from '../../src/engine/unpacker';
import { BackupRestoreService } from '../../src/db/backup';
import { textAnchorToRange } from '../../src/engine/cfi';
import { ViewportController } from '../../src/engine/viewport';
import { DictionaryLookupService } from '../../src/dictionary/lookup-service';
import type { TextAnchor, TypographyProfile } from '../../src/types/domain';

describe('Intensive Unhappy-Path & Edge-Case Resilience Suite', () => {
  describe('Archive Unpacking Edge Cases', () => {
    it('rejects completely invalid non-ZIP buffers', () => {
      const corruptData = new Uint8Array([0x00, 0x01, 0x02, 0x03]);
      expect(() => unzipEpub(corruptData)).toThrowError(/Missing ZIP local file header/);
    });

    it('rejects zero-length empty buffers gracefully', () => {
      const emptyData = new Uint8Array(0);
      expect(() => unzipEpub(emptyData)).toThrowError(/Missing ZIP local file header/);
    });

    it('rejects truncated partial ZIP headers', () => {
      const partialHeader = new Uint8Array([0x50, 0x4b, 0x03]); // Missing 4th magic byte
      expect(() => unzipEpub(partialHeader)).toThrowError(/Missing ZIP local file header/);
    });
  });

  describe('Backup & Disaster Recovery Edge Cases', () => {
    it('rejects arbitrary invalid non-JSON non-ZIP files gracefully', async () => {
      const garbageBytes = new TextEncoder().encode('THIS IS NOT JSON OR ZIP DATA >>> random text <<<');
      await expect(BackupRestoreService.restoreBackup(garbageBytes)).rejects.toThrowError(
        /not a valid JSON or ZIP archive/,
      );
    });

    it('rejects JSON backups with incompatible schemaVersion', async () => {
      const invalidVersionJson = JSON.stringify({
        schemaVersion: 999,
        appVersion: '99.0.0',
        books: [],
      });
      const bytes = new TextEncoder().encode(invalidVersionJson);
      await expect(BackupRestoreService.restoreBackup(bytes)).rejects.toThrowError(
        /Invalid backup file structure: missing or unsupported schema version/,
      );
    });

    it('rejects empty JSON objects', async () => {
      const emptyJson = JSON.stringify({});
      const bytes = new TextEncoder().encode(emptyJson);
      await expect(BackupRestoreService.restoreBackup(bytes)).rejects.toThrowError(
        /Invalid backup file structure: missing or unsupported schema version/,
      );
    });
  });

  describe('Dual-Anchor Text Resolution Cascade (Tier 2 & Tier 3 Fallbacks)', () => {
    function createDoc(): Document {
      const html = `<!DOCTYPE html>
<html>
<body>
  <div id="content">
    <p id="p1">The captain was a tall, strong, heavy, nut-brown man with a sabre cut across his cheek.</p>
    <p id="p2">I remember him looking round the cove and whistling to himself as he did so.</p>
  </div>
</body>
</html>`;
      return new DOMParser().parseFromString(html, 'text/html');
    }

    it('falls back to TextQuote (Tier 3) when CFI path points to a missing or altered node', () => {
      const doc = createDoc();
      const corruptedCfiAnchor: TextAnchor = {
        cfi: 'epubcfi(/6/999[missing]!/4/888/1:0)', // completely non-existent node path
        spineIndex: 0,
        startCharOffset: 99999, // intentionally skewed
        endCharOffset: 99999,
        quote: {
          exact: 'sabre cut across his cheek',
          prefix: 'nut-brown man with a ',
          suffix: '.',
        },
      };

      const resolved = textAnchorToRange(doc, corruptedCfiAnchor);
      expect(resolved).not.toBeNull();
      expect(resolved!.toString()).toBe('sabre cut across his cheek');
    });

    it('returns null gracefully when quote cannot be found anywhere in document', () => {
      const doc = createDoc();
      const completelyMissingAnchor: TextAnchor = {
        cfi: 'epubcfi(/6/999[missing]!/4/888/1:0)',
        spineIndex: 0,
        startCharOffset: 99999,
        endCharOffset: 99999,
        quote: {
          exact: 'this phrase never existed in the book at all',
          prefix: 'before ',
          suffix: ' after',
        },
      };

      const resolved = textAnchorToRange(doc, completelyMissingAnchor);
      expect(resolved).toBeNull();
    });
  });

  describe('Viewport Boundary Defenses', () => {
    let iframe: HTMLIFrameElement;

    beforeEach(() => {
      iframe = document.createElement('iframe');
      document.body.appendChild(iframe);

      const doc = document.implementation.createHTMLDocument();
      doc.body.innerHTML = '<div style="height: 1000px;"><p>Chapter Content</p></div>';

      Object.defineProperty(iframe, 'contentDocument', {
        value: doc,
        configurable: true,
      });

      const mockWindow = {
        innerWidth: 800,
        innerHeight: 600,
        scrollY: 0,
        scrollTo: () => {},
        scrollBy: () => {},
        getComputedStyle: () => ({ marginLeft: '20px' }),
      };

      Object.defineProperty(iframe, 'contentWindow', {
        value: mockWindow,
        configurable: true,
      });
    });

    const testTypo: TypographyProfile = {
      fontFamily: 'Literata',
      fontSizePx: 18,
      lineHeight: 1.6,
      paragraphSpacingEm: 1.0,
      textAlign: 'justify',
      marginX: 24,
      marginY: 24,
      columns: 1,
      layoutMode: 'scrolled',
      forcePublisherOverride: false,
    };

    it('prevents scrollUp past top boundary without error', () => {
      const controller = new ViewportController(iframe);
      controller.applyTypography(testTypo, 'sepia');

      expect(controller.isAtTop()).toBe(true);
      const moved = controller.scrollUp();
      expect(moved).toBe(false); // correctly refuses to scroll beyond top
    });

    it('prevents prevPage past page 0 without error in paginated mode', () => {
      const controller = new ViewportController(iframe);
      controller.applyTypography({ ...testTypo, layoutMode: 'paginated' }, 'sepia');

      expect(controller.isAtTop()).toBe(true);
      const moved = controller.prevPage();
      expect(moved).toBe(false);
    });
  });

  describe('Dictionary Service Edge Cases', () => {
    it('handles empty or whitespace-only lookup queries without crashing', async () => {
      const result = await DictionaryLookupService.lookup('   ');
      expect(result).toBeNull();
    });

    it('handles non-alphabetic symbol queries gracefully', async () => {
      const result = await DictionaryLookupService.lookup('!@#$%^&*');
      expect(result).toBeNull();
    });
  });
});
