import { zipSync } from 'fflate';
import { FONT_OBFUSCATION_IDPF } from '../../src/engine/unpacker';

// 1x1 transparent JPEG
const DUMMY_JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
  0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
  0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
  0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20, 0x24, 0x2e, 0x27, 0x20,
  0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29, 0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27,
  0x39, 0x3d, 0x38, 0x32, 0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
  0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x1f, 0x00, 0x00, 0x01, 0x05, 0x01, 0x01,
  0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04,
  0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f,
  0x00, 0xbf, 0x80, 0xff, 0xd9,
]);

function createEpubArchive(files: Record<string, Uint8Array | string>): Uint8Array {
  const binaryFiles: Record<string, [Uint8Array, { level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 }]> = {
    mimetype: [new TextEncoder().encode('application/epub+zip'), { level: 0 }],
  };

  for (const [path, content] of Object.entries(files)) {
    if (path === 'mimetype') continue;
    const data = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    binaryFiles[path] = [data, { level: 6 }];
  }

  return zipSync(binaryFiles);
}

/**
 * 1. golden-epub2-alice.epub
 * Reflowable EPUB 2.0.1 with NCX, nested chapters, relative styles and images.
 */
export function buildGoldenEpub2Alice(): Uint8Array {
  return createEpubArchive({
    'META-INF/container.xml': `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,

    'OEBPS/content.opf': `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookID" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>Alice's Adventures in Wonderland</dc:title>
    <dc:creator opf:role="aut">Lewis Carroll</dc:creator>
    <dc:language>en</dc:language>
    <dc:identifier id="BookID">urn:uuid:12345678-alice-epub2</dc:identifier>
    <dc:publisher>Macmillan</dc:publisher>
    <dc:date>1865</dc:date>
    <meta name="cover" content="cover-image"/>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="style" href="Styles/main.css" media-type="text/css"/>
    <item id="cover-image" href="Images/cover.jpg" media-type="image/jpeg"/>
    <item id="ch1" href="Text/chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="Text/chapter2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>`,

    'OEBPS/toc.ncx': `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE ncx PUBLIC "-//NISO Z39.86-2005//DTD NCX 2005-1//EN" "http://www.daisy.org/z3986/2005/ncx-2005-1.dtd">
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="urn:uuid:12345678-alice-epub2"/>
  </head>
  <docTitle><text>Alice's Adventures in Wonderland</text></docTitle>
  <navMap>
    <navPoint id="np1" playOrder="1">
      <navLabel><text>Chapter I: Down the Rabbit-Hole</text></navLabel>
      <content src="Text/chapter1.xhtml"/>
      <navPoint id="np1-sub" playOrder="2">
        <navLabel><text>The White Rabbit</text></navLabel>
        <content src="Text/chapter1.xhtml#rabbit"/>
      </navPoint>
    </navPoint>
    <navPoint id="np2" playOrder="3">
      <navLabel><text>Chapter II: The Pool of Tears</text></navLabel>
      <content src="Text/chapter2.xhtml"/>
    </navPoint>
  </navMap>
</ncx>`,

    'OEBPS/Styles/main.css': `
body { font-family: serif; line-height: 1.5; }
h1 { color: #854d0e; }
p { margin-bottom: 1em; text-indent: 1.5em; }
`,

    'OEBPS/Images/cover.jpg': DUMMY_JPEG,

    'OEBPS/Text/chapter1.xhtml': `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter I: Down the Rabbit-Hole</title>
  <link rel="stylesheet" href="../Styles/main.css" type="text/css"/>
</head>
<body>
  <h1>Chapter I: Down the Rabbit-Hole</h1>
  <p>Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, 'and what is the use of a book,' thought Alice 'without pictures or conversation?'</p>
  <p id="rabbit">So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.</p>
</body>
</html>`,

    'OEBPS/Text/chapter2.xhtml': `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter II: The Pool of Tears</title>
  <link rel="stylesheet" href="../Styles/main.css" type="text/css"/>
</head>
<body>
  <h1>Chapter II: The Pool of Tears</h1>
  <p>'Curiouser and curiouser!' cried Alice (she was so much surprised, that for the moment she quite forgot how to speak good English); 'now I'm opening out like the largest telescope that ever was! Good-bye, feet!'</p>
</body>
</html>`,
  });
}

/**
 * 2. golden-epub3-scholar.epub
 * Reflowable EPUB 3.3 with Nav doc, footnotes (noteref), obfuscated font, code & blockquote.
 */
export async function buildGoldenEpub3Scholar(): Promise<Uint8Array> {
  const uniqueId = 'urn:uuid:98765432-scholar-epub3';
  const rawFont = new Uint8Array(2048);
  for (let i = 0; i < rawFont.length; i++) rawFont[i] = (i * 7) & 0xff;

  // Obfuscate font with IDPF algorithm
  const cleanedId = uniqueId.replace(/[\u0020\u0009\u000d\u000a]/g, '');
  const shaKey = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(cleanedId)));
  const obfuscatedFont = new Uint8Array(rawFont);
  for (let i = 0; i < Math.min(1040, obfuscatedFont.length); i++) {
    obfuscatedFont[i] ^= shaKey[i % shaKey.length];
  }

  return createEpubArchive({
    'META-INF/container.xml': `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,

    'META-INF/encryption.xml': `<?xml version="1.0" encoding="UTF-8"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <EncryptedData>
    <EncryptionMethod Algorithm="${FONT_OBFUSCATION_IDPF}"/>
    <CipherData>
      <CipherReference URI="EPUB/fonts/scholar.woff2"/>
    </CipherData>
  </EncryptedData>
</encryption>`,

    'EPUB/package.opf': `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">${uniqueId}</dc:identifier>
    <dc:title>Treatise on Classical Mechanics</dc:title>
    <dc:creator>Dr. Elena Rostova</dc:creator>
    <dc:language>en</dc:language>
    <dc:publisher>Academica Press</dc:publisher>
    <dc:date>2026-03-15</dc:date>
    <meta property="rendition:layout">reflowable</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="cover-img" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>
    <item id="font-woff2" href="fonts/scholar.woff2" media-type="font/woff2"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="endnotes" href="endnotes.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="endnotes"/>
  </spine>
</package>`,

    'EPUB/nav.xhtml': `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Table of Contents</title></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Contents</h1>
    <ol>
      <li><a href="ch1.xhtml">Chapter 1: The Principle of Least Action</a></li>
      <li><a href="endnotes.xhtml">Endnotes</a></li>
    </ol>
  </nav>
</body>
</html>`,

    'EPUB/images/cover.jpg': DUMMY_JPEG,
    'EPUB/fonts/scholar.woff2': obfuscatedFont,

    'EPUB/ch1.xhtml': `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Chapter 1</title></head>
<body>
  <section epub:type="chapter">
    <h1>The Principle of Least Action</h1>
    <p>Hamilton's principle states that the dynamics of a physical system are determined by a stationary action integral<a epub:type="noteref" href="endnotes.xhtml#fn1" id="ref1">[1]</a>.</p>
    <blockquote>
      <p>Action is not merely a quantity, but the measure of path extremality in configuration space.</p>
    </blockquote>
    <pre><code>S = integral(L dt, t1, t2)</code></pre>
  </section>
</body>
</html>`,

    'EPUB/endnotes.xhtml': `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Endnotes</title></head>
<body>
  <section epub:type="endnotes">
    <h1>Notes</h1>
    <aside epub:type="footnote" id="fn1">
      <p>[1] First formulated by Pierre Louis Maupertuis in 1744. <a href="ch1.xhtml#ref1">Return</a></p>
    </aside>
  </section>
</body>
</html>`,
  });
}

/**
 * 3. adversarial-xss.epub
 * Contains script tags, on* handlers, javascript: hrefs, external beacon images, and @import styles.
 */
export function buildAdversarialXssEpub(): Uint8Array {
  return createEpubArchive({
    'META-INF/container.xml': `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,

    'content.opf': `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:xss-attack-vector</dc:identifier>
    <dc:title>Security Test Suite</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>`,

    'nav.xhtml': `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Nav</title></head>
<body>
  <nav epub:type="toc"><ol><li><a href="ch1.xhtml">Chapter 1</a></li></ol></nav>
</body>
</html>`,

    'ch1.xhtml': `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Adversarial Payload</title>
  <script>window.parent.__XSS_EXECUTED = true;</script>
  <style>
    @import url("https://evil.example/malicious.css");
    body { background-image: url('https://evil.example/tracker.png'); position: fixed; }
  </style>
</head>
<body onload="window.parent.__XSS_EXECUTED = true;">
  <h1>Security Probe</h1>
  <p>Testing script stripping.</p>
  <img src="https://evil.example/beacon.gif" alt="beacon" onerror="window.parent.__XSS_EXECUTED = true;" />
  <svg xmlns="http://www.w3.org/2000/svg" onload="window.parent.__XSS_EXECUTED = true;">
    <rect width="10" height="10" />
  </svg>
  <a href="javascript:window.parent.__XSS_EXECUTED = true;">Dangerous Link</a>
  <iframe src="https://evil.example/frame.html"></iframe>
</body>
</html>`,
  });
}

/**
 * 4. adversarial-zipbomb.epub
 * Contains a path traversal entry (../../etc/passwd).
 */
export function buildAdversarialZipBombEpub(): Uint8Array {
  return createEpubArchive({
    'META-INF/container.xml': `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="content.opf"/></rootfiles>
</container>`,
    'content.opf': `<package><metadata/><manifest/><spine/></package>`,
    '../../etc/passwd': 'root:x:0:0:root:/root:/bin/bash',
  });
}

/**
 * 5. unsupported-drm.epub
 * Declares Adobe ADEPT DRM encryption in META-INF/encryption.xml.
 */
export function buildUnsupportedDrmEpub(): Uint8Array {
  return createEpubArchive({
    'META-INF/container.xml': `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="content.opf"/></rootfiles>
</container>`,

    'META-INF/encryption.xml': `<?xml version="1.0" encoding="UTF-8"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <EncryptedData>
    <EncryptionMethod Algorithm="http://ns.adobe.com/adept"/>
    <CipherData>
      <CipherReference URI="chapter1.xhtml"/>
    </CipherData>
  </EncryptedData>
</encryption>`,

    'content.opf': `<package><metadata/><manifest/><spine/></package>`,
  });
}

/**
 * 6. unsupported-fxl.epub
 * EPUB 3 with rendition:layout pre-paginated.
 */
export function buildUnsupportedFxlEpub(): Uint8Array {
  return createEpubArchive({
    'META-INF/container.xml': `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="content.opf"/></rootfiles>
</container>`,

    'content.opf': `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:fxl-sample</dc:identifier>
    <dc:title>Illustrated Comic Book</dc:title>
    <dc:language>en</dc:language>
    <meta property="rendition:layout">pre-paginated</meta>
  </metadata>
  <manifest>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>`,
  });
}
