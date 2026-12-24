import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, daysUntil } from '../api.js';
import { IMG } from '../assets.js';
import Pitch3D from '../components/Pitch3D.jsx';
import HeroArt from '../components/HeroArt.jsx';
import Reveal from '../components/Reveal.jsx';
import CountUp from '../components/CountUp.jsx';
import TiltCard from '../components/TiltCard.jsx';
import Marquee from '../components/Marquee.jsx';
import Magnetic from '../components/Magnetic.jsx';
import Countdown from '../components/Countdown.jsx';
import Icon from '../components/Icon.jsx';

const TICKER = [
  'MATCHS ENTRE AMIS',
  'CAISSE SUIVIE EN DIRECT',
  'HOMME DU MATCH',
  'BLOG DU VESTIAIRE',
  'ZÉRO EMBROUILLE DE PAIEMENT',
  'TOP BUT',
];

const STEPS = [
  { num: '01', title: 'Crée le match', desc: "Lieu, date, prix par joueur et nombre de places. En 30 secondes, la team a le lien.", icon: 'calendar' },
  { num: '02', title: "Chacun s'inscrit", desc: 'Les potes ajoutent leur prénom et leur poste. Le compteur de places se remplit en direct.', icon: 'users' },
  { num: '03', title: 'Suis la caisse', desc: "Un clic pour valider un paiement. Tu vois toujours qui a cotisé et qui doit encore.", icon: 'wallet' },
  { num: '04', title: "Élis l'homme du match", desc: 'Chaque joueur vote pour le meilleur du terrain. Le MVP est affiché au vestiaire.', icon: 'star' },
];

export default function Home() {
  const [stats, setStats] = useState(null);
  const [matches, setMatches] = useState([]);
  const [posts, setPosts] = useState([]);
  const rotRef = useRef(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api.stats(), api.matches(), api.posts()])
      .then(([s, m, p]) => {
        if (!alive) return;
        setStats(s);
        setMatches(m);
        setPosts(p.slice(0, 3));
      })
      .catch(() => {
        if (alive) setStats({ matches: 0, players: 0, collected: 0, unpaidCount: 0 });
      });
    return () => { alive = false; };
  }, []);

  /* Rotation du mot "vestiaire" du hero */
  useEffect(() => {
    const el = rotRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const words = el.querySelectorAll('span');
    let i = 0;
    const id = setInterval(() => {
      words[i].classList.remove('is-on');
      i = (i + 1) % words.length;
      words[i].classList.add('is-on');
    }, 2600);
    return () => clearInterval(id);
  }, []);

  const next = matches.find((m) => daysUntil(m.date) >= 0) || matches[matches.length - 1];
  const days = next ? daysUntil(next.date) : null;
  const nextPaid = next ? next.participants.filter((p) => p.paid).length : 0;

  return (
    <>
      {/* ============ HERO ============ */}
      <section className="hero">
        <div className="hero-noise" aria-hidden="true" />
        <HeroArt />
        <div className="hero-fade" aria-hidden="true" />

        <div className="hero-inner">
          <div className="hero-copy">
            <span className="eyebrow anim-1">
              <i className="eyebrow-dot" /> Le vestiaire numérique de la team
            </span>
            <h1 className="hero-title">
              <span className="line anim-2"><span>Organise</span> <span>tes matchs.</span></span>
              <span className="line anim-3">
                <span className="accent">Suis la caisse.</span>
              </span>
              <span className="line line-rot anim-4">
                <span className="rot-static">Direction le</span>
                <span className="rot-words" ref={rotRef} aria-label="top but">
                  <span className="is-on">top but.</span>
                  <span>vestiaire.</span>
                  <span>coup d'envoi.</span>
                </span>
              </span>
            </h1>
            <p className="hero-sub anim-5">
              Inscris les joueurs, coche qui a cotisé, vote pour l'homme du match et raconte les meilleures histoires dans le blog.
              Tout le monde est au courant, personne ne se cache.
            </p>
            <div className="hero-actions anim-6">
              <Magnetic>
                <Link to="/matches/new" className="btn btn-primary btn-lg btn-shine">
                  Créer un match <Icon name="arrowUpRight" size={18} stroke={2.2} />
                </Link>
              </Magnetic>
              <Magnetic>
                <Link to="/matches" className="btn btn-ghost btn-lg">
                  Voir les matchs <Icon name="arrowRight" size={18} />
                </Link>
              </Magnetic>
            </div>
            <div className="hero-proof anim-7">
              <span className="avatars" aria-hidden="true">
                <i>A</i><i>K</i><i>Y</i><i>M</i>
              </span>
              <span><strong>{stats ? stats.players : '—'}</strong> joueurs déjà dans le vestiaire</span>
            </div>
          </div>
        </div>

        {/* Carte "prochain match" flottante */}
        {next && (
          <div className="next-float anim-float">
            <div className="nf-head">
              <span className="live-dot" /> Prochain match
              <span className="nf-days">
                {days > 0 ? `J-${days}` : days === 0 ? "Aujourd'hui" : 'Terminé'}
              </span>
            </div>
            <strong className="nf-title">{next.title}</strong>
            <div className="nf-meta">
              <span><Icon name="calendar" size={15} /> {formatDate(next.date, { weekday: 'long', day: 'numeric', month: 'long' })} · {next.time}</span>
              <span><Icon name="pin" size={15} /> {next.location}</span>
            </div>
            <Countdown date={next.date} time={next.time} />
            <div className="nf-foot">
              <span className="nf-people"><Icon name="users" size={15} /> {next.participants.length}/{next.maxPlayers}</span>
              <span className="nf-paid"><Icon name="check" size={15} /> {nextPaid} payés</span>
              <Link to={`/matches/${next.id}`} className="btn btn-primary btn-sm">
                S'inscrire <Icon name="arrowRight" size={15} />
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* ============ BANDEAU DÉFILANT ============ */}
      <div className="ticker" aria-hidden="true">
        <Marquee speed={26}>
          {TICKER.map((t) => (
            <span key={t} className="ticker-item">
              {t} <span className="ticker-star">✦</span>
            </span>
          ))}
        </Marquee>
      </div>

      {/* ============ STATS ============ */}
      {stats && (
        <section className="stats-grid" aria-label="Statistiques de la team">
          {[
            { value: stats.matches, label: 'Matchs organisés', icon: 'ball' },
            { value: stats.players, label: 'Joueurs uniques', icon: 'users' },
            { value: stats.collected, suffix: ' FCFA', label: 'Cotisations encaissées', icon: 'wallet', accent: true },
            { value: stats.unpaidCount, label: 'En attente de paiement', icon: 'clock' },
          ].map((s, i) => (
            <Reveal key={s.label} delay={i * 90}>
              <TiltCard className={`stat-card glass ${s.accent ? 'accent' : ''}`}>
                <span className="stat-icon"><Icon name={s.icon} size={20} /></span>
                <span className="stat-value"><CountUp value={s.value} suffix={s.suffix || ''} /></span>
                <span className="stat-label">{s.label}</span>
                <span className="stat-glow" aria-hidden="true" />
              </TiltCard>
            </Reveal>
          ))}
        </section>
      )}

      {/* ============ COMMENT ÇA MARCHE ============ */}
      <section className="section">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="kicker">Le protocole</span>
              <h2>Comment ça marche</h2>
            </div>
            <span className="section-line" />
          </div>
        </Reveal>
        <div className="steps">
          {STEPS.map((s, i) => (
            <Reveal key={s.num} delay={i * 100}>
              <article className="step">
                <div className="step-top">
                  <span className="step-icon"><Icon name={s.icon} size={22} /></span>
                  <span className="step-num">{s.num}</span>
                </div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
                <span className="step-line" aria-hidden="true" />
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ TERRAIN 3D + CAISSE ============ */}
      <section className="section split">
        <Reveal variant="left">
          <div className="split-copy">
            <span className="kicker">La caisse, en direct</span>
            <h2>Personne ne se cache.<br /><span className="accent">Surtout pas les dettes.</span></h2>
            <p className="split-text">
              Chaque joueur voit en un coup d'œil qui a payé, combien reste dans la caisse et qui relancer.
              Le MVP se choisit au vote, comme dans un vrai vestiaire.
            </p>
            <ul className="check-list">
              <li><span><Icon name="check" size={15} stroke={2.6} /></span> Caisse mise à jour à chaque paiement</li>
              <li><span><Icon name="check" size={15} stroke={2.6} /></span> Liste des retardataires prête à copier</li>
              <li><span><Icon name="check" size={15} stroke={2.6} /></span> Vote homme du match intégré</li>
            </ul>
            <Magnetic>
              <Link to="/matches" className="btn btn-ghost">Ouvrir le vestiaire <Icon name="arrowRight" size={17} /></Link>
            </Magnetic>
          </div>
        </Reveal>
        <Reveal variant="right" delay={120}>
          <div className="split-visual">
            <Pitch3D />
          </div>
        </Reveal>
      </section>

      {/* ============ GALERIE / POSTERS ============ */}
      <section className="section gallery-section">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="kicker">L'esprit du jeu</span>
              <h2>Le vestiaire a son propre manga</h2>
            </div>
            <span className="section-line" />
          </div>
        </Reveal>
        <div className="poster-grid">
          {[
            { img: IMG.isagi, name: 'Isagi', role: 'Meneur de jeu', num: '11', pos: '50% 22%' },
            { img: IMG.kaiser, name: 'Kaiser', role: 'Buteur impitoyable', num: '10', pos: '50% 10%' },
            { img: IMG.stadium, name: 'L\'arène', role: 'Le terrain des légendes', num: '07', pos: '50% 26%' },
            { img: IMG.strike, name: 'La frappe', role: 'Le geste qui change tout', num: '09', pos: '50% 42%' },
          ].map((p, i) => (
            <Reveal key={p.name} delay={i * 110} variant="zoom" className={`poster-cell pc-${i + 1}`}>
              <article className={`poster ${i === 0 ? 'is-lead' : ''}`}>
                <img className="poster-img" src={p.img} alt="" loading="lazy" style={{ objectPosition: p.pos }} />
                <div className="poster-shade" />
                <span className="poster-num">{p.num}</span>
                <div className="poster-info">
                  <span className="poster-role">{p.role}</span>
                  <h3>{p.name}</h3>
                </div>
                <span className="poster-shine" aria-hidden="true" />
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ BLOG ============ */}
      <section className="section">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="kicker">Le carnet de bord</span>
              <h2>Derniers articles du blog</h2>
            </div>
            <Link to="/blog" className="link-more">Tout voir <Icon name="arrowRight" size={15} /></Link>
          </div>
        </Reveal>
        <div className="post-grid">
          {posts.map((p, i) => (
            <Reveal key={p.id} delay={i * 100}>
              <TiltCard className="post-card" max={5}>
                <Link to={`/blog/${p.id}`} className="post-card-link">
                  <span className="tag">{p.tag}</span>
                  <h3>{p.title}</h3>
                  <p>{p.content.slice(0, 150)}{p.content.length > 150 ? '…' : ''}</p>
                  <div className="post-meta">
                    <span><Icon name="spark" size={14} /> {p.author}</span>
                    <span><Icon name="send" size={14} /> {p.commentsCount} commentaire{p.commentsCount > 1 ? 's' : ''}</span>
                  </div>
                  <span className="post-arrow" aria-hidden="true"><Icon name="arrowUpRight" size={18} /></span>
                </Link>
              </TiltCard>
            </Reveal>
          ))}
          {posts.length === 0 && (
            <div className="empty">Pas encore d'articles. <Link to="/blog/new">Écris le premier !</Link></div>
          )}
        </div>
      </section>

      {/* ============ CTA ============ */}
      <section className="cta-band">
        <Reveal variant="zoom">
          <div className="cta-card">
            <div className="cta-art" style={{ backgroundImage: `url(${IMG.cover})` }} aria-hidden="true" />
            <div className="cta-content">
              <span className="kicker">Coup d'envoi</span>
              <h2>Le prochain match,<br />c'est toi qui l'organises.</h2>
              <p>Un lien, une heure, un terrain. La team s'inscrit, la caisse se remplit toute seule.</p>
              <Magnetic>
                <Link to="/matches/new" className="btn btn-primary btn-lg btn-shine">
                  Lancer un match <Icon name="ball" size={18} />
                </Link>
              </Magnetic>
            </div>
            <div className="cta-outline" aria-hidden="true">KICKOFF</div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
