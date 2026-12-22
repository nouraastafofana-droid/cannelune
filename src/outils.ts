// Petits outils communs : éléments créés sans innerHTML, préférences, boucle d'animation partagée.

type Attributs = Record<string, string | number | boolean | undefined>;

/** Crée un élément. Les textes passent par textContent, jamais par innerHTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attributs = {}, ...enfants: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  // src en dernier : loading="lazy" doit être posé avant que le téléchargement ne parte
  const paires = Object.entries(attrs).sort(([a], [b]) => Number(a === 'src') - Number(b === 'src'));
  for (const [k, v] of paires) {
    if (v === undefined || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k === 'text') e.textContent = String(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of enfants) e.append(c);
  return e;
}

export function trouve<T extends Element = HTMLElement>(selecteur: string, racine: ParentNode = document): T {
  const e = racine.querySelector<T>(selecteur);
  if (!e) throw new Error(`Élément introuvable : ${selecteur}`);
  return e;
}

/** Positionne en px via le CSSOM (autorisé par la CSP, contrairement à l'attribut style). */
export function place(e: HTMLElement | SVGElement, r: { x?: number; y?: number; w?: number; h?: number }): void {
  const s = e.style;
  if (r.x !== undefined) s.left = `${r.x}px`;
  if (r.y !== undefined) s.top = `${r.y}px`;
  if (r.w !== undefined) s.width = `${r.w}px`;
  if (r.h !== undefined) s.height = `${r.h}px`;
}

// ---------- préférences suivies en direct ----------

function suivre(requete: string) {
  const m = matchMedia(requete);
  const abonnes = new Set<(v: boolean) => void>();
  m.addEventListener('change', () => { for (const f of abonnes) f(m.matches); });
  return {
    get actif(): boolean { return m.matches; },
    ecouter(f: (v: boolean) => void): void { abonnes.add(f); },
  };
}

/** Animations réduites : suivi du réglage, même s'il change en cours de visite. */
export const calme = suivre('(prefers-reduced-motion: reduce)');
/** Mise en page ordinateur dès 900 px. */
export const large = suivre('(min-width: 900px)');

export const defilement = (): ScrollBehavior => (calme.actif ? 'auto' : 'smooth');

/** Amorti indépendant de la fréquence de l'écran : k est la part rattrapée par image à 30 images par seconde. */
export function amorti(courant: number, cible: number, k: number, dt: number): number {
  return courant + (cible - courant) * (1 - Math.pow(1 - k, Math.min(dt, 0.25) * 30));
}

// ---------- une seule boucle requestAnimationFrame pour toute la page ----------

export type Tache = (t: number, dt: number) => void;

const taches = new Map<string, Tache>();
const actives = new Set<string>();
let raf = 0;
let avant = 0;

function tour(ms: number): void {
  raf = 0;
  const dt = avant ? (ms - avant) / 1000 : 1 / 60;
  avant = ms;
  for (const nom of actives) taches.get(nom)?.(ms / 1000, dt);
  relancer();
}

function relancer(): void {
  if (!raf && actives.size && document.visibilityState === 'visible') raf = requestAnimationFrame(tour);
  if (!actives.size) avant = 0;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' && raf) { cancelAnimationFrame(raf); raf = 0; }
  avant = 0;
  relancer();
});

export const boucle = {
  ajouter(nom: string, f: Tache): void { taches.set(nom, f); },
  activer(nom: string, oui: boolean): void {
    if (oui) actives.add(nom); else actives.delete(nom);
    relancer();
  },
};

/** Active une tâche seulement quand son élément est à l'écran (ou presque). */
export function quandVisible(e: Element, f: (visible: boolean) => void, marge = '0px'): IntersectionObserver {
  const o = new IntersectionObserver((entrees) => { for (const x of entrees) f(x.isIntersecting); }, { rootMargin: marge });
  o.observe(e);
  return o;
}

/** Une seule fois, quand l'élément approche. */
export function quandProche(e: Element, f: () => void, marge = '100% 0px'): void {
  const o = new IntersectionObserver((entrees) => {
    if (entrees.some((x) => x.isIntersecting)) { o.disconnect(); f(); }
  }, { rootMargin: marge });
  o.observe(e);
}

/** Charge et décode une image ; garde la promesse pour ne la charger qu'une fois. */
const images = new Map<string, Promise<HTMLImageElement>>();
export function charger(src: string): Promise<HTMLImageElement> {
  let p = images.get(src);
  if (!p) {
    const g = new Image();
    g.decoding = 'async';
    g.src = src;
    p = g.decode().then(() => g);
    p.catch(() => images.delete(src));
    images.set(src, p);
  }
  return p;
}

/** Quand le navigateur souffle, après le chargement de la page. */
export function plusTard(f: () => void): void {
  const go = () => ('requestIdleCallback' in window ? requestIdleCallback(() => f(), { timeout: 2500 }) : setTimeout(f, 300));
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}

/** Annonce discrète pour les lecteurs d'écran (une seule zone pour toute la page). */
let zone: HTMLElement | null = null;
export function annoncer(texte: string): void {
  if (!zone) {
    zone = el('div', { class: 'visuellement-cache', role: 'status', 'aria-live': 'polite' });
    document.body.append(zone);
  }
  zone.textContent = '';
  const z = zone;
  setTimeout(() => { z.textContent = texte; }, 60);
}

/** Taille d'un canvas en pixels réels, plafonnée à 2 pour épargner les téléphones. */
export function ajusterCanvas(c: HTMLCanvasElement, largeur: number, hauteur: number): number {
  const r = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(largeur * r)), h = Math.max(1, Math.round(hauteur * r));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return r;
}
