// Composer : on répartit les sauces cannelé par cannelé dans les boîtes ouvertes.

import { aide, boites, choisirMode, compter, enumerer, melanger, poser, prendre, SAUCES, type Etat, type Magasin, type Mode, type Sauce, type TailleBoite } from './commande';
import { INFOS } from './donnees';
import { dessinerOuvertes, hauteurUne, majPlace, PHOTO, type Ouvertes, type Plan } from './boites';
import type { Partie } from './disposition';
import { annoncer, calme, el, large, trouve } from './outils';
import type { Boites3D } from './trois/boites3d';

/** Le cadre de l'atelier, mesuré, à l'échelle du design d'origine. */
export function planAtelier(cadre: HTMLElement): Plan {
  const r = cadre.getBoundingClientRect();
  if (large.actif) {
    const s = r.width / 820;
    return { L: r.width, H: r.width * (700 / 820), max: 170 * s, format: 'ordinateur', echelle: s };
  }
  const s = r.width / 340;
  return { L: r.width, H: Infinity, max: 112 * s, format: 'telephone', echelle: s };
}

const nomPlace = (i: number, s: Sauce | undefined, choisi = false) =>
  s ? `Cannelé ${i + 1}, ${s.toLowerCase()}${choisi ? ', attend sa sauce' : ''}` : 'Place libre, ajouter un cannelé';

/** Ce que contient une boîte de `t` places, en mots : « 12 caramel au miso et 12 pistache », « 5 citron et une place libre ». */
function contenuBoite(sauces: readonly Sauce[], t: number): string {
  const l = SAUCES.map((s) => [s, sauces.filter((x) => x === s).length] as const).filter(([, n]) => n > 0);
  const mots = l.map(([s, n]) => `${n} ${s.charAt(0).toLowerCase()}${s.slice(1)}`);
  const libres = t - sauces.length;
  if (libres > 0) mots.push(libres > 1 ? `${libres} places libres` : 'une place libre');
  return enumerer(mots);
}

export function initComposer(magasin: Magasin): { brancher3D(f: (hote: HTMLElement) => Boites3D): void } {
  const liste = trouve('[data-pinceaux]');
  const enMain = trouve('[data-en-main]');
  const atelier = trouve('[data-atelier]');
  const vignettes = trouve('[data-vignettes]');

  // ----- les sauces à poser -----
  const pinceaux = new Map<Sauce, { bouton: HTMLButtonElement; combien: HTMLElement }>();
  for (const s of SAUCES) {
    const combien = el('span', { class: 'pinceau__combien' });
    const bouton = el('button', { type: 'button', class: 'pinceau', 'aria-pressed': 'false' },
      el('span', { class: 'pinceau__rond' }, el('img', { src: INFOS[s].pastille, alt: '', width: 40, height: 40, loading: 'lazy', decoding: 'async' })),
      el('span', { class: 'pinceau__nom', text: s }),
      combien);
    bouton.addEventListener('click', () => magasin.agir((e) => prendre(e, s)));
    liste.append(bouton);
    pinceaux.set(s, { bouton, combien });
  }

  // ----- les deux modes : de vrais boutons radio, donc flèches et lecteurs d'écran sans rien ajouter -----
  const aideEl = trouve('[data-aide]');
  const modes = [...document.querySelectorAll<HTMLInputElement>('[data-mode]')];
  for (const r of modes) {
    // le clic arrive avant le changement : si « Un peu de tout » était déjà coché, c'est un rappui → autre répartition
    r.addEventListener('click', () => { if (r.value === 'mix' && magasin.lire().mode === 'mix') magasin.agir(melanger); });
    r.addEventListener('change', () => { if (r.checked) magasin.agir((e) => choisirMode(e, r.value as Mode)); });
  }
  const ecrireAide = (e: Etat) => {
    const texte = aide(e);
    // en mode cannelé par cannelé, sur ordinateur, on rappelle qu'on peut glisser
    const glisser = e.mode === 'mix' && e.choisi < 0 ? el('span', { class: 'seulement-ordinateur', text: ' Gardez le clic enfoncé pour en napper plusieurs.' }) : '';
    if (aideEl.firstChild?.textContent === texte && aideEl.childNodes.length === (glisser ? 2 : 1)) return;
    aideEl.replaceChildren(texte, glisser);
  };

  // ----- les boîtes ouvertes -----
  // Sur ordinateur, toutes les boîtes sont ouvertes côte à côte. Sur téléphone, une seule est ouverte,
  // dans un cadre à la hauteur de la plus grande ; les autres attendent, fermées, en vignettes au-dessus.
  let vue: Ouvertes | null = null;
  let troisD: Boites3D | null = null;
  let cle = '';
  /** place qui reçoit la tabulation, comptée dans la boîte ouverte */
  let focus = 0;
  /** boîte ouverte sur téléphone */
  let ouverte = 0;
  /** index du premier cannelé dessiné */
  let debut = 0;

  const partieDe = (e: Etat, plan: Plan): Partie | undefined => {
    if (plan.format !== 'telephone') return undefined;
    const tailles = boites(e.boite.length);
    ouverte = Math.min(ouverte, tailles.length - 1);
    return {
      tailles: [tailles[ouverte] as TailleBoite],
      debut: tailles.slice(0, ouverte).reduce((a, t) => a + t, 0),
      haut: hauteurUne(tailles, plan, troisD),
    };
  };
  const cleDe = (e: Etat, plan: Plan) =>
    `${boites(e.boite.length).join('+')}|${Math.round(plan.L)}|${plan.format}|${plan.format === 'telephone' ? Math.min(ouverte, boites(e.boite.length).length - 1) : 0}|${troisD ? 3 : 2}`;

  const etiqueter = (e: Etat) => {
    if (!vue) return;
    troisD?.selectionner(e.choisi);
    vue.places.forEach((b, k) => {
      const i = debut + k;
      b.setAttribute('aria-label', nomPlace(i, e.boite[i], i === e.choisi));
      b.classList.toggle('est-choisi', i === e.choisi);
      b.tabIndex = k === focus ? 0 : -1;
    });
  };

  const dessine = (e: Etat, ouvrir = false) => {
    const plan = planAtelier(atelier);
    if (!plan.L) return;
    const partie = partieDe(e, plan);
    cle = cleDe(e, plan);
    const avaitFocus = atelier.contains(document.activeElement);
    vue = dessinerOuvertes(atelier, e, plan, true, troisD, partie);
    debut = partie?.debut ?? 0;
    focus = Math.max(0, Math.min(focus, vue.places.length - 1));
    etiqueter(e);
    if (ouvrir) {
      // la boîte qu'on vient de choisir s'ouvre : couvercle en 3D, simple fondu en 2D
      if (troisD) troisD.animerOuverture();
      else if (!calme.actif) {
        atelier.classList.remove('est-ouverte');
        void atelier.offsetWidth;
        atelier.classList.add('est-ouverte');
      }
    }
    if (avaitFocus) vue.places[focus]?.focus();
  };

  // ----- les vignettes : une par boîte, sur téléphone, quand il y en a plusieurs -----
  const dessinerVignettes = (e: Etat) => {
    const tailles = boites(e.boite.length);
    const montrer = !large.actif && tailles.length > 1;
    vignettes.hidden = !montrer;
    if (!montrer) { if (vignettes.firstChild) vignettes.replaceChildren(); return; }
    const k = Math.min(ouverte, tailles.length - 1);
    if (vignettes.children.length !== tailles.length) {
      vignettes.replaceChildren(...tailles.map((_, j) => {
        const b = el('button', { type: 'button', class: 'vignette', 'aria-pressed': 'false', 'data-boite': j },
          el('img', { class: 'vignette__boite', src: '', alt: '', width: 930, height: 718, decoding: 'async' }),
          el('span', { class: 'vignette__texte' },
            el('span', { class: 'vignette__taille' }),
            el('span', { class: 'vignette__sauces' })));
        return b;
      }));
    }
    let d = 0;
    tailles.forEach((t, j) => {
      const b = vignettes.children[j] as HTMLButtonElement;
      const contenu = e.boite.slice(d, d + t);
      d += t;
      const photo = t > 6 ? PHOTO.grande : PHOTO.petite;
      const img = b.querySelector('img');
      if (img && img.getAttribute('src') !== photo.src) { img.src = photo.src; img.width = t > 6 ? 930 : 800; img.height = t > 6 ? 718 : 560; }
      const taille = b.querySelector('.vignette__taille');
      if (taille) taille.textContent = String(t);
      const points = b.querySelector('.vignette__sauces');
      const presentes = SAUCES.filter((s) => contenu.includes(s));
      if (points && points.getAttribute('data-sauces') !== presentes.join('|')) {
        points.setAttribute('data-sauces', presentes.join('|'));
        points.replaceChildren(...presentes.map((s) => {
          const p = el('span', { class: 'vignette__point' });
          p.style.setProperty('--teinte', INFOS[s].teinte);
          return p;
        }));
      }
      const active = j === k;
      b.setAttribute('aria-pressed', String(active));
      b.classList.toggle('est-ouverte', active);
      b.setAttribute('aria-label', `Boîte ${j + 1} sur ${tailles.length}, de ${t} : ${contenuBoite(contenu, t)}${active ? ', ouverte' : ''}`);
    });
  };

  const ouvrirBoite = (j: number) => {
    const e = magasin.lire();
    const tailles = boites(e.boite.length);
    if (j < 0 || j >= tailles.length || j === ouverte) return;
    ouverte = j;
    focus = 0;
    dessinerVignettes(e);
    dessine(e, true);
    const d = tailles.slice(0, j).reduce((a, t) => a + t, 0);
    annoncer(`Boîte ${j + 1} ouverte, de ${tailles[j]} : ${contenuBoite(e.boite.slice(d, d + (tailles[j] ?? 0)), tailles[j] ?? 0)}`);
  };
  vignettes.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest<HTMLElement>('.vignette') : null;
    if (b) ouvrirBoite(Number(b.dataset['boite']));
  });

  const rendu = (e: Etat, avant?: Etat) => {
    for (const [s, p] of pinceaux) {
      p.bouton.setAttribute('aria-pressed', String(s === e.pinceau));
      const n = compter(e, s);
      p.combien.textContent = n ? String(n) : '';
      // nom lu par les lecteurs d'écran : « Caramel au miso, 17 cannelés » plutôt que « Caramel au miso17 »
      p.bouton.setAttribute('aria-label', n ? `${s}, ${n} cannelé${n > 1 ? 's' : ''}` : s);
    }
    enMain.textContent = e.pinceau;
    for (const r of modes) r.checked = r.value === e.mode;
    ecrireAide(e);
    dessinerVignettes(e);
    const plan = planAtelier(atelier);
    if (!vue || cleDe(e, plan) !== cle) { dessine(e); return; }
    if (avant && avant.boite !== e.boite) {
      troisD?.appliquer(e);
      vue.places.forEach((b, k) => {
        const i = debut + k;
        if (avant.boite[i] !== e.boite[i]) majPlace(b, e.boite[i], Boolean(avant.boite[i] && e.boite[i]));
      });
    }
    etiqueter(e);
  };

  // ----- toucher, glisser, clavier -----
  const indexDe = (cible: EventTarget | null): number => {
    const b = cible instanceof Element ? cible.closest<HTMLElement>('.place') : null;
    return b?.dataset['index'] !== undefined ? Number(b.dataset['index']) : -1;
  };
  const toucher = (i: number) => {
    const avant = magasin.lire();
    magasin.agir((e) => poser(e, i));
    const apres = magasin.lire();
    if (apres !== avant) {
      if (apres.boite.length > avant.boite.length) annoncer(`Cannelé ${apres.boite.length} ajouté, ${apres.pinceau.toLowerCase()}`);
      else annoncer(nomPlace(i, apres.boite[i]));
    }
  };

  let peint = false;
  atelier.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType !== 'mouse' || ev.button !== 0) return;
    const i = indexDe(ev.target);
    if (i < 0 || i >= magasin.lire().boite.length) return; // place vide : au clic
    peint = true;
    toucher(i);
  });
  atelier.addEventListener('pointermove', (ev) => {
    if (!peint || !(ev.buttons & 1)) { peint = false; return; }
    const i = indexDe(document.elementFromPoint(ev.clientX, ev.clientY));
    if (i >= 0 && i < magasin.lire().boite.length) toucher(i);
  });
  addEventListener('pointerup', () => { peint = false; });
  atelier.addEventListener('click', (ev) => {
    const i = indexDe(ev.target);
    if (i < 0) return;
    focus = i - debut;
    toucher(i);
    if (vue) etiqueter(magasin.lire());
  });

  // flèches : une seule place dans l'ordre de tabulation, on se déplace dedans
  atelier.addEventListener('keydown', (ev) => {
    if (!vue) return;
    const i = indexDe(ev.target) - debut;
    if (i < 0) return;
    const p = vue.rangement.places[i];
    const c = p ? vue.rangement.caisses[p.caisse] : undefined;
    const cols = c?.colonnes ?? 1;
    const d: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
    let j = -1;
    if (ev.key in d) j = i + (d[ev.key] ?? 0);
    else if (ev.key === 'Home') j = 0;
    else if (ev.key === 'End') j = vue.places.length - 1;
    else return;
    ev.preventDefault();
    j = Math.max(0, Math.min(vue.places.length - 1, j));
    focus = j;
    etiqueter(magasin.lire());
    vue.places[j]?.focus();
  });

  magasin.ecouter((e, avant) => {
    if (e.boite !== avant.boite || e.pinceau !== avant.pinceau || e.mode !== avant.mode || e.choisi !== avant.choisi || e.melange !== avant.melange) rendu(e, avant);
  });
  let largeur = 0;
  new ResizeObserver(([x]) => {
    const w = Math.round(x?.contentRect.width ?? 0);
    if (w === largeur) return; // sur téléphone la hauteur suit le contenu : on ne réagit qu'à la largeur
    largeur = w;
    cle = '';
    rendu(magasin.lire());
  }).observe(atelier);
  large.ecouter(() => { cle = ''; rendu(magasin.lire()); });
  rendu(magasin.lire());
  return {
    brancher3D(f) {
      troisD = f(atelier);
      cle = '';
      rendu(magasin.lire());
    },
  };
}
