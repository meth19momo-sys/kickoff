import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, formatDateTime } from '../api.js';
import Icon from '../components/Icon.jsx';

export default function PostDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [post, setPost] = useState(null);
  const [error, setError] = useState('');
  const [comment, setComment] = useState({ author: '', text: '' });
  const [commentError, setCommentError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [likeBusy, setLikeBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    api.post(id).then(setPost).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="empty">{error} — <Link to="/blog">Retour au blog</Link></div>;
  if (!post) return <div className="empty">Chargement…</div>;

  async function submitComment(e) {
    e.preventDefault();
    setCommentError('');
    setBusy(true);
    try {
      await api.comment(post.id, comment);
      setComment({ author: '', text: '' });
      const fresh = await api.post(id);
      setPost(fresh);
    } catch (err) {
      setCommentError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removePost() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    await api.deletePost(post.id);
    nav('/blog');
  }

  async function toggleLike() {
    if (likeBusy) return;
    setLikeBusy(true);
    setFeedback('');
    try {
      const result = await api.togglePostLike(post.id);
      setPost((current) => ({ ...current, ...result }));
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLikeBusy(false);
    }
  }

  async function sharePost() {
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

  return (
    <article className="article">
      <Link to="/blog" className="back-link"><Icon name="arrowLeft" size={15} /> Retour au blog</Link>
      <div className="card article-card">
        <span className="tag">{post.tag}</span>
        <h1>{post.title}</h1>
        <p className="article-meta"><Icon name="spark" size={15} /> {post.author} · <Icon name="clock" size={15} /> {formatDateTime(post.createdAt)}</p>
        {post.image && <img className="article-image" src={post.image} alt={`Image de couverture : ${post.title}`} />}
        <div className="article-actions">
          <button type="button" className={`post-like-button ${post.liked ? 'is-liked' : ''}`} onClick={toggleLike} disabled={likeBusy} aria-pressed={Boolean(post.liked)}>
            <Icon name="heart" size={18} /> {post.liked ? 'Aimé' : 'J’aime'} · {post.likesCount || 0}
          </button>
          <button type="button" className="post-share-button" onClick={sharePost}><Icon name="arrowUpRight" size={17} /> Partager l’article</button>
          <a className="post-comment-link" href="#comments"><Icon name="send" size={16} /> Commenter · {(post.comments || []).length}</a>
        </div>
        {feedback && <p className="blog-feedback" role="status">{feedback}</p>}
        <div className="article-body">
          {post.content.split('\n').map((line, i) => <p key={i}>{line || '\u00A0'}</p>)}
        </div>
      </div>

      <section id="comments" className="card comments">
        <h2>Commentaires ({(post.comments || []).length})</h2>
        {(post.comments || []).length === 0 && <p className="muted">Sois le premier à réagir.</p>}
        <ul className="comment-list">
          {(post.comments || []).map((c) => (
            <li key={c.id} className="comment">
              <span className="avatar small">{c.author.slice(0, 1).toUpperCase()}</span>
              <div>
                <strong>{c.author}</strong> <span className="muted">· {formatDateTime(c.createdAt)}</span>
                <p>{c.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <form className="form" onSubmit={submitComment}>
          <div className="grid-2">
            <label>Ton prénom
              <input value={comment.author} onChange={(e) => setComment({ ...comment, author: e.target.value })} placeholder="Anonyme" maxLength={60} />
            </label>
          </div>
          <label>Ton commentaire
            <textarea rows="3" value={comment.text} onChange={(e) => setComment({ ...comment, text: e.target.value })} placeholder="Balance ton avis…" required maxLength={800} />
          </label>
          {commentError && <p className="error">{commentError}</p>}
          <div className="form-actions">
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Envoi…' : <><Icon name="send" size={16} /> Publier le commentaire</>}
            </button>
          </div>
        </form>
      </section>

      <div className="article-danger">
        <button className={`btn btn-sm ${confirmDelete ? 'btn-danger' : 'btn-danger-ghost'}`} onClick={removePost}>
          <Icon name="trash" size={15} /> {confirmDelete ? 'Confirmer la suppression' : 'Supprimer cet article'}
        </button>
      </div>
    </article>
  );
}
