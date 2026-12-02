import { expect, it } from 'vitest';
import { prepareDialog } from '../../src/compat/dialog';

it('registers a dialog that has no native modal methods', () => {
  const dialog = document.createElement('dialog');
  Object.defineProperty(dialog, 'showModal', { value: undefined, configurable: true, writable: true });
  Object.defineProperty(dialog, 'close', { value: undefined, configurable: true, writable: true });
  document.body.append(dialog);
  prepareDialog(dialog);
  expect(typeof dialog.showModal).toBe('function');
  dialog.showModal();
  expect(dialog.open).toBe(true);
  dialog.close();
  expect(dialog.open).toBe(false);
  dialog.remove();
});
