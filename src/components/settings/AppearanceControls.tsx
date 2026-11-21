import { accents, looks, papers, shelves, type Appearance } from './appearance';
import type { ThemeName } from '../../types/domain';

export function LookChoices({ selected, onChange }: {
  selected: Appearance['preset'];
  onChange: (look: Appearance['preset']) => void;
}) {
  return (
    <div className="dogear-look-options" role="group" aria-label="Starting looks">
      {(Object.keys(looks) as Appearance['preset'][]).map((key) => {
        const look = looks[key];
        return <button type="button" key={key} aria-pressed={selected === key} onClick={() => onChange(key)}>
          <span className="dogear-look-preview" data-shelf={look.shelf} data-accent={look.accent}
            data-paper={look.paper} aria-hidden="true"><i>Aa</i></span>
          {look.label}
        </button>;
      })}
    </div>
  );
}

export function AppearanceControls({ appearance, paper, backgroundUrl, onChange, onPaper }: {
  appearance: Appearance;
  paper: ThemeName;
  backgroundUrl?: string;
  onChange: (appearance: Appearance) => void;
  onPaper: (theme: ThemeName) => void;
}) {
  const apply = (preset: Appearance['preset']) => {
    const { accent, shelf, paper } = looks[preset];
    onChange({ preset, accent, shelf });
    onPaper(paper);
  };
  return (
    <section className="dogear-appearance" aria-labelledby="dogear-appearance-title">
      <h2 id="dogear-appearance-title">Appearance</h2>
      <LookChoices selected={appearance.preset} onChange={apply} />
      <div className="dogear-look-preview dogear-custom-preview" data-shelf={appearance.shelf}
        data-accent={appearance.accent} data-paper={paper} aria-hidden="true"
        style={backgroundUrl ? { backgroundImage: `linear-gradient(#261a1970, #261a1970), url("${backgroundUrl}")` } : undefined}><i>Aa</i></div>
      <div className="dogear-look-fields">
        <label>Shelf slab material<select aria-label="Shelf material" value={appearance.shelf}
          onChange={(event) => onChange({ ...appearance, shelf: event.target.value as Appearance['shelf'] })}>
          {Object.entries(shelves).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Accent color<select value={appearance.accent}
          onChange={(event) => onChange({ ...appearance, accent: event.target.value as Appearance['accent'] })}>
          {Object.entries(accents).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Reading paper<select value={paper}
          onChange={(event) => onPaper(event.target.value as ThemeName)}>
          {Object.entries(papers).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      <button className="dogear-text-action" type="button" onClick={() => apply(appearance.preset)}>Reset to preset</button>
    </section>
  );
}
