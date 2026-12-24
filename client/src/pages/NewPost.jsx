import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

const TAGS = ['Annonce', 'Résumé', 'Conseils', 'Chambrage', 'Général'];
const MAX_IMAGE_DATA_LENGTH = 1_090_000;

function optimizeImage(file) {
  return new Promise((resolve, reject) => {
    const source = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Impossible de préparer cette image.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let quality = 0.84;
        let data = canvas.toDataURL('image/jpeg', quality);
        while (data.length > MAX_IMAGE_DATA_LENGTH && quality > 0.5) {
          quality -= 0.08;
          data = canvas.toDataURL('image/jpeg', quality);
        }
        if (data.length > MAX_IMAGE_DATA_LENGTH) throw new Error('Cette image est trop lourde même après optimisation.');
        resolve(data);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(source);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(source);
      reject(new Error('Impossible de lire cette image.'));
    };
    image.src = source;
  });
}

export default function NewPost() {
  const nav = useNavigate();
  const [form, setForm] = useState({ title: '', author: '', tag: 'Annonce', content: '' });
  const [imageData, setImageData] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((current) => ({ ...current, [k]: e.target.value }));

  async function chooseImage(event) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    setImageError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Choisis une image JPG, PNG ou WebP.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setImageError('Le fichier doit faire moins de 12 Mo avant optimisation.');
      return;
    }
    setImageBusy(true);
    try {
      setImageData(await optimizeImage(file));
    } catch (err) {
      setImageError(err.message);
    } finally {
      setImageBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const created = await api.createPost({ ...form, imageData });
      nav(`/blog/${created.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="form-page">
      <Link to="/blog" className="back-link"><Icon name="arrowLeft" size={15} /> Retour au blog</Link>
      <div className="page-head">
        <div>
          <span className="kicker">Le carnet de bord</span>
          <h1>Nouvel article</h1>
          <p className="page-sub">Raconte le match, annonce un événement ou lance un débat.</p>
        </div>
      </div>
      <form className="card form" onSubmit={submit}>
        <label>Titre
          <input value={form.title} onChange={set('title')} placeholder="Ex. Le résumé du derby de dimanche" required maxLength={140} />
        </label>
        <div className="grid-2">
          <label>Ton prénom
            <input value={form.author} onChange={set('author')} placeholder="Anonyme" maxLength={60} />
          </label>
          <label>Catégorie
            <select value={form.tag} onChange={set('tag')}>
              {TAGS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <label>Contenu
          <textarea rows="10" value={form.content} onChange={set('content')} placeholder="Écris ton article ici…" required maxLength={6000} />
        </label>
        <div className="post-image-field">
          <label>Image de couverture <span className="muted">(facultatif)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} disabled={imageBusy} />
          </label>
          <small className="muted">JPG, PNG ou WebP. L’image est optimisée avant publication.</small>
          {imageBusy && <p className="muted">Optimisation de l’image…</p>}
          {imageError && <p className="error">{imageError}</p>}
          {imageData && (
            <div className="post-image-preview">
              <img src={imageData} alt="Aperçu de l’image de couverture" />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setImageData('')}>Retirer l’image</button>
            </div>
          )}
        </div>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button className="btn btn-primary btn-lg" disabled={busy || imageBusy}>
            {busy ? 'Publication…' : <><Icon name="send" size={17} /> Publier</>}
          </button>
        </div>
      </form>
    </div>
  );
}
