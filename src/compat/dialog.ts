import dialogPolyfill from 'dialog-polyfill';

/** Safari 14 has no HTMLDialogElement constructor: upgrade the actual element. */
export function prepareDialog(dialog: HTMLDialogElement): void {
  if (!dialog.showModal) dialogPolyfill.registerDialog(dialog);
}
