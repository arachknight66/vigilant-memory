import {
  CDATA_SECTION_NODE,
  COMMENT_NODE,
  decodeUtf8,
  descendantsByLocalName,
  ELEMENT_NODE,
  localNameOf,
  parseXml,
  TEXT_NODE,
} from './xml';

export const FORBIDDEN_TAGS = new Set([
  'script',
  'noscript',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'select',
  'textarea',
  'option',
  'base',
  'audio',
  'video',
  'canvas',
  'portal',
  'slot',
  'template',
]);

const SAFE_IMAGE_DATA_URI = /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i;

/**
 * Sanitizes CSS text:
 * - Strips external @import rules (http://, https://, //)
 * - Strips external url(...) functions
 * - Strips javascript: expressions in CSS
 * - Disables position: fixed (replaces with position: absolute) to protect multi-column pagination geometry
 */
export function sanitizeCss(cssText: string): string {
  let cleaned = cssText;

  // 1. Remove @import with external URLs
  cleaned = cleaned.replace(
    /@import\s+(?:url\s*\(\s*['"]?|['"])(?:https?:|\/\/)[^'")]+['"]?\s*\)?\s*;?/gi,
    '/* external @import stripped */',
  );

  // 2. Strip external url(...)
  cleaned = cleaned.replace(
    /url\s*\(\s*(['"]?)(?:https?:|\/\/|javascript:)[^'")]+(\1)\s*\)/gi,
    '/* external url stripped */ none',
  );

  // 3. Strip position: fixed
  cleaned = cleaned.replace(/position\s*:\s*fixed\s*(!important)?\s*;?/gi, 'position: absolute;');

  return cleaned;
}

/**
 * Normalizes text nodes recursively (merges adjacent text nodes, removes empty text nodes).
 */
export function normalizeNode(node: Node): void {
  let child = node.firstChild;
  while (child) {
    const next = child.nextSibling;
    if (child.nodeType === TEXT_NODE || child.nodeType === CDATA_SECTION_NODE) {
      if (next && (next.nodeType === TEXT_NODE || next.nodeType === CDATA_SECTION_NODE)) {
        child.nodeValue = (child.nodeValue ?? '') + (next.nodeValue ?? '');
        node.removeChild(next);
        continue; // check again with the new next
      }
      if (child.nodeValue === '') {
        node.removeChild(child);
      }
    } else if (child.nodeType === ELEMENT_NODE) {
      normalizeNode(child);
    }
    child = next;
  }
}

/**
 * Sanitizes an XHTML/SVG Document AST in-place.
 */
export function sanitizeDocument(doc: Document): void {
  // 1. Remove comments and processing instructions outside documentElement if any
  const root = doc.documentElement;
  if (!root) return;

  // 2. Walk AST to remove forbidden tags and sanitize attributes
  const toRemove: Node[] = [];

  const walk = (node: Node) => {
    const kids = Array.from(node.childNodes);
    for (const child of kids) {
      if (child.nodeType === COMMENT_NODE) {
        // Strip comments to keep DOM canonical
        toRemove.push(child);
        continue;
      }

      if (child.nodeType === ELEMENT_NODE) {
        const el = child as Element;
        const tag = localNameOf(el);

        if (FORBIDDEN_TAGS.has(tag)) {
          toRemove.push(el);
          continue;
        }

        // Check meta http-equiv
        if (tag === 'meta' && el.getAttribute('http-equiv')) {
          toRemove.push(el);
          continue;
        }

        // Sanitize attributes
        sanitizeElementAttributes(el);

        // Sanitize inline style attributes
        const styleAttr = el.getAttribute('style');
        if (styleAttr) {
          el.setAttribute('style', sanitizeCss(styleAttr));
        }

        // Sanitize <style> tag contents
        if (tag === 'style') {
          el.textContent = sanitizeCss(el.textContent ?? '');
        }

        walk(el);
      }
    }
  };

  walk(root);

  for (const node of toRemove) {
    node.parentNode?.removeChild(node);
  }

  // 3. Normalize body text nodes
  const body = descendantsByLocalName(doc, 'body')[0];
  if (body) {
    normalizeNode(body);
  }
}

function sanitizeElementAttributes(el: Element): void {
  const attrs = Array.from(el.attributes);
  const tag = localNameOf(el);

  for (const attr of attrs) {
    const name = attr.name.toLowerCase();
    const val = attr.value.trim();

    // 1. Strip all inline on* event handlers
    if (name.startsWith('on')) {
      el.removeAttribute(attr.name);
      continue;
    }

    // 2. Strip dangerous URI schemes
    if (/^(?:javascript|vbscript|data:text\/html)/i.test(val)) {
      el.removeAttribute(attr.name);
      continue;
    }

    // 3. Hyperlink handling
    if (tag === 'a' && (name === 'href' || name.endsWith(':href'))) {
      if (/^(?:https?:|\/\/)/i.test(val)) {
        el.setAttribute('data-external-link', 'true');
        el.setAttribute('rel', 'noopener noreferrer');
        el.setAttribute('target', '_blank');
      }
    }

    // 4. Image sub-resource anti-beacon check
    if (
      (tag === 'img' && name === 'src') ||
      (tag === 'image' && (name === 'href' || name === 'xlink:href')) ||
      (tag === 'link' && name === 'href')
    ) {
      if (/^(?:https?:|\/\/)/i.test(val)) {
        el.removeAttribute(attr.name);
        el.setAttribute('data-blocked-external-src', val);
      } else if (val.startsWith('data:') && !SAFE_IMAGE_DATA_URI.test(val)) {
        el.removeAttribute(attr.name);
        el.setAttribute('data-blocked-external-src', val);
      }
    }
  }
}

/**
 * Complete canonical XHTML sanitizer pipeline.
 * Takes raw XHTML string or bytes, parses into clean XML, sanitizes, normalizes,
 * and serializes back to canonical UTF-8 bytes.
 */
export function sanitizeXhtml(source: string | Uint8Array): {
  doc: Document;
  serialized: string;
  bytes: Uint8Array;
} {
  const rawText = typeof source === 'string' ? source : decodeUtf8(source);
  const doc = parseXml(rawText);
  sanitizeDocument(doc);

  // Ensure utf-8 meta tag exists in <head>
  const head = descendantsByLocalName(doc, 'head')[0];
  if (head) {
    let hasCharset = false;
    for (const m of descendantsByLocalName(head, 'meta')) {
      if (m.getAttribute('charset') || m.getAttribute('content')?.includes('charset')) {
        hasCharset = true;
        break;
      }
    }
    if (!hasCharset) {
      const meta = doc.createElement('meta');
      meta.setAttribute('charset', 'utf-8');
      head.insertBefore(meta, head.firstChild);
    }
  }

  const serialized = doc.toString();
  const bytes = new TextEncoder().encode(serialized);
  return { doc, serialized, bytes };
}
