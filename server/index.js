import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { read, write, uid } from './store.js';
import { DEFAULT_FORMATIONS, FORMATION_OPTIONS } from '../shared/formations.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'data', 'uploads')));

const bad = (res, msg) => res.status(400).json({ error: msg });
const notFound = (res) => res.status(404).json({ error: 'Introuvable' });
const clean = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const scrypt = promisify(crypto.scrypt);
const MAX_VOICE_BYTES = 256 * 1024;
const MAX_POST_IMAGE_BYTES = 800 * 1024;
const MAX_ROOM_MEMBERS = 64;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const isValidDateString = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const isRoomOwner = (room, token) => {
  if (!room.ownerTokenHash || typeof token !== 'string' || !token) return false;
  const expected = Buffer.from(room.ownerTokenHash, 'hex');
  const candidate = Buffer.from(hashToken(token), 'hex');
  return expected.length === candidate.length && crypto.timingSafeEqual(expected, candidate);
};
const publicUser = ({ id, username, displayName, bio, createdAt }) => ({
  id,
  username,
  displayName: typeof displayName === 'string' && displayName ? displayName : username,
  bio: typeof bio === 'string' ? bio : '',
  createdAt,
});
const requireAuthenticatedUser = (req, res, db) => {
  const match = /^Bearer\s+([A-Za-z0-9_-]+)$/i.exec(req.get('authorization') || '');
  const tokenRecord = match && db.authTokens.find((item) => item.tokenHash === hashToken(match[1]));
  const user = tokenRecord && db.users.find((item) => item.id === tokenRecord.userId);
  if (!user) {
    res.status(401).json({ error: 'Authentification requise.' });
    return null;
  }
  return user;
};
const getRoom = (db, code) => db.rooms.find((room) => room.code === code.toUpperCase());
const legacyContributionPerPlayer = (room) => (
  Number.isSafeInteger(room.contributionPerPlayer) && room.contributionPerPlayer >= 0
    ? room.contributionPerPlayer
    : 0
);
const teamContributionTarget = (room) => (
  Number.isSafeInteger(room.teamContributionTotal) && room.teamContributionTotal >= 0
    ? room.teamContributionTotal
    : legacyContributionPerPlayer(room) * (room.players || []).length
);
const playerContributionAmount = (room, player) => (
  Number.isSafeInteger(player.contributionAmount) && player.contributionAmount >= 0
    ? player.contributionAmount
    : player.paid === true ? legacyContributionPerPlayer(room) : 0
);
const teamContributionCollected = (room) => (
  (room.players || []).reduce((total, player) => total + playerContributionAmount(room, player), 0)
);
const roomView = (db, room, ownerToken = '') => {
  const {
    signals: _signals,
    ownerTokenHash: _ownerTokenHash,
    contributionPerPlayer: _legacyContributionPerPlayer,
    teamContributionTotal: _teamContributionTotal,
    ...data
  } = room;
  const isCreator = isRoomOwner(room, ownerToken);
  const isLegacyOwnerless = !room.ownerTokenHash;
  const linkedMatch = room.matchId && db.matches.find((match) => match.id === room.matchId);
  const linkedDate = isValidDateString(linkedMatch?.date) ? linkedMatch.date : '';
  const manualDate = room.matchAt && Number.isFinite(Date.parse(room.matchAt))
    ? new Date(room.matchAt).toISOString().slice(0, 10)
    : '';
  const matchDate = linkedDate || manualDate;
  const validMatchDate = isValidDateString(matchDate);
  const matchDayReached = validMatchDate && new Date().toISOString().slice(0, 10) >= matchDate;
  const lineupRevealed = isCreator || matchDayReached || !room.ownerTokenHash;
  const recent = [];
  let bytes = 0;
  for (const message of [...(room.messages || [])].slice(-100).reverse()) {
    const size = Buffer.byteLength(JSON.stringify(message));
    if (bytes + size > 2 * 1024 * 1024) break;
    recent.push(message);
    bytes += size;
  }
  const players = lineupRevealed
    ? isCreator
      ? (data.players || []).map((player) => ({
        ...player,
        paid: playerContributionAmount(room, player) > 0,
        contributionAmount: playerContributionAmount(room, player),
      }))
      : (data.players || []).map(({ paid: _paid, contributionAmount: _contributionAmount, ...player }) => player)
    : (data.players || []).map((player) => ({
      id: player.id,
      name: player.name,
      number: player.number ?? null,
      position: '',
      x: null,
      y: null,
      onPitch: false,
    }));
  const visibleData = !isCreator && !lineupRevealed
    ? (({ formation: _formation, coach: _coach, ...publicData }) => publicData)(data)
    : data;
  const contributionTarget = teamContributionTarget(room);
  const contributionCollected = teamContributionCollected(room);
  const playerCount = (room.players || []).length;
  const paidCount = (room.players || []).filter((player) => playerContributionAmount(room, player) > 0).length;
  return {
    ...visibleData,
    players,
    contributionTotal: contributionTarget,
    contributionSummary: {
      paidCount,
      playerCount,
      target: contributionTarget,
      collected: contributionCollected,
      suggestedShare: playerCount ? Math.ceil(contributionTarget / playerCount) : 0,
      percentage: contributionTarget ? Math.min(100, Math.round((contributionCollected / contributionTarget) * 100)) : 0,
    },
    isCreator,
    isLegacyOwnerless,
    lineupRevealed,
    messages: recent.reverse(),
  };
};
const roomMember = (room, memberId) => room.members.find((member) => member.id === memberId);
const isPlayerPlaced = (player) => player.onPitch === true
  || (player.onPitch === undefined && Number.isFinite(player.x) && Number.isFinite(player.y));
const placedPlayers = (room) => (room.players || []).filter(isPlayerPlaced);
const requireMember = (req, res, room) => {
  const memberId = clean(req.body?.memberId || req.query.memberId, 80);
  const member = memberId && roomMember(room, memberId);
  if (!member) {
    res.status(403).json({ error: 'Membre invalide.' });
    return null;
  }
  return member;
};
const validPlayerCount = (value) => Number.isInteger(value) && value >= 7 && value <= 11;
const validJerseyNumber = (value) => Number.isInteger(value) && value >= 1 && value <= 99;
const VALID_FORMATIONS = Object.fromEntries(
  Object.entries(FORMATION_OPTIONS).map(([count, formations]) => [count, formations.map((formation) => formation.id)]),
);
const requireRoomOwner = (req, res, room) => {
  const member = requireMember(req, res, room);
  if (!member) return null;
  if (!isRoomOwner(room, req.body?.ownerToken)) {
    res.status(403).json({ error: 'Seul le créateur de l’équipe peut modifier la composition.' });
    return null;
  }
  return member;
};
const postView = (post, visitorId) => {
  const { likedBy: rawLikedBy, ...visiblePost } = post;
  const likedBy = Array.isArray(rawLikedBy) ? rawLikedBy : [];
  return {
    ...visiblePost,
    commentsCount: (post.comments || []).length,
    likesCount: likedBy.length,
    liked: Boolean(visitorId && likedBy.includes(visitorId)),
  };
};
const matchView = (db, match) => {
  const {
    opponentInviteHash: _opponentInviteHash,
    ownerTokenHash: _ownerTokenHash,
    ...visibleMatch
  } = match;
  const teams = db.rooms
    .filter((room) => room.matchId === match.id)
    .map((room) => ({
      code: room.code,
      name: room.name,
      side: room.matchSide || '',
      playerCount: room.playerCount,
      coach: room.coach || '',
      players: (room.players || []).map(({ id, name, number }) => ({
        id,
        name,
        ...(validJerseyNumber(number) ? { number } : {}),
      })),
    }));
  return { ...visibleMatch, teams };
};

/* ---------- Stats ---------- */
app.get('/api/stats', (_req, res) => {
  const db = read();
  const participants = db.matches.flatMap((m) => m.participants || []);
  const teamPlayers = db.rooms.flatMap((room) => (
    (room.players || []).map((player) => ({
      name: player.name,
      contribution: playerContributionAmount(room, player),
    }))
  ));
  const paidCount = teamPlayers.filter((player) => player.contribution > 0).length;
  const collected = db.rooms.reduce((total, room) => total + teamContributionCollected(room), 0);
  const names = [...participants, ...teamPlayers]
    .map((player) => typeof player.name === 'string' ? player.name.toLowerCase() : '')
    .filter(Boolean);
  res.json({
    matches: db.matches.length,
    players: new Set(names).size,
    registered: participants.length + teamPlayers.length,
    paidCount,
    unpaidCount: teamPlayers.length - paidCount,
    collected,
    posts: db.posts.length,
  });
});

/* ---------- Matches ---------- */
app.get('/api/matches', (_req, res) => {
  const db = read();
  const matches = [...db.matches].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  res.json(matches.map((match) => matchView(db, match)));
});

app.post('/api/matches', (req, res) => {
  const title = clean(req.body.title, 120);
  const date = clean(req.body.date, 10);
  const time = clean(req.body.time, 5);
  const location = clean(req.body.location, 200);
  const reservationName = clean(req.body.reservationName, 120);
  const teamCode = clean(req.body.teamCode, 8).toUpperCase();
  const teamOwnerToken = clean(req.body.teamOwnerToken, 100);
  if (!title || !date || !time || !location) return bad(res, 'Titre, date, heure et lieu sont obligatoires.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad(res, 'Date invalide.');
  const maxPlayers = Math.min(40, Math.max(2, Number(req.body.maxPlayers) || 12));
  const price = 0;
  const db = read();
  const existingTeam = teamCode ? getRoom(db, teamCode) : null;
  if (teamCode && !existingTeam) return notFound(res);
  if (existingTeam && !isRoomOwner(existingTeam, teamOwnerToken)) {
    return res.status(403).json({ error: 'Seul le créateur de l’équipe peut l’associer au match.' });
  }

  const ownerToken = crypto.randomBytes(32).toString('base64url');
  const opponentInviteToken = existingTeam ? crypto.randomBytes(32).toString('base64url') : '';
  const matchId = uid('m');
  const createdAt = new Date().toISOString();
  const match = {
    id: matchId,
    title,
    date,
    time,
    location,
    ...(reservationName ? { reservationName } : {}),
    maxPlayers,
    price,
    description: clean(req.body.description, 800),
    ownerTokenHash: hashToken(ownerToken),
    ...(opponentInviteToken ? { opponentInviteHash: hashToken(opponentInviteToken) } : {}),
    createdAt,
    participants: [],
  };

  let teamRoom;
  let teamMember;
  let teamOwnerTokenForCopy = '';
  if (existingTeam) {
    if (!validPlayerCount(existingTeam.playerCount)) {
      return bad(res, 'Le format de cette équipe ne peut pas être utilisé pour un match.');
    }
    let code;
    do {
      code = crypto.randomBytes(4).toString('hex').toUpperCase();
    } while (db.rooms.some((room) => room.code === code));
    const members = Array.isArray(existingTeam.members) ? existingTeam.members : [];
    const captain = members.find((member) => member.id === existingTeam.creatorId) || members[0];
    const captainName = clean(captain?.name || existingTeam.coach, 60)
      || clean(existingTeam.name, 60)
      || 'Capitaine';
    teamMember = {
      id: uid('mem'),
      name: captainName,
      joinedAt: createdAt,
      voiceActive: false,
    };
    teamOwnerTokenForCopy = crypto.randomBytes(32).toString('base64url');
    teamRoom = {
      code,
      name: clean(existingTeam.name, 80) || 'Mon équipe',
      playerCount: existingTeam.playerCount,
      formation: VALID_FORMATIONS[existingTeam.playerCount].includes(existingTeam.formation)
        ? existingTeam.formation
        : DEFAULT_FORMATIONS[existingTeam.playerCount],
      ...(clean(existingTeam.coach, 60) ? { coach: clean(existingTeam.coach, 60) } : {}),
      rosterSource: 'manual',
      matchId,
      matchSide: 'home',
      createdAt,
      creatorId: teamMember.id,
      ownerTokenHash: hashToken(teamOwnerTokenForCopy),
      members: [teamMember],
      players: (Array.isArray(existingTeam.players) ? existingTeam.players : [])
        .filter((player) => player && typeof player.name === 'string' && player.name.trim())
        .map((player) => {
          const placed = Number.isFinite(player.x) && Number.isFinite(player.y)
            && player.x >= 0 && player.x <= 100 && player.y >= 0 && player.y <= 100;
          return {
            id: uid('p'),
            name: clean(player.name, 60),
            position: clean(player.position, 40) || 'Polyvalent',
            ...(validJerseyNumber(player.number) ? { number: player.number } : {}),
            ...(placed ? { x: player.x, y: player.y, onPitch: true } : { onPitch: false }),
          };
        }),
      messages: [],
      signals: [],
      signalSeq: 0,
    };
  }

  db.matches.push(match);
  if (teamRoom) db.rooms.push(teamRoom);
  write(db);
  res.status(201).json({
    ...matchView(db, match),
    ownerToken,
    ...(opponentInviteToken ? { opponentInviteToken } : {}),
    ...(teamRoom ? {
      teamRoom: {
        room: roomView(db, teamRoom, teamOwnerTokenForCopy),
        memberId: teamMember.id,
        ownerToken: teamOwnerTokenForCopy,
      },
    } : {}),
  });
});

app.get('/api/matches/:id', (req, res) => {
  const db = read();
  const match = db.matches.find((m) => m.id === req.params.id);
  if (!match) return notFound(res);
  res.json(matchView(db, match));
});

app.patch('/api/matches/:id', (req, res) => {
  const db = read();
  const match = db.matches.find((m) => m.id === req.params.id);
  if (!match) return notFound(res);
  if (req.body.title !== undefined) match.title = clean(req.body.title, 120) || match.title;
  if (req.body.location !== undefined) match.location = clean(req.body.location, 200) || match.location;
  if (req.body.reservationName !== undefined) match.reservationName = clean(req.body.reservationName, 120);
  if (req.body.description !== undefined) match.description = clean(req.body.description, 800);
  if (req.body.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)) match.date = req.body.date;
  if (req.body.time !== undefined) match.time = clean(req.body.time, 5) || match.time;
  if (req.body.maxPlayers !== undefined) match.maxPlayers = Math.min(40, Math.max(2, Number(req.body.maxPlayers) || match.maxPlayers));
  if (req.body.price !== undefined) match.price = Math.max(0, Number(req.body.price) || 0);
  write(db);
  res.json(matchView(db, match));
});

app.delete('/api/matches/:id', (req, res) => {
  const db = read();
  const i = db.matches.findIndex((match) => match.id === req.params.id);
  if (i === -1) return notFound(res);
  const match = db.matches[i];
  if (!isRoomOwner(match, req.get('X-Match-Owner') || '')) {
    return res.status(403).json({ error: 'Seul le créateur du match peut le supprimer.' });
  }
  db.matches.splice(i, 1);
  write(db);
  res.json({ ok: true });
});

app.post('/api/matches/:id/teams', (req, res) => {
  const name = clean(req.body?.name, 80);
  const creatorName = clean(req.body?.creatorName, 60);
  const playerCount = req.body?.playerCount;
  const formation = req.body?.formation;
  const inviteToken = clean(req.body?.inviteToken, 100);
  if (!name || !creatorName) return bad(res, 'Le nom de l’équipe et du capitaine sont obligatoires.');
  if (!validPlayerCount(playerCount)) return bad(res, 'Le nombre de joueurs doit être compris entre 7 et 11.');
  if (formation !== undefined && (typeof formation !== 'string' || !VALID_FORMATIONS[playerCount].includes(formation))) {
    return bad(res, 'Formation invalide pour ce format de match.');
  }

  const db = read();
  const match = db.matches.find((item) => item.id === req.params.id);
  if (!match) return notFound(res);
  const linkedRooms = db.rooms.filter((room) => room.matchId === match.id);
  if (linkedRooms.length >= 2) return bad(res, 'Les deux équipes de ce match sont déjà créées.');

  const isHomeTeam = linkedRooms.length === 0;
  if (isHomeTeam && match.ownerTokenHash) {
    const expected = Buffer.from(match.ownerTokenHash, 'hex');
    const candidate = Buffer.from(hashToken(clean(req.body?.ownerToken, 100)), 'hex');
    if (expected.length !== candidate.length || !crypto.timingSafeEqual(expected, candidate)) {
      return res.status(403).json({ error: 'Seul le créateur du match peut créer la première équipe.' });
    }
  } else if (!isHomeTeam) {
    const expected = Buffer.from(match.opponentInviteHash || '', 'hex');
    const candidate = Buffer.from(hashToken(inviteToken), 'hex');
    if (!inviteToken || expected.length !== candidate.length || !crypto.timingSafeEqual(expected, candidate)) {
      return res.status(403).json({ error: 'Le lien d’invitation du capitaine adverse est invalide ou déjà utilisé.' });
    }
  }

  let opponentInviteToken = '';
  if (isHomeTeam) {
    opponentInviteToken = crypto.randomBytes(32).toString('base64url');
    match.opponentInviteHash = hashToken(opponentInviteToken);
  } else {
    delete match.opponentInviteHash;
  }

  let code;
  do {
    code = crypto.randomBytes(4).toString('hex').toUpperCase();
  } while (db.rooms.some((room) => room.code === code));
  const createdAt = new Date().toISOString();
  const ownerToken = crypto.randomBytes(32).toString('base64url');
  const creator = { id: uid('mem'), name: creatorName, joinedAt: createdAt, voiceActive: false };
  const room = {
    code,
    name,
    playerCount,
    formation: formation || DEFAULT_FORMATIONS[playerCount],
    rosterSource: 'manual',
    matchId: match.id,
    matchSide: isHomeTeam ? 'home' : 'away',
    createdAt,
    creatorId: creator.id,
    ownerTokenHash: hashToken(ownerToken),
    members: [creator],
    players: [],
    messages: [],
    signals: [],
    signalSeq: 0,
  };
  db.rooms.push(room);
  write(db);
  res.status(201).json({
    room: roomView(db, room, ownerToken),
    memberId: creator.id,
    ownerToken,
    ...(opponentInviteToken ? { opponentInviteToken } : {}),
    match: matchView(db, match),
  });
});

/* ---------- Participants ---------- */
app.post('/api/matches/:id/participants', (req, res) => {
  const name = clean(req.body.name, 60);
  const position = clean(req.body.position, 40) || 'Polyvalent';
  if (!name) return bad(res, 'Le prénom est obligatoire.');
  const db = read();
  const match = db.matches.find((m) => m.id === req.params.id);
  if (!match) return notFound(res);
  if (match.participants.length >= match.maxPlayers) return bad(res, 'Le match est complet !');
  if (match.participants.some((p) => p.name.toLowerCase() === name.toLowerCase())) return bad(res, 'Ce joueur est déjà inscrit.');
  const participant = {
    id: uid('p'),
    name,
    position,
    paid: false,
    amount: 0,
    method: '',
    paidAt: null,
    votes: 0,
  };
  match.participants.push(participant);
  write(db);
  res.status(201).json(participant);
});

app.patch('/api/matches/:id/participants/:pid', (req, res) => {
  const db = read();
  const match = db.matches.find((m) => m.id === req.params.id);
  if (!match) return notFound(res);
  const p = match.participants.find((x) => x.id === req.params.pid);
  if (!p) return notFound(res);
  if (req.body.name !== undefined) p.name = clean(req.body.name, 60) || p.name;
  if (req.body.position !== undefined) p.position = clean(req.body.position, 40) || p.position;
  if (req.body.paid !== undefined) {
    p.paid = Boolean(req.body.paid);
    if (p.paid) {
      p.amount = req.body.amount !== undefined ? Math.max(0, Number(req.body.amount) || 0) : p.amount || match.price;
      p.method = clean(req.body.method, 40) || p.method || 'Espèces';
      p.paidAt = new Date().toISOString();
    } else {
      p.amount = 0;
      p.method = '';
      p.paidAt = null;
    }
  }
  write(db);
  res.json(p);
});

app.delete('/api/matches/:id/participants/:pid', (req, res) => {
  const db = read();
  const match = db.matches.find((m) => m.id === req.params.id);
  if (!match) return notFound(res);
  const i = match.participants.findIndex((x) => x.id === req.params.pid);
  if (i === -1) return notFound(res);
  match.participants.splice(i, 1);
  write(db);
  res.json({ ok: true });
});

app.post('/api/matches/:id/participants/:pid/vote', (req, res) => {
  const db = read();
  const match = db.matches.find((m) => m.id === req.params.id);
  if (!match) return notFound(res);
  const p = match.participants.find((x) => x.id === req.params.pid);
  if (!p) return notFound(res);
  p.votes = (p.votes || 0) + 1;
  write(db);
  res.json(p);
});

/* ---------- Blog posts ---------- */
app.get('/api/posts', (_req, res) => {
  const db = read();
  const posts = [...db.posts]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map((p) => postView(p, clean(_req.query.visitorId, 80)));
  res.json(posts);
});

app.post('/api/posts', (req, res) => {
  const title = clean(req.body.title, 140);
  const content = clean(req.body.content, 6000);
  const author = clean(req.body.author, 60) || 'Anonyme';
  const tag = clean(req.body.tag, 30) || 'Général';
  if (!title || !content) return bad(res, 'Titre et contenu sont obligatoires.');
  let image = '';
  if (req.body.imageData) {
    if (typeof req.body.imageData !== 'string') return bad(res, 'Image invalide.');
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(req.body.imageData);
    if (!match) return bad(res, 'Image invalide. Choisis une image JPEG, PNG ou WebP.');
    const [, mime, encoded] = match;
    const bytes = Buffer.from(encoded, 'base64');
    const hasValidSignature = mime === 'png'
      ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : mime === 'jpeg'
        ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!bytes.length || bytes.length > MAX_POST_IMAGE_BYTES || encoded !== bytes.toString('base64') || !hasValidSignature) {
      return bad(res, 'Image invalide ou trop lourde (800 Ko maximum).');
    }
    const extension = mime === 'jpeg' ? 'jpg' : mime;
    const filename = `${uid('post')}.${extension}`;
    const uploadDirectory = path.join(__dirname, 'data', 'uploads');
    fs.mkdirSync(uploadDirectory, { recursive: true });
    fs.writeFileSync(path.join(uploadDirectory, filename), bytes, { flag: 'wx' });
    image = `/uploads/${filename}`;
  }
  const post = {
    id: uid('a'),
    title,
    author,
    tag,
    content,
    image,
    createdAt: new Date().toISOString(),
    comments: [],
    likedBy: [],
  };
  const db = read();
  db.posts.push(post);
  write(db);
  res.status(201).json(postView(post, ''));
});

app.get('/api/posts/:id', (req, res) => {
  const db = read();
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post) return notFound(res);
  res.json(postView(post, clean(req.query.visitorId, 80)));
});

app.post('/api/posts/:id/like', (req, res) => {
  const visitorId = clean(req.body?.visitorId, 80);
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(visitorId)) return bad(res, 'Identifiant de lecteur invalide.');
  const db = read();
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post) return notFound(res);
  post.likedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
  const index = post.likedBy.indexOf(visitorId);
  const liked = index === -1;
  if (liked) post.likedBy.push(visitorId);
  else post.likedBy.splice(index, 1);
  write(db);
  res.json({ liked, likesCount: post.likedBy.length });
});

app.delete('/api/posts/:id', (req, res) => {
  const db = read();
  const i = db.posts.findIndex((p) => p.id === req.params.id);
  if (i === -1) return notFound(res);
  const upload = /^\/uploads\/(post_[A-Za-z0-9_-]+\.(?:jpg|png|webp))$/.exec(db.posts[i].image || '');
  if (upload) {
    const imagePath = path.join(__dirname, 'data', 'uploads', upload[1]);
    if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);
  }
  db.posts.splice(i, 1);
  write(db);
  res.json({ ok: true });
});

app.post('/api/posts/:id/comments', (req, res) => {
  const text = clean(req.body.text, 800);
  const author = clean(req.body.author, 60) || 'Anonyme';
  if (!text) return bad(res, 'Le commentaire est vide.');
  const db = read();
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post) return notFound(res);
  const comment = { id: uid('c'), author, text, createdAt: new Date().toISOString() };
  post.comments = post.comments || [];
  post.comments.push(comment);
  write(db);
  res.status(201).json(comment);
});

/* ---------- Optional accounts ---------- */
app.post('/api/auth/register', async (req, res) => {
  const username = clean(req.body?.username, 32);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^[A-Za-z0-9_-]{3,32}$/.test(username)) return bad(res, 'Nom utilisateur invalide.');
  if (password.length < 8 || password.length > 128) return bad(res, 'Le mot de passe doit contenir entre 8 et 128 caractères.');

  if (read().users.some((user) => user.username.toLowerCase() === username.toLowerCase())) {
    return res.status(409).json({ error: 'Ce nom utilisateur est déjà utilisé.' });
  }
  try {
    const salt = crypto.randomBytes(16);
    const passwordHash = await scrypt(password, salt, 64);
    const user = {
      id: uid('u'),
      username,
      salt: salt.toString('hex'),
      passwordHash: passwordHash.toString('hex'),
      createdAt: new Date().toISOString(),
    };
    const token = crypto.randomBytes(32).toString('base64url');
    const db = read();
    if (db.users.some((existing) => existing.username.toLowerCase() === username.toLowerCase())) {
      return res.status(409).json({ error: 'Ce nom utilisateur est déjà utilisé.' });
    }
    db.users.push(user);
    db.authTokens.push({ tokenHash: hashToken(token), userId: user.id, createdAt: new Date().toISOString() });
    write(db);
    res.status(201).json({ token, user: publicUser(user) });
  } catch {
    res.status(500).json({ error: 'Impossible de créer le compte.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const username = clean(req.body?.username, 32);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password || password.length > 128) return bad(res, 'Identifiants invalides.');
  const db = read();
  const user = db.users.find((item) => item.username.toLowerCase() === username.toLowerCase());
  if (!user) return res.status(401).json({ error: 'Nom utilisateur ou mot de passe incorrect.' });
  try {
    const actual = await scrypt(password, Buffer.from(user.salt, 'hex'), 64);
    const expected = Buffer.from(user.passwordHash, 'hex');
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
      return res.status(401).json({ error: 'Nom utilisateur ou mot de passe incorrect.' });
    }
    const token = crypto.randomBytes(32).toString('base64url');
    db.authTokens.push({ tokenHash: hashToken(token), userId: user.id, createdAt: new Date().toISOString() });
    write(db);
    res.json({ token, user: publicUser(user) });
  } catch {
    res.status(500).json({ error: 'Impossible de se connecter.' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const match = /^Bearer\s+([A-Za-z0-9_-]+)$/i.exec(req.get('authorization') || '');
  if (!match) return res.status(401).json({ error: 'Authentification requise.' });
  const db = read();
  const tokenRecord = db.authTokens.find((item) => item.tokenHash === hashToken(match[1]));
  const user = tokenRecord && db.users.find((item) => item.id === tokenRecord.userId);
  if (!user) return res.status(401).json({ error: 'Session invalide.' });
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const match = /^Bearer\s+([A-Za-z0-9_-]+)$/i.exec(req.get('authorization') || '');
  if (match) {
    const db = read();
    const tokenHash = hashToken(match[1]);
    db.authTokens = db.authTokens.filter((item) => item.tokenHash !== tokenHash);
    write(db);
  }
  res.json({ ok: true });
});

/* ---------- Profiles, friends and private chats ---------- */
app.patch('/api/profile', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const displayName = clean(req.body?.displayName, 60);
  const bio = clean(req.body?.bio, 280);
  if (!displayName) return bad(res, 'Le nom du profil est obligatoire.');
  user.displayName = displayName;
  user.bio = bio;
  write(db);
  res.json({ user: publicUser(user) });
});

app.get('/api/social/search', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const query = clean(req.query.q, 32).toLowerCase();
  if (query.length < 2) return res.json([]);
  const results = db.users
    .filter((candidate) => candidate.id !== user.id
      && `${candidate.username} ${candidate.displayName || ''}`.toLowerCase().includes(query))
    .slice(0, 12)
    .map(publicUser);
  res.json(results);
});

app.get('/api/social/friends', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const userById = (id) => db.users.find((candidate) => candidate.id === id);
  const relationships = db.friendships;
  const friends = relationships
    .filter((item) => item.status === 'accepted' && (item.fromUserId === user.id || item.toUserId === user.id))
    .map((item) => publicUser(userById(item.fromUserId === user.id ? item.toUserId : item.fromUserId) || {}))
    .filter((friend) => friend.id);
  const incoming = relationships
    .filter((item) => item.status === 'pending' && item.toUserId === user.id)
    .map((item) => ({ id: item.id, user: publicUser(userById(item.fromUserId) || {}), createdAt: item.createdAt }))
    .filter((item) => item.user.id);
  const outgoing = relationships
    .filter((item) => item.status === 'pending' && item.fromUserId === user.id)
    .map((item) => ({ id: item.id, user: publicUser(userById(item.toUserId) || {}), createdAt: item.createdAt }))
    .filter((item) => item.user.id);
  res.json({ friends, incoming, outgoing });
});

app.post('/api/social/friend-requests', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const targetId = clean(req.body?.userId, 80);
  const target = db.users.find((candidate) => candidate.id === targetId);
  if (!target || target.id === user.id) return bad(res, 'Ce joueur ne peut pas recevoir cette invitation.');
  const existing = db.friendships.find((item) =>
    (item.fromUserId === user.id && item.toUserId === target.id)
    || (item.fromUserId === target.id && item.toUserId === user.id));
  if (existing?.status === 'accepted') return res.status(409).json({ error: 'Vous êtes déjà amis.' });
  if (existing?.status === 'pending' && existing.fromUserId === user.id) return res.status(409).json({ error: 'Invitation déjà envoyée.' });
  if (existing?.status === 'pending') return res.status(409).json({ error: 'Cette personne vous a déjà envoyé une invitation.' });
  const request = { id: uid('f'), fromUserId: user.id, toUserId: target.id, status: 'pending', createdAt: new Date().toISOString() };
  db.friendships.push(request);
  write(db);
  res.status(201).json({ id: request.id, user: publicUser(target), createdAt: request.createdAt });
});

app.patch('/api/social/friend-requests/:id', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const request = db.friendships.find((item) => item.id === req.params.id && item.toUserId === user.id && item.status === 'pending');
  if (!request) return notFound(res);
  const action = req.body?.action;
  if (!['accept', 'reject'].includes(action)) return bad(res, 'Action invalide.');
  if (action === 'reject') db.friendships = db.friendships.filter((item) => item.id !== request.id);
  else {
    request.status = 'accepted';
    request.acceptedAt = new Date().toISOString();
  }
  write(db);
  res.json({ ok: true, status: action === 'accept' ? 'accepted' : 'rejected' });
});

app.delete('/api/social/friends/:userId', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const friendId = clean(req.params.userId, 80);
  const index = db.friendships.findIndex((item) => item.status === 'accepted'
    && ((item.fromUserId === user.id && item.toUserId === friendId)
      || (item.fromUserId === friendId && item.toUserId === user.id)));
  if (index === -1) return notFound(res);
  db.friendships.splice(index, 1);
  write(db);
  res.json({ ok: true });
});

app.get('/api/chats', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const conversations = db.conversations
    .filter((item) => item.memberIds?.includes(user.id))
    .map((item) => {
      const peerId = item.memberIds.find((id) => id !== user.id);
      const peer = db.users.find((candidate) => candidate.id === peerId);
      const messages = Array.isArray(item.messages) ? item.messages : [];
      return peer ? {
        id: item.id,
        peer: publicUser(peer),
        lastMessage: messages[messages.length - 1] || null,
        updatedAt: item.updatedAt || item.createdAt,
      } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  res.json(conversations);
});

app.post('/api/chats', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const peerId = clean(req.body?.userId, 80);
  const areFriends = db.friendships.some((item) => item.status === 'accepted'
    && ((item.fromUserId === user.id && item.toUserId === peerId)
      || (item.fromUserId === peerId && item.toUserId === user.id)));
  const peer = db.users.find((candidate) => candidate.id === peerId);
  if (!peer || !areFriends) return bad(res, 'Ajoute ce joueur à tes amis avant de démarrer un chat.');
  let conversation = db.conversations.find((item) =>
    item.memberIds?.length === 2 && item.memberIds.includes(user.id) && item.memberIds.includes(peer.id));
  if (!conversation) {
    conversation = { id: uid('chat'), memberIds: [user.id, peer.id], messages: [], createdAt: new Date().toISOString() };
    db.conversations.push(conversation);
    write(db);
  }
  res.status(200).json({ id: conversation.id, peer: publicUser(peer) });
});

app.get('/api/chats/:id', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.memberIds?.includes(user.id));
  if (!conversation) return notFound(res);
  const peer = db.users.find((candidate) => candidate.id === conversation.memberIds.find((id) => id !== user.id));
  if (!peer) return notFound(res);
  res.json({ id: conversation.id, peer: publicUser(peer), messages: conversation.messages || [] });
});

app.post('/api/chats/:id/messages', (req, res) => {
  const db = read();
  const user = requireAuthenticatedUser(req, res, db);
  if (!user) return;
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.memberIds?.includes(user.id));
  if (!conversation) return notFound(res);
  const peerId = conversation.memberIds.find((id) => id !== user.id);
  const areFriends = db.friendships.some((item) => item.status === 'accepted'
    && ((item.fromUserId === user.id && item.toUserId === peerId)
      || (item.fromUserId === peerId && item.toUserId === user.id)));
  if (!areFriends) return res.status(403).json({ error: 'Vous devez être amis pour envoyer un message.' });
  const text = clean(req.body?.text, 1500);
  if (!text) return bad(res, 'Le message est vide.');
  const message = {
    id: uid('msg'),
    authorId: user.id,
    author: user.displayName || user.username,
    text,
    createdAt: new Date().toISOString(),
  };
  conversation.messages = Array.isArray(conversation.messages) ? conversation.messages : [];
  conversation.messages.push(message);
  if (conversation.messages.length > 500) conversation.messages.splice(0, conversation.messages.length - 500);
  conversation.updatedAt = message.createdAt;
  write(db);
  res.status(201).json(message);
});

/* ---------- Team rooms ---------- */
app.post('/api/rooms', (req, res) => {
  const name = clean(req.body?.name, 80);
  const creatorName = clean(req.body?.creatorName, 60);
  const { playerCount, rosterSource } = req.body || {};
  const formation = req.body?.formation;
  const matchId = clean(req.body?.matchId, 80);
  const matchAt = req.body?.matchAt;
  if (!name || !creatorName) return bad(res, 'Le nom du groupe et du créateur sont obligatoires.');
  if (!validPlayerCount(playerCount)) return bad(res, 'Le nombre de joueurs doit être compris entre 7 et 11.');
  if (formation !== undefined && (typeof formation !== 'string' || !VALID_FORMATIONS[playerCount].includes(formation))) {
    return bad(res, 'Formation invalide pour ce format de match.');
  }
  if (matchAt !== undefined && (typeof matchAt !== 'string' || !Number.isFinite(Date.parse(matchAt)))) {
    return bad(res, 'Date et heure du match invalides.');
  }
  if (!['match', 'manual'].includes(rosterSource)) return bad(res, 'Source de roster invalide.');

  const db = read();
  let match = null;
  if (rosterSource === 'match' && matchId) {
    match = db.matches.find((item) => item.id === matchId);
    if (!match) return bad(res, 'Match introuvable pour cette source de roster.');
  }
  if (rosterSource === 'match' && !match) return bad(res, 'Choisis le match à importer.');
  const hasLinkedMatchDate = Boolean(match && isValidDateString(match.date));
  if (!hasLinkedMatchDate && !matchAt) return bad(res, 'Indique la date et l’heure du match.');
  let code;
  do {
    code = crypto.randomBytes(4).toString('hex').toUpperCase();
  } while (db.rooms.some((room) => room.code === code));
  const createdAt = new Date().toISOString();
  const ownerToken = crypto.randomBytes(32).toString('base64url');
  const creator = { id: uid('mem'), name: creatorName, joinedAt: createdAt, voiceActive: false };
  const players = rosterSource === 'match'
    ? (match.participants || []).slice(0, playerCount).map((participant) => ({
      id: uid('rp'),
      name: clean(participant.name, 60),
      position: clean(participant.position, 40),
      number: validJerseyNumber(participant.number) ? participant.number : null,
      paid: participant.paid === true,
      x: null,
      y: null,
      onPitch: false,
      sourceId: participant.id,
    }))
    : [];
  const room = {
    code,
    name,
    playerCount,
    formation: formation || DEFAULT_FORMATIONS[playerCount],
    rosterSource,
    ...(matchAt ? { matchAt } : {}),
    ...(match ? { matchId: match.id } : {}),
    createdAt,
    creatorId: creator.id,
    ownerTokenHash: hashToken(ownerToken),
    members: [creator],
    players,
    messages: [],
    signals: [],
    signalSeq: 0,
  };
  db.rooms.push(room);
  write(db);
  res.status(201).json({ room: roomView(db, room, ownerToken), memberId: creator.id, ownerToken });
});

app.post('/api/rooms/:code/join', (req, res) => {
  const name = clean(req.body?.name, 60);
  if (!name) return bad(res, 'Le nom est obligatoire.');
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  room.members = Array.isArray(room.members) ? room.members : [];
  if (room.members.length >= MAX_ROOM_MEMBERS) return bad(res, 'Ce groupe est complet.');
  if (room.members.some((member) => member.name.toLowerCase() === name.toLowerCase())) {
    return bad(res, 'Un membre porte déjà ce nom dans le groupe.');
  }
  const member = { id: uid('mem'), name, joinedAt: new Date().toISOString(), voiceActive: false };
  room.members.push(member);
  write(db);
  res.status(201).json({ room: roomView(db, room), memberId: member.id });
});

app.get('/api/rooms/:code', (req, res) => {
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  res.json(roomView(db, room, clean(req.get('x-room-owner'), 100)));
});

app.post('/api/rooms/:code/claim', (req, res) => {
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  if (room.ownerTokenHash) return bad(res, 'Cette équipe possède déjà un créateur.');

  const memberId = clean(req.body?.memberId, 80);
  const firstMember = (room.members || [])[0];
  if (!memberId || !firstMember || firstMember.id !== memberId) {
    return bad(res, 'Seul le premier membre peut reprendre cette équipe.');
  }

  const ownerToken = crypto.randomBytes(32).toString('hex');
  room.ownerTokenHash = hashToken(ownerToken);
  room.members = Array.isArray(room.members) ? room.members : [];
  write(db);
  res.json({ ownerToken, room: roomView(db, room, ownerToken) });
});

app.patch('/api/rooms/:code', (req, res) => {
  const hasName = req.body?.name !== undefined;
  const hasMatchAt = req.body?.matchAt !== undefined;
  const name = hasName ? clean(req.body.name, 80) : '';
  if ((hasName && !name)
    || (hasMatchAt && (typeof req.body.matchAt !== 'string' || !Number.isFinite(Date.parse(req.body.matchAt))))
    || (!hasName && !hasMatchAt)) {
    return bad(res, 'Informations de l’équipe invalides.');
  }
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  if (!requireRoomOwner(req, res, room)) return;
  if (hasMatchAt && room.matchId && isValidDateString(db.matches.find((match) => match.id === room.matchId)?.date)) {
    return bad(res, 'La date de cette équipe est liée au match importé. Modifie le match pour la changer.');
  }
  if (hasName) room.name = name;
  if (hasMatchAt) room.matchAt = req.body.matchAt;
  write(db);
  res.json(roomView(db, room, req.body.ownerToken));
});

app.patch('/api/rooms/:code/contribution', (req, res) => {
  const totalAmount = req.body?.totalAmount;
  if (!Number.isSafeInteger(totalAmount) || totalAmount < 0 || totalAmount > 1000000000) {
    return bad(res, 'La cotisation totale doit être un montant entier entre 0 et 1 000 000 000 FCFA.');
  }
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  if (!requireRoomOwner(req, res, room)) return;
  room.teamContributionTotal = totalAmount;
  write(db);
  res.json(roomView(db, room, req.body.ownerToken));
});

app.post('/api/rooms/:code/messages', (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const audioData = typeof req.body?.audioData === 'string' ? req.body.audioData.trim() : '';
  if (text.length > 2000) return bad(res, 'Le message texte est trop long.');
  if (!text && !audioData) return bad(res, 'Le message doit contenir du texte ou une note vocale.');
  if (audioData) {
    const encoded = audioData.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '');
    if (encoded.length > Math.ceil(MAX_VOICE_BYTES * 4 / 3) + 4
      || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)
      || Buffer.from(encoded, 'base64').length > MAX_VOICE_BYTES) {
      return bad(res, 'La note vocale est invalide ou trop volumineuse (256 Ko maximum).');
    }
  }
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  const member = requireMember(req, res, room);
  if (!member) return;
  const message = {
    id: uid('msg'),
    memberId: member.id,
    author: member.name,
    ...(text ? { text } : {}),
    ...(audioData ? { audioData } : {}),
    createdAt: new Date().toISOString(),
  };
  room.messages = Array.isArray(room.messages) ? room.messages : [];
  room.messages.push(message);
  write(db);
  res.status(201).json(message);
});

app.post('/api/rooms/:code/players', (req, res) => {
  const name = clean(req.body?.name, 60);
  const position = clean(req.body?.position, 40);
  const number = req.body?.number === undefined ? null : req.body.number;
  const hasX = req.body?.x !== undefined;
  const hasY = req.body?.y !== undefined;
  const placing = hasX && hasY && Number.isFinite(req.body.x) && Number.isFinite(req.body.y)
    && req.body.x >= 0 && req.body.x <= 100 && req.body.y >= 0 && req.body.y <= 100;
  if ((hasX || hasY) && !placing) return bad(res, 'Fournissez deux coordonnées comprises entre 0 et 100.');
  if (!name) return bad(res, 'Le nom du joueur est obligatoire.');
  if (number !== null && !validJerseyNumber(number)) return bad(res, 'Le numéro doit être un entier entre 1 et 99.');
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  if (!requireRoomOwner(req, res, room)) return;
  room.players = Array.isArray(room.players) ? room.players : [];
  if (placing && placedPlayers(room).length >= room.playerCount) {
    return bad(res, 'La composition sur le terrain est complète.');
  }
  if (room.players.length >= 40) return bad(res, 'Le roster est complet.');
  if (room.players.some((player) => player.name.toLowerCase() === name.toLowerCase())) {
    return bad(res, 'Ce joueur est déjà dans le roster.');
  }
  if (number !== null && room.players.some((player) => player.number === number)) {
    return bad(res, 'Ce numéro est déjà attribué à un joueur de l’équipe.');
  }
  const player = {
    id: uid('rp'),
    name,
    position,
    number,
    x: placing ? req.body.x : null,
    y: placing ? req.body.y : null,
    onPitch: placing,
    createdAt: new Date().toISOString(),
  };
  room.players.push(player);
  write(db);
  res.status(201).json(player);
});

app.patch('/api/rooms/:code/players/:playerId', (req, res) => {
  const x = req.body?.x;
  const y = req.body?.y;
  const hasX = x !== undefined;
  const hasY = y !== undefined;
  const hasCoordinates = hasX || hasY;
  const clearing = x === null && y === null;
  const positioning = Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 100 && y >= 0 && y <= 100;
  const hasName = req.body?.name !== undefined;
  const hasPosition = req.body?.position !== undefined;
  const hasNumber = req.body?.number !== undefined;
  const hasPaid = req.body?.paid !== undefined;
  const hasContributionAmount = req.body?.contributionAmount !== undefined;
  const name = hasName && typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const position = hasPosition && typeof req.body.position === 'string' ? req.body.position.trim() : '';
  const number = req.body?.number;
  const contributionAmount = req.body?.contributionAmount;
  if (hasCoordinates && !clearing && !positioning) {
    return bad(res, 'Les coordonnées doivent être comprises entre 0 et 100.');
  }
  if (hasName && (!name || name.length > 60)) return bad(res, 'Le nom du joueur doit contenir entre 1 et 60 caractères.');
  if (hasPosition && (typeof req.body.position !== 'string' || position.length > 40)) {
    return bad(res, 'Le poste ne peut pas dépasser 40 caractères.');
  }
  if (hasNumber && number !== null && !validJerseyNumber(number)) return bad(res, 'Le numéro doit être un entier entre 1 et 99.');
  if (hasPaid && typeof req.body.paid !== 'boolean') return bad(res, 'État de cotisation invalide.');
  if (hasContributionAmount && (!Number.isSafeInteger(contributionAmount) || contributionAmount < 0 || contributionAmount > 1000000000)) {
    return bad(res, 'Le montant versé doit être un entier entre 0 et 1 000 000 000 FCFA.');
  }
  if (!hasCoordinates && !hasName && !hasPosition && !hasNumber && !hasPaid && !hasContributionAmount) {
    return bad(res, 'Aucune modification fournie.');
  }
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  if (!requireRoomOwner(req, res, room)) return;
  const player = (room.players || []).find((item) => item.id === req.params.playerId);
  if (!player) return notFound(res);
  if (hasPaid || hasContributionAmount) {
    const target = teamContributionTarget(room);
    const collected = teamContributionCollected(room);
    const currentAmount = playerContributionAmount(room, player);
    let updatedAmount = currentAmount;
    if (hasContributionAmount) {
      updatedAmount = contributionAmount;
    } else if (req.body.paid) {
      if (!target) return bad(res, 'Le capitaine doit d’abord définir la cotisation totale.');
      if (currentAmount === 0) {
        const remaining = Math.max(0, target - collected);
        if (remaining === 0) return bad(res, 'La cotisation totale est atteinte. Les versements sont fermés.');
        updatedAmount = Math.min(Math.ceil(target / (room.players || []).length), remaining);
      }
    } else {
      updatedAmount = 0;
    }

    if (updatedAmount > currentAmount && collected >= target) {
      return bad(res, 'La cotisation totale est atteinte. Les versements sont fermés.');
    }
    if (updatedAmount > currentAmount && !target) {
      return bad(res, 'Le capitaine doit d’abord définir la cotisation totale.');
    }
    if (updatedAmount > currentAmount && collected - currentAmount + updatedAmount > target) {
      return bad(res, `Le montant dépasse le reste à cotiser (${Math.max(0, target - collected + currentAmount)} FCFA).`);
    }
    player.contributionAmount = updatedAmount;
    player.paid = updatedAmount > 0;
  }
  if (hasName && (room.players || []).some((item) => item.id !== player.id && item.name.toLowerCase() === name.toLowerCase())) {
    return bad(res, 'Ce joueur est déjà dans le roster.');
  }
  if (hasNumber && number !== null && (room.players || []).some((item) => item.id !== player.id && item.number === number)) {
    return bad(res, 'Ce numéro est déjà attribué à un joueur de l’équipe.');
  }
  const alreadyPlaced = isPlayerPlaced(player);
  if (positioning && !alreadyPlaced && placedPlayers(room).length >= room.playerCount) {
    return bad(res, 'La composition sur le terrain est complète.');
  }
  if (hasCoordinates && clearing) {
    player.x = null;
    player.y = null;
    player.onPitch = false;
  } else if (positioning) {
    player.x = x;
    player.y = y;
    player.onPitch = true;
  }
  if (hasName) player.name = name;
  if (hasPosition) player.position = position;
  if (hasNumber) player.number = number;
  write(db);
  res.json(player);
});

app.delete('/api/rooms/:code/players/:playerId', (req, res) => {
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  if (!requireRoomOwner(req, res, room)) return;
  room.players = Array.isArray(room.players) ? room.players : [];
  const index = room.players.findIndex((player) => player.id === req.params.playerId);
  if (index === -1) return notFound(res);
  room.players.splice(index, 1);
  write(db);
  res.json({ ok: true });
});

app.patch('/api/rooms/:code/lineup', (req, res) => {
  const hasPlayerCount = req.body?.playerCount !== undefined;
  const hasCoach = req.body?.coach !== undefined;
  const hasFormation = req.body?.formation !== undefined;
  const hasPositions = req.body?.positions !== undefined;
  const coach = typeof req.body?.coach === 'string' ? req.body.coach.trim() : '';
  if ((hasPlayerCount && !validPlayerCount(req.body.playerCount))
    || (hasCoach && req.body.coach !== null && (typeof req.body.coach !== 'string' || coach.length > 60))
    || (hasFormation && typeof req.body.formation !== 'string')
    || (hasPositions && (!Array.isArray(req.body.positions) || req.body.positions.length > 11
      || req.body.positions.some((item) => !item || typeof item.playerId !== 'string'
        || !Number.isFinite(item.x) || item.x < 0 || item.x > 100
        || !Number.isFinite(item.y) || item.y < 0 || item.y > 100)
      || new Set(req.body.positions.map((item) => item?.playerId)).size !== req.body.positions.length))
    || (!hasPlayerCount && !hasCoach && !hasFormation && !hasPositions)) {
    return bad(res, 'Paramètres de composition invalides.');
  }
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  if (!requireRoomOwner(req, res, room)) return;
  const playerCount = hasPlayerCount ? req.body.playerCount : room.playerCount;
  const defaultFormation = DEFAULT_FORMATIONS[playerCount];
  const formation = hasFormation
    ? req.body.formation
    : hasPlayerCount && playerCount !== room.playerCount
      ? defaultFormation
      : room.formation || defaultFormation;
  if (!VALID_FORMATIONS[playerCount]?.includes(formation)) {
    return bad(res, 'Formation invalide pour ce format de match.');
  }
  if (placedPlayers(room).length > playerCount) {
    return bad(res, 'Le nombre de joueurs ne peut pas être inférieur aux joueurs déjà placés sur le terrain.');
  }
  if (hasPositions) {
    const placed = placedPlayers(room);
    const placedIds = new Set(placed.map((player) => player.id));
    if (req.body.positions.length !== placed.length
      || req.body.positions.some((position) => !placedIds.has(position.playerId))) {
      return bad(res, 'Les positions fournies ne correspondent pas aux joueurs placés.');
    }
    for (const position of req.body.positions) {
      const player = room.players.find((item) => item.id === position.playerId);
      player.x = position.x;
      player.y = position.y;
      player.onPitch = true;
    }
  }
  if (hasPlayerCount) room.playerCount = playerCount;
  if (hasCoach) room.coach = req.body.coach === null ? '' : coach;
  room.formation = formation;
  write(db);
  res.json(roomView(db, room, req.body.ownerToken));
});

app.patch('/api/rooms/:code/voice', (req, res) => {
  if (typeof req.body?.active !== 'boolean') return bad(res, 'État vocal invalide.');
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  const member = requireMember(req, res, room);
  if (!member) return;
  member.voiceActive = req.body.active;
  member.voiceUpdatedAt = new Date().toISOString();
  write(db);
  res.json(roomView(db, room));
});

app.get('/api/rooms/:code/signals', (req, res) => {
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  if (!roomMember(room, clean(req.query.memberId, 80))) return res.status(403).json({ error: 'Membre invalide.' });
  const after = req.query.after === undefined ? 0 : Number(req.query.after);
  if (!Number.isSafeInteger(after) || after < 0) return bad(res, 'Séquence de signal invalide.');
  room.signals = Array.isArray(room.signals) ? room.signals : [];
  const seq = room.signals.reduce((highest, signal) => Math.max(highest, signal.seq || 0), room.signalSeq || 0);
  res.json({
    signals: room.signals.filter((signal) => signal.seq > after),
    seq,
  });
});

app.post('/api/rooms/:code/signals', (req, res) => {
  const to = clean(req.body?.to, 80);
  const type = req.body?.type;
  if (!to || !['offer', 'answer', 'candidate', 'hangup'].includes(type)) {
    return bad(res, 'Destinataire ou type de signal invalide.');
  }
  let data;
  try {
    data = req.body?.data;
    if (data === undefined || Buffer.byteLength(JSON.stringify(data)) > 64 * 1024) {
      return bad(res, 'Données de signal invalides ou trop volumineuses.');
    }
  } catch {
    return bad(res, 'Données de signal invalides.');
  }
  const db = read();
  const room = getRoom(db, req.params.code);
  if (!room) return notFound(res);
  const member = requireMember(req, res, room);
  if (!member) return;
  if (!roomMember(room, to)) return bad(res, 'Destinataire absent du groupe.');
  room.signals = Array.isArray(room.signals) ? room.signals : [];
  room.signalSeq = room.signals.reduce((highest, signal) => Math.max(highest, signal.seq || 0), room.signalSeq || 0) + 1;
  room.signals.push({
    seq: room.signalSeq,
    from: member.id,
    to,
    type,
    data,
    createdAt: new Date().toISOString(),
  });
  write(db);
  res.json({ ok: true });
});

/* ---------- Static frontend (production build) ---------- */
const dist = path.join(__dirname, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`⚽ Kickoff API prête sur http://localhost:${PORT}`);
});
