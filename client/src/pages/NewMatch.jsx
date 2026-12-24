import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

const RECENT_ROOMS_KEY = 'kickoff-recent-rooms';
const ROOM_OWNER_PREFIX = 'kickoff-room-owner-';

function getRecentRooms() {
  try {
    const rooms = JSON.parse(localStorage.getItem(RECENT_ROOMS_KEY) || '[]');
    return Array.isArray(rooms) ? rooms : [];
  } catch {
    return [];
  }
}

function getOwnedRoomCodes() {
  const codes = new Set(
    getRecentRooms()
      .map((room) => room?.code)
      .filter((code) => typeof code === 'string'),
  );
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(ROOM_OWNER_PREFIX)) codes.add(key.slice(ROOM_OWNER_PREFIX.length));
  }
  return [...codes].filter((code) => localStorage.getItem(`${ROOM_OWNER_PREFIX}${code}`));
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
    const ownedRoomCodes = getOwnedRoomCodes();

    async function loadTeams() {
      const results = await Promise.allSettled(ownedRoomCodes.map(async (code) => {
        const ownerToken = localStorage.getItem(`${ROOM_OWNER_PREFIX}${code}`);
        const room = await api.rooms.get(code, ownerToken || '');
        return room.isCreator
          ? { code: room.code, name: room.name, playerCount: room.playerCount, alreadyMatched: Boolean(room.matchId) }
          : null;
      }));
      if (!active) return;
      const availableTeams = results.flatMap((result) => (
        result.status === 'fulfilled' && result.value ? [result.value] : []
      ));
      const failedLookups = results.filter((result) => result.status === 'rejected').length;
      setTeams(availableTeams);
      if (failedLookups) {
        setTeamLoadError(`${failedLookups} équipe${failedLookups === 1 ? '' : 's'} n’a pas pu être vérifiée.`);
      }
      setTeamsLoading(false);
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
      if (created.teamRoom) {
        const { room, memberId, ownerToken: roomOwnerToken } = created.teamRoom;
        localStorage.setItem(`kickoff-room-member-${room.code}`, memberId);
        localStorage.setItem(`${ROOM_OWNER_PREFIX}${room.code}`, roomOwnerToken);
        const recentRooms = getRecentRooms().filter((item) => item?.code !== room.code);
        localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify([
          { code: room.code, name: room.name, memberId },
          ...recentRooms,
        ].slice(0, 8)));
      }
      nav(`/matches/${created.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="form-page">
      <Link to="/matches" className="back-link"><Icon name="arrowLeft" size={15} /> Tous les matchs</Link>
      <div className="page-head">
        <div>
          <span className="kicker">Coup d'envoi</span>
          <h1>Nouveau match</h1>
          <p className="page-sub">Donne envie à la team de venir. Indique le lieu, l’heure et les informations pratiques.</p>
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
                {team.name} · {team.playerCount} contre {team.playerCount}{team.alreadyMatched ? ' · déjà liée à un match' : ''}
              </option>
            ))}
          </select>
        </label>
        <p className="muted">Seules tes équipes créées sur ce site apparaissent ici. L’effectif est copié au match; l’équipe d’origine et ses cotisations restent inchangées.</p>
        {teamLoadError && <p className="error">{teamLoadError}</p>}
        <label>Nombre de places
          <input type="number" min="2" max="40" value={form.maxPlayers} onChange={set('maxPlayers')} />
        </label>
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
