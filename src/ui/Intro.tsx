import { useEffect, useState } from 'react';

export function Intro() {
  const [phase, setPhase] = useState<'in' | 'out' | 'gone'>('in');
  useEffect(() => {
    const a = window.setTimeout(() => setPhase('out'), 2600);
    const b = window.setTimeout(() => setPhase('gone'), 4600);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);
  if (phase === 'gone') return null;
  return (
    <div className={`intro intro-${phase}`} aria-hidden="true">
      <div className="intro-title">ORBITAL</div>
      <div className="intro-sub">Every universe begins somewhere.</div>
    </div>
  );
}
