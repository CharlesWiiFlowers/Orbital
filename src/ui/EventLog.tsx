import type { StellarEvent } from '../simulation/StellarSimulation';

const LABEL: Record<StellarEvent['kind'], string> = {
  supernova: 'SUPERNOVA',
  nova: 'NOVA OUTBURST',
  collapse: 'STELLAR COLLAPSE',
};

export function EventLog({ events, onFocus }: { events: StellarEvent[]; onFocus: (e: StellarEvent) => void }) {
  if (events.length === 0) return null;
  return (
    <section className="events" aria-label="Stellar events">
      <h2>TRANSIENTS</h2>
      <ol>
        {events.map((e, i) => (
          <li key={e.id} style={{ opacity: 1 - i * 0.17 }}>
            <button onClick={() => onFocus(e)} title="Fly to this event">
              <span className={`kind kind-${e.kind}`}>{LABEL[e.kind]}</span>
              <span className="meta">
                {e.catalog} · r {(e.radius * 0.15).toFixed(2)} kpc · {Math.round(e.temperature).toLocaleString('en-US')} K
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
