const BLOG_VISITOR_KEY = 'kickoff-blog-visitor';

function blogVisitorId() {
  let visitorId = localStorage.getItem(BLOG_VISITOR_KEY);
  if (!visitorId) {
    visitorId = globalThis.crypto?.randomUUID?.() || `visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(BLOG_VISITOR_KEY, visitorId);
  }
  return visitorId;
}

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Une erreur est survenue');
  return data;
}

export const api = {
  stats: () => request('/api/stats'),
  matches: () => request('/api/matches'),
  match: (id) => request(`/api/matches/${id}`),
  createMatch: (body) => request('/api/matches', { method: 'POST', body }),
  createMatchTeam: (id, body) => request(`/api/matches/${encodeURIComponent(id)}/teams`, { method: 'POST', body }),
  updateMatch: (id, body) => request(`/api/matches/${id}`, { method: 'PATCH', body }),
  deleteMatch: (id, ownerToken) => request(`/api/matches/${id}`, {
    method: 'DELETE',
    headers: { 'X-Match-Owner': ownerToken },
  }),
  join: (id, body) => request(`/api/matches/${id}/participants`, { method: 'POST', body }),
  updateParticipant: (id, pid, body) => request(`/api/matches/${id}/participants/${pid}`, { method: 'PATCH', body }),
  removeParticipant: (id, pid) => request(`/api/matches/${id}/participants/${pid}`, { method: 'DELETE' }),
  vote: (id, pid) => request(`/api/matches/${id}/participants/${pid}/vote`, { method: 'POST' }),
  posts: () => request(`/api/posts?visitorId=${encodeURIComponent(blogVisitorId())}`),
  post: (id) => request(`/api/posts/${id}?visitorId=${encodeURIComponent(blogVisitorId())}`),
  createPost: (body) => request('/api/posts', { method: 'POST', body }),
  togglePostLike: (id) => request(`/api/posts/${id}/like`, { method: 'POST', body: { visitorId: blogVisitorId() } }),
  deletePost: (id) => request(`/api/posts/${id}`, { method: 'DELETE' }),
  comment: (id, body) => request(`/api/posts/${id}/comments`, { method: 'POST', body }),
  auth: {
    register: (body) => request('/api/auth/register', { method: 'POST', body }),
    login: (body) => request('/api/auth/login', { method: 'POST', body }),
    me: (token) => request('/api/auth/me', { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } }),
    updateProfile: (token, body) => request('/api/profile', { method: 'PATCH', headers: roomHeaders(token), body }),
    logout: (token) => request('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } }),
  },
  social: {
    searchUsers: (token, query) => request(`/api/social/search?q=${encodeURIComponent(query)}`, { headers: roomHeaders(token) }),
    friends: (token) => request('/api/social/friends', { headers: roomHeaders(token) }),
    sendFriendRequest: (token, userId) => request('/api/social/friend-requests', { method: 'POST', headers: roomHeaders(token), body: { userId } }),
    respondFriendRequest: (token, requestId, action) => request(`/api/social/friend-requests/${encodeURIComponent(requestId)}`, { method: 'PATCH', headers: roomHeaders(token), body: { action } }),
    removeFriend: (token, userId) => request(`/api/social/friends/${encodeURIComponent(userId)}`, { method: 'DELETE', headers: roomHeaders(token) }),
    chats: (token) => request('/api/chats', { headers: roomHeaders(token) }),
    openChat: (token, userId) => request('/api/chats', { method: 'POST', headers: roomHeaders(token), body: { userId } }),
    chat: (token, chatId) => request(`/api/chats/${encodeURIComponent(chatId)}`, { headers: roomHeaders(token) }),
    sendChatMessage: (token, chatId, text) => request(`/api/chats/${encodeURIComponent(chatId)}/messages`, { method: 'POST', headers: roomHeaders(token), body: { text } }),
  },
  rooms: {
    create: (body, token) => request('/api/rooms', { method: 'POST', headers: roomHeaders(token), body }),
    join: (code, body, token) => request(`/api/rooms/${encodeURIComponent(code)}/join`, { method: 'POST', headers: roomHeaders(token), body }),
    claim: (code, body) => request(`/api/rooms/${encodeURIComponent(code)}/claim`, { method: 'POST', body }),
    get: (code, ownerToken = '') => request(`/api/rooms/${encodeURIComponent(code)}`, {
      headers: ownerToken ? { 'X-Room-Owner': ownerToken } : undefined,
    }),
    update: (code, body) => request(`/api/rooms/${encodeURIComponent(code)}`, { method: 'PATCH', body }),
    setContribution: (code, body) => request(`/api/rooms/${encodeURIComponent(code)}/contribution`, { method: 'PATCH', body }),
    sendMessage: (code, body) => request(`/api/rooms/${encodeURIComponent(code)}/messages`, { method: 'POST', body }),
    addPlayer: (code, body) => request(`/api/rooms/${encodeURIComponent(code)}/players`, { method: 'POST', body }),
    setPlayerPosition: (code, playerId, body) => request(`/api/rooms/${encodeURIComponent(code)}/players/${encodeURIComponent(playerId)}`, { method: 'PATCH', body }),
    deletePlayer: (code, playerId, body) => request(`/api/rooms/${encodeURIComponent(code)}/players/${encodeURIComponent(playerId)}`, { method: 'DELETE', body }),
    setLineup: (code, body) => request(`/api/rooms/${encodeURIComponent(code)}/lineup`, { method: 'PATCH', body }),
    setVoice: (code, body) => request(`/api/rooms/${encodeURIComponent(code)}/voice`, { method: 'PATCH', body }),
    signals: (code, memberId, after) => request(`/api/rooms/${encodeURIComponent(code)}/signals?memberId=${encodeURIComponent(memberId)}&after=${after}`),
    sendSignal: (code, body) => request(`/api/rooms/${encodeURIComponent(code)}/signals`, { method: 'POST', body }),
  },
};

function roomHeaders(token) {
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function formatDate(dateStr, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T12:00:00`);
  return new Intl.DateTimeFormat('fr-FR', opts).format(d);
}

export function formatDateTime(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function formatMoney(amount) {
  const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(amount) || 0);
  return `${formatted} FCFA`;
}

export function daysUntil(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`);
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  return Math.round((d - now) / 86400000);
}
