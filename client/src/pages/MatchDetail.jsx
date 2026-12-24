import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, formatDate, formatDateTime, formatMoney, daysUntil } from '../api.js';
import Icon from '../components/Icon.jsx';
import Confetti from '../components/Confetti.jsx';

const POSITIONS = ['Gardien', 'Défenseur', 'Milieu', 'Attaquant', 'Ailier', 'Polyvalent'];
const METHODS = ['Espèces', 'Mobile Money', 'Virement', 'Autre'];

export default function MatchDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite') || '';
  const [match, setMatch] = useState(null);
  const [error, setError] = useState('');
  const [joinForm, setJoinForm] = useState({ name: '', position: 'Polyvalent' });
  const [joinError, setJoinError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fire, setFire] = useState(0);
  const [teamForm, setTeamForm] = useState({ name: '', creatorName: '', playerCount: 7 });
  const [teamError, setTeamError] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);

  const load = useCallback(() => {
    return api.match(id).then(setMatch).catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (error) return <div className="empty">{error} — <Link to="/matches">Retour aux matchs</Link></div>;
  if (!match) return <div className="empty">Chargement…</div>;

  const paidList = match.participants.filter((p) => p.paid);
  const unpaidList = match.participants.filter((p) => !p.paid);
  const collected = paidList.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const expected = match.participants.length * match.price;
  const remaining = Math.max(0, expected - collected);
  const pct = expected ? Math.min(100, Math.round((collected / expected) * 100)) : 0;
  const fill = Math.min(100, Math.round((match.participants.length / match.maxPlayers) * 100));
  const days = daysUntil(match.date);
  const full = match.participants.length >= match.maxPlayers;
  const mvp = [...match.participants].sort((a, b) => (b.votes || 0) - (a.votes || 0))[0];
  const allPaid = match.participants.length > 0 && unpaidList.length === 0;
  const teams = match.teams || [];
  const savedInviteToken = localStorage.getItem(`kickoff-match-invite-${id}`) || '';
  const canCreateTeam = teams.length === 0 || (teams.length === 1 && Boolean(inviteToken));

  async function run(fn) {
    setBusy(true);
    try { await fn(); load(); } finally { setBusy(false); }
  }

  async function join(e) {
    e.preventDefault();
    setJoinError('');
    try {
      await api.join(match.id, joinForm);
      setJoinForm({ name: '', position: 'Polyvalent' });
      setFire((n) => n + 1);
      load();
    } catch (err) { setJoinError(err.message); }
  }

  async function togglePaid(p) {
    await run(async () => {
      await api.updateParticipant(match.id, p.id, { paid: !p.paid, amount: p.paid ? undefined : match.price, method: p.paid ? undefined : 'Espèces' });
      if (!p.paid && unpaidList.length === 1) setFire((n) => n + 1);
    });
  }

  async function remove(p) {
    if (!window.confirm(`Retirer ${p.name} de la liste ?`)) return;
    await api.removeParticipant(match.id, p.id);
    load();
  }

  async function removeMatch() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    await api.deleteMatch(match.id);
    nav('/matches');
  }

  async function createTeam(event) {
    event.preventDefault();
    setTeamBusy(true);
    setTeamError('');
    try {
      const result = await api.createMatchTeam(match.id, {
        ...teamForm,
        playerCount: Number(teamForm.playerCount),
        ...(localStorage.getItem(`kickoff-match-owner-${match.id}`)
          ? { ownerToken: localStorage.getItem(`kickoff-match-owner-${match.id}`) }
          : {}),
        ...(inviteToken ? { inviteToken } : {}),
      });
      localStorage.setItem(`kickoff-room-member-${result.room.code}`, result.memberId);
      localStorage.setItem(`kickoff-room-owner-${result.room.code}`, result.ownerToken);
      const recent = JSON.parse(localStorage.getItem('kickoff-recent-rooms') || '[]')
        .filter((item) => item.code !== result.room.code);
      localStorage.setItem('kickoff-recent-rooms', JSON.stringify([
        { code: result.room.code, name: result.room.name, memberId: result.memberId },
        ...recent,
      ].slice(0, 8)));
      if (result.opponentInviteToken) {
        localStorage.setItem(`kickoff-match-invite-${match.id}`, result.opponentInviteToken);
      }
      if (inviteToken) nav(`/matches/${match.id}`, { replace: true });
      setTeamForm({ name: '', creatorName: '', playerCount: 7 });
      await load();
    } catch (err) {
      setTeamError(err.message);
    } finally {
      setTeamBusy(false);
    }
  }

  async function copyTeamInvite() {
    const url = `${window.location.origin}/matches/${encodeURIComponent(match.id)}?invite=${encodeURIComponent(savedInviteToken)}`;
    try {
      await navigator.clipboard.writeText(url);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2500);
    } catch (err) {
      setTeamError(`Impossible de copier le lien : ${err.message}`);
    }
  }

  const positionIcon = (pos) => {
    if (pos === 'Gardien') return 'shield';
    if (pos === 'Attaquant' || pos === 'Ailier') return 'target';
    if (pos === 'Milieu') return 'bolt';
    return 'shield';
  };

  return (
    <div className="detail">
      <Confetti fire={fire} />
      <Link to="/matches" className="back-link"><Icon name="arrowLeft" size={15} /> Tous les matchs</Link>

      <div className="detail-hero">
        <div className="detail-hero-main">
          <span className={`pill ${days < 0 ? 'muted' : days <= 2 ? 'hot' : ''}`}>
            {days > 0 ? `Dans ${days} jour${days > 1 ? 's' : ''}` : days === 0 ? "C'est aujourd'hui !" : 'Match passé'}
          </span>
          <h1>{match.title}</h1>
          <p className="detail-meta"><Icon name="calendar" size={17} /> {formatDate(match.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} à {match.time}</p>
          <p className="detail-meta"><Icon name="pin" size={17} /> {match.location}</p>
          {match.reservationName && <p className="detail-meta"><Icon name="check" size={17} /> Réservation : {match.reservationName}</p>}
          <p className="detail-meta"><Icon name="wallet" size={17} /> {formatMoney(match.price)} par joueur · <Icon name="users" size={17} /> {match.participants.length}/{match.maxPlayers} inscrits</p>
          {match.description && <p className="detail-desc">{match.description}</p>}
        </div>
        <div className="caisse-card">
          <span className="caisse-label"><Icon name="wallet" size={15} /> Caisse du match</span>
          <strong className="caisse-amount">{formatMoney(collected)}</strong>
          <span className="caisse-sub">sur {formatMoney(expected)} attendus</span>
          <div className="bar big"><div className="bar-fill paid" style={{ width: `${pct}%` }} /></div>
          <span className="caisse-sub">{remaining > 0 ? `Reste ${formatMoney(remaining)} à encaisser` : (allPaid ? 'Tout le monde a cotisé, caisse pleine !' : 'Aucune cotisation enregistrée pour le moment')}</span>
        </div>
      </div>

      <section className="card match-teams-card">
        <div className="card-head">
          <div>
            <span className="kicker">Les deux vestiaires</span>
            <h2>Équipes du match</h2>
          </div>
          {savedInviteToken && teams.length === 1 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={copyTeamInvite}>
              <Icon name="users" size={15} /> {inviteCopied ? 'Lien copié !' : 'Inviter le capitaine adverse'}
            </button>
          )}
        </div>
        {teams.length === 0 && <p className="muted">Aucune équipe n’a encore été créée pour cette rencontre.</p>}
        {teams.length > 0 && (
          <div className="match-teams-grid">
            {teams.map((team) => (
              <article className="match-team" key={team.code}>
                <div className="match-team-head">
                  <div><span className="kicker">{team.side === 'away' ? 'Équipe adverse' : 'Équipe locale'}</span><h3>{team.name}</h3></div>
                  <Link className="btn btn-ghost btn-sm" to={`/rooms/${encodeURIComponent(team.code)}`}>Ouvrir le vestiaire</Link>
                </div>
                <p className="muted">{team.players.length} joueur{team.players.length === 1 ? '' : 's'} convoqué{team.players.length === 1 ? '' : 's'}</p>
                {team.players.length > 0
                  ? <ul className="match-team-player-list">{team.players.map((player) => (
                    <li key={player.id}><span>{player.name}</span>{player.number && <strong>N° {player.number}</strong>}</li>
                  ))}</ul>
                  : <p className="muted">Le capitaine n’a pas encore ajouté de joueurs.</p>}
              </article>
            ))}
          </div>
        )}
        {canCreateTeam && (
          <form className="form match-team-create" onSubmit={createTeam}>
            <h3>{teams.length === 0 ? 'Créer la première équipe' : 'Créer l’équipe adverse'}</h3>
            <div className="grid-2">
              <label>Nom de l’équipe
                <input value={teamForm.name} onChange={(event) => setTeamForm({ ...teamForm, name: event.target.value })} placeholder="Ex. Les Lions" maxLength={80} required />
              </label>
              <label>Nom du capitaine
                <input value={teamForm.creatorName} onChange={(event) => setTeamForm({ ...teamForm, creatorName: event.target.value })} placeholder="Ex. Amidou" maxLength={60} required />
              </label>
            </div>
            <label>Format
              <select value={teamForm.playerCount} onChange={(event) => setTeamForm({ ...teamForm, playerCount: Number(event.target.value) })}>
                {[7, 8, 9, 10, 11].map((count) => <option key={count} value={count}>{count} contre {count}</option>)}
              </select>
            </label>
            {teamError && <p className="error">{teamError}</p>}
            <button className="btn btn-primary" disabled={teamBusy}>
              {teamBusy ? 'Création…' : <>Créer l’équipe <Icon name="arrowRight" size={16} /></>}
            </button>
          </form>
        )}
        {teams.length === 1 && !inviteToken && !savedInviteToken && (
          <p className="muted">Le capitaine de l’équipe locale doit partager son lien d’invitation au capitaine adverse.</p>
        )}
        {teamError && !canCreateTeam && <p className="error">{teamError}</p>}
      </section>

      <div className="detail-grid">
        <section className="card">
          <div className="card-head">
            <h2>Joueurs inscrits</h2>
            <span className="pill muted">{match.participants.length}/{match.maxPlayers} places</span>
          </div>
          <div className="bar" style={{ marginBottom: 18 }}><div className="bar-fill" style={{ width: `${fill}%` }} /></div>

          {match.participants.length === 0 && <p className="muted">Personne n'est encore inscrit. Sois le premier !</p>}

          <ul className="player-list">
            {match.participants.map((p) => (
              <li key={p.id} className={`player ${p.paid ? 'is-paid' : 'is-unpaid'}`}>
                <span className="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
                <div className="player-info">
                  <strong>{p.name}</strong>
                  <span className="player-pos"><Icon name={positionIcon(p.position)} size={13} /> {p.position}</span>
                  {p.paid ? (
                    <span className="paid-info"><Icon name="check" size={13} stroke={2.6} /> {formatMoney(p.amount)} · {p.method} · {formatDateTime(p.paidAt)}</span>
                  ) : (
                    <span className="unpaid-info"><Icon name="clock" size={13} /> N'a pas encore cotisé ({formatMoney(match.price)})</span>
                  )}
                </div>
                <div className="player-actions">
                  <button className={`btn btn-sm ${p.paid ? 'btn-ghost' : 'btn-success'}`} onClick={() => togglePaid(p)} disabled={busy}>
                    {p.paid ? 'Annuler' : 'Marquer payé'}
                  </button>
                  <button className="btn btn-sm btn-vote" onClick={() => run(() => api.vote(match.id, p.id))} disabled={busy} title="Voter pour l'homme du match">
                    <Icon name="star" size={15} /> {p.votes || 0}
                  </button>
                  <button className="btn btn-sm btn-danger-ghost" onClick={() => remove(p)} disabled={busy} title="Retirer" aria-label={`Retirer ${p.name}`}>
                    <Icon name="x" size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {unpaidList.length > 0 && (
            <div className="relance">
              <span><Icon name="clock" size={15} /> À relancer :</span> {unpaidList.map((p) => p.name).join(', ')}
            </div>
          )}
        </section>

        <aside className="side-col">
          <section className="card">
            <h2>Je participe</h2>
            {full ? (
              <p className="muted">Le match est complet ({match.maxPlayers}/{match.maxPlayers}).</p>
            ) : (
              <form className="form" onSubmit={join}>
                <label>Ton prénom
                  <input value={joinForm.name} onChange={(e) => setJoinForm({ ...joinForm, name: e.target.value })} placeholder="Ex. Amidou" required maxLength={60} />
                </label>
                <label>Poste
                  <select value={joinForm.position} onChange={(e) => setJoinForm({ ...joinForm, position: e.target.value })}>
                    {POSITIONS.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </label>
                {joinError && <p className="error">{joinError}</p>}
                <button className="btn btn-primary">M'inscrire au match <Icon name="arrowRight" size={16} /></button>
              </form>
            )}
          </section>

          <section className="card mvp-card">
            <h2><Icon name="star" size={18} /> Homme du match</h2>
            {mvp && (mvp.votes || 0) > 0 ? (
              <div className="mvp">
                <span className="mvp-name">{mvp.name}</span>
                <span className="muted">{mvp.votes} vote{mvp.votes > 1 ? 's' : ''} · {mvp.position}</span>
              </div>
            ) : (
              <p className="muted">Pas encore de vote. Clique sur l'étoile à côté d'un joueur après le match.</p>
            )}
          </section>

          <section className="card">
            <h2>Caisse en un coup d'œil</h2>
            <div className="mini-stats">
              <div><strong>{paidList.length}</strong><span>ont payé</span></div>
              <div><strong>{unpaidList.length}</strong><span>en attente</span></div>
              <div><strong>{formatMoney(collected)}</strong><span>encaissés</span></div>
            </div>
          </section>

          <button className={`btn btn-sm ${confirmDelete ? 'btn-danger' : 'btn-danger-ghost'}`} onClick={removeMatch}>
            <Icon name="trash" size={15} /> {confirmDelete ? 'Confirmer la suppression définitive' : 'Supprimer ce match'}
          </button>
        </aside>
      </div>
    </div>
  );
}
