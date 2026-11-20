import React, { useState, useRef, useCallback } from 'react';
import { UploadCloud, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import type { ImportDuplicatePolicy } from '../../engine/importer';
import type { ImportWorkerRequest, ImportWorkerResponse } from '../../workers/epub-import.worker';

interface ImportDropzoneProps {
  userId?: string;
  onImportComplete?: (bookId: string) => void;
  onDuplicateDetected?: (data: {
    matchType: 'exact_hash' | 'fuzzy_metadata';
    existingBookId: string;
    existingTitle: string;
    buffer: ArrayBuffer;
    fileName: string;
  }) => void;
}

export const ImportDropzone: React.FC<ImportDropzoneProps> = ({
  userId = 'local',
  onImportComplete,
  onDuplicateDetected,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [stage, setStage] = useState<string>('');
  const [percent, setPercent] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successTitle, setSuccessTitle] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleProcessFile = useCallback(
    async (file: File, duplicatePolicy: ImportDuplicatePolicy = 'detect') => {
      if (!file.name.toLowerCase().endsWith('.epub')) {
        setErrorMessage('Please select a valid .epub file.');
        return;
      }

      setImporting(true);
      setErrorMessage(null);
      setSuccessTitle(null);
      setStage('Reading file...');
      setPercent(5);

      try {
        const buffer = await file.arrayBuffer();
        const requestId = crypto.randomUUID();

        // Spawn Web Worker from static bundle
        const worker = new Worker('/workers/epub-import.worker.js', { type: 'module' });

        worker.onmessage = (e: MessageEvent<ImportWorkerResponse>) => {
          const res = e.data;
          if (res.requestId !== requestId) return;

          switch (res.type) {
            case 'IMPORT_PROGRESS':
              setStage(getStageLabel(res.stage));
              setPercent(res.percent);
              break;

            case 'DUPLICATE_DETECTED':
              worker.terminate();
              setImporting(false);
              if (onDuplicateDetected) {
                onDuplicateDetected({
                  matchType: res.matchType,
                  existingBookId: res.existingBookId,
                  existingTitle: res.existingTitle,
                  buffer,
                  fileName: file.name,
                });
              } else {
                setErrorMessage(`Book already exists: "${res.existingTitle}".`);
              }
              break;

            case 'IMPORT_SUCCESS':
              worker.terminate();
              setImporting(false);
              setSuccessTitle(res.title);
              setPercent(100);
              onImportComplete?.(res.bookId);
              setTimeout(() => {
                setSuccessTitle(null);
                setPercent(0);
              }, 3000);
              break;

            case 'IMPORT_ERROR':
              worker.terminate();
              setImporting(false);
              setErrorMessage(res.message);
              break;
          }
        };

        worker.onerror = (err) => {
          worker.terminate();
          setImporting(false);
          setErrorMessage(err.message || 'Worker import failed.');
        };

        const req: ImportWorkerRequest = {
          type: 'IMPORT_EPUB_BUFFER',
          requestId,
          userId,
          fileName: file.name,
          buffer,
          duplicatePolicy,
        };

        worker.postMessage(req, [buffer]);
      } catch (err: any) {
        setImporting(false);
        setErrorMessage(err.message || 'Failed to read EPUB file.');
      }
    },
    [userId, onImportComplete, onDuplicateDetected],
  );

  const getStageLabel = (st: string) => {
    switch (st) {
      case 'hashing':
        return 'Verifying book hash...';
      case 'unpacking':
        return 'Unpacking EPUB archive...';
      case 'sanitizing':
        return 'Sanitizing XHTML & fonts...';
      case 'indexing':
        return 'Computing character locations...';
      case 'persisting':
        return 'Saving to IndexedDB...';
      default:
        return 'Importing...';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleProcessFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleProcessFile(e.target.files[0]);
    }
    // Reset file input value so re-selecting same file triggers change
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center transition-all duration-200 ${
        isDragging
          ? 'border-[#b45309] bg-[#fbf3e6] scale-[1.01] shadow-inner'
          : 'border-[#9c8e7f]/50 bg-[#faf6ef]/70 hover:border-[#b45309]/70'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".epub"
        onChange={handleFileChange}
        className="hidden"
      />

      {importing ? (
        <div className="space-y-3 max-w-xs mx-auto py-2">
          <Loader2 className="w-8 h-8 text-[#b45309] animate-spin mx-auto" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#2d241c] font-serif">{stage}</p>
            <div className="w-full bg-[#dfd6c8] h-2 rounded-full overflow-hidden shadow-inner border border-[#c4b9a8]">
              <div
                className="bg-gradient-to-r from-[#d97706] to-[#b45309] h-full transition-all duration-300 shadow-sm"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="text-[10px] text-[#786b5d] font-mono">{percent}%</p>
          </div>
        </div>
      ) : successTitle ? (
        <div className="flex flex-col items-center justify-center py-2 space-y-1 animate-in zoom-in-95">
          <CheckCircle2 className="w-8 h-8 text-[#15803d] mb-1" />
          <p className="text-xs font-semibold text-[#2d241c] font-serif">
            Imported "{successTitle}"
          </p>
          <p className="text-[11px] text-[#6b5d4f]">Ready on your bookshelf</p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="w-12 h-12 bg-[#efe6d6] border border-[#9c8e7f]/30 text-[#854d0e] rounded-xl flex items-center justify-center mx-auto mb-2 shadow-xs">
            <UploadCloud className="w-6 h-6" />
          </div>

          <div>
            <p className="text-sm font-serif font-bold text-[#2d241c]">
              Add EPUB to Bookshelf
            </p>
            <p className="text-xs text-[#6b5d4f] mt-0.5">
              Drag & drop standard EPUB 2 or EPUB 3 books
            </p>
          </div>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="mt-2 px-4 py-2 ibooks-glossy-secondary rounded-xl text-xs font-semibold cursor-pointer shadow-xs inline-block"
          >
            Browse Files
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="mt-3 p-2.5 bg-[#fef2f2] border border-[#f87171] rounded-xl text-xs text-[#991b1b] flex items-center justify-center gap-1.5 animate-in fade-in">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};
