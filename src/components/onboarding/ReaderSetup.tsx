import { useState } from 'react';
import { LookChoices } from '../settings/AppearanceControls';
import { looks, type Appearance } from '../settings/appearance';

export function ReaderSetup({ onChoose, onImport, onFinish, importPending }: {
  onChoose: (preset: Appearance['preset'], keepExistingPaper: boolean) => Promise<void>;
  onImport: () => void;
  onFinish: () => void;
  importPending: boolean;
}) {
  const [step, setStep] = useState<'look' | 'book'>('look');
  const [choice, setChoice] = useState<keyof typeof looks>('classic');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function next(preset: Appearance['preset'], keepExistingPaper = false) {
    setSaving(true);
    setError(false);
    try {
      await onChoose(preset, keepExistingPaper);
      setStep('book');
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return <section className="dogear-setup" aria-labelledby="dogear-setup-title">
    {step === 'look' ? <>
      <h1 id="dogear-setup-title">Choose your look</h1>
      <p>You can change your shelf, colors, and reading paper anytime.</p>
      <LookChoices selected={choice} onChange={setChoice} />
      <div className="dogear-setup-actions">
        <button className="dogear-primary-action" type="button" disabled={saving} onClick={() => void next(choice)}>Continue</button>
        <button className="dogear-text-action" type="button" disabled={saving} onClick={() => void next('classic', true)}>Use Classic</button>
      </div>
      {error && <p role="alert">Couldn’t save your look. Please try again.</p>}
    </> : <>
      <h1 id="dogear-setup-title">Add your first book</h1>
      <p>Choose a DRM-free EPUB from your device, or head straight to your library.</p>
      <div className="dogear-setup-actions">
        <button className="dogear-primary-action" type="button" onClick={onImport} disabled={importPending}>Choose EPUB</button>
        <button className="dogear-text-action" type="button" onClick={onFinish} disabled={importPending}>Skip for now</button>
      </div>
    </>}
  </section>;
}
