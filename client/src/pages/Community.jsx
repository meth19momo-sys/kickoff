import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDateTime } from '../api.js';
import Icon from '../components/Icon.jsx';

const TOKEN_KEY = 'kickoff-room-token';
const USER_KEY = 'kickoff-room-user';
const EMPTY_FRIENDS = { friends: [], incoming: [], outgoing: [] };

function readUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY)) || null;
  } catch {
    return null;
  }
}

function saveUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export default function Community() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(readUser);
  const [mode, setMode] = useState('login');
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [profile, setProfile] = useState({ displayName: '', bio: '' });
  const [tab, setTab] = useState('profile');
  const [friends, setFriends] = useState(EMPTY_FRIENDS);
  const [chats, setChats] = useState([]);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [activeChatId, setActiveChatId] = useState('');
  const [activeChat, setActiveChat] = useState(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const messageEndRef = useRef(null);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    setLoading(true);
    api.auth.me(token).then(({ user: current }) => {
      if (!active) return;
      setUser(current);
      setProfile({ displayName: current.displayName || current.username, bio: current.bio || '' });
      saveUser(current);
      return Promise.all([api.social.friends(token), api.social.chats(token)]).then(([friendData, chatData]) => {
        if (!active) return;
        setFriends(friendData);
        setChats(chatData);
      });
    }).catch((err) => {
      if (!active) return;
      setError(err.message);
      if (err.message.includes('Session invalide') || err.message.includes('Authentification requise')) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        setToken('');
        setUser(null);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!token || search.trim().length < 2) {
      setResults([]);
      return undefined;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      api.social.searchUsers(token, search.trim())
        .then((people) => { if (active) setResults(people); })
        .catch((err) => { if (active) setError(err.message); });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [token, search]);

  useEffect(() => {
    if (!token || !activeChatId) {
      setActiveChat(null);
      return undefined;
    }
    setActiveChat(null);
    let active = true;
    const loadChat = () => api.social.chat(token, activeChatId)
      .then((conversation) => { if (active) setActiveChat(conversation); })
      .catch((err) => { if (active) setError(err.message); });
    loadChat();
    const timer = window.setInterval(loadChat, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [token, activeChatId]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeChat?.messages?.length]);

  async function reloadSocial() {
    const [friendData, chatData] = await Promise.all([api.social.friends(token), api.social.chats(token)]);
    setFriends(friendData);
    setChats(chatData);
  }

  async function submitAuth(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const method = mode === 'register' ? api.auth.register : api.auth.login;
      const session = await method(credentials);
      localStorage.setItem(TOKEN_KEY, session.token);
      saveUser(session.user);
      setCredentials({ username: '', password: '' });
      setToken(session.token);
      setUser(session.user);
      setNotice('Bienvenue dans la communauté Kickoff.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api.auth.updateProfile(token, profile);
      setUser(result.user);
      saveUser(result.user);
      setNotice('Ton profil est à jour.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleFriendAction(action, requestId) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.social.respondFriendRequest(token, requestId, action);
      await reloadSocial();
      setNotice(action === 'accept' ? 'Vous êtes maintenant amis.' : 'Invitation refusée.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function addFriend(person) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.social.sendFriendRequest(token, person.id);
      await reloadSocial();
      setNotice(`Invitation envoyée à ${person.displayName || person.username}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeFriend(person) {
    setBusy(true);
    setError('');
    try {
      await api.social.removeFriend(token, person.id);
      await reloadSocial();
      setNotice(`${person.displayName || person.username} a été retiré de tes amis.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function openChat(person) {
    setBusy(true);
    setError('');
    try {
      const conversation = await api.social.openChat(token, person.id);
      await reloadSocial();
      setActiveChatId(conversation.id);
      setTab('chats');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (!activeChatId || !draft.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.social.sendChatMessage(token, activeChatId, draft.trim());
      setDraft('');
      await reloadSocial();
      const conversation = await api.social.chat(token, activeChatId);
      setActiveChat(conversation);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await api.auth.logout(token);
    } catch (err) {
      setError(err.message);
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      setToken('');
      setUser(null);
      setFriends(EMPTY_FRIENDS);
      setChats([]);
      setActiveChatId('');
      setActiveChat(null);
    }
  }

  if (!token) {
    return (
      <div className="community-page">
        <header className="community-hero">
          <span className="kicker">La communauté Kickoff</span>
          <h1>Le foot, c’est <em>ensemble.</em></h1>
          <p>Crée ton profil, retrouve tes amis et discute en privé. Les salles et leurs chats de groupe restent accessibles en invité.</p>
        </header>
        <section className="community-auth card">
          <div className="community-auth-tabs">
            <button type="button" className={mode === 'login' ? 'is-active' : ''} onClick={() => setMode('login')}>Connexion</button>
            <button type="button" className={mode === 'register' ? 'is-active' : ''} onClick={() => setMode('register')}>Créer un compte</button>
          </div>
          <form className="form" onSubmit={submitAuth}>
            <label>Pseudo
              <input value={credentials.username} onChange={(event) => setCredentials((current) => ({ ...current, username: event.target.value }))} minLength={3} maxLength={32} placeholder="Ex. Ameth2218" required />
            </label>
            <label>Mot de passe
              <input type="password" value={credentials.password} onChange={(event) => setCredentials((current) => ({ ...current, password: event.target.value }))} minLength={mode === 'register' ? 8 : undefined} maxLength={128} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required />
            </label>
            {mode === 'register' && <p className="muted community-auth-note">Le pseudo doit contenir 3 à 32 lettres, chiffres, tirets ou underscores.</p>}
            {error && <p className="error">{error}</p>}
            {notice && <p className="community-notice" role="status">{notice}</p>}
            <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? 'Un instant…' : mode === 'register' ? 'Créer mon profil' : 'Entrer dans la communauté'} <Icon name="arrowRight" size={17} /></button>
          </form>
          <Link className="community-guest-link" to="/rooms">Continuer sans compte dans les salles de groupe</Link>
        </section>
      </div>
    );
  }

  const activeTab = ['profile', 'friends', 'chats'].includes(tab) ? tab : 'profile';
  return (
    <div className="community-page">
      <header className="community-top">
        <div className="community-profile-heading">
          <span className="community-avatar">{(user?.displayName || user?.username || 'K').slice(0, 1).toUpperCase()}</span>
          <div><span className="kicker">Espace joueur</span><h1>{user?.displayName || user?.username}</h1><p>@{user?.username}</p></div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>Déconnexion</button>
      </header>

      <nav className="community-tabs" aria-label="Sections de la communauté">
        {[
          ['profile', 'Mon profil', 'spark'],
          ['friends', `Mes amis${friends.incoming.length ? ` · ${friends.incoming.length}` : ''}`, 'users'],
          ['chats', 'Mes chats', 'send'],
        ].map(([value, label, icon]) => (
          <button type="button" key={value} className={activeTab === value ? 'is-active' : ''} onClick={() => setTab(value)}>
            <Icon name={icon} size={17} /> {label}
          </button>
        ))}
      </nav>

      {error && <p className="error community-feedback">{error}</p>}
      {notice && <p className="community-notice community-feedback" role="status">{notice}</p>}
      {loading && <div className="empty">Chargement de ton espace…</div>}

      {!loading && activeTab === 'profile' && (
        <div className="community-profile-grid">
          <section className="community-profile-card">
            <span className="community-avatar community-avatar-large">{(user?.displayName || user?.username || 'K').slice(0, 1).toUpperCase()}</span>
            <span className="kicker">Joueur Kickoff</span>
            <h2>{user?.displayName || user?.username}</h2>
            <p className="community-handle">@{user?.username}</p>
            <p>{user?.bio || 'Ajoute une petite présentation pour que tes coéquipiers te connaissent.'}</p>
            <div className="community-profile-stats"><span><strong>{friends.friends.length}</strong> amis</span><span><strong>{chats.length}</strong> chats privés</span></div>
            <small>Membre depuis {formatDateTime(user?.createdAt)}</small>
          </section>
          <form className="card form community-profile-form" onSubmit={saveProfile}>
            <div><span className="kicker">Ton espace</span><h2>Modifier le profil</h2></div>
            <label>Nom affiché
              <input value={profile.displayName} onChange={(event) => setProfile((current) => ({ ...current, displayName: event.target.value }))} maxLength={60} required />
            </label>
            <label>À propos de toi
              <textarea rows="5" value={profile.bio} onChange={(event) => setProfile((current) => ({ ...current, bio: event.target.value }))} maxLength={280} placeholder="Ton poste, ton équipe, ta passion…" />
            </label>
            <button className="btn btn-primary" disabled={busy}>Enregistrer mon profil <Icon name="check" size={16} /></button>
          </form>
        </div>
      )}

      {!loading && activeTab === 'friends' && (
        <div className="community-friends-layout">
          <section className="card community-search">
            <div><span className="kicker">Nouvelles rencontres</span><h2>Trouver des joueurs</h2></div>
            <label>Rechercher par pseudo ou nom
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tape au moins 2 caractères…" maxLength={32} />
            </label>
            <div className="community-people-list">
              {results.map((person) => {
                const isFriend = friends.friends.some((friend) => friend.id === person.id);
                const isPending = friends.outgoing.some((request) => request.user.id === person.id);
                const isIncoming = friends.incoming.some((request) => request.user.id === person.id);
                return (
                  <article className="community-person" key={person.id}>
                    <span className="community-avatar">{(person.displayName || person.username).slice(0, 1).toUpperCase()}</span>
                    <div><strong>{person.displayName || person.username}</strong><small>@{person.username}{person.bio ? ` · ${person.bio}` : ''}</small></div>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy || isFriend || isPending || isIncoming} onClick={() => addFriend(person)}>
                      {isFriend ? 'Ami' : isPending ? 'Envoyée' : isIncoming ? 'Invitation reçue' : <><Icon name="plus" size={15} /> Ajouter</>}
                    </button>
                  </article>
                );
              })}
              {search.trim().length >= 2 && results.length === 0 && <p className="muted">Aucun joueur trouvé pour le moment.</p>}
              {search.trim().length < 2 && <p className="muted">Recherche un pseudo ou un nom affiché.</p>}
            </div>
          </section>
          <section className="community-friends-column">
            {friends.incoming.length > 0 && (
              <div className="card community-list-card">
                <span className="kicker">À traiter</span><h2>Invitations reçues</h2>
                {friends.incoming.map((request) => (
                  <article className="community-person" key={request.id}>
                    <span className="community-avatar">{(request.user.displayName || request.user.username).slice(0, 1).toUpperCase()}</span>
                    <div><strong>{request.user.displayName || request.user.username}</strong><small>@{request.user.username}</small></div>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => handleFriendAction('accept', request.id)}>Accepter</button>
                    <button type="button" className="community-icon-button" disabled={busy} onClick={() => handleFriendAction('reject', request.id)} aria-label="Refuser l’invitation"><Icon name="x" size={17} /></button>
                  </article>
                ))}
              </div>
            )}
            <div className="card community-list-card">
              <span className="kicker">Ton équipe</span><h2>Mes amis · {friends.friends.length}</h2>
              {friends.friends.map((friend) => (
                <article className="community-person" key={friend.id}>
                  <span className="community-avatar">{(friend.displayName || friend.username).slice(0, 1).toUpperCase()}</span>
                  <div><strong>{friend.displayName || friend.username}</strong><small>@{friend.username}{friend.bio ? ` · ${friend.bio}` : ''}</small></div>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => openChat(friend)}><Icon name="send" size={15} /> Chat</button>
                  <button type="button" className="community-icon-button" disabled={busy} onClick={() => removeFriend(friend)} aria-label={`Retirer ${friend.displayName || friend.username} des amis`}><Icon name="x" size={17} /></button>
                </article>
              ))}
              {friends.friends.length === 0 && <p className="muted">Tes amis apparaîtront ici quand vous aurez accepté vos invitations.</p>}
              {friends.outgoing.length > 0 && <div className="community-pending-list"><span className="kicker">Invitations envoyées</span>{friends.outgoing.map((request) => <p key={request.id}>En attente de {request.user.displayName || request.user.username}</p>)}</div>}
            </div>
          </section>
        </div>
      )}

      {!loading && activeTab === 'chats' && (
        <section className="community-chat-shell">
          <aside className="card community-chat-list">
            <div><span className="kicker">À deux, c’est mieux</span><h2>Messages privés</h2></div>
            {chats.map((chat) => (
              <button type="button" key={chat.id} className={`community-chat-preview ${activeChatId === chat.id ? 'is-active' : ''}`} onClick={() => setActiveChatId(chat.id)}>
                <span className="community-avatar">{(chat.peer.displayName || chat.peer.username).slice(0, 1).toUpperCase()}</span>
                <span><strong>{chat.peer.displayName || chat.peer.username}</strong><small>{chat.lastMessage?.text || 'Démarrer la conversation'}</small></span>
              </button>
            ))}
            {chats.length === 0 && <p className="muted">Ajoute un ami pour commencer un chat privé.</p>}
            <Link to="/rooms" className="community-group-link"><Icon name="users" size={16} /> Ouvrir les chats d’équipe</Link>
          </aside>
          <section className="card community-chat-window">
            {activeChat ? (
              <>
                <header className="community-chat-head">
                  <span className="community-avatar">{(activeChat.peer.displayName || activeChat.peer.username).slice(0, 1).toUpperCase()}</span>
                  <div><strong>{activeChat.peer.displayName || activeChat.peer.username}</strong><small>@{activeChat.peer.username}</small></div>
                </header>
                <div className="community-chat-messages" aria-live="polite">
                  {(activeChat.messages || []).map((message) => (
                    <article className={`community-message ${message.authorId === user?.id ? 'is-own' : ''}`} key={message.id}>
                      <p>{message.text}</p><small>{message.author} · {formatDateTime(message.createdAt)}</small>
                    </article>
                  ))}
                  {(activeChat.messages || []).length === 0 && <p className="muted community-chat-empty">Lance la conversation avec un petit mot sur le prochain match.</p>}
                  <div ref={messageEndRef} />
                </div>
                <form className="community-chat-compose" onSubmit={sendMessage}>
                  <textarea rows="2" maxLength={1500} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Écris à ton ami…" />
                  <button className="btn btn-primary" disabled={busy || !draft.trim()}><Icon name="send" size={16} /> Envoyer</button>
                </form>
              </>
            ) : (
              <div className="community-chat-empty"><span className="team-hub-ball"><Icon name="send" size={22} /></span><h2>Choisis un chat</h2><p>Ouvre une conversation depuis ta liste ou démarre un chat avec un ami.</p></div>
            )}
          </section>
        </section>
      )}
    </div>
  );
}
