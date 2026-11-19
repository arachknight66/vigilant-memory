import { describe, expect, it } from 'vitest';
import { sanitizeCss, sanitizeXhtml } from '../../src/engine/sanitizer';

describe('Canonical XHTML & CSS Sanitizer', () => {
  it('strips script tags and inline event handlers', () => {
    const malicious = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Test</title>
  <script>window.pwned = true;</script>
</head>
<body onload="alert(1)">
  <p onclick="steal()">Hello</p>
  <img src="valid.png" onerror="alert(2)" />
</body>
</html>`;

    const { doc, serialized } = sanitizeXhtml(malicious);

    expect(doc.getElementsByTagName('script').length).toBe(0);
    expect(serialized).not.toContain('window.pwned');
    expect(serialized).not.toContain('onload');
    expect(serialized).not.toContain('onclick');
    expect(serialized).not.toContain('onerror');
  });

  it('strips iframes, forms, and objects', () => {
    const dirty = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <iframe src="https://evil.com"></iframe>
  <form action="/login"><input type="text"/></form>
  <object data="flash.swf"></object>
</body>
</html>`;

    const { doc } = sanitizeXhtml(dirty);
    expect(doc.getElementsByTagName('iframe').length).toBe(0);
    expect(doc.getElementsByTagName('form').length).toBe(0);
    expect(doc.getElementsByTagName('input').length).toBe(0);
    expect(doc.getElementsByTagName('object').length).toBe(0);
  });

  it('neutralizes external image sub-resources (anti-beacon hook)', () => {
    const beacon = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <img src="https://tracker.com/pixel.gif" alt="track"/>
  <img src="../Images/safe.png" alt="safe"/>
</body>
</html>`;

    const { doc } = sanitizeXhtml(beacon);
    const imgs = doc.getElementsByTagName('img');
    expect(imgs[0].getAttribute('src')).toBeNull();
    expect(imgs[0].getAttribute('data-blocked-external-src')).toBe('https://tracker.com/pixel.gif');
    expect(imgs[1].getAttribute('src')).toBe('../Images/safe.png');
  });

  it('sanitizes links (javascript: stripped, external links marked)', () => {
    const links = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <a href="javascript:alert(1)">Bad</a>
  <a href="https://wikipedia.org">External</a>
  <a href="chapter2.xhtml">Internal</a>
</body>
</html>`;

    const { doc } = sanitizeXhtml(links);
    const aList = doc.getElementsByTagName('a');

    expect(aList[0].getAttribute('href')).toBeNull();

    expect(aList[1].getAttribute('href')).toBe('https://wikipedia.org');
    expect(aList[1].getAttribute('data-external-link')).toBe('true');
    expect(aList[1].getAttribute('target')).toBe('_blank');

    expect(aList[2].getAttribute('href')).toBe('chapter2.xhtml');
    expect(aList[2].getAttribute('data-external-link')).toBeNull();
  });

  it('sanitizes CSS: strips external imports, external url(), and fixed positioning', () => {
    const rawCss = `
      @import url("https://fonts.googleapis.com/css?family=Open+Sans");
      body {
        background-image: url('https://tracker.com/bg.png');
        position: fixed;
        color: #333;
      }
      p {
        background: url("../images/texture.png");
      }
    `;

    const clean = sanitizeCss(rawCss);
    expect(clean).not.toContain('https://fonts.googleapis.com');
    expect(clean).not.toContain('https://tracker.com');
    expect(clean).not.toContain('position: fixed');
    expect(clean).toContain('position: absolute');
    expect(clean).toContain('../images/texture.png');
  });

  it('merges adjacent text nodes via normalization', () => {
    const markup = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <p id="target">First<!-- comment -->Second</p>
</body>
</html>`;

    const { doc } = sanitizeXhtml(markup);
    const p = doc.getElementById('target')!;
    // After stripping comment and normalizing, p should have exactly 1 text node
    expect(p.childNodes.length).toBe(1);
    expect(p.childNodes[0].nodeValue).toBe('FirstSecond');
  });
});
