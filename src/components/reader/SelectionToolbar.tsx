import React, { useState } from 'react';
import type { HighlightColor } from '../../types/domain';
import { HIGHLIGHT_COLORS } from '../../types/domain';
import { BookOpen, Copy, MessageSquare, Trash2, Check } from 'lucide-react';

interface SelectionToolbarProps {
  x: number;
  y: number;
  selectedText: string;
  existingColor?: HighlightColor | null;
  existingNote?: string | null;
  onSelectColor: (color: HighlightColor) => void;
  onSaveNote: (note: string) => void;
  onDefine: () => void;
  onDelete?: () => void;
  onClose: () => void;
}

const COLOR_SWATCH_CLASSES: Record<HighlightColor, string> = {
  yellow: 'bg-yellow-400 hover:bg-yellow-500 border-yellow-500',
  green: 'bg-emerald-400 hover:bg-emerald-500 border-emerald-500',
  blue: 'bg-sky-400 hover:bg-sky-500 border-sky-500',
  pink: 'bg-pink-400 hover:bg-pink-500 border-pink-500',
  purple: 'bg-purple-400 hover:bg-purple-500 border-purple-500',
};

export const SelectionToolbar: React.FC<SelectionToolbarProps> = ({
  x,
  y,
  selectedText,
  existingColor,
  existingNote = '',
  onSelectColor,
  onSaveNote,
  onDefine,
  onDelete,
  onClose,
}) => {
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteText, setNoteText] = useState(existingNote || '');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(selectedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveNote(noteText);
    setIsEditingNote(false);
    onClose();
  };

  return (
    <div
      style={{
        left: `${Math.max(16, Math.min(window.innerWidth - 320, x - 140))}px`,
        top: `${Math.max(16, y - 56)}px`,
      }}
      className="fixed z-50 bg-stone-900/95 text-stone-100 rounded-xl shadow-2xl p-1.5 flex flex-col gap-1.5 border border-stone-700/80 backdrop-blur-md animate-popover origin-bottom"
    >
      <div className="flex items-center gap-1.5">
        {/* Color Swatches */}
        <div className="flex items-center gap-1 px-1 border-r border-stone-700/80">
          {HIGHLIGHT_COLORS.map((color) => (
            <button
              key={color}
              onClick={() => {
                onSelectColor(color);
                if (!isEditingNote) onClose();
              }}
              className={`w-6 h-6 rounded-full border transition transform hover:scale-110 active:scale-90 press-feedback flex items-center justify-center ${
                COLOR_SWATCH_CLASSES[color]
              } ${existingColor === color ? 'ring-2 ring-white ring-offset-1 ring-offset-stone-900' : ''}`}
              aria-label={`Highlight ${color}`}
            >
              {existingColor === color && <Check className="w-3.5 h-3.5 text-stone-900" />}
            </button>
          ))}
        </div>

        {/* Note Action */}
        <button
          onClick={() => setIsEditingNote(!isEditingNote)}
          className={`p-1.5 rounded-lg hover:bg-stone-800 transition active:scale-[0.92] press-feedback ${
            isEditingNote ? 'text-amber-400 bg-stone-800' : 'text-stone-300'
          }`}
          title="Add Note"
        >
          <MessageSquare className="w-4 h-4" />
        </button>

        {/* Define Word Action */}
        <button
          onClick={onDefine}
          className="p-1.5 text-stone-300 hover:text-stone-100 hover:bg-stone-800 rounded-lg transition active:scale-[0.92] press-feedback"
          title="Define Word"
        >
          <BookOpen className="w-4 h-4" />
        </button>

        {/* Copy Text Action */}
        <button
          onClick={handleCopy}
          className="p-1.5 text-stone-300 hover:text-stone-100 hover:bg-stone-800 rounded-lg transition active:scale-[0.92] press-feedback"
          title="Copy Text"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
        </button>

        {/* Delete Highlight (if existing) */}
        {onDelete && (
          <button
            onClick={() => {
              onDelete();
              onClose();
            }}
            className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-stone-800 rounded-lg transition active:scale-[0.92] press-feedback"
            title="Delete Highlight"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Note Editor Drawer */}
      {isEditingNote && (
        <form onSubmit={handleNoteSubmit} className="pt-2 border-t border-stone-800 flex flex-col gap-1.5">
          <textarea
            autoFocus
            rows={2}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Add a note (Markdown supported)..."
            className="w-64 p-2 text-xs bg-stone-800 text-stone-100 border border-stone-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setIsEditingNote(false)}
              className="px-2 py-1 text-xs text-stone-400 hover:text-stone-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-2.5 py-1 text-xs bg-amber-600 hover:bg-amber-500 text-white rounded font-medium"
            >
              Save Note
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
