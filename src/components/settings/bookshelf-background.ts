import { useEffect, useState } from 'react';
import { db } from '../../db/database';

export function useImageUrl(image?: Blob) {
  const [current, setCurrent] = useState<{ image: Blob; url: string }>();
  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(image);
    setCurrent({ image, url });
    return () => URL.revokeObjectURL(url);
  }, [image]);
  return image && current?.image === image ? current.url : undefined;
}

export async function saveBookshelfBackground(userId: string, file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG, or WebP image under 10 MB.');
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Dogear couldn’t open this image. Try another one.');
  });
  image.close();
  await db.bookshelf_backgrounds.put({ userId, image: file });
}
