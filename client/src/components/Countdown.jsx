import { useEffect, useMemo, useState } from 'react';

export default function Countdown({ date, time = '12:00' }) {
  const target = useMemo(() => (date ? new Date(`${date}T${time || '12:00'}:00`).getTime() : 0), [date, time]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const diff = Math.max(0, target - now);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);

  const cells = [
    [days, 'JOURS'],
    [hours, 'HEURES'],
    [mins, 'MIN'],
    [secs, 'SEC'],
  ];

  return (
    <div className="countdown" role="timer" aria-label="Temps restant avant le prochain match">
      {cells.map(([value, label], i) => (
        <div className="cd-cell" key={label}>
          <strong>{String(value).padStart(2, '0')}</strong>
          <span>{label}</span>
          {i < cells.length - 1 && <i className="cd-sep" aria-hidden="true">:</i>}
        </div>
      ))}
    </div>
  );
}
