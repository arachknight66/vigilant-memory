import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { useShelfWindow } from '../../src/components/library/useShelfWindow';

describe('mounted shelf window', () => {
  it('mounts bounded rows and follows the workspace scroll position', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const host = document.createElement('main');
    document.body.append(host);
    Object.defineProperty(host, 'clientHeight', { value: 750 });
    host.getBoundingClientRect = () => ({ top: 0 } as DOMRect);
    const root = createRoot(host);
    function Shelf() {
      const windowed = useShelfWindow(1000, 250, 'test', null, 'test-dom', null);
      return <div ref={node => {
        windowed.ref.current = node;
        if (node) node.getBoundingClientRect = () => ({ top: -host.scrollTop } as DOMRect);
      }}><div style={{ height: windowed.start * windowed.rowHeight }} />
        {Array.from({ length: windowed.end - windowed.start }, (_, offset) => <div data-shelf-row key={windowed.start + offset}>{windowed.start + offset}</div>)}
        <div style={{ height: (1000 - windowed.end) * windowed.rowHeight }} />
      </div>;
    }
    try {
      await act(async () => { root.render(<Shelf />); });
      expect(host.querySelectorAll('[data-shelf-row]').length).toBeLessThan(20);
      await act(async () => {
        host.scrollTop = 50000;
        host.dispatchEvent(new Event('scroll'));
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(host.querySelector('[data-shelf-row]')?.textContent).toBe('194');
      expect(host.querySelectorAll('[data-shelf-row]').length).toBe(15);
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});
