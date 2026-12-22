// Globe en 2D, version de secours sans WebGL : fils dessinés sur deux canvas (derrière et devant la gravure),
// billes en HTML posées par-dessus. C'est aussi la version de secours sans WebGL.

import { choisirSauce, type Magasin, type Sauce } from './commande';
import { INFOS, ORDRE_GLOBE } from './donnees';
import { ajusterCanvas, amorti, boucle, calme, el, large, quandVisible, trouve } from './outils';

interface Format { W: number; H: number; cx: number; cy: number; R: number; }
const FORMATS: Record<'ordinateur' | 'telephone', Format> = {
  ordinateur: { W: 1440, H: 880, cx: 800, cy: 440, R: 330 },
  telephone: { W: 390, H: 480, cx: 195, cy: 225, R: 138 },
};

type Point = [number, number, number, number, number];

export function allerAuNappomatic(): void {
  const cible = document.getElementById('nappomatic');
  if (!cible) return;
  cible.scrollIntoView({ behavior: calme.actif ? 'auto' : 'smooth', block: 'start' });
  const titre = document.getElementById('titre-nappomatic');
  if (titre) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
}

/** Les boutons des sauces du globe : partagés par la version 2D et la version 3D. */
export function creerBilles(magasin: Magasin, liste: HTMLElement): Map<Sauce, HTMLLIElement> {
  const billes = new Map<Sauce, HTMLLIElement>();
  for (const nom of ORDRE_GLOBE) {
    const info = INFOS[nom];
    const bouton = el('button', { type: 'button' },
      el('img', { src: info.pastille, alt: '', width: 76, height: 76, loading: 'lazy', decoding: 'async' }),
      el('span', { class: 'bille__nom', text: nom }));
    bouton.addEventListener('click', () => { magasin.agir((e) => choisirSauce(e, nom)); allerAuNappomatic(); });
    const li = el('li', { class: 'bille' }, bouton);
    liste.append(li);
    billes.set(nom, li);
  }
  return billes;
}

export function initGlobePlat(magasin: Magasin): () => void {
  const section = trouve('.sauces');
  const stage = trouve('[data-globe]');
  const fond = trouve<HTMLCanvasElement>('[data-globe-fond]');
  const avantPlan = trouve<HTMLCanvasElement>('[data-globe-avant]');
  const liste = trouve('[data-globe-billes]');
  const F = fond.getContext('2d');
  const A = avantPlan.getContext('2d');
  if (!F || !A) return () => {};
  liste.replaceChildren();
  const billes = creerBilles(magasin, liste);

  let f = large.actif ? FORMATS.ordinateur : FORMATS.telephone;
  let echelle = 1;
  let pixels = 1;
  const souris: [number, number] = [0, 0];
  const vue: [number, number] = [0, 0];

  const mesurer = () => {
    f = large.actif ? FORMATS.ordinateur : FORMATS.telephone;
    const r = stage.getBoundingClientRect();
    echelle = r.width / f.W;
    pixels = ajusterCanvas(fond, r.width, r.height);
    ajusterCanvas(avantPlan, r.width, r.height);
    for (const [nom, li] of billes) {
      const g = INFOS[nom].globe;
      const lon = g ? (large.actif ? g.ordinateur : g.telephone)[1] : 0;
      li.classList.toggle('bille--droite', lon > 0);
      li.classList.toggle('bille--gauche', lon <= 0);
    }
    dessine(lacetCourant, tangCourante);
  };

  // point du globe : tourne, incline, puis met en perspective
  const point = (lat: number, lon: number, lacet: number, tang: number): Point => {
    const c = Math.cos(lat), x = c * Math.sin(lon + lacet), y = Math.sin(lat), z = c * Math.cos(lon + lacet);
    const v = y * Math.cos(tang) - z * Math.sin(tang), w = y * Math.sin(tang) + z * Math.cos(tang), p = 3.2 / (3.2 - w);
    return [f.cx + f.R * x * p, f.cy - f.R * v * p, w, x, v];
  };

  let lacetCourant = 0, tangCourante = 0.3;
  const H = [-0.28, 0.4, 0.87] as const;
  const rad = Math.PI / 180;

  function dessine(lacet: number, tang: number): void {
    if (!F || !A) return;
    lacetCourant = lacet; tangCourante = tang;
    const k = echelle * pixels;
    for (const c of [F, A]) { c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, f.W, f.H); c.lineCap = 'butt'; }
    const bord = (f.R * 3.2) / Math.sqrt(3.2 * 3.2 - 1);
    const g = F.createRadialGradient(f.cx, f.cy, bord * 0.55, f.cx, f.cy, bord);
    g.addColorStop(0, 'rgba(233,223,233,0)');
    g.addColorStop(0.86, 'rgba(233,223,233,0.05)');
    g.addColorStop(1, 'rgba(233,223,233,0.17)');
    F.fillStyle = g;
    F.beginPath(); F.arc(f.cx, f.cy, bord, 0, 7); F.fill();
    const trait = (a: Point, b: Point) => {
      const z = (a[2] + b[2]) / 2, dx = b[3] - a[3], dy = b[4] - a[4], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
      const th = (dx * H[0] + dy * H[1] + dz * H[2]) / l, face = Math.max(0, a[3] * H[0] + a[4] * H[1] + z * H[2]);
      const eclat = z > 0 ? Math.pow(Math.max(0, 1 - th * th), 12) * Math.pow(face, 4) : 0;
      const c = z > 0 ? A : F;
      const m = (u: number, w: number) => Math.round(u + (w - u) * eclat);
      c.strokeStyle = `rgba(${m(188, 255)},${m(168, 255)},${m(190, 255)},${(z > 0 ? 0.34 + 0.2 * z + 0.46 * eclat : 0.13 + 0.05 * z).toFixed(3)})`;
      c.lineWidth = z > 0 ? 0.9 + 0.5 * z + 1.5 * eclat : 0.8;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    };
    for (let o = 0; o < 360; o += 20) { let q: Point | null = null; for (let t = -80; t <= 80; t += 4) { const p = point(t * rad, o * rad, lacet, tang); if (q) trait(q, p); q = p; } }
    for (let t = -80; t <= 80; t += 20) { let q: Point | null = null; for (let o = 0; o <= 360; o += 4) { const p = point(t * rad, o * rad, lacet, tang); if (q) trait(q, p); q = p; } }
    for (const [nom, li] of billes) {
      const gl = INFOS[nom].globe;
      if (!gl) continue;
      const [la, lo] = large.actif ? gl.ordinateur : gl.telephone;
      const p = point(la * rad, lo * rad, lacet, tang);
      li.style.transform = `translate(${(p[0] * echelle).toFixed(1)}px,${(p[1] * echelle).toFixed(1)}px)`;
    }
  }

  const bouge = (e: PointerEvent) => {
    const r = section.getBoundingClientRect();
    souris[0] = (e.clientX - r.left) / r.width - 0.5;
    souris[1] = (e.clientY - r.top) / r.height - 0.5;
  };
  const sort = () => { souris[0] = 0; souris[1] = 0; };
  section.addEventListener('pointermove', bouge);
  section.addEventListener('pointerleave', sort);
  section.addEventListener('pointercancel', sort);

  boucle.ajouter('globe', (t, dt) => {
    const tt = calme.actif ? 0 : t;
    for (const i of [0, 1] as const) vue[i] = amorti(vue[i], calme.actif ? 0 : souris[i], 0.06, dt);
    dessine(0.13 * Math.sin(tt * 0.32) + vue[0] * 0.3, 0.3 + 0.035 * Math.sin(tt * 0.23) + vue[1] * 0.2);
  });

  const ro = new ResizeObserver(mesurer);
  ro.observe(stage);
  large.ecouter(mesurer);
  mesurer();
  const io = quandVisible(section, (oui) => boucle.activer('globe', oui));

  return () => {
    ro.disconnect(); io.disconnect();
    boucle.activer('globe', false);
    section.removeEventListener('pointermove', bouge);
    section.removeEventListener('pointerleave', sort);
    section.removeEventListener('pointercancel', sort);
  };
}
