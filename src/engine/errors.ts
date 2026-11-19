/** Typed import errors surfaced to the UI (docs/ARCHITECTURE.md §5.1). */
export type EpubErrorCode =
  | 'INVALID_ZIP'
  | 'DRM_PROTECTED'
  | 'FIXED_LAYOUT_UNSUPPORTED'
  | 'ZIP_BOMB_DETECTED'
  | 'PATH_TRAVERSAL'
  | 'MISSING_OPF'
  | 'XML_ENTITY_REJECTED'
  | 'EMPTY_SPINE';

export class EpubImportError extends Error {
  readonly code: EpubErrorCode;
  constructor(code: EpubErrorCode, message: string) {
    super(message);
    this.name = 'EpubImportError';
    this.code = code;
  }
}

export const USER_FACING_ERROR_MESSAGES: Record<EpubErrorCode, string> = {
  INVALID_ZIP: 'This file is not a valid EPUB archive.',
  DRM_PROTECTED:
    'This book is DRM-protected (Adobe ADEPT, Readium LCP or similar). Only DRM-free EPUBs can be imported.',
  FIXED_LAYOUT_UNSUPPORTED:
    'Fixed-layout EPUBs (comics, picture books, magazines) are not supported. Only reflowable EPUBs can be imported.',
  ZIP_BOMB_DETECTED: 'This archive exceeds safe decompression limits and was rejected.',
  PATH_TRAVERSAL: 'This archive contains unsafe file paths and was rejected.',
  MISSING_OPF: 'This EPUB is missing its package document (OPF).',
  XML_ENTITY_REJECTED: 'This EPUB declares custom XML entities, which are rejected for security reasons.',
  EMPTY_SPINE: 'This EPUB has no readable chapters.',
};
