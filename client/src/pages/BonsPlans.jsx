import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';

const CLUB_CONTACT = {
  whatsapp: 'https://wa.me/221771131779?text=Bonjour%2C%20je%20souhaite%20r%C3%A9server%20un%20terrain.',
  mobile: '+221771131779',
  email: 'info@dakarsacrecoeur.com',
  address: 'Rue 10 angle 12, Liberté 1, BP 25 111, Dakar-Fann',
  website: 'https://dakarsacrecoeur.com/reserver-un-terrain/',
};

const PRICES = [
  { name: 'Terrain bleu', price: '45 000–55 000 FCFA', detail: 'Foot à 7, 8, 9 ou 11 · gazon synthétique' },
  { name: 'Terrain vert', price: '30 000–80 000 FCFA', detail: 'Foot à 7, 8, 9 ou 11 · demi ou quart de terrain' },
  { name: 'Arena', price: '20 000 FCFA', detail: 'Foot à 5 · gazon synthétique' },
];

export default function BonsPlans() {
  const promoExpired = Date.now() > new Date('2026-12-31T23:59:59+00:00').getTime();
  return (
    <div className="deals-page">
      <header className="deals-hero">
        <span className="kicker">Les bons plans du vestiaire</span>
        <h1>Joue plus.<br /><em>Dépense moins.</em></h1>
        <p>Promotions et tarifs de terrains à Dakar, avec les contacts pour vérifier et réserver.</p>
        <Link className="btn btn-ghost" to="/terrains"><Icon name="pin" size={16} /> Trouver un terrain près de moi</Link>
      </header>

      <section className="deal-section">
        <div className="section-head"><div><span className="kicker">Offre à saisir</span><h2>Bon plan signalé</h2></div></div>
        <article className={`deal-feature ${promoExpired ? 'is-expired' : ''}`}>
          <div className="deal-stamp">{promoExpired ? 'TERMINÉ' : '−10%'}</div>
          <div className="deal-copy">
            <span className="deal-status">{promoExpired ? 'Offre expirée' : 'Promotion signalée · à confirmer'}</span>
            <h3>Réservation de terrains — AS Dakar Sacré-Cœur</h3>
            <p>Une remise de 10 % sur les réservations a été signalée jusqu’au 31 décembre 2026. La réduction n’est pas affichée sur la page officielle consultée : confirme les conditions et les créneaux directement auprès du club avant de payer.</p>
            <div className="deal-validity"><Icon name="clock" size={15} /> {promoExpired ? 'La période annoncée est terminée.' : 'Période annoncée : jusqu’au 31 décembre 2026.'}</div>
            <div className="deal-contact-actions">
              <a className="btn btn-primary btn-sm" href={CLUB_CONTACT.whatsapp} target="_blank" rel="noreferrer"><Icon name="send" size={15} /> Vérifier sur WhatsApp</a>
              <a className="btn btn-ghost btn-sm" href={`tel:${CLUB_CONTACT.mobile}`}><Icon name="whistle" size={15} /> Appeler le club</a>
            </div>
          </div>
          <div className="deal-source-note">
            <strong>Contact officiel</strong>
            <a href={CLUB_CONTACT.website} target="_blank" rel="noreferrer">dakarsacrecoeur.com</a>
            <span>{CLUB_CONTACT.address}</span>
            <a href={`mailto:${CLUB_CONTACT.email}`}>{CLUB_CONTACT.email}</a>
            <small>Les coordonnées et tarifs ci-dessous figurent sur le site officiel; la remise reste à confirmer.</small>
          </div>
        </article>
      </section>

      <section className="deal-section">
        <div className="section-head"><div><span className="kicker">Tarifs publics</span><h2>AS Dakar Sacré-Cœur</h2></div><a className="deal-official-link" href={CLUB_CONTACT.website} target="_blank" rel="noreferrer">Source officielle <Icon name="arrowUpRight" size={15} /></a></div>
        <div className="deal-price-grid">
          {PRICES.map((item) => (
            <article className="deal-price-card" key={item.name}>
              <span className="deal-price-icon"><Icon name="ball" size={20} /></span>
              <span className="kicker">Location de terrain</span>
              <h3>{item.name}</h3>
              <strong>{item.price}</strong>
              <p>{item.detail}</p>
              <a href={CLUB_CONTACT.website} target="_blank" rel="noreferrer">Voir conditions et tarifs <Icon name="arrowUpRight" size={14} /></a>
            </article>
          ))}
        </div>
        <p className="deal-disclaimer">Les prix peuvent varier selon le jour, l’horaire et la portion réservée. Vérifie le montant final directement auprès du club.</p>
      </section>

      <section className="deal-directory-cta">
        <div><span className="kicker">Encore plus près</span><h2>Compare les terrains autour de toi.</h2><p>La carte filtre les terrains recensés selon ta position et le rayon choisi.</p></div>
        <Link className="btn btn-primary" to="/terrains">Ouvrir la carte <Icon name="arrowRight" size={16} /></Link>
      </section>
    </div>
  );
}
