import type { EngineStatus } from '../render/Engine';
import type { UniverseSpec } from '../universe/types';
import { CONFIG } from '../config/config';

function formatEpoch(simTime: number): string {
  const myr = simTime * CONFIG.simulation.myrPerSecond;
  return myr < 1000 ? `${myr.toFixed(1)} Myr` : `${(myr / 1000).toFixed(3)} Gyr`;
}

export function Hud({ spec, status }: { spec: UniverseSpec | null; status: EngineStatus | null }) {
  return (
    <header className="hud">
      <div className="wordmark">
        ORBITAL<span className="wordmark-dot" />
      </div>
      {spec && (
        <dl className="readout">
          <dt>FIELD</dt>
          <dd>{spec.designation}</dd>
          <dt>CLASS</dt>
          <dd>
            {spec.galaxy.morphology} · {spec.galaxy.arms} ARMS
          </dd>
          <dt>STARS</dt>
          <dd>{spec.stars.count.toLocaleString('en-US')}</dd>
          <dt>EPOCH</dt>
          <dd className="tabular">T+ {formatEpoch(status?.simTime ?? 0)}</dd>
          <dt>SPECTRA</dt>
          <dd>{spec.palette.name}</dd>
        </dl>
      )}
    </header>
  );
}
