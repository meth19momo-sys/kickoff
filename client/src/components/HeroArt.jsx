import { useEffect, useRef } from 'react';
import { IMG } from '../assets.js';

/**
 * Collage cinétique du hero : les visuels du dossier sont disposés en
 * "cartes à jouer" inclinées qui suivent la souris (parallaxe) et réagissent
 * au scroll. Tout est en transform GPU (translate3d / rotate) pour rester à 60 fps.
 */
export default function HeroArt() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf;
    let tx = 0, ty = 0, x = 0, y = 0;
    let scroll = 0, s = 0;

    const onMove = (e) => {
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
    };
    const onScroll = () => {
      scroll = Math.min(1, (window.scrollY || 0) / Math.max(1, window.innerHeight));
    };
    const loop = () => {
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      s += (scroll - s) * 0.09;
      el.style.setProperty('--px', x.toFixed(4));
      el.style.setProperty('--py', y.toFixed(4));
      el.style.setProperty('--sc', s.toFixed(4));
      raf = requestAnimationFrame(loop);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div ref={ref} className="hero-art" aria-hidden="true">
      {/* Fond : collage manga en très grand, fondu dans l'encre */}
      <div className="ha-backdrop" style={{ backgroundImage: `url(${IMG.cover})` }} />

      {/* Grande carte "Isagi" — visuel principal côté droit */}
      <figure className="ha-card ha-main">
        <div className="ha-media"><img className="ha-media-img" src={IMG.isagi} alt="" /></div>
        <figcaption>
          <span className="ha-num">11</span>
          <span className="ha-tag">TOP BUT</span>
        </figcaption>
      </figure>

      {/* Carte Kaiser en arrière-plan, inclinée dans l'autre sens */}
      <figure className="ha-card ha-kaiser">
        <div className="ha-media"><img className="ha-media-img" src={IMG.kaiser} alt="" /></div>
      </figure>

      {/* Bandeau stade en bas */}
      <figure className="ha-card ha-stadium">
        <div className="ha-media"><img className="ha-media-img" src={IMG.pitchDiagram} alt="" /></div>
        <figcaption><span>MATCHDAY</span><b>J-03</b></figcaption>
      </figure>

      {/* Polaroid action */}
      <figure className="ha-card ha-strike">
        <div className="ha-media"><img className="ha-media-img" src={IMG.bluePitch} alt="" /></div>
        <figcaption>Vendredi 20:45 · Terrain 2</figcaption>
      </figure>

      {/* Scellé / tampon */}
      <div className="ha-stamp">
        <svg viewBox="0 0 120 120">
          <defs>
            <path id="stampCircle" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
          </defs>
          <circle cx="60" cy="60" r="56" fill="none" stroke="rgba(213,138,104,0.35)" strokeWidth="1" />
          <text fill="rgba(213,138,104,0.85)" fontSize="10.5" fontWeight="700" letterSpacing="2.6">
            <textPath href="#stampCircle">KICKOFF • VESTIAIRE • KICKOFF • VESTIAIRE •</textPath>
          </text>
          <text x="60" y="65" textAnchor="middle" fill="#d58a68" fontSize="20" fontWeight="800" fontFamily="'Bricolage Grotesque', sans-serif">⚽</text>
        </svg>
      </div>
    </div>
  );
}
