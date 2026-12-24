import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import Icon from './Icon.jsx';

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.classList.toggle('nav-open', open);
    return () => document.body.classList.remove('nav-open');
  }, [open]);

  return (
    <>
      <header className={`topbar ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
        <Link to="/" className="brand" aria-label="Kickoff, retour à l'accueil">
          <span className="brand-mark">
            <svg viewBox="0 0 40 40" aria-hidden="true">
              <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="2.4" />
              <path d="M20 13.2l6.4 4.6-2.4 7.5h-8L13.6 17.8 20 13.2z" fill="currentColor" stroke="none" />
              <path d="M20 13.2V5.5M26.4 17.8l7-2.4M24 25.3l4.6 5.9M16 25.3l-4.6 5.9M13.6 17.8l-7-2.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </span>
          <span className="brand-text">KICK<em>OFF</em></span>
        </Link>

        <nav id="primary-navigation" className={`nav ${open ? 'is-open' : ''}`} aria-label="Navigation principale">
          <NavLink to="/" end>Accueil</NavLink>
          <NavLink to="/matches">Matchs</NavLink>
          <NavLink to="/rooms">Salles</NavLink>
          <NavLink to="/team">Mon équipe</NavLink>
          <NavLink to="/community">Communauté</NavLink>
          <NavLink to="/terrains">Terrains</NavLink>
          <NavLink to="/bons-plans">Bons plans</NavLink>
          <NavLink to="/blog">Blog</NavLink>
          <Link to="/matches/new" className="btn btn-primary btn-sm nav-mobile-cta">
            <Icon name="plus" size={16} stroke={2.4} /> Nouveau match
          </Link>
        </nav>

        <Link to="/matches/new" className="btn btn-primary btn-sm nav-cta">
          <Icon name="plus" size={16} stroke={2.4} /> Nouveau match
        </Link>

        <button
          type="button"
          className="nav-burger"
          aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-controls="primary-navigation"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon name={open ? 'close' : 'menu'} size={22} />
        </button>
      </header>

      <nav className="mobile-dock" aria-label="Accès rapide">
        <NavLink to="/" end className="mobile-dock-item">
          <Icon name="home" size={19} />
          <span>Accueil</span>
        </NavLink>
        <NavLink to="/matches" className="mobile-dock-item">
          <Icon name="calendar" size={19} />
          <span>Matchs</span>
        </NavLink>
        <Link to="/matches/new" className="mobile-dock-item mobile-dock-create" aria-label="Créer un match">
          <Icon name="plus" size={21} stroke={2.4} />
          <span>Créer</span>
        </Link>
        <NavLink to="/team" className="mobile-dock-item">
          <Icon name="users" size={19} />
          <span>Équipe</span>
        </NavLink>
        <NavLink to="/community" className="mobile-dock-item">
          <Icon name="heart" size={19} />
          <span>Communauté</span>
        </NavLink>
      </nav>
    </>
  );
}
