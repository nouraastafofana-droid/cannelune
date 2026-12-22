// Un seul moteur de rendu three.js pour toute la page.
// Son canvas se déplace vers la partie 3D la plus visible (globe, atelier, récapitulatif) ;
// il s'arrête quand aucune n'est à l'écran ou que l'onglet est caché.

import { NeutralToneMapping, PMREMGenerator, SRGBColorSpace, WebGLRenderer, type Texture } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { boucle } from '../outils';

export interface Vue3D {
  /** l'élément qui reçoit le canvas, en position relative */
  hote: HTMLElement;
  /** dessine une image ; largeur et hauteur en px CSS */
  rendre(r: WebGLRenderer, t: number, dt: number, largeur: number, hauteur: number): void;
  /** prévenue quand elle gagne ou perd le canvas */
  activer?(oui: boolean): void;
}

let renderer: WebGLRenderer | null = null;
let environnement: Texture | null = null;
const vues = new Map<Vue3D, number>();
let active: Vue3D | null = null;

function moteur(): WebGLRenderer {
  if (renderer) return renderer;
  renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const c = renderer.domElement;
  c.className = 'moteur-3d';
  c.setAttribute('aria-hidden', 'true');
  c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdu(); });
  boucle.ajouter('3d', tour);
  return renderer;
}

/** Reflets du chrome et du glaçage : une pièce éclairée, générée une fois, sans image à charger. */
export function reflets(): Texture {
  if (environnement) return environnement;
  const pm = new PMREMGenerator(moteur());
  environnement = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return environnement;
}

let surPerte: (() => void)[] = [];
/** Si le contexte WebGL est perdu, chaque partie revient à la version de la maquette. */
export function siPerdu(f: () => void): void { surPerte.push(f); }
function perdu(): void {
  boucle.activer('3d', false);
  for (const f of surPerte) f();
  surPerte = [];
}

function elire(): void {
  let meilleure: Vue3D | null = null;
  let ratio = 0;
  for (const [v, r] of vues) if (r > ratio) { ratio = r; meilleure = v; }
  if (meilleure !== active) {
    active?.activer?.(false);
    active = meilleure;
    if (active) {
      active.hote.prepend(moteur().domElement);
      active.activer?.(true);
    }
  }
  boucle.activer('3d', Boolean(active));
}

function tour(t: number, dt: number): void {
  if (!renderer || !active) return;
  const r = active.hote.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  const c = renderer.domElement;
  if (c.width !== Math.round(w * renderer.getPixelRatio()) || c.height !== Math.round(h * renderer.getPixelRatio())) renderer.setSize(w, h);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  renderer.clear();
  active.rendre(renderer, t, dt, w, h);
}

/** Inscrit une vue : elle reçoit le canvas quand elle est la plus visible. */
export function inscrire(v: Vue3D): () => void {
  moteur();
  const seuils = Array.from({ length: 21 }, (_, i) => i / 20);
  const o = new IntersectionObserver((entrees) => {
    for (const x of entrees) vues.set(v, x.isIntersecting ? x.intersectionRatio + 0.001 : 0);
    elire();
  }, { threshold: seuils });
  o.observe(v.hote);
  return () => {
    o.disconnect();
    vues.delete(v);
    if (active === v) { active.activer?.(false); active = null; renderer?.domElement.remove(); }
    elire();
  };
}
