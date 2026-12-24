import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

/* ---------- Petite algèbre linéaire ---------- */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

/**
 * Construit un icosaèdre tronqué : 60 sommets (au tiers de chaque arête de
 * l'icosaèdre), 12 pentagones, 20 hexagones. Retourne des polygones unitaires
 * prêts à être projetés.
 */
function buildBall() {
  const PHI = (1 + Math.sqrt(5)) / 2;
  const raw = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    raw.push([0, a, b * PHI], [a, b * PHI, 0], [a * PHI, 0, b]);
  }
  const verts = [];
  raw.forEach((v) => {
    if (!verts.some((w) => Math.hypot(w[0] - v[0], w[1] - v[1], w[2] - v[2]) < 1e-3)) verts.push(norm(v));
  });

  // Voisins de chaque sommet : les 5 plus proches
  const nbrs = verts.map((v, i) =>
    verts
      .map((w, j) => ({ j, d: Math.hypot(w[0] - v[0], w[1] - v[1], w[2] - v[2]) }))
      .filter((o) => o.d > 1e-4 && o.j !== i)
      .sort((x, y) => x.d - y.d)
      .slice(0, 5)
      .map((o) => o.j)
  );
  // Sommet du solide tronqué : point au tiers de l'arête de l'icosaèdre
  const pointOn = (a, b) => norm(add(mul(verts[a], 2), verts[b]));

  const faces = [];
  const makeFace = (pts, pent) => {
    const c = norm(pts.reduce((s, p) => add(s, p), [0, 0, 0]));
    const u = norm(sub(pts[0], c));
    const w = cross(c, u);
    const sorted = [...pts].sort((p, q) => Math.atan2(dot(p, w), dot(p, u)) - Math.atan2(dot(q, w), dot(q, u)));
    faces.push({ pts: sorted, center: c, pent });
  };

  // 12 pentagones : un par sommet de l'icosaèdre
  verts.forEach((_, i) => makeFace(nbrs[i].map((j) => pointOn(i, j)), true));

  // 20 hexagones : un par face triangulaire de l'icosaèdre
  const triSeen = new Set();
  verts.forEach((_, a) => {
    nbrs[a].forEach((b) => {
      nbrs[a].forEach((c) => {
        if (b < c && nbrs[b].includes(c)) {
          const k = [a, b, c].sort((x, y) => x - y).join('|');
          if (triSeen.has(k)) return;
          triSeen.add(k);
          makeFace(
            [pointOn(a, b), pointOn(b, a), pointOn(b, c), pointOn(c, b), pointOn(c, a), pointOn(a, c)],
            false
          );
        }
      });
    });
  });

  return faces;
}

export default function Pitch3D({ className = '' }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext('2d');
    const TAU = Math.PI * 2;
    const faces = buildBall();
    const LIGHT = norm([-0.42, -0.72, 0.62]);
    const ACCENT = [213, 138, 104];
    const BLUE = [185, 139, 118];

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let w = 1, h = 1, dpr = 1;
    let time = Math.random() * 10;
    let raf;

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, r.width);
      h = Math.max(1, r.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const onMove = (e) => {
      const r = wrap.getBoundingClientRect();
      pointer.tx = (e.clientX - r.left) / r.width - 0.5;
      pointer.ty = (e.clientY - r.top) / r.height - 0.5;
    };
    const onLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };
    wrap.addEventListener('pointermove', onMove, { passive: true });
    wrap.addEventListener('pointerleave', onLeave);

    function render() {
      if (!reduced) time += 1 / 60;
      pointer.x += (pointer.tx - pointer.x) * 0.055;
      pointer.y += (pointer.ty - pointer.y) * 0.055;

      ctx.clearRect(0, 0, w, h);

      const R = Math.min(w, h) * 0.3;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const F = 4.4;

      // ---- Ambiance : halos ----
      const aura = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 2.15);
      aura.addColorStop(0, 'rgba(213,138,104,0.22)');
      aura.addColorStop(0.42, 'rgba(185,139,118,0.12)');
      aura.addColorStop(1, 'rgba(21,17,15,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      // ---- Anneau orbital arrière (demi-arc) ----
      const tilt = -0.38;
      const ringRx = R * 1.72;
      const ringRy = R * 0.5;
      const drawRing = (start, end) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        const g = ctx.createLinearGradient(-ringRx, 0, ringRx, 0);
        g.addColorStop(0, 'rgba(213,138,104,0)');
        g.addColorStop(0.25, 'rgba(213,138,104,0.45)');
        g.addColorStop(0.75, 'rgba(185,139,118,0.45)');
        g.addColorStop(1, 'rgba(213,138,104,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, ringRx, ringRy, 0, start, end);
        ctx.stroke();
        ctx.restore();
      };
      drawRing(Math.PI, TAU); // moitié arrière

      // ---- Rotation ----
      const rx = -0.42 + pointer.y * 0.85 + Math.sin(time * 0.3) * 0.05;
      const ry = time * 0.34 + pointer.x * 1.05 + 0.4;
      const cxr = Math.cos(rx), sxr = Math.sin(rx);
      const cyr = Math.cos(ry), syr = Math.sin(ry);
      const rot = (v) => {
        const x1 = v[0] * cyr + v[2] * syr;
        const z1 = -v[0] * syr + v[2] * cyr;
        const y2 = v[1] * cxr - z1 * sxr;
        const z2 = v[1] * sxr + z1 * cxr;
        return [x1, y2, z2];
      };
      const proj = (p) => {
        const s = F / (F - p[2]);
        return [cx + p[0] * R * s, cy + p[1] * R * s];
      };

      // ---- Tri des faces ----
      const items = faces.map((f) => {
        const n = rot(f.center);
        return { f, n };
      });
      items.sort((a, b) => a.n[2] - b.n[2]);

      const drawFace = (it, front) => {
        const { f, n } = it;
        if (front ? n[2] <= 0 : n[2] > 0) return;
        const pts = f.pts.map((p) => proj(rot(p)));
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();

        const lit = Math.max(0, dot(n, LIGHT));
        const rim = Math.pow(1 - Math.max(0, n[2]), 2.4);

        if (front) {
          let col;
          if (f.pent) {
            // pentagones sombres, liseré terre cuite
            const k = 0.55 + lit * 0.5;
            col = [18 + ACCENT[0] * rim * 0.5, 30 * k + ACCENT[1] * rim * 0.45 + 12, 28 * k + ACCENT[2] * rim * 0.35 + 14];
          } else {
            // hexagones ivoire, teintés brun dans les ombres
            const k = 0.42 + lit * 0.68;
            col = [
              232 * k + BLUE[0] * rim * 0.35 + 10,
              244 * k + BLUE[1] * rim * 0.35 + 10,
              236 * k + BLUE[2] * rim * 0.45 + 12,
            ];
          }
          ctx.fillStyle = `rgb(${col.map((v) => Math.min(255, Math.round(v))).join(',')})`;
          ctx.fill();
          ctx.lineJoin = 'round';
          ctx.lineWidth = f.pent ? 1.1 : 1.5;
          ctx.strokeStyle = f.pent ? 'rgba(213,138,104,0.42)' : 'rgba(33,24,20,0.62)';
          ctx.stroke();
        } else {
          // faces arrière : à peine visibles, effet "verre dépoli"
          ctx.fillStyle = 'rgba(21,17,15,0.42)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(213,138,104,0.10)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      };

      items.forEach((it) => drawFace(it, false));
      items.forEach((it) => drawFace(it, true));

      // ---- Reflet spéculaire ----
      const hl = rot(norm([-0.38, -0.52, 0.76]));
      const hp = proj(hl);
      const spec = ctx.createRadialGradient(hp[0], hp[1], 0, hp[0], hp[1], R * 0.72);
      spec.addColorStop(0, 'rgba(255,255,255,0.5)');
      spec.addColorStop(0.3, 'rgba(255,255,255,0.12)');
      spec.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = spec;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.15, 0, TAU);
      ctx.fill();
      ctx.restore();

      // ---- Anneau orbital avant + satellite ----
      drawRing(0, Math.PI);
      const a = time * 0.85 + 1.2;
      const sx = Math.cos(a) * ringRx;
      const sy = Math.sin(a) * ringRy;
      const px = cx + sx * Math.cos(tilt) - sy * Math.sin(tilt);
      const py = cy + sx * Math.sin(tilt) + sy * Math.cos(tilt);
      const sg = ctx.createRadialGradient(px, py, 0, px, py, 16);
      sg.addColorStop(0, 'rgba(213,138,104,0.95)');
      sg.addColorStop(0.35, 'rgba(213,138,104,0.35)');
      sg.addColorStop(1, 'rgba(213,138,104,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f4ede5';
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, TAU);
      ctx.fill();

      raf = requestAnimationFrame(render);
    }

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      wrap.removeEventListener('pointermove', onMove);
      wrap.removeEventListener('pointerleave', onLeave);
    };
  }, [reduced]);

  return (
    <div ref={wrapRef} className={`ball-stage ${className}`}>
      <canvas ref={canvasRef} className="ball-canvas" aria-hidden="true" />
      <div className="ball-badge b1">
        <span className="bb-ico"><Icon name="wallet" size={17} /></span>
        <div>
          <strong>25 000 FCFA</strong>
          <small>encaissés en direct</small>
        </div>
      </div>
      <div className="ball-badge b2">
        <span className="bb-ico"><Icon name="check" size={17} /></span>
        <div>
          <strong>8 / 12</strong>
          <small>ont déjà cotisé</small>
        </div>
      </div>
      <div className="ball-badge b3">
        <span className="bb-ico gold"><Icon name="star" size={17} /></span>
        <div>
          <strong>Amidou</strong>
          <small>homme du match · 5 votes</small>
        </div>
      </div>
    </div>
  );
}
