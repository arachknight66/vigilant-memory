import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookRepository } from '../../db/repositories/BookRepository';
export function useShelfCover(bookId: string) {
  const blob = useLiveQuery(() => BookRepository.getCover(bookId), [bookId]);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}
export function ShelfCover({ bookId, title }: { bookId: string; title: string }) {
  const url = useShelfCover(bookId);
  return url ? <img src={url} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-amber-900/80 flex items-center justify-center text-[8px] text-amber-200 font-serif text-center p-0.5">{title.slice(0, 10)}</div>;
}
