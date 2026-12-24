import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <span className="brand-text big">KICK<em>OFF</em></span>
          <p>Le vestiaire numérique de la team. Des matchs, une caisse, zéro embrouille.</p>
        </div>
        <div className="footer-cols">
          <div>
            <span className="footer-title">Jouer</span>
            <Link to="/matches">Tous les matchs</Link>
            <Link to="/matches/new">Créer un match</Link>
          </div>
          <div>
            <span className="footer-title">Vestiaire</span>
            <Link to="/blog">Le blog</Link>
            <Link to="/blog/new">Écrire un article</Link>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Kickoff — Fait avec React + Node.js</span>
        <span className="footer-badge"><Icon name="bolt" size={14} /> Coup d'envoi dans quelques secondes</span>
      </div>
    </footer>
  );
}
