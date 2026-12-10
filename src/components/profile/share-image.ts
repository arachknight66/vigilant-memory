import type { StreakDayStatus } from '../../engine/streak';

export type ShareFormat = 'story' | 'post';
export const SHARE_SIZES: Record<ShareFormat, { width: number; height: number; label: string }> = {
  story: { width: 1080, height: 1920, label: 'Story 1080 × 1920' },
  post: { width: 1080, height: 1350, label: 'Post 1080 × 1350' },
};

const FLAME = [
  ['M60 6c8 26 46 38 46 78a46 46 0 0 1-92 0c0-20 12-30 20-42 4 12 12 17 20 17-8-20-6-38 6-53z', '#ff8a3d'],
  ['M60 58c5 14 26 20 26 42a26 26 0 0 1-52 0c0-11 7-17 11-23 3 7 7 9 11 9-4-11-3-20 4-28z', '#ffc23d'],
  ['M60 96c3 7 12 10 12 20a12 12 0 0 1-24 0c0-6 5-10 12-20z', '#fff1cf'],
] as const;
const SERIF = "'Fraunces', 'Iowan Old Style', Georgia, serif";

/** Draws the streak card. It holds only the streak and badge, never books or notes. */
export async function renderStreakImage(input: {
  streak: number;
  badge: string;
  week: StreakDayStatus[];
  format: ShareFormat;
}): Promise<Blob> {
  const { width, height } = SHARE_SIZES[input.format];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the image.');
  await document.fonts?.ready;
  const tall = input.format === 'story';
  const center = width / 2;

  context.fillStyle = '#17223b';
  context.fillRect(0, 0, width, height);
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';

  context.fillStyle = '#c3cde3';
  context.font = `600 52px ${SERIF}`;
  context.fillText('Inglenook', center, tall ? 200 : 140);

  const scale = tall ? 3.2 : 2.4;
  const flameTop = tall ? 360 : 220;
  context.save();
  context.translate(center - 60 * scale, flameTop);
  context.scale(scale, scale);
  for (const [path, color] of FLAME) {
    context.fillStyle = color;
    context.fill(new Path2D(path));
  }
  context.restore();

  const numberY = flameTop + 140 * scale + (tall ? 300 : 230);
  context.fillStyle = '#ffc23d';
  context.font = `800 ${tall ? 300 : 230}px ${SERIF}`;
  context.fillText(String(input.streak), center, numberY);
  context.fillStyle = '#eef2fb';
  context.font = `600 ${tall ? 72 : 60}px ${SERIF}`;
  context.fillText('day reading streak', center, numberY + (tall ? 110 : 90));

  const dot = tall ? 84 : 72;
  const gap = 22;
  const rowWidth = 7 * dot + 6 * gap;
  const rowY = numberY + (tall ? 190 : 150);
  input.week.forEach((status, index) => {
    const x = center - rowWidth / 2 + index * (dot + gap) + dot / 2;
    context.beginPath();
    context.arc(x, rowY + dot / 2, dot / 2 - (status === 'read' || status === 'saved' ? 0 : 3), 0, Math.PI * 2);
    if (status === 'read' || status === 'saved') {
      context.fillStyle = status === 'read' ? '#ffc23d' : '#3b6ea8';
      context.fill();
    } else {
      context.lineWidth = 6;
      context.strokeStyle = '#3b4a6b';
      context.stroke();
    }
  });

  context.fillStyle = '#ffc23d';
  context.font = `600 40px Inter, system-ui, sans-serif`;
  context.fillText(input.badge, center, height - (tall ? 240 : 150));
  context.fillStyle = '#aab6d0';
  context.font = `34px Inter, system-ui, sans-serif`;
  context.fillText('Reading by the fire, one evening at a time', center, height - (tall ? 170 : 90));

  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => (blob ? resolve(blob) : reject(new Error('The image could not be made.'))),
    'image/png',
  ));
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
