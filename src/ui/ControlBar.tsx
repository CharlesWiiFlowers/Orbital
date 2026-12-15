import { useEffect, useState, type FormEvent } from 'react';

interface Props {
  seed: string;
  audioOpen: boolean;
  audioActive: boolean;
  onRegenerate: (seed?: string) => void;
  onHome: () => void;
  onObserve: () => void;
  onAudio: () => void;
}

export function ControlBar({ seed, audioOpen, audioActive, onRegenerate, onHome, onObserve, onAudio }: Props) {
  const [draft, setDraft] = useState(seed);
  useEffect(() => setDraft(seed), [seed]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onRegenerate(draft);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <nav className="controls" aria-label="Universe controls">
      <form className="seed" onSubmit={submit}>
        <label htmlFor="seed-input">SEED</label>
        <input
          id="seed-input"
          value={draft}
          spellCheck={false}
          autoComplete="off"
          maxLength={24}
          onChange={(e) => setDraft(e.target.value.toUpperCase())}
          aria-label="Universe seed"
        />
        {draft !== seed && (
          <button type="submit" className="ctl ghost">
            GO
          </button>
        )}
      </form>
      <button className="ctl" onClick={() => onRegenerate()} title="New universe (N)">
        NEW UNIVERSE
      </button>
      <button className="ctl" onClick={onHome} title="Return to default view (H)">
        HOME
      </button>
      <button className={`ctl ${audioOpen ? 'is-on' : ''}`} onClick={onAudio} title="Audio reactivity (A)">
        AUDIO{audioActive && <span className="live-dot" />}
      </button>
      <button className="ctl primary" onClick={onObserve} title="Observe mode (O)">
        OBSERVE
      </button>
    </nav>
  );
}
