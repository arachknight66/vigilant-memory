/**
 * Worker-safe XML/XHTML parsing on top of linkedom (DOMParser is not exposed in
 * Dedicated Web Workers). All engine code uses numeric nodeType constants because
 * the `Node` global does not exist in workers either.
 */
import { DOMParser as LinkedomDOMParser } from 'linkedom/worker';
import { decodeHTML } from 'entities';
import { EpubImportError } from './errors';

export const ELEMENT_NODE = 1;
export const TEXT_NODE = 3;
export const CDATA_SECTION_NODE = 4;
export const COMMENT_NODE = 8;
export const DOCUMENT_NODE = 9;

const XML_PREDEFINED = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

/**
 * Rejects documents declaring custom entities (Billion Laughs / XXE) and rewrites
 * HTML named entities (e.g. &nbsp;) into numeric references so strict XML
 * parsing preserves them.
 */
export function preprocessXml(source: string): string {
  if (/<!ENTITY/i.test(source)) {
    throw new EpubImportError('XML_ENTITY_REJECTED', 'Document declares custom XML entities.');
  }
  // Strip BOM
  let s = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  s = s.replace(/&([a-zA-Z][a-zA-Z0-9]{1,31});/g, (match, name: string) => {
    if (XML_PREDEFINED.has(name)) return match;
    const decoded = decodeHTML(match);
    if (decoded === match) return `&amp;${name};`;
    return Array.from(decoded)
      .map((ch) => `&#${ch.codePointAt(0)};`)
      .join('');
  });
  // Bare ampersands that are not entity/char refs would break strict re-parsing.
  s = s.replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#[0-9]+|#x[0-9a-fA-F]+);)/g, '&amp;');
  return s;
}

/** Parses XML/XHTML into a linkedom XML document and merges adjacent text nodes. */
export function parseXml(source: string): Document {
  const doc = new LinkedomDOMParser().parseFromString(preprocessXml(source), 'text/xml') as unknown as Document;
  if (!doc.documentElement) {
    throw new EpubImportError('INVALID_ZIP', 'Unable to parse XML document.');
  }
  return doc;
}

export function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

export function localNameOf(node: Node): string {
  const name = (node as Element).localName ?? node.nodeName;
  const idx = name.indexOf(':');
  return (idx === -1 ? name : name.slice(idx + 1)).toLowerCase();
}

export function elementChildren(node: Node): Element[] {
  const out: Element[] = [];
  const kids = node.childNodes;
  for (let i = 0; i < kids.length; i++) if (kids[i].nodeType === ELEMENT_NODE) out.push(kids[i] as Element);
  return out;
}

export function childrenByLocalName(node: Node, name: string): Element[] {
  return elementChildren(node).filter((el) => localNameOf(el) === name);
}

export function firstChildByLocalName(node: Node, name: string): Element | null {
  return childrenByLocalName(node, name)[0] ?? null;
}

/** Depth-first search for descendants by (prefix-agnostic, case-insensitive) local name. */
export function descendantsByLocalName(root: Node, name: string): Element[] {
  const out: Element[] = [];
  const isWildcard = name === '*';
  const target = name.toLowerCase();
  const visit = (n: Node) => {
    const kids = n.childNodes;
    for (let i = 0; i < kids.length; i++) {
      const c = kids[i];
      if (c.nodeType !== ELEMENT_NODE) continue;
      if (isWildcard || localNameOf(c) === target) out.push(c as Element);
      visit(c);
    }
  };
  visit(root);
  return out;
}

/** Reads an attribute regardless of namespace prefix (e.g. 'type' matches 'epub:type'). */
export function getAttrLocal(el: Element, localName: string): string | null {
  const attrs = el.attributes;
  for (let i = 0; i < attrs.length; i++) {
    const name = attrs[i].name;
    const idx = name.indexOf(':');
    const ln = idx === -1 ? name : name.slice(idx + 1);
    if (ln.toLowerCase() === localName.toLowerCase()) return attrs[i].value;
  }
  return null;
}

export function textOf(node: Node | null): string {
  return (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function getBody(doc: Document): Element | null {
  return descendantsByLocalName(doc, 'body')[0] ?? null;
}
