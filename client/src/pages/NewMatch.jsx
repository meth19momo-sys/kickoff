import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, formatMoney } from '../api.js';
import Icon from '../components/Icon.jsx';

const RECENT_ROOMS_KEY = 'kickoff-recent-rooms';

function getRecentRooms() {
  try {
    const rooms = JSON.parse(localStorage.getItem(RECENT_ROOMS_KEY) || '[]');
    return Array.isArray(rooms) ? rooms : [];
  } catch {
    return [];
  }
}

export default function NewMatch() {
  const nav = useNavigate();
  const [form, setForm] = useState({
    title: '',
    date: '',
    time: '18:00',
    location: '',
    reservationName: '',
    maxPlayers: 12,
    price: 2500,
    description: '',
  });
  const [teams, setTeams] = useState([]);
  const [teamCode, setTeamCode] = useState('');
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [teamLoadError, setTeamLoadError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    let active = true;
    const ownedRooms = getRecentRooms().filter((room) => (
      typeof room?.code === 'string'
      && localStorage.getItem(`kickoff-room-owner-${room.code}`)
    ));

    async function loadTeams() {
      try {
        const availableTeams = await Promise.all(ownedRooms.map(async (recentRoom) => {
          const ownerToken = localStorage.getItem(`kickoff-room-owner-${recentRoom.code}`);
          const room = await api.rooms.get(recentRoom.code, ownerToken || '');
          return room.isCreator && !room.matchId
            ? { code: room.code, name: room.name, playerCount: room.playerCount }
            : null;
        }));
        if (active) setTeams(availableTeams.filter(Boolean));
      } catch (err) {
        if (active) setTeamLoadError(`Impossible de charger tes équipes : ${err.message}`);
      } finally {
        if (active) setTeamsLoading(false);
      }
    }

    loadTeams();
    return () => { active = false; };
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const ownerToken = teamCode
        ? localStorage.getItem(`kickoff-room-owner-${teamCode}`)
        : '';
      const created = await api.createMatch({
        ...form,
        ...(teamCode ? { teamCode, teamOwnerToken: ownerToken } : {}),
      });
      if (created.ownerToken) {
        localStorage.setItem(`kickoff-match-owner-${created.id}`, created.ownerToken);
      }
      if (created.opponentInviteToken) {
        localStorage.setItem(`kickoff-match-invite-${created.id}`, created.opponentInviteToken);
      }
      nav(`/matches/${created.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const total = (Number(form.maxPlayers) || 0) * (Number(form.price) || 0);

  return (
    <div className="form-page">
      <Link to="/matches" className="back-link"><Icon name="arrowLeft" size={15} /> Tous les matchs</Link>
      <div className="page-head">
        <div>
          <span className="kicker">Coup d'envoi</span>
          <h1>Nouveau match</h1>
          <p className="page-sub">Donne envie à la team de venir. Un bon titre, un lieu précis, un prix clair.</p>
        </div>
      </div>
      <form className="card form" onSubmit={submit}>
        <label>Titre du match
          <input value={form.title} onChange={set('title')} placeholder="Ex. Derby du dimanche — 5 contre 5" required maxLength={120} />
        </label>
        <div className="grid-2">
          <label>Date
            <input type="date" value={form.date} onChange={set('date')} required />
          </label>
          <label>Heure
            <input type="time" value={form.time} onChange={set('time')} required />
          </label>
        </div>
        <label>Lieu
          <input value={form.location} onChange={set('location')} placeholder="Stade, terrain, adresse…" required maxLength={200} />
        </label>
        <label>Nom de la réservation
          <input value={form.reservationName} onChange={set('reservationName')} placeholder="Ex. Réservation Amidou · Terrain 2" maxLength={120} />
        </label>
        <label>Équipe existante à associer (optionnel)
          <select value={teamCode} onChange={(event) => setTeamCode(event.target.value)} disabled={teamsLoading}>
            <option value="">{teamsLoading ? 'Chargement des équipes…' : 'Créer le match sans équipe associée'}</option>
            {teams.map((team) => (
              <option key={team.code} value={team.code}>
                {team.name} · {team.playerCount} contre {team.playerCount}
              </option>
            ))}
          </select>
        </label>
        <p className="muted">Tu peux associer une équipe créée dans « Mon équipe » : son effectif existant sera conservé.</p>
        {teamLoadError && <p className="error">{teamLoadError}</p>}
        <div className="grid-2">
          <label>Nombre de places
            <input type="number" min="2" max="40" value={form.maxPlayers} onChange={set('maxPlayers')} />
          </label>
          <label>Prix par joueur (FCFA)
            <input type="number" min="0" step="500" value={form.price} onChange={set('price')} />
          </label>
        </div>
        <div className="form-preview">
          <span><Icon name="users" size={15} /> {form.maxPlayers} places</span>
          <span><Icon name="wallet" size={15} /> {formatMoney(total)} de caisse potentielle</span>
        </div>
        <label>Description (infos pratiques, chasubles, ballon…)
          <textarea rows="4" value={form.description} onChange={set('description')} placeholder="Ambiance, matériel à prévoir, règles…" maxLength={800} />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button className="btn btn-primary btn-lg" disabled={busy}>
            {busy ? 'Création…' : <>Créer le match <Icon name="arrowRight" size={17} /></>}
          </button>
        </div>
      </form>
    </div>
  );
}
