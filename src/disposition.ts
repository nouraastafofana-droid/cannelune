// Disposition des boîtes, fonctions montreBoites et range du design d'origine.
// Fonctions pures : on leur donne une taille de cadre, elles rendent des rectangles.

import type { TailleBoite } from './commande';

export interface Fermee {
  taille: TailleBoite;
  grande: boolean;
  x: number; y: number; w: number; h: number;
  delai: number;
}

// Contour visible de chaque photo, en fraction du fichier (l'ombre part à droite et fausse le centre).
export const PHOTOS_BOITES = {
  grande: { l: 930, h: 718, x0: 0.048, x1: 0.647, y0: 0.042, y1: 0.897 },
  petite: { l: 800, h: 560, x0: 0.061, x1: 0.522, y0: 0.057, y1: 0.871 },
} as const;

const PART: Record<TailleBoite, number> = { 3: 0.54, 6: 0.68, 12: 0.84, 24: 1 };

/** Boîtes fermées : prune pour 12 et 24, lilas pour 3 et 6, centrées sur leur contour visible et posées sur le bas du cadre. */
export function montreBoites(tailles: readonly TailleBoite[], L: number, H: number): Fermee[] {
  const ecart = 0.12;
  const v = tailles.map((t) => {
    const p = t > 6 ? PHOTOS_BOITES.grande : PHOTOS_BOITES.petite;
    return { t, p, l: PART[t], h: (PART[t] * (p.y1 - p.y0) * p.h) / ((p.x1 - p.x0) * p.l) };
  });
  const total = v.reduce((a, x) => a + x.l, 0) + (v.length - 1) * ecart;
  const k = Math.min(L / total, H / 1.11);
  let x = (L - total * k) / 2;
  return v.map((o) => {
    const w = (o.l * k) / (o.p.x1 - o.p.x0);
    const h = (w * o.p.h) / o.p.l;
    const r: Fermee = {
      taille: o.t,
      grande: o.t > 6,
      x: Math.round(x - o.p.x0 * w),
      y: Math.round(H - o.p.y1 * h),
      w: Math.round(w),
      h: Math.round(h),
      delai: tailles.indexOf(o.t) * 0.18,
    };
    x += (o.l + ecart) * k;
    return r;
  });
}

export interface Caisse {
  x: number; y: number; w: number; h: number;
  colonnes: number; rangs: number;
  bord: number; pli: number; pli2: number;
  mot: number; motX: number; motY: number;
  /** avant de la boîte, qui masque le pied des cannelés */
  fy: number; fh: number;
}

export interface Place {
  index: number;
  caisse: number;
  colonne: number; rang: number;
  x: number; y: number;
  /** largeur et hauteur de la photo du cannelé */
  u: number; v: number;
  /** hauteur de la zone qu'on peut toucher (le rang du dessus est en partie caché) */
  prise: number;
  /** ombre d'une place vide */
  ex: number; ey: number; ew: number; eh: number;
}

export interface Rangement {
  caisses: Caisse[];
  places: Place[];
  haut: number;
  u: number;
}

export type Format = 'ordinateur' | 'telephone';

/** Une partie de la commande : les boîtes à dessiner, l'index de leur premier cannelé et la hauteur du cadre. */
export interface Partie { tailles: TailleBoite[]; debut: number; haut: number; }

/** Forme (colonnes, rangs) d'une boîte de chaque taille : la boîte de 24 a 6 colonnes et 4 rangs, assez basse pour tenir dans un écran de téléphone. */
export function forme(t: TailleBoite, _format?: Format): [number, number] {
  return t === 24 ? [6, 4] : t === 12 ? [4, 3] : t === 6 ? [3, 2] : [3, 1];
}

/**
 * Range les boîtes ouvertes dans un cadre L × H : cherche la plus grande taille de cannelé u qui tient.
 * Sur téléphone, le cadre prend la hauteur qu'il faut ; avec `hauteur`, il prend cette hauteur-là
 * et les boîtes y sont centrées (une boîte à la fois, dans un cadre qui ne change pas de taille).
 */
export function range(tailles: readonly TailleBoite[], L: number, H: number, max: number, format: Format, echelle = 1, rapport?: (colonnes: number, rangs: number) => number, hauteur?: number): Rangement {
  // comme le design d'origine : on descend de 2 px en 2 px, sans passer sous 30 px (à l'échelle du cadre)
  const pas = 2 * echelle, plancher = 30 * echelle;
  type B = { t: TailleBoite; c: number; l: number; w: number; h: number };
  type R = { w: number; h: number; b: B[] };
  let u = max;
  let rangs: R[] = [];
  const essaie = (u: number): R[] => {
    const r: R[] = [];
    for (const t of tailles) {
      const [c, l] = forme(t, format);
      const w = c * 0.92 * u + 0.18 * u;
      // en 3D, la hauteur suit la projection réelle de la boîte (rapport hauteur / largeur)
      const b: B = { t, c, l, w, h: rapport ? w * rapport(c, l) : 0.5 * u + (l - 1) * 0.46 * u + 1.156 * u };
      const d = r[r.length - 1];
      if (d && d.w + 0.4 * u + b.w <= L) {
        d.w += 0.4 * u + b.w;
        d.h = Math.max(d.h, b.h);
        d.b.push(b);
      } else r.push({ w: b.w, h: b.h, b: [b] });
    }
    return r;
  };
  for (; u > plancher; u -= pas) {
    rangs = essaie(u);
    const largeur = Math.max(...rangs.map((x) => x.w));
    const hauteur = rangs.reduce((a, x) => a + x.h, 0) + (rangs.length - 1) * 0.35 * u;
    if ((largeur <= L && hauteur <= H) || u - pas <= plancher) break;
  }
  const q = (x: number) => Math.round(x * 10) / 10;
  const haut = q(rangs.reduce((a, x) => a + x.h, 0) + (rangs.length - 1) * 0.35 * u);
  const caisses: Caisse[] = [];
  const places: Place[] = [];
  let y = hauteur !== undefined ? (hauteur - haut) / 2 : format === 'telephone' ? 0 : (H - haut) / 2;
  let i = 0;
  for (const g of rangs) {
    let x = (L - g.w) / 2;
    for (const b of g.b) {
      const y0 = y + g.h - b.h;
      const mot = u * (format === 'telephone' ? (b.c > 3 ? 1.6 : 1.3) : b.c > 3 ? 1.5 : 1.15);
      caisses.push({
        x: q(x), y: q(y0), w: q(b.w), h: q(b.h), colonnes: b.c, rangs: b.l,
        bord: q(Math.max(2, u * 0.035)), pli: q(u * 0.5), pli2: q(u * 0.62),
        mot: q(mot), motX: q(-mot / 2), motY: q(0.24 * u - mot * 0.098),
        fy: q(y0 + b.h - 0.36 * u), fh: q(0.36 * u),
      });
      for (let k = 0; k < b.t; k++, i++) {
        const l = Math.floor(k / b.c);
        places.push({
          index: i, caisse: caisses.length - 1, colonne: k % b.c, rang: l,
          x: q(x + 0.05 * u + (k % b.c) * 0.92 * u), y: q(y0 + 0.44 * u + l * 0.46 * u),
          u: q(u), v: q(1.156 * u), prise: q(l === b.l - 1 ? u : 0.46 * u),
          ex: q(0.16 * u), ey: q(0.76 * u), ew: q(0.68 * u), eh: q(0.24 * u),
        });
      }
      x += b.w + 0.4 * u;
    }
    y += g.h + 0.35 * u;
  }
  return { caisses, places, haut: hauteur ?? haut, u };
}
