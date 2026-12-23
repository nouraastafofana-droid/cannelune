// Boîtes : le nombre (1 à 50) et les boîtes fermées qui y correspondent.
// Plus le dessin des boîtes ouvertes, partagé par « Composer » et le récapitulatif.

import { ajouter, boites, fixerNombre, MAX, MIN, phraseBoites, pile, quantite, retirer, saisirNombre, type Etat, type Magasin, type TailleBoite } from './commande';
import { INFOS } from './donnees';
import { montreBoites, range, type Format, type Partie, type Rangement } from './disposition';
import { annoncer, calme, el, large, place, trouve } from './outils';
import type { Boites3D } from './trois/boites3d';

export const PHOTO = {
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
  const nombre = trouve<HTMLInputElement>('[data-nombre]');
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
  const tactile = matchMedia('(pointer: coarse)');
  // tant qu'on tape, rien ne réécrit le champ
  let edition = false;
  const rendu = (e: Etat, avant?: Etat) => {
    const n = e.boite.length;
    if (!edition) nombre.value = String(n);
    phrase.textContent = phraseBoites(n);
    moins.setAttribute('aria-disabled', String(n <= MIN));
    plus.setAttribute('aria-disabled', String(n >= MAX));
    const cle = boites(n).join('+');
    if (cle !== dernier) { dernier = cle; dessinerFermees(vitrine, boites(n)); }
    if (avant && pile(n) && !pile(avant.boite.length)) rebondir();
  };
  const dire = (n: number) => annoncer(`${quantite(n)}. ${phraseBoites(n)}`);

  // ---- le nombre se tape au clavier ; les boîtes changent à la validation ----
  const valider = () => {
    if (!edition) return;
    edition = false;
    const avant = magasin.lire().boite.length;
    const { nombre: n, message } = saisirNombre(nombre.value, avant);
    nombre.value = String(n);
    magasin.agir((e) => fixerNombre(e, n));
    if (message) {
      // le mot reste à la place de la phrase jusqu'au prochain changement
      phrase.textContent = message;
      annoncer(`${message} ${quantite(n)}. ${phraseBoites(n)}`);
    } else if (n !== avant) dire(n);
  };
  const annuler = () => {
    edition = false;
    nombre.value = String(magasin.lire().boite.length);
    nombre.select();
  };
  // toucher le nombre le sélectionne en entier : on tape directement par-dessus
  let selectionne = false;
  nombre.addEventListener('focus', () => {
    selectionne = true;
    nombre.select();
    // une image plus tard, certains navigateurs ont replacé le curseur ; sauf si l'on a déjà commencé à taper
    requestAnimationFrame(() => { if (document.activeElement === nombre && !edition) nombre.select(); });
  });
  nombre.addEventListener('mouseup', (ev) => {
    // le relâchement du doigt ou du clic placerait le curseur et perdrait la sélection
    // tant qu'on n'a rien tapé, chaque toucher resélectionne tout
    if (selectionne || !edition) { ev.preventDefault(); nombre.select(); }
    selectionne = false;
  });
  // chiffres seulement : tout autre caractère est refusé avant d'apparaître
  nombre.addEventListener('beforeinput', (ev) => {
    if (ev.inputType.startsWith('insert') && ev.inputType !== 'insertFromPaste' && ev.data !== null && /\D/.test(ev.data)) ev.preventDefault();
  });
  // le collage suit la même règle que la frappe : « 24 », « 12,5 » donne 12 ; autre chose est ignoré
  nombre.addEventListener('paste', (ev) => {
    ev.preventDefault();
    const texte = (ev.clipboardData?.getData('text') ?? '').replace(/[\s\u00a0\u202f]/g, '');
    const chiffres = /^(\d+)(?:[.,]\d*)?$/.exec(texte)?.[1];
    if (!chiffres) return;
    nombre.setRangeText(chiffres, nombre.selectionStart ?? 0, nombre.selectionEnd ?? nombre.value.length, 'end');
    nombre.dispatchEvent(new Event('input'));
  });
  nombre.addEventListener('input', () => {
    edition = true;
    // filet de sécurité (glisser-déposer, saisie automatique) : chiffres seulement, trois au plus
    const propre = nombre.value.replace(/\D/g, '').slice(0, 3);
    if (propre !== nombre.value) nombre.value = propre;
  });
  nombre.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      valider();
      // sur téléphone, Entrée referme le clavier ; à l'ordinateur, on peut retaper aussitôt
      if (tactile.matches) nombre.blur(); else nombre.select();
    }
    else if (ev.key === 'Escape' && edition) { ev.preventDefault(); annuler(); }
  });
  nombre.addEventListener('blur', valider);

  // ---- − et + : un appui, un cannelé ; rester appuyé fait défiler de plus en plus vite ----
  const pas = (sens: 1 | -1): boolean => {
    const n = magasin.lire().boite.length;
    if (sens > 0 ? n >= MAX : n <= MIN) return false;
    if (edition) valider();
    magasin.agir(sens > 0 ? ajouter : retirer);
    return true;
  };
  const repeter = (bouton: HTMLButtonElement, sens: 1 | -1) => {
    let minuterie = 0;
    let appui = false;
    let repete = false;
    const arreter = () => {
      if (minuterie) { clearTimeout(minuterie); minuterie = 0; }
      // une seule annonce, à la fin du défilement
      if (appui && repete) dire(magasin.lire().boite.length);
      appui = false;
    };
    // 450 ms avant de partir, puis un pas toutes les 180 ms qui raccourcit jusqu'à 35 ms
    // (120 ms au plus vite quand les animations sont réduites)
    const suivant = (delai: number) => {
      minuterie = window.setTimeout(() => {
        repete = true;
        if (pas(sens)) suivant(Math.max(calme.actif ? 120 : 35, repete && delai < 450 ? delai * 0.85 : 180));
        else minuterie = 0;
      }, delai);
    };
    bouton.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      appui = true;
      repete = false;
      if (minuterie) clearTimeout(minuterie);
      suivant(450);
    });
    for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) bouton.addEventListener(fin, arreter);
    // un appui long ne doit pas ouvrir de menu sur téléphone
    bouton.addEventListener('contextmenu', (ev) => ev.preventDefault());
    bouton.addEventListener('click', (ev) => {
      // après un défilement, le clic du relâchement est déjà compté (le clavier, lui, compte toujours)
      if (repete && ev.detail > 0) { repete = false; return; }
      repete = false;
      if (pas(sens)) dire(magasin.lire().boite.length);
    });
  };
  repeter(moins, -1);
  repeter(plus, 1);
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

/** Hauteur de la plus haute de ces boîtes dessinée seule, en 3D ou en 2D. */
export function hauteurUne(tailles: readonly TailleBoite[], plan: Plan, troisD?: Boites3D | null): number {
  if (troisD) return troisD.hauteur(tailles, plan.L, plan.H, plan.max, plan.format, plan.echelle);
  return Math.max(...[...new Set(tailles)].map((t) => range([t], plan.L, plan.H, plan.max, plan.format, plan.echelle).haut));
}

/**
 * Dessine les boîtes ouvertes (dos, cannelés, avant) dans `cadre`.
 * Les places sont des boutons si `interactif`, de simples éléments sinon.
 * Avec `partie`, seules ces boîtes sont dessinées (une à la fois sur téléphone), dans un cadre de hauteur fixe.
 */
export function dessinerOuvertes(cadre: HTMLElement, e: Etat, plan: Plan, interactif: boolean, troisD?: Boites3D | null, partie?: Partie): Ouvertes {
  const tailles = partie?.tailles ?? boites(e.boite.length);
  // en 3D, les boîtes sont dessinées par three.js ; ici ne restent que les zones à toucher
  const r = troisD
    ? troisD.disposer(e, plan.L, plan.H, plan.max, plan.format, plan.echelle, partie)
    : decaler(range(tailles, plan.L, plan.H, plan.max, plan.format, plan.echelle, undefined, partie?.haut), partie?.debut ?? 0);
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

/** Les places d'une partie de la commande portent l'index de leur cannelé dans toute la commande. */
function decaler(r: Rangement, debut: number): Rangement {
  return debut ? { ...r, places: r.places.map((p) => ({ ...p, index: p.index + debut })) } : r;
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
