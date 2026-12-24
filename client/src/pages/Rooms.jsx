import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, formatDateTime, formatMoney } from '../api.js';
import Icon from '../components/Icon.jsx';
import { IMG } from '../assets.js';
import { FORMATION_OPTIONS as FORMATIONS } from '../../../shared/formations.js';

const TOKEN_KEY = 'kickoff-room-token';
const USER_KEY = 'kickoff-room-user';
const ROOM_LIST_KEY = 'kickoff-recent-rooms';
const TEAM_SIZES = [7, 8, 9, 10, 11];
const POSITIONS = ['Gardien', 'Défenseur', 'Milieu', 'Attaquant', 'Ailier', 'Polyvalent'];
const ROLE_BY_LINE = { keeper: 'Gardien', defence: 'Défenseur', middle: 'Milieu', attack: 'Attaquant' };
const ROW_X = { 1: [50], 2: [31, 69], 3: [24, 50, 76], 4: [17, 39, 61, 83], 5: [12, 31, 50, 69, 88] };
function formationOptions(count) {
  return FORMATIONS[count] || FORMATIONS[7];
}

function getFormation(count, id) {
  const options = formationOptions(count);
  const selected = options.find((formation) => formation.id === id) || options[0];
  return {
    ...selected,
    slots: [
      { x: 50, y: 89, line: 'keeper' },
      ...ROW_X[selected.defenders].map((x) => ({ x, y: 72, line: 'defence' })),
      ...ROW_X[selected.midfielders].map((x) => ({ x, y: 52, line: 'middle' })),
      ...ROW_X[selected.attackers].map((x) => ({ x, y: 30, line: 'attack' })),
    ],
  };
}

function freeFormationSlot(count, position, players, formationId) {
  const slots = getFormation(count, formationId).slots;
  const lineByPosition = {
    Gardien: 'keeper',
    Défenseur: 'defence',
    Milieu: 'middle',
    Attaquant: 'attack',
    Ailier: 'attack',
  };
  const requestedLine = lineByPosition[position];
  const occupied = players.filter((player) => Number.isFinite(player.x) && Number.isFinite(player.y));
  const available = slots.filter((slot) => !occupied.some((player) => Math.abs(player.x - slot.x) < 6 && Math.abs(player.y - slot.y) < 6));
  return requestedLine ? available.find((slot) => slot.line === requestedLine) || null : available[0] || null;
}

function storedJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function rememberRoom(room, memberId, ownerToken = '') {
  const recent = storedJson(ROOM_LIST_KEY, []).filter((item) => item.code !== room.code);
  localStorage.setItem(ROOM_LIST_KEY, JSON.stringify([{ code: room.code, name: room.name, memberId }, ...recent].slice(0, 8)));
  localStorage.setItem(`kickoff-room-member-${room.code}`, memberId);
  if (ownerToken) localStorage.setItem(`kickoff-room-owner-${room.code}`, ownerToken);
}

function roomTime(value) {
  if (!value) return '';
  return formatDateTime(value);
}

function dateTimeLocal(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function FootballerSprite({ player }) {
  const number = player.number ? String(player.number) : player.name.slice(0, 1).toUpperCase();
  return (
    <span className="footballer-sprite" aria-hidden="true">
      <img src={IMG.players} alt="" draggable="false" />
      <strong className="footballer-sprite-number">{number}</strong>
    </span>
  );
}

function RoomHome() {
  const navigate = useNavigate();
  const [matches, setMatches] = useState([]);
  const [recent, setRecent] = useState(() => storedJson(ROOM_LIST_KEY, []));
  const [name, setName] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [playerCount, setPlayerCount] = useState(7);
  const [formationId, setFormationId] = useState(() => formationOptions(7)[0].id);
  const [rosterSource, setRosterSource] = useState('manual');
  const [matchId, setMatchId] = useState('');
  const [matchAt, setMatchAt] = useState('');
  const [accountMode, setAccountMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [account, setAccount] = useState(() => storedJson(USER_KEY, null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.matches().then(setMatches).catch((err) => setError(err.message));
    if (!token) return;
    api.auth.me(token).then(({ user }) => {
      setAccount(user);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    }).catch((err) => setError(err.message));
  }, [token]);

  function setSession(data) {
    setToken(data.token);
    setAccount(data.user);
    setCreatorName(data.user.username);
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  }

  async function submitAccount(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const method = accountMode === 'register' ? api.auth.register : api.auth.login;
      setSession(await method({ username, password }));
      setPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await api.auth.logout(token);
    } catch (err) {
      setError(err.message);
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      setToken('');
      setAccount(null);
    }
  }

  async function createRoom(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await api.rooms.create({
        name: newRoomName,
        playerCount: Number(playerCount),
        formation: formationId,
        rosterSource,
        matchId: rosterSource === 'match' ? matchId : undefined,
        ...(matchAt ? { matchAt: new Date(matchAt).toISOString() } : {}),
        creatorName: creatorName.trim() || account?.username || '',
      }, token);
      rememberRoom(result.room, result.memberId, result.ownerToken);
      setRecent(storedJson(ROOM_LIST_KEY, []));
      navigate(`/rooms/${encodeURIComponent(result.room.code)}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await api.rooms.join(inviteCode.trim().toUpperCase(), {
        name: name.trim() || account?.username || '',
      }, token);
      rememberRoom(result.room, result.memberId);
      setRecent(storedJson(ROOM_LIST_KEY, []));
      navigate(`/rooms/${encodeURIComponent(result.room.code)}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rooms-page">
      <Link to="/" className="back-link"><Icon name="arrowLeft" size={15} /> Accueil</Link>
      <header className="rooms-hero">
        <div>
          <span className="kicker">Le vestiaire privé</span>
          <h1>La tactique se prépare <em>ensemble.</em></h1>
          <p className="page-sub">Crée un groupe, retrouve la team, parle avant le coup d’envoi et dessine le onze sur le terrain.</p>
        </div>
        <div className="room-hero-photo" aria-hidden="true">
          <img src={IMG.bluePitch} alt="" />
          <span><Icon name="ball" size={17} /> LE TERRAIN, VOTRE PLAN DE JEU</span>
        </div>
      </header>

      <div className="rooms-dashboard">
        <section className="room-panel room-create-panel">
          <div className="room-panel-heading">
            <span className="room-panel-icon"><Icon name="plus" size={19} /></span>
            <div><h2>Créer un groupe</h2><p>Un code privé à partager avec tes joueurs.</p></div>
          </div>
          <form className="form" onSubmit={createRoom}>
            <label>Nom du groupe
              <input value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} placeholder="Ex. Les Lions du dimanche" maxLength={70} required />
            </label>
            {!account && (
              <label>Ton prénom dans le vestiaire
                <input value={creatorName} onChange={(e) => setCreatorName(e.target.value)} placeholder="Ex. Amidou" maxLength={40} required />
              </label>
            )}
            <div className="grid-2">
              <label>Format du match
                <select value={playerCount} onChange={(e) => {
                  const count = Number(e.target.value);
                  setPlayerCount(count);
                  setFormationId(formationOptions(count)[0].id);
                }}>
                  {TEAM_SIZES.map((count) => <option key={count} value={count}>{count} contre {count}</option>)}
                </select>
              </label>
              <label>Effectif de départ
                <select value={rosterSource} onChange={(e) => setRosterSource(e.target.value)}>
                  <option value="manual">Ajouter les joueurs ici</option>
                  <option value="match">Importer d’un match</option>
                </select>
              </label>
            </div>
            <label>Formation de départ
              <select value={formationId} onChange={(e) => setFormationId(e.target.value)}>
                {formationOptions(playerCount).map((formation) => <option key={formation.id} value={formation.id}>{formation.label}</option>)}
              </select>
            </label>
            {rosterSource === 'match' && (
              <label>Match à importer
                <select value={matchId} onChange={(e) => setMatchId(e.target.value)} required>
                  <option value="">Choisir un match…</option>
                  {matches.map((match) => <option key={match.id} value={match.id}>{match.title}</option>)}
                </select>
              </label>
            )}
            {(rosterSource === 'manual' || (rosterSource === 'match' && matchId
              && !matches.find((match) => match.id === matchId)?.date)) && (
              <label>Date et heure du match
                <input type="datetime-local" value={matchAt} onChange={(e) => setMatchAt(e.target.value)} required />
              </label>
            )}
            <button className="btn btn-primary btn-lg" disabled={busy}>
              {busy ? 'Création…' : <>Créer le vestiaire <Icon name="arrowRight" size={17} /></>}
            </button>
          </form>
        </section>

        <section className="room-panel">
          <div className="room-panel-heading">
            <span className="room-panel-icon"><Icon name="users" size={19} /></span>
            <div><h2>Rejoindre une team</h2><p>Entre le code reçu de ton capitaine.</p></div>
          </div>
          <form className="form" onSubmit={joinRoom}>
            <label>Code d’invitation
              <input className="room-code-input" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} placeholder="Ex. A1B2C3D4" maxLength={24} required />
            </label>
            {!account && (
              <label>Ton prénom
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Karim" maxLength={40} required />
              </label>
            )}
            <button className="btn btn-ghost btn-lg" disabled={busy}>Entrer dans le groupe <Icon name="arrowRight" size={17} /></button>
          </form>
          <div className="room-account">
            {account ? (
              <>
                <div className="room-account-user"><span className="avatar">{account.username.slice(0, 1).toUpperCase()}</span><div><strong>{account.username}</strong><span>Compte connecté</span></div></div>
                <button className="btn btn-ghost btn-sm" type="button" onClick={logout}>Se déconnecter</button>
              </>
            ) : (
              <>
                <div className="room-account-copy"><strong>Tu reviens souvent ?</strong><span>Crée un compte pour retrouver ton profil sur tes appareils.</span></div>
                <form className="room-account-form" onSubmit={submitAccount}>
                  <div className="room-account-tabs">
                    <button type="button" className={accountMode === 'login' ? 'is-active' : ''} onClick={() => setAccountMode('login')}>Connexion</button>
                    <button type="button" className={accountMode === 'register' ? 'is-active' : ''} onClick={() => setAccountMode('register')}>Créer un compte</button>
                  </div>
                  <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Pseudo" autoComplete="username" maxLength={32} required />
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe" autoComplete={accountMode === 'register' ? 'new-password' : 'current-password'} required />
                  <button className="btn btn-ghost btn-sm" disabled={busy}>{accountMode === 'register' ? 'Créer mon compte' : 'Se connecter'}</button>
                </form>
              </>
            )}
          </div>
        </section>
      </div>

      {error && <p className="error room-error">{error}</p>}

      {recent.length > 0 && (
        <section className="room-recent">
          <div className="section-head"><div><span className="kicker">Retrouver la team</span><h2>Mes groupes récents</h2></div></div>
          <div className="room-recent-grid">
            {recent.map((item) => (
              <Link to={`/rooms/${encodeURIComponent(item.code)}`} key={item.code} className="room-recent-card">
                <span className="room-recent-symbol"><Icon name="users" size={19} /></span>
                <span><strong>{item.name}</strong><small>Code {item.code}</small></span>
                <Icon name="arrowRight" size={17} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TeamRoom({ code, teamOnly }) {
  const [room, setRoom] = useState(null);
  const [memberId, setMemberId] = useState(() => localStorage.getItem(`kickoff-room-member-${code}`) || '');
  const [ownerToken, setOwnerToken] = useState(() => localStorage.getItem(`kickoff-room-owner-${code}`) || '');
  const [token] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [account] = useState(() => storedJson(USER_KEY, null));
  const [joinName, setJoinName] = useState(account?.username || '');
  const [message, setMessage] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [playerPosition, setPlayerPosition] = useState('Polyvalent');
  const [playerNumber, setPlayerNumber] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [animatedPlayerId, setAnimatedPlayerId] = useState('');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [slotPlayerName, setSlotPlayerName] = useState('');
  const [slotPosition, setSlotPosition] = useState('Polyvalent');
  const [slotNumber, setSlotNumber] = useState('');
  const [slotRosterPlayerId, setSlotRosterPlayerId] = useState('');
  const [editingPlayerId, setEditingPlayerId] = useState('');
  const [editingPlayerName, setEditingPlayerName] = useState('');
  const [editingPlayerPosition, setEditingPlayerPosition] = useState('Polyvalent');
  const [editingPlayerNumber, setEditingPlayerNumber] = useState('');
  const [editingTeam, setEditingTeam] = useState(false);
  const [teamNameDraft, setTeamNameDraft] = useState('');
  const [teamMatchAtDraft, setTeamMatchAtDraft] = useState('');
  const [coachName, setCoachName] = useState('');
  const [contributionDraft, setContributionDraft] = useState('');
  const [contributionDrafts, setContributionDrafts] = useState({});
  const [presentation, setPresentation] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState([]);
  const messageEndRef = useRef(null);
  const localStreamRef = useRef(null);
  const recorderRef = useRef(null);
  const peerConnectionsRef = useRef(new Map());
  const signalSeqRef = useRef(0);

  function ownerBody(body) {
    return { ...body, ownerToken };
  }

  const refresh = useCallback(async () => {
    let data = await api.rooms.get(code, ownerToken);
    if (data.isLegacyOwnerless && memberId && !ownerToken) {
      const claimed = await api.rooms.claim(code, { memberId });
      setOwnerToken(claimed.ownerToken);
      localStorage.setItem(`kickoff-room-owner-${code}`, claimed.ownerToken);
      data = claimed.room;
    }
    setRoom(data);
    return data;
  }, [code, memberId, ownerToken]);

  useEffect(() => {
    refresh().catch((err) => setError(err.message));
    const timer = window.setInterval(() => refresh().catch((err) => setError(err.message)), 2500);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [room?.messages?.length]);

  const currentMember = room?.members?.find((member) => member.id === memberId);
  const players = room?.players || [];
  const contributionSummary = room?.contributionSummary || { paidCount: 0, playerCount: players.length, target: 0, collected: 0, suggestedShare: 0, percentage: 0 };
  const contributionsLocked = contributionSummary.target > 0 && contributionSummary.collected >= contributionSummary.target;
  const fielded = players.filter((player) => Number.isFinite(player.x) && Number.isFinite(player.y));
  const activeFormation = room ? getFormation(room.playerCount, room.formation) : null;
  const formationSlots = activeFormation?.slots || [];
  const startingEleven = [...fielded].sort((a, b) => b.y - a.y);
  const substitutes = players.filter((player) => !Number.isFinite(player.x) || !Number.isFinite(player.y));

  useEffect(() => {
    setCoachName(room?.coach || '');
  }, [room?.code, room?.coach]);

  useEffect(() => {
    setContributionDraft(String(room?.contributionTotal || 0));
  }, [room?.code, room?.contributionTotal]);

  useEffect(() => {
    setTeamNameDraft(room?.name || '');
    setTeamMatchAtDraft(room?.matchAt ? dateTimeLocal(room.matchAt) : '');
  }, [room?.code, room?.name, room?.matchAt]);

  async function joinThisRoom(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await api.rooms.join(code, { name: joinName.trim() }, token);
      rememberRoom(result.room, result.memberId);
      setMemberId(result.memberId);
      setRoom(result.room);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (!message.trim() || !memberId) return;
    setBusy(true);
    setError('');
    try {
      await api.rooms.sendMessage(code, { memberId, text: message.trim() });
      setMessage('');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function addPlayer(event) {
    event.preventDefault();
    if (!playerName.trim() || !memberId) return;
    setBusy(true);
    setError('');
    try {
      const coordinates = room ? freeFormationSlot(Number(room.playerCount), playerPosition, players, room.formation) : null;
      const added = await api.rooms.addPlayer(code, ownerBody({
        memberId,
        name: playerName.trim(),
        position: playerPosition,
        number: playerNumber === '' ? null : Number(playerNumber),
        ...(coordinates || {}),
      }));
      setPlayerName('');
      setPlayerNumber('');
      if (coordinates && added.id) {
        setAnimatedPlayerId(added.id);
        window.setTimeout(() => setAnimatedPlayerId(''), 1100);
      } else {
        setError(`Aucun poste libre pour ${playerPosition} : ${added.name} reste dans l’effectif et tu peux le placer manuellement.`);
      }
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function setCount(value) {
    setError('');
    try {
      const count = Number(value);
      const formation = getFormation(count);
      if (fielded.length > count) throw new Error('Retire un joueur du terrain avant de réduire le nombre de places.');
      const positions = [...fielded].sort((a, b) => b.y - a.y).map((player, index) => ({
        playerId: player.id,
        x: formation.slots[index].x,
        y: formation.slots[index].y,
      }));
      await api.rooms.setLineup(code, ownerBody({ memberId, playerCount: count, formation: formation.id, positions }));
      setSelectedSlot(null);
      setSelectedPlayer('');
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function setFormation(formationId) {
    setError('');
    try {
      const formation = getFormation(Number(room.playerCount), formationId);
      if (fielded.length > formation.slots.length) throw new Error('Retire un joueur du terrain avant de changer de formation.');
      const positions = [...fielded].sort((a, b) => b.y - a.y).map((player, index) => ({
        playerId: player.id,
        x: formation.slots[index].x,
        y: formation.slots[index].y,
      }));
      await api.rooms.setLineup(code, ownerBody({
        memberId,
        playerCount: Number(room.playerCount),
        formation: formation.id,
        positions,
      }));
      setSelectedSlot(null);
      setSelectedPlayer('');
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  function playerAtSlot(slot) {
    return players.find((player) => Number.isFinite(player.x) && Math.abs(player.x - slot.x) < 4 && Math.abs(player.y - slot.y) < 4);
  }

  function openSlot(slot) {
    const player = playerAtSlot(slot);
    setSelectedSlot(slot);
    setSlotPlayerName(player?.name || '');
    setSlotPosition(player?.position || ROLE_BY_LINE[slot.line] || 'Polyvalent');
    setSlotNumber(player?.number ? String(player.number) : '');
    setSlotRosterPlayerId(player?.id || '');
    setSelectedPlayer('');
    setError('');
  }

  function chooseRosterPlayer(playerId) {
    setSlotRosterPlayerId(playerId);
    const player = players.find((item) => item.id === playerId);
    if (player) {
      setSlotPlayerName(player.name);
      setSlotPosition(player.position || 'Polyvalent');
      setSlotNumber(player.number ? String(player.number) : '');
    } else {
      setSlotPlayerName('');
      setSlotPosition(ROLE_BY_LINE[selectedSlot?.line] || 'Polyvalent');
      setSlotNumber('');
    }
  }

  async function saveSlotPlayer(event) {
    event.preventDefault();
    if (!selectedSlot || !slotPlayerName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const current = playerAtSlot(selectedSlot);
      const replacement = players.find((player) => player.id === slotRosterPlayerId);
      const number = slotNumber === '' ? null : Number(slotNumber);
      if (number !== null && (!Number.isInteger(number) || number < 1 || number > 99)) {
        throw new Error('Choisis un numéro entier entre 1 et 99.');
      }
      if (number !== null && players.some((player) => player.id !== replacement?.id && player.number === number)) {
        throw new Error('Ce numéro est déjà attribué à un joueur de l’équipe.');
      }
      let saved;
      if (current && !slotRosterPlayerId) {
        await api.rooms.setPlayerPosition(code, current.id, ownerBody({ memberId, x: null, y: null }));
        saved = await api.rooms.addPlayer(code, ownerBody({
          memberId,
          name: slotPlayerName.trim(),
          position: slotPosition,
          number,
          x: selectedSlot.x,
          y: selectedSlot.y,
        }));
      } else if (replacement && replacement.id !== current?.id) {
        if (current) await api.rooms.setPlayerPosition(code, current.id, ownerBody({ memberId, x: null, y: null }));
        saved = await api.rooms.setPlayerPosition(code, replacement.id, ownerBody({
          memberId,
          name: slotPlayerName.trim(),
          position: slotPosition,
          number,
          x: selectedSlot.x,
          y: selectedSlot.y,
        }));
      } else if (current) {
        saved = await api.rooms.setPlayerPosition(code, current.id, ownerBody({
          memberId,
          name: slotPlayerName.trim(),
          position: slotPosition,
          number,
          x: selectedSlot.x,
          y: selectedSlot.y,
        }));
      } else {
        saved = await api.rooms.addPlayer(code, ownerBody({
          memberId,
          name: slotPlayerName.trim(),
          position: slotPosition,
          number,
          x: selectedSlot.x,
          y: selectedSlot.y,
        }));
      }
      setAnimatedPlayerId(saved.id);
      window.setTimeout(() => setAnimatedPlayerId(''), 1100);
      setSelectedSlot(null);
      setSlotPlayerName('');
      setSlotRosterPlayerId('');
      setSlotNumber('');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveCoach(event) {
    event.preventDefault();
    setError('');
    try {
      await api.rooms.setLineup(code, ownerBody({ memberId, playerCount: Number(room.playerCount), coach: coachName.trim() }));
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveTeam(event) {
    event.preventDefault();
    setError('');
    try {
      const body = { memberId, name: teamNameDraft.trim() };
      if (!room.matchId) {
        if (!teamMatchAtDraft) throw new Error('Indique la date et l’heure du match.');
        body.matchAt = new Date(teamMatchAtDraft).toISOString();
      }
      const updated = await api.rooms.update(code, ownerBody(body));
      setRoom(updated);
      setEditingTeam(false);
    } catch (err) {
      setError(err.message);
    }
  }

  function presentLineup() {
    setPresentation((value) => !value);
  }

  async function setPlayerCoordinates(playerId, x, y) {
    try {
      await api.rooms.setPlayerPosition(code, playerId, ownerBody({
        memberId,
        x: Math.max(2, Math.min(98, Math.round(x))),
        y: Math.max(3, Math.min(97, Math.round(y))),
      }));
      setSelectedPlayer('');
      setAnimatedPlayerId(playerId);
      window.setTimeout(() => setAnimatedPlayerId(''), 900);
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function unplacePlayer(playerId) {
    try {
      await api.rooms.setPlayerPosition(code, playerId, ownerBody({ memberId, x: null, y: null }));
      setSelectedPlayer('');
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  function editPlayer(player) {
    setEditingPlayerId(player.id);
    setEditingPlayerName(player.name);
    setEditingPlayerPosition(player.position || 'Polyvalent');
    setEditingPlayerNumber(player.number ? String(player.number) : '');
  }

  async function saveRosterPlayer(event) {
    event.preventDefault();
    const number = editingPlayerNumber === '' ? null : Number(editingPlayerNumber);
    if (number !== null && (!Number.isInteger(number) || number < 1 || number > 99)) {
      setError('Choisis un numéro entier entre 1 et 99.');
      return;
    }
    setError('');
    try {
      await api.rooms.setPlayerPosition(code, editingPlayerId, ownerBody({
        memberId,
        name: editingPlayerName.trim(),
        position: editingPlayerPosition,
        number,
      }));
      setEditingPlayerId('');
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function setPlayerPaid(player, paid) {
    setError('');
    try {
      await api.rooms.setPlayerPosition(code, player.id, ownerBody({ memberId, paid }));
      setContributionDrafts((drafts) => {
        const next = { ...drafts };
        delete next[player.id];
        return next;
      });
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePlayerContribution(player) {
    const contributionAmount = Number(contributionDrafts[player.id] ?? player.contributionAmount ?? 0);
    if (!Number.isSafeInteger(contributionAmount) || contributionAmount < 0 || contributionAmount > 1000000000) {
      setError('Le montant versé doit être un montant entier entre 0 et 1 000 000 000 FCFA.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.rooms.setPlayerPosition(code, player.id, ownerBody({ memberId, contributionAmount }));
      setContributionDrafts((drafts) => {
        const next = { ...drafts };
        delete next[player.id];
        return next;
      });
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveContribution(event) {
    event.preventDefault();
    const totalAmount = Number(contributionDraft);
    if (!Number.isSafeInteger(totalAmount) || totalAmount < 0 || totalAmount > 1000000000) {
      setError('La cotisation totale doit être un montant entier entre 0 et 1 000 000 000 FCFA.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.rooms.setContribution(code, ownerBody({ memberId, totalAmount }));
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deletePlayer(player) {
    if (!window.confirm(`Supprimer ${player.name} de l’effectif ?`)) return;
    setError('');
    try {
      await api.rooms.deletePlayer(code, player.id, ownerBody({ memberId }));
      if (editingPlayerId === player.id) setEditingPlayerId('');
      if (selectedPlayer === player.id) setSelectedPlayer('');
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  function dropPlayer(event) {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/player-id') || selectedPlayer;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!id || !bounds.width || !bounds.height) return;
    setPlayerCoordinates(id, ((event.clientX - bounds.left) / bounds.width) * 100, ((event.clientY - bounds.top) / bounds.height) * 100);
  }

  function tapPitch(event) {
    if (!selectedPlayer) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    setPlayerCoordinates(selectedPlayer, ((event.clientX - bounds.left) / bounds.width) * 100, ((event.clientY - bounds.top) / bounds.height) * 100);
  }

  async function postVoiceNote() {
    if (recording) {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!memberId || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Les messages vocaux ne sont pas pris en charge par ce navigateur.');
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = async () => {
        recorderRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 240000) {
          setError('Cet audio dépasse la limite de taille. Enregistre un message plus court.');
          return;
        }
        try {
          const audioData = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Impossible de lire cet enregistrement.'));
            reader.readAsDataURL(blob);
          });
          await api.rooms.sendMessage(code, { memberId, audioData });
          await refresh();
        } catch (err) {
          setError(err.message);
        }
      };
      recorder.start();
      setRecording(true);
      window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
          setRecording(false);
        }
      }, 15000);
    } catch (err) {
      setError(err.message || 'Autorise le micro pour enregistrer un message vocal.');
    }
  }

  const sendRtcSignal = useCallback((to, type, data) => (
    api.rooms.sendSignal(code, { memberId, to, type, data })
  ), [code, memberId]);

  useEffect(() => {
    if (!audioOn || !memberId) return undefined;
    let active = true;
    let syncing = false;
    const peers = peerConnectionsRef.current;
    const pendingCandidates = new Map();
    const getPeer = (remoteId) => {
      if (peers.has(remoteId)) return peers.get(remoteId);
      const connection = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      localStreamRef.current?.getTracks().forEach((track) => connection.addTrack(track, localStreamRef.current));
      connection.onicecandidate = (event) => {
        if (event.candidate) sendRtcSignal(remoteId, 'candidate', event.candidate.toJSON()).catch((err) => setError(err.message));
      };
      connection.ontrack = (event) => {
        const stream = event.streams[0];
        if (!stream) return;
        setRemoteStreams((current) => [...current.filter((item) => item.id !== remoteId), { id: remoteId, stream }]);
      };
      connection.onconnectionstatechange = () => {
        if (['failed', 'closed'].includes(connection.connectionState)) {
          setRemoteStreams((current) => current.filter((item) => item.id !== remoteId));
        }
      };
      peers.set(remoteId, connection);
      return connection;
    };

    async function consumeSignals() {
      const packet = await api.rooms.signals(code, memberId, signalSeqRef.current);
      signalSeqRef.current = Math.max(signalSeqRef.current, packet.seq || 0);
      for (const signal of packet.signals || []) {
        if (!active || signal.to !== memberId) continue;
        if (signal.type === 'hangup') {
          peers.get(signal.from)?.close();
          peers.delete(signal.from);
          setRemoteStreams((current) => current.filter((item) => item.id !== signal.from));
          continue;
        }
        const connection = getPeer(signal.from);
        if (signal.type === 'offer') {
          await connection.setRemoteDescription(signal.data);
          for (const candidate of pendingCandidates.get(signal.from) || []) await connection.addIceCandidate(candidate);
          pendingCandidates.delete(signal.from);
          const answer = await connection.createAnswer();
          await connection.setLocalDescription(answer);
          await sendRtcSignal(signal.from, 'answer', connection.localDescription.toJSON());
        } else if (signal.type === 'answer' && connection.signalingState === 'have-local-offer') {
          await connection.setRemoteDescription(signal.data);
          for (const candidate of pendingCandidates.get(signal.from) || []) await connection.addIceCandidate(candidate);
          pendingCandidates.delete(signal.from);
        } else if (signal.type === 'candidate') {
          if (connection.remoteDescription) await connection.addIceCandidate(signal.data);
          else pendingCandidates.set(signal.from, [...(pendingCandidates.get(signal.from) || []), signal.data]);
        }
      }
    }

    async function syncPeers() {
      if (syncing) return;
      syncing = true;
      try {
        const latest = await api.rooms.get(code, ownerToken);
        if (!active) return;
        setRoom(latest);
        const activePeers = (latest.members || []).filter((member) => member.voiceActive && member.id !== memberId);
        for (const peer of activePeers) {
          if (memberId.localeCompare(peer.id) < 0 && !peers.has(peer.id)) {
            const connection = getPeer(peer.id);
            const offer = await connection.createOffer();
            await connection.setLocalDescription(offer);
            await sendRtcSignal(peer.id, 'offer', connection.localDescription.toJSON());
          }
        }
        for (const [peerId, connection] of peers) {
          if (!activePeers.some((peer) => peer.id === peerId)) {
            connection.close();
            peers.delete(peerId);
            setRemoteStreams((current) => current.filter((item) => item.id !== peerId));
          }
        }
        await consumeSignals();
      } finally {
        syncing = false;
      }
    }

    const timer = window.setInterval(() => syncPeers().catch((err) => setError(err.message)), 1800);
    syncPeers().catch((err) => setError(err.message));
    return () => {
      active = false;
      window.clearInterval(timer);
      peers.forEach((connection) => connection.close());
      peers.clear();
      setRemoteStreams([]);
    };
  }, [audioOn, code, memberId, ownerToken, sendRtcSignal]);

  useEffect(() => () => {
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  async function toggleLiveAudio() {
    if (audioOn) {
      try {
        await api.rooms.setVoice(code, { memberId, active: false });
        await Promise.all((room?.members || []).filter((m) => m.voiceActive && m.id !== memberId).map((m) => (
          api.rooms.sendSignal(code, { memberId, to: m.id, type: 'hangup', data: {} })
        )));
      } catch (err) {
        setError(err.message);
      }
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setAudioOn(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('L’audio en direct nécessite un navigateur récent et une connexion HTTPS ou locale.');
      return;
    }
    try {
      localStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      await api.rooms.setVoice(code, { memberId, active: true });
      setAudioOn(true);
      setError('');
    } catch (err) {
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setError(err.message || 'Autorise le micro pour rejoindre l’audio.');
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/rooms/${code}`);
    } catch {
      window.prompt('Copie le code ou le lien de la salle :', `${window.location.origin}/rooms/${code}`);
    }
  }

  if (!room) {
    return <div className="empty">{error || 'Chargement du vestiaire…'}</div>;
  }

  if (!memberId || !currentMember) {
    return (
      <div className="rooms-page">
        <Link to="/rooms" className="back-link"><Icon name="arrowLeft" size={15} /> Toutes les salles</Link>
        <section className="room-join-card">
          <span className="kicker">Invitation reçue</span>
          <h1>{room.name}</h1>
          <p className="page-sub">Entre dans le groupe pour retrouver le tchat, l’audio et le terrain tactique.</p>
          <form className="form" onSubmit={joinThisRoom}>
            <label>Ton prénom dans la team
              <input value={joinName} onChange={(e) => setJoinName(e.target.value)} placeholder="Ex. Karim" maxLength={40} required />
            </label>
            {error && <p className="error">{error}</p>}
            <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? 'Connexion…' : 'Rejoindre le vestiaire'}</button>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className={`rooms-page team-room-page ${teamOnly ? 'is-team-only' : ''}`}>
      <Link to={teamOnly ? '/team' : '/rooms'} className="back-link"><Icon name="arrowLeft" size={15} /> {teamOnly ? 'Mon équipe' : 'Mes salles'}</Link>
      <header className="team-room-head">
        <div>
          <span className="kicker">{teamOnly ? 'Feuille de match' : 'Vestiaire'} · {room.members?.length || 0} joueur{room.members?.length === 1 ? '' : 's'}</span>
          <h1>{room.name}</h1>
          <p className="page-sub">Code <strong className="inline-room-code">{room.code}</strong> · {room.playerCount} contre {room.playerCount}</p>
        </div>
        <div className="team-room-head-actions">
          {teamOnly && <Link className="btn btn-ghost" to={`/rooms/${encodeURIComponent(code)}`}>Ouvrir le vestiaire</Link>}
          {room.isCreator && <button className="btn btn-ghost" type="button" onClick={() => setEditingTeam((value) => !value)}>
            <Icon name="edit" size={16} /> {editingTeam ? 'Fermer' : 'Modifier l’équipe'}
          </button>}
          <button className="btn btn-ghost" onClick={copyInvite}><Icon name="plus" size={17} /> Copier l’invitation</button>
        </div>
      </header>

      {editingTeam && room.isCreator && <form className="team-edit-form" onSubmit={saveTeam}>
        <label>Nom de l’équipe
          <input value={teamNameDraft} onChange={(event) => setTeamNameDraft(event.target.value)} maxLength={80} required />
        </label>
        {!room.matchId && <label>Date et heure du match
          <input type="datetime-local" value={teamMatchAtDraft} onChange={(event) => setTeamMatchAtDraft(event.target.value)} required />
        </label>}
        {room.matchId && <p>La date est liée au match importé. Modifie ce match pour changer son horaire.</p>}
        <div className="team-edit-actions">
          <button className="btn btn-primary btn-sm">Enregistrer l’équipe</button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setEditingTeam(false)}>Annuler</button>
        </div>
      </form>}

      {!teamOnly && <section className="room-livebar">
        <span className="room-live-dot" />
        <div><strong>Le vestiaire est ouvert</strong><small>Le tchat garde l’historique des échanges du groupe.</small></div>
        <div className="room-live-actions">
          <span className="room-online-count"><Icon name="users" size={15} /> {room.members?.length || 0}</span>
          <button className={`btn btn-sm ${audioOn ? 'btn-primary' : 'btn-ghost'}`} onClick={toggleLiveAudio}>
            <Icon name={audioOn ? 'check' : 'whistle'} size={16} /> {audioOn ? 'Audio actif' : 'Rejoindre l’audio'}
          </button>
        </div>
      </section>}

      {error && <p className="error room-error">{error}</p>}
      <div className={`team-room-grid ${teamOnly ? 'is-lineup-only' : ''}`}>
        <section className="room-panel room-tactics-panel">
          <div className="room-section-head">
            <div><span className="kicker">Composition · {room.coach ? `Coach ${room.coach}` : 'avant-match'}</span><h2>Mon équipe</h2></div>
            {room.isCreator && <div className="team-composition-actions">
              <label className="team-size-select">Format
                <select value={room.playerCount} onChange={(e) => setCount(e.target.value)}>
                  {TEAM_SIZES.map((count) => <option key={count} value={count}>{count} joueurs</option>)}
                </select>
              </label>
              <label className="team-formation-select">Formation
                <select value={activeFormation?.id || ''} onChange={(e) => setFormation(e.target.value)}>
                  {formationOptions(room.playerCount).map((formation) => <option key={formation.id} value={formation.id}>{formation.label}</option>)}
                </select>
              </label>
              <button type="button" className={`btn btn-sm ${presentation ? 'btn-primary' : 'btn-ghost'}`} onClick={presentLineup}>
                <Icon name="trophy" size={15} /> {presentation ? 'Fermer la feuille' : 'Présenter la feuille'}
              </button>
            </div>}
          </div>
          {room.isCreator || room.lineupRevealed
            ? <p className="muted room-hint">{room.isCreator ? 'Choisir une formation replace les joueurs déjà sur le terrain. Glisse-les ensuite vers un autre poste, ou sélectionne un joueur dans l’effectif et touche sa nouvelle place sur téléphone.' : 'Voici la composition annoncée pour le match.'}</p>
            : <div className="lineup-hidden-note"><strong>Composition protégée jusqu’au jour du match</strong><span>Tu peux consulter la liste des joueurs convoqués ci-dessous.</span></div>}
          <section className="room-contribution-panel" aria-label="Cotisations de l’équipe">
            <div className="room-contribution-head">
              <div><span className="kicker">La caisse de l’équipe</span><h3>Cotisations</h3></div>
              <strong>{formatMoney(contributionSummary.collected)} <span>/ {formatMoney(contributionSummary.target)}</span></strong>
            </div>
            <div className="bar" role="progressbar" aria-label="Progression des cotisations"
              aria-valuenow={contributionSummary.percentage} aria-valuemin="0" aria-valuemax="100">
              <div className="bar-fill paid" style={{ width: `${contributionSummary.percentage}%` }} />
            </div>
            <p className="muted">{contributionSummary.paidCount}/{contributionSummary.playerCount} joueur{contributionSummary.playerCount === 1 ? '' : 's'} ont cotisé · Part moyenne : {formatMoney(contributionSummary.suggestedShare)}</p>
            {contributionsLocked && <p className="room-contribution-complete">Objectif atteint : les nouveaux versements sont fermés.</p>}
            {room.isCreator && <form className="room-contribution-form" onSubmit={saveContribution}>
              <label>Objectif total de l’équipe (FCFA)
                <input type="number" min="0" max="1000000000" step="1" inputMode="numeric"
                  value={contributionDraft} onChange={(event) => setContributionDraft(event.target.value)} />
              </label>
              <button className="btn btn-primary btn-sm" disabled={busy}>Enregistrer</button>
            </form>}
            {contributionSummary.playerCount === 0 && <p className="muted">Ajoute les joueurs pour calculer l’objectif total.</p>}
          </section>
          {(room.isCreator || room.lineupRevealed) && <>
          <div className="pitch-frame">
            <div
              className={`virtual-pitch ${presentation ? 'is-presenting' : ''}`}
              onDragOver={room.isCreator ? (event) => event.preventDefault() : undefined}
              onDrop={room.isCreator ? dropPlayer : undefined}
              onClick={room.isCreator ? tapPitch : undefined}
              role="application"
              aria-label="Composition de l’équipe. Clique sur un poste pour ajouter ou remplacer un joueur."
            >
              <img className="pitch-photo" src={IMG.pitchDiagram} alt="" draggable="false" />
              {room.isCreator && formationSlots.filter((slot) => !playerAtSlot(slot)).map((slot) => (
                <button
                  type="button"
                  key={`${slot.x}-${slot.y}`}
                  className="pitch-slot-point"
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (selectedPlayer) setPlayerCoordinates(selectedPlayer, slot.x, slot.y);
                    else openSlot(slot);
                  }}
                  aria-label={selectedPlayer
                    ? `Déplacer le joueur sélectionné au poste ${ROLE_BY_LINE[slot.line] || 'Polyvalent'}`
                    : `Ajouter un joueur au poste ${ROLE_BY_LINE[slot.line] || 'Polyvalent'}`}
                >
                  <span className="pitch-slot-dot">?</span><small>{ROLE_BY_LINE[slot.line] || 'Polyvalent'}</small>
                </button>
              ))}
              {fielded.map((player, index) => {
                const slot = formationSlots.find((item) => Math.abs(item.x - player.x) < 4 && Math.abs(item.y - player.y) < 4);
                return (
                <button
                  type="button"
                  key={player.id}
                  className={`pitch-player ${selectedPlayer === player.id ? 'is-selected' : ''} ${animatedPlayerId === player.id ? 'is-entering' : ''} ${presentation ? 'is-presenting' : ''}`}
                  style={{ left: `${player.x}%`, top: `${player.y}%`, '--reveal-delay': `${index * 150}ms` }}
                  draggable={room.isCreator}
                  onDragStart={room.isCreator ? (event) => event.dataTransfer.setData('text/player-id', player.id) : undefined}
                  onClick={room.isCreator ? (event) => {
                    event.stopPropagation();
                    if (slot) {
                      openSlot(slot);
                    } else {
                      const line = Object.keys(ROLE_BY_LINE).find((key) => ROLE_BY_LINE[key] === player.position) || 'middle';
                      openSlot({ x: player.x, y: player.y, line });
                    }
                  } : undefined}
                  title={`${player.number ? `N° ${player.number} · ` : ''}${player.name} · ${player.position}`}
                >
                  <FootballerSprite player={player} /><small>{player.name}</small>
                </button>
                );
              })}
            </div>
          </div>
          {presentation && room.isCreator && (
            <section className="lineup-sheet" aria-label="Présentation de la feuille de match">
              <div className="lineup-sheet-heading">
                <div><span className="kicker">Feuille de match · {room.playerCount} joueurs</span><h3>{room.playerCount === 11 ? 'ONZE' : `${room.playerCount} JOUEURS`}</h3></div>
                <button type="button" className="pitch-slot-close" onClick={() => setPresentation(false)} aria-label="Fermer la présentation">×</button>
              </div>
              <div className="lineup-sheet-meta">
                <span>FORMATION <strong>{activeFormation?.label || 'À définir'} · {room.playerCount} joueurs</strong></span>
                <span>COACH <strong>{room.coach || 'À définir'}</strong></span>
              </div>
              <div className="lineup-mini-pitch" aria-label="Présentation animée des joueurs sur le terrain">
                {startingEleven.map((player, index) => (
                  <div
                    className="lineup-mini-player"
                    key={player.id}
                    style={{
                      left: `${Math.max(8, Math.min(92, player.x))}%`,
                      top: `${Math.max(12, Math.min(78, player.y))}%`,
                      '--reveal-delay': `${index * 110}ms`,
                    }}
                    title={`${player.number ? `N° ${player.number} · ` : ''}${player.name}`}
                  >
                    <FootballerSprite player={player} />
                    <small>{player.name}</small>
                  </div>
                ))}
                {startingEleven.length === 0 && <span className="lineup-mini-empty">Ajoute des joueurs pour lancer la présentation</span>}
              </div>
              <div className="lineup-sheet-roster">
                {startingEleven.map((player, index) => (
                  <div className="lineup-sheet-player" key={player.id} style={{ '--reveal-delay': `${index * 100}ms` }}>
                    <span className="lineup-sheet-number">{player.number ? String(player.number).padStart(2, '0') : '—'}</span>
                    <span className="lineup-sheet-avatar">{player.name.slice(0, 1).toUpperCase()}</span>
                    <span className="lineup-sheet-player-name"><strong>{player.name}</strong><small>{player.position || 'Polyvalent'}</small></span>
                  </div>
                ))}
                {startingEleven.length === 0 && <p className="lineup-sheet-empty">Clique sur un point du terrain pour composer l’équipe.</p>}
              </div>
              <div className="lineup-sheet-bench">
                <span className="kicker">REMPLAÇANTS · {substitutes.length}</span>
                {substitutes.length > 0
                  ? <div className="lineup-bench-list">{substitutes.map((player, index) => (
                    <span className="lineup-bench-player" key={player.id} style={{ '--reveal-delay': `${index * 70}ms` }}>
                      <strong>{player.number || player.name.slice(0, 1).toUpperCase()}</strong>{player.name}<small>{player.position || 'Polyvalent'}</small>
                    </span>
                  ))}</div>
                  : <p>Aucun remplaçant pour le moment.</p>}
              </div>
            </section>
          )}
          {selectedSlot && room.isCreator && (
            <form className="pitch-slot-editor" onSubmit={saveSlotPlayer}>
              <div className="pitch-slot-editor-title">
                <span className="kicker">{ROLE_BY_LINE[selectedSlot.line] || 'Polyvalent'} · {playerAtSlot(selectedSlot) ? 'remplacer ou modifier' : 'poste libre'}</span>
                <button type="button" className="pitch-slot-close" onClick={() => setSelectedSlot(null)} aria-label="Fermer">×</button>
              </div>
              <div className="pitch-slot-editor-fields">
                <label>Choisir dans l’effectif
                  <select value={slotRosterPlayerId} onChange={(e) => chooseRosterPlayer(e.target.value)}>
                    <option value="">Nouveau joueur</option>
                    {players.map((player) => <option key={player.id} value={player.id}>{player.name} · {player.position || 'Polyvalent'}</option>)}
                  </select>
                </label>
                <label>Nom du joueur
                  <input value={slotPlayerName} onChange={(e) => setSlotPlayerName(e.target.value)} placeholder="Entre son nom…" maxLength={40} autoFocus required />
                </label>
                <label>Poste
                  <select value={slotPosition} onChange={(e) => setSlotPosition(e.target.value)}>
                    {POSITIONS.map((position) => <option key={position}>{position}</option>)}
                  </select>
                </label>
                <label>Numéro
                  <input type="number" min="1" max="99" step="1" inputMode="numeric" value={slotNumber} onChange={(e) => setSlotNumber(e.target.value)} placeholder="1–99" />
                </label>
                <button className="btn btn-primary btn-sm" disabled={busy}>{playerAtSlot(selectedSlot) ? 'Remplacer' : 'Ajouter au poste'}</button>
              </div>
            </form>
          )}
          </>}
          <div className="roster-head"><h3>{!room.isCreator && !room.lineupRevealed ? 'Joueurs convoqués' : 'Effectif'}</h3><span>{players.length} joueur{players.length === 1 ? '' : 's'}{room.isCreator || room.lineupRevealed ? ` · ${fielded.length}/${room.playerCount} placés` : ''}</span></div>
          <div className="room-roster">
            {players.map((player) => {
              const isPlaced = Number.isFinite(player.x) && Number.isFinite(player.y);
              return (
                <div className="roster-entry" key={player.id}>
                  <button
                    type="button"
                    className={`roster-player ${isPlaced ? 'is-placed' : ''} ${selectedPlayer === player.id ? 'is-selected' : ''} ${animatedPlayerId === player.id ? 'is-entering' : ''}`}
                    onClick={room.isCreator ? () => setSelectedPlayer(selectedPlayer === player.id ? '' : player.id) : undefined}
                    draggable={room.isCreator}
                    onDragStart={room.isCreator ? (event) => event.dataTransfer.setData('text/player-id', player.id) : undefined}
                  >
                    <span className="avatar small">{player.name.slice(0, 1).toUpperCase()}</span>
                    <span><strong>{player.name}</strong><small>{player.number ? `N° ${player.number} · ` : ''}{player.position || 'Polyvalent'}</small></span>
                    <span className="roster-state">{!room.isCreator && !room.lineupRevealed ? 'Convoqué' : isPlaced ? 'Sur le terrain' : 'À placer'}</span>
                  </button>
                  {room.isCreator && <div className="roster-management">
                    <label className="roster-paid-toggle">
                      <input type="checkbox" checked={player.paid === true}
                        disabled={busy || contributionsLocked || contributionSummary.target === 0}
                        onChange={(event) => setPlayerPaid(player, event.target.checked)} />
                      Cotisé
                    </label>
                    <label className="roster-contribution-amount">Montant versé (FCFA)
                      <input type="number" min="0" max={Math.max(0, contributionSummary.target - contributionSummary.collected + (player.contributionAmount || 0))}
                        step="1" inputMode="numeric"
                        value={contributionDrafts[player.id] ?? String(player.contributionAmount || 0)}
                        disabled={busy || contributionsLocked || contributionSummary.target === 0}
                        onChange={(event) => setContributionDrafts((drafts) => ({ ...drafts, [player.id]: event.target.value }))} />
                    </label>
                    <button type="button" className="roster-action" disabled={busy || contributionsLocked || contributionSummary.target === 0}
                      onClick={() => savePlayerContribution(player)}>Enregistrer le montant</button>
                    <button type="button" className="roster-action" onClick={() => editPlayer(player)}>Modifier</button>
                    {isPlaced && <button type="button" className="roster-action" onClick={() => unplacePlayer(player.id)}>Retirer</button>}
                    <button type="button" className="roster-action is-danger" onClick={() => deletePlayer(player)}>Supprimer</button>
                  </div>}
                  {room.isCreator && editingPlayerId === player.id && <form className="roster-edit-form" onSubmit={saveRosterPlayer}>
                    <input value={editingPlayerName} onChange={(event) => setEditingPlayerName(event.target.value)} maxLength={60} aria-label="Nom du joueur" required />
                    <select value={editingPlayerPosition} onChange={(event) => setEditingPlayerPosition(event.target.value)} aria-label="Poste du joueur">
                      {POSITIONS.map((position) => <option key={position}>{position}</option>)}
                    </select>
                    <input type="number" min="1" max="99" step="1" value={editingPlayerNumber} onChange={(event) => setEditingPlayerNumber(event.target.value)} placeholder="N°" aria-label="Numéro du joueur" />
                    <button className="btn btn-primary btn-sm" disabled={busy}>Enregistrer</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingPlayerId('')}>Annuler</button>
                  </form>}
                </div>
              );
            })}
            {players.length === 0 && <p className="muted">Aucun joueur pour l’instant. Ajoute la team ci-dessous.</p>}
          </div>
          {room.isCreator && <p className="room-add-player-hint">Ajoute un nom et son poste : il sera placé automatiquement, puis tu pourras le déplacer.</p>}
          {room.isCreator && <form className="room-add-player" onSubmit={addPlayer}>
            <input value={playerName} onChange={(e) => setPlayerName(e.target.value)} placeholder="Ajouter un joueur…" maxLength={40} required />
            <select value={playerPosition} onChange={(e) => setPlayerPosition(e.target.value)} aria-label="Poste du joueur">
              {POSITIONS.map((position) => <option key={position}>{position}</option>)}
            </select>
            <input className="player-number-input" type="number" min="1" max="99" step="1" inputMode="numeric" value={playerNumber} onChange={(e) => setPlayerNumber(e.target.value)} placeholder="N° (1–99)" aria-label="Numéro du joueur" />
            <button className="btn btn-primary btn-sm" disabled={busy}><Icon name="plus" size={16} /> Ajouter</button>
          </form>}
          {room.isCreator && <form className="team-coach-form" onSubmit={saveCoach}>
            <label>Coach de l’équipe
              <input value={coachName} onChange={(e) => setCoachName(e.target.value)} placeholder="Nom du coach" maxLength={60} />
            </label>
            <button type="submit" className="btn btn-ghost btn-sm">Enregistrer</button>
          </form>}
        </section>

        {!teamOnly && <section className="room-panel room-chat-panel">
          <div className="room-section-head">
            <div><span className="kicker">Entre coéquipiers</span><h2>Le tchat</h2></div>
            <span className="chat-history-label"><Icon name="clock" size={14} /> Historique conservé</span>
          </div>
          <div className="room-members-strip">
            {(room.members || []).map((member) => (
              <span className={`room-member-chip ${member.voiceActive ? 'is-speaking' : ''}`} key={member.id}>
                <i>{member.name.slice(0, 1).toUpperCase()}</i>{member.name}{member.voiceActive && <b>MIC</b>}
              </span>
            ))}
          </div>
          <div className="room-chat-history" aria-live="polite">
            {(room.messages || []).map((item) => (
              <article className={`room-message ${item.memberId === memberId ? 'is-own' : ''}`} key={item.id}>
                <span className="room-message-avatar">{(item.author || 'J').slice(0, 1).toUpperCase()}</span>
                <div className="room-message-body">
                  <div className="room-message-meta"><strong>{item.author || 'Joueur'}</strong><time>{roomTime(item.createdAt)}</time></div>
                  {item.text && <p>{item.text}</p>}
                  {item.audioData && <audio controls preload="metadata" src={item.audioData}>Ton navigateur ne lit pas cet audio.</audio>}
                </div>
              </article>
            ))}
            {(room.messages || []).length === 0 && <div className="room-chat-empty"><span>✦</span><strong>Le vestiaire est calme.</strong><p>Envoie le premier message à la team.</p></div>}
            <div ref={messageEndRef} />
          </div>
          <form className="room-chat-compose" onSubmit={sendMessage}>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Un mot pour la team…" maxLength={1000} rows={2} />
            <div className="room-chat-compose-actions">
              <button type="button" className={`btn btn-ghost btn-sm ${recording ? 'is-recording' : ''}`} onClick={postVoiceNote}>
                <Icon name={recording ? 'check' : 'whistle'} size={16} /> {recording ? 'Terminer le vocal' : 'Message vocal'}
              </button>
              <button className="btn btn-primary btn-sm" disabled={busy || !message.trim()}><Icon name="send" size={16} /> Envoyer</button>
            </div>
          </form>
          {remoteStreams.map(({ id, stream }) => <audio className="remote-room-audio" key={id} autoPlay ref={(element) => { if (element && element.srcObject !== stream) element.srcObject = stream; }} />)}
        </section>}
      </div>
      {!teamOnly && <p className="room-safety-note">L’audio en direct passe par ton navigateur : le micro ne s’active qu’après ton clic. Pour une connexion entre réseaux stricts, le serveur peut nécessiter une configuration TURN.</p>}
    </div>
  );
}

export default function Rooms() {
  const { code } = useParams();
  const location = useLocation();
  return code ? <TeamRoom code={code} teamOnly={location.pathname.startsWith('/team/')} /> : <RoomHome />;
}

export function TeamHub() {
  const recent = storedJson(ROOM_LIST_KEY, []);
  return (
    <div className="rooms-page team-hub-page">
      <header className="team-hub-hero">
        <span className="kicker">Le vestiaire tactique</span>
        <h1>Mon <em>équipe</em></h1>
        <p>Prépare ta feuille de match, choisis la formation et place chaque joueur sur le terrain.</p>
        <Link className="btn btn-primary" to="/rooms"><Icon name="plus" size={17} /> Créer ou rejoindre une salle</Link>
      </header>
      {recent.length > 0 ? (
        <section className="team-hub-groups">
          <div className="section-head"><div><span className="kicker">Tes vestiaires</span><h2>Choisir une équipe</h2></div></div>
          <div className="room-recent-grid">
            {recent.map((item) => (
              <Link to={`/team/${encodeURIComponent(item.code)}`} key={item.code} className="room-recent-card">
                <span className="room-recent-symbol"><Icon name="users" size={19} /></span>
                <span><strong>{item.name}</strong><small>Ouvrir la composition · code {item.code}</small></span>
                <Icon name="arrowRight" size={17} />
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <section className="team-hub-empty">
          <span className="team-hub-ball"><Icon name="ball" size={24} /></span>
          <h2>Ta prochaine feuille de match commence ici.</h2>
          <p>Crée un vestiaire pour ta team ou rejoins celui de tes coéquipiers avec leur code d’invitation.</p>
          <Link className="btn btn-ghost" to="/rooms">Accéder aux salles <Icon name="arrowRight" size={16} /></Link>
        </section>
      )}
    </div>
  );
}
