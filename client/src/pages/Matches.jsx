import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, formatMoney, daysUntil } from '../api.js';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';

export default function Matches() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.matches()
      .then((m) => { setMatches(m); setLoading(false); })
      .catch((e) => { setError(e.message); setLoading(false); });
  }, []);

  if (loading) return <div className="empty">Chargement des matchs…</div>;
  if (error) return <div className="empty">{error}</div>;

  const upcoming = matches.filter((m) => daysUntil(m.date) >= 0);
  const past = matches.filter((m) => daysUntil(m.date) < 0);

  const renderCard = (m, i) => {
    const paid = m.participants.filter((p) => p.paid).length;
    const total = m.participants.length;
    const pct = total ? Math.round((paid / total) * 100) : 0;
    const days = daysUntil(m.date);
    const fill = Math.min(100, Math.round((total / m.maxPlayers) * 100));
    return (
      <Reveal key={m.id} delay={i * 80}>
        <Link to={`/matches/${m.id}`} className="match-card">
          <div className="match-card-top">
            <span className="match-date">
              <strong>{formatDate(m.date, { day: 'numeric' })}</strong>
              <span>{formatDate(m.date, { month: 'short' })}</span>
            </span>
            <span className={`pill ${days < 0 ? 'muted' : days <= 2 ? 'hot' : ''}`}>
              {days > 0 ? `Dans ${days} j` : days === 0 ? "Aujourd'hui" : 'Passé'}
            </span>
          </div>
          <h3>{m.title}</h3>
          {m.teams?.length > 0 && (
            <p className="match-time">
              {m.teams.map((team) => team.name).join(' vs ')}
            </p>
          )}
          <p className="match-loc"><Icon name="pin" size={15} /> {m.location}</p>
          <p className="match-time"><Icon name="clock" size={15} /> {m.time} · <Icon name="wallet" size={15} /> {formatMoney(m.price)} / joueur</p>
          <div className="bar-row">
            <span>Places</span><span>{total}/{m.maxPlayers}</span>
          </div>
          <div className="bar"><div className="bar-fill anim-bar" style={{ '--w': `${fill}%` }} /></div>
          <div className="bar-row">
            <span>Cotisations</span><span>{paid}/{total} ont payé</span>
          </div>
          <div className="bar"><div className="bar-fill paid anim-bar" style={{ '--w': `${pct}%` }} /></div>
        </Link>
      </Reveal>
    );
  };

  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">Le calendrier</span>
          <h1>Les matchs</h1>
          <p className="page-sub">Choisis ta rencontre, inscris-toi et paie ta part avant le coup d'envoi.</p>
        </div>
        <Link to="/matches/new" className="btn btn-primary">
          <Icon name="plus" size={17} stroke={2.4} /> Nouveau match
        </Link>
      </div>

      {matches.length === 0 ? (
        <div className="empty">Aucun match prévu pour l'instant. <Link to="/matches/new">Organise le premier !</Link></div>
      ) : (
        <>
          {upcoming.length > 0 && <div className="match-grid">{upcoming.map(renderCard)}</div>}
          {past.length > 0 && (
            <section className="section" style={{ marginTop: upcoming.length ? 56 : 0 }}>
              <div className="section-head">
                <div>
                  <span className="kicker">Archive</span>
                  <h2>Matchs passés</h2>
                </div>
                <span className="section-line" />
              </div>
              <div className="match-grid">{past.map(renderCard)}</div>
            </section>
          )}
        </>
      )}
    </>
  );
}
