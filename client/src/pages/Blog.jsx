import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDateTime } from '../api.js';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';

export default function Blog() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tag, setTag] = useState('Tous');
  const [likeBusy, setLikeBusy] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    api.posts().then((p) => { setPosts(p); setLoading(false); });
  }, []);

  const tags = ['Tous', ...new Set(posts.map((p) => p.tag))];
  const visible = tag === 'Tous' ? posts : posts.filter((p) => p.tag === tag);

  async function toggleLike(post) {
    if (likeBusy) return;
    setLikeBusy(post.id);
    setFeedback('');
    try {
      const result = await api.togglePostLike(post.id);
      setPosts((current) => current.map((item) => item.id === post.id
        ? { ...item, liked: result.liked, likesCount: result.likesCount }
        : item));
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLikeBusy('');
    }
  }

  async function sharePost(post) {
    const url = new URL(`/blog/${post.id}`, window.location.origin).href;
    setFeedback('');
    if (navigator.share) {
      try {
        await navigator.share({ title: post.title, text: post.content.slice(0, 180), url });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Lien de l’article copié.');
    } catch {
      window.prompt('Copie le lien de l’article :', url);
    }
  }

  if (loading) return <div className="empty">Chargement du blog…</div>;

  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">Le carnet de bord</span>
          <h1>Le blog du vestiaire</h1>
          <p className="page-sub">Résumés de matchs, annonces, chambrages autorisés.</p>
        </div>
        <Link to="/blog/new" className="btn btn-primary">
          <Icon name="spark" size={17} /> Écrire un article
        </Link>
      </div>

      <div className="tag-row" role="tablist" aria-label="Filtrer par catégorie">
        {tags.map((t) => (
          <button key={t} role="tab" aria-selected={tag === t} className={`tag-chip ${tag === t ? 'active' : ''}`} onClick={() => setTag(t)}>{t}</button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty">Aucun article pour ce tag. <Link to="/blog/new">Écris le premier !</Link></div>
      ) : (
        <div className="post-grid">
          {visible.map((p, i) => (
            <Reveal key={p.id} delay={(i % 3) * 90}>
              <article className="post-card">
                <Link to={`/blog/${p.id}`} className="post-card-link">
                  {p.image && <img className="post-card-image" src={p.image} alt="" loading="lazy" />}
                  <div className="post-card-copy">
                    <span className="tag">{p.tag}</span>
                    <h3>{p.title}</h3>
                    <p>{p.content.slice(0, 160)}{p.content.length > 160 ? '…' : ''}</p>
                    <div className="post-meta">
                      <span><Icon name="spark" size={14} /> {p.author}</span>
                      <span><Icon name="send" size={14} /> {p.commentsCount || 0}</span>
                      <span><Icon name="clock" size={14} /> {formatDateTime(p.createdAt)}</span>
                    </div>
                    <span className="post-arrow" aria-hidden="true"><Icon name="arrowUpRight" size={18} /></span>
                  </div>
                </Link>
                <div className="post-card-actions">
                  <button type="button" className={`post-like-button ${p.liked ? 'is-liked' : ''}`} onClick={() => toggleLike(p)} disabled={likeBusy === p.id} aria-pressed={Boolean(p.liked)} aria-label={p.liked ? 'Retirer le j’aime' : 'Aimer cet article'}>
                    <Icon name="heart" size={17} /> {p.likesCount || 0}
                  </button>
                  <Link to={`/blog/${p.id}#comments`} className="post-comment-link"><Icon name="send" size={15} /> Commenter</Link>
                  <button type="button" className="post-share-button" onClick={() => sharePost(p)}><Icon name="arrowUpRight" size={16} /> Partager</button>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      )}
      {feedback && <p className="blog-feedback" role="status">{feedback}</p>}
    </>
  );
}
