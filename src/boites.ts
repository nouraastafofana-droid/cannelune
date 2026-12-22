// Boîtes : le nombre (1 à 50) et les boîtes fermées qui y correspondent.
// Plus le dessin des boîtes ouvertes, partagé par « Composer » et le récapitulatif.

import { ajouter, boites, MAX, MIN, phraseBoites, pile, quantite, retirer, type Etat, type Magasin, type TailleBoite } from './commande';
import { INFOS } from './donnees';
import { montreBoites, range, type Format, type Rangement } from './disposition';
import { annoncer, el, large, place, trouve } from './outils';
import type { Boites3D } from './trois/boites3d';

const PHOTO = {
  grande: { src: '/images/boites/grande-prune.webp', alt: 'Boîte prune à anse lilas, pour ' },
  petite: { src: '/images/boites/petite-lilas.webp', alt: 'Boîte lilas très clair à anse prune, pour ' },
};

/** Pose les photos des boîtes fermées dans un cadre ; avec `pose`, elles se posent avec un léger rebond. */
export function dessinerFermees(cadre: HTMLElement, tailles: readonly TailleBoite[], pose = false): void {
  const r = cadre.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const imgs = montreBoites(tailles, r.width, r.height).map((b) => {
    const p = b.grande ? PHOTO.grande : PHOTO.petite;
    const i = el('img', { src: p.src, alt: `${p.alt}${b.taille} cannelés`, width: b.grande ? 930 : 800, height: b.grande ? 718 : 560, loading: 'lazy', decoding: 'async', class: pose ? 'ferme' : undefined });
    place(i, { x: b.x, y: b.y, w: b.w, h: b.h });
    if (pose) i.style.animationDelay = `${b.delai}s`;
    return i;
  });
  cadre.replaceChildren(...imgs);
}

export function initBoites(magasin: Magasin): void {
  const vitrine = trouve('[data-vitrine]');
  const nombre = trouve('[data-nombre]');
  const phrase = trouve('[data-phrase-boites]');
  const moins = trouve<HTMLButtonElement>('[data-moins]');
  const plus = trouve<HTMLButtonElement>('[data-plus]');

  let dernier = '';
  // boîtes pleines : un petit rebond, une seule fois à chaque arrivée sur un compte pile
  const rebondir = () => {
    for (const i of vitrine.querySelectorAll('img')) {
      i.classList.remove('rebond');
      void i.offsetWidth;
      i.classList.add('rebond');
    }
  };
  const rendu = (e: Etat, avant?: Etat) => {
    const n = e.boite.length;
    nombre.textContent = String(n);
    phrase.textContent = phraseBoites(n);
    moins.setAttribute('aria-disabled', String(n <= MIN));
    plus.setAttribute('aria-disabled', String(n >= MAX));
    const cle = boites(n).join('+');
    if (cle !== dernier) { dernier = cle; dessinerFermees(vitrine, boites(n)); }
    if (avant && pile(n) && !pile(avant.boite.length)) rebondir();
  };
  moins.addEventListener('click', () => {
    const n = magasin.lire().boite.length;
    magasin.agir(retirer);
    if (n > MIN) annoncer(`${quantite(n - 1)}. ${phraseBoites(n - 1)}`);
  });
  plus.addEventListener('click', () => {
    const n = magasin.lire().boite.length;
    magasin.agir(ajouter);
    if (n < MAX) annoncer(`${quantite(n + 1)}. ${phraseBoites(n + 1)}`);
  });
  magasin.ecouter((e, avant) => { if (e.boite.length !== avant.boite.length) rendu(e, avant); });
  new ResizeObserver(() => { dernier = ''; rendu(magasin.lire()); }).observe(vitrine);
  rendu(magasin.lire());
}

// ---------- boîtes ouvertes ----------

export interface Plan { L: number; H: number; max: number; format: Format; echelle: number; }

export interface Ouvertes {
  rangement: Rangement;
  places: HTMLElement[];
}

/**
 * Dessine les boîtes ouvertes (dos, cannelés, avant) dans `cadre`.
 * Les places sont des boutons si `interactif`, de simples éléments sinon.
 */
export function dessinerOuvertes(cadre: HTMLElement, e: Etat, plan: Plan, interactif: boolean, troisD?: Boites3D | null): Ouvertes {
  const tailles = boites(e.boite.length);
  // en 3D, les boîtes sont dessinées par three.js ; ici ne restent que les zones à toucher
  const r = troisD ? troisD.disposer(e, plan.L, plan.H, plan.max, plan.format, plan.echelle) : range(tailles, plan.L, plan.H, plan.max, plan.format, plan.echelle);
  cadre.classList.toggle('ouvertes--3d', Boolean(troisD));
  const dos = troisD ? [] : r.caisses.map((c) => {
    const d = el('div', { class: 'caisse' }, el('img', { src: '/images/logo/cannelune-prune.svg', alt: '', width: 1212, height: 238 }));
    place(d, { x: c.x, y: c.y, w: c.w, h: c.h });
    d.style.setProperty('--bord', `${c.bord}px`);
    d.style.setProperty('--pli', `${c.pli}px`);
    d.style.setProperty('--pli2', `${c.pli2}px`);
    const logo = d.firstElementChild as HTMLImageElement;
    logo.style.top = `${c.motY}px`;
    logo.style.width = `${c.mot}px`;
    logo.style.marginLeft = `${c.motX}px`;
    return d;
  });
  const places = r.places.map((p) => {
    const sauce = e.boite[p.index];
    const vide = el('span', { class: 'place__vide' });
    place(vide, { x: p.ex, y: p.ey, w: p.ew, h: p.eh });
    const photo = el('img', { src: INFOS[sauce ?? 'Nature'].boite, alt: '', width: 320, height: 370, loading: 'lazy', decoding: 'async' });
    place(photo, { x: 0, y: 0, w: p.u, h: p.v });
    vide.hidden = Boolean(sauce);
    photo.hidden = !sauce;
    const b = interactif
      ? el('button', { type: 'button', class: 'place', 'data-index': p.index, tabindex: -1 }, vide, photo)
      : el('div', { class: 'place' }, vide, photo);
    place(b, { x: p.x, y: p.y, w: p.u, h: interactif ? p.prise : p.v });
    return b;
  });
  const avants = troisD ? [] : r.caisses.map((c) => {
    const a = el('div', { class: 'caisse__avant' });
    place(a, { x: c.x, y: c.fy, w: c.w, h: c.fh });
    return a;
  });
  const moteur = cadre.querySelector(':scope > .moteur-3d');
  cadre.replaceChildren(...(moteur ? [moteur] : []), ...dos, ...places, ...avants);
  if (plan.H === Infinity || plan.format === 'telephone') cadre.style.height = `${r.haut}px`;
  else cadre.style.removeProperty('height');
  return { rangement: r, places };
}

/** Met à jour une place sans tout redessiner (et la fait se soulever un instant). */
export function majPlace(b: HTMLElement, sauce: string | undefined, bouge: boolean): void {
  const vide = b.querySelector<HTMLElement>('.place__vide');
  const photo = b.querySelector<HTMLImageElement>('img');
  if (!vide || !photo) return;
  vide.hidden = Boolean(sauce);
  photo.hidden = !sauce;
  if (sauce) photo.src = INFOS[sauce as keyof typeof INFOS].boite;
  if (bouge) {
    b.classList.remove('est-pose');
    void b.offsetWidth;
    b.classList.add('est-pose');
  }
}

export const formatActuel = (): Format => (large.actif ? 'ordinateur' : 'telephone');
