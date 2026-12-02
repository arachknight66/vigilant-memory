import { useLayoutEffect, useRef, useState } from 'react';

const scrollPositions = new Map<string, number>();

export function shelfWindow(count: number, rowHeight: number, offset: number, viewport: number) {
  const start = Math.min(Math.max(0, count - 1), Math.max(0, Math.floor((offset - viewport * 2) / rowHeight)));
  return { start, end: Math.min(count, Math.max(start + 1, Math.ceil((offset + viewport * 3) / rowHeight))) };
}

/** Uses the workspace scroller, including the shelf's offset below recommendations. */
export function useShelfWindow(count: number, estimatedHeight: number, layoutKey: string, selected: number | null, restorationKey: string, focusKey: number | null) {
  const ref = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const [metrics, setMetrics] = useState({ height: estimatedHeight, offset: 0, viewport: 800 });
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const scroller = root.closest('main') ?? document.documentElement;
    let frame = 0;
    const measure = () => {
      if (!restored.current && count > 0) {
        scroller.scrollTop = scrollPositions.get(restorationKey) ?? scroller.scrollTop;
        restored.current = true;
      }
      const row = root.querySelector<HTMLElement>('[data-shelf-row]');
      const height = row?.getBoundingClientRect().height || estimatedHeight;
      const viewport = scroller.clientHeight || window.innerHeight;
      const offset = scroller.getBoundingClientRect().top - root.getBoundingClientRect().top;
      setMetrics(previous => previous.height === height && previous.viewport === viewport && previous.offset === offset ? previous : { height, viewport, offset });
    };
    const schedule = () => {
      if (restored.current) scrollPositions.set(restorationKey, scroller.scrollTop);
      cancelAnimationFrame(frame); frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    observer.observe(scroller);
    scroller.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    measure();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); scroller.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); };
  }, [layoutKey, count, estimatedHeight, restorationKey]);
  useLayoutEffect(() => {
    if (selected === null || !ref.current) return;
    const root = ref.current;
    const scroller = root.closest('main') ?? document.documentElement;
    const top = root.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop + selected * metrics.height;
    // Keep the focused row below the sticky library header.
    if (top < scroller.scrollTop + 70) scroller.scrollTop = Math.max(0, top - 70);
    else if (top + metrics.height > scroller.scrollTop + metrics.viewport) scroller.scrollTop = top + metrics.height - metrics.viewport;
    const frame = requestAnimationFrame(() => root.querySelector<HTMLElement>('[data-selected-book="true"]')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [selected, layoutKey, metrics.height, metrics.viewport]);
  const range = shelfWindow(count, metrics.height, metrics.offset, metrics.viewport);
  useLayoutEffect(() => {
    if (selected !== null) ref.current?.querySelector<HTMLElement>('[data-selected-book="true"]')?.focus({ preventScroll: true });
  }, [focusKey, range.start, range.end]);
  return { ref, ...range, rowHeight: metrics.height };
}
