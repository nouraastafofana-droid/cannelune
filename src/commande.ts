// État de la commande : le seul endroit où vivent les règles.
// Aucune dépendance à la page : testé dans tests/commande.test.ts.

export const SAUCES = [
  'Caramel au miso',
  'Chocolat et piment fumé',
  'Framboise et Timut',
  'Citron',
  'Pistache',
  'Praliné sésame noir',
  'Nature',
] as const;

export type Sauce = (typeof SAUCES)[number];
export type Comptoir = 'gare' | 'arcades' | 'canal';
export type TailleBoite = 3 | 6 | 12 | 24;
/** « Une seule sauce » (une) ou « Un peu de tout » (mix) */
export type Mode = 'une' | 'mix';

export const MIN = 1;
export const MAX = 50;
export const DEPART = 17;
export const SAUCE_DEPART: Sauce = 'Caramel au miso';
export const COMPTOIRS: readonly Comptoir[] = ['gare', 'arcades', 'canal'];

export const LIEUX: Record<Comptoir, string> = { arcades: 'aux Arcades', gare: 'à la Gare', canal: 'au Canal' };

export interface Etat {
  /** une sauce par cannelé, dans l'ordre des boîtes */
  readonly boite: readonly Sauce[];
  /** la sauce « en main » pour composer */
  readonly pinceau: Sauce;
  /** la sauce montrée au Nappomatic */
  readonly sauce: Sauce;
  /** « Une seule sauce » : la sauce en main nappe tout ; « Un peu de tout » : cannelé par cannelé */
  readonly mode: Mode;
  /** cannelé sélectionné qui attend sa sauce (-1 : aucun) */
  readonly choisi: number;
  /** vrai quand la répartition vient de « Un peu de tout » (pour le texte d'aide) */
  readonly melange: boolean;
  /** nombre de répartitions déjà proposées : chacune diffère de la précédente */
  readonly tirage: number;
  readonly comptoir: Comptoir;
  /** numéro du ticket, 0 tant que rien n'est commandé */
  readonly numero: number;
}

export const estSauce = (x: unknown): x is Sauce => typeof x === 'string' && (SAUCES as readonly string[]).includes(x);
export const estComptoir = (x: unknown): x is Comptoir => typeof x === 'string' && (COMPTOIRS as readonly string[]).includes(x);
const borne = (n: number): number => Math.min(MAX, Math.max(MIN, Math.trunc(Number.isFinite(n) ? n : MIN)));

export function etatInitial(): Etat {
  return {
    boite: Array<Sauce>(DEPART).fill(SAUCE_DEPART),
    pinceau: SAUCE_DEPART,
    sauce: SAUCE_DEPART,
    mode: 'une',
    choisi: -1,
    melange: false,
    tirage: 0,
    comptoir: 'arcades',
    numero: 0,
  };
}

// ---------- actions : chacune rend un nouvel état, jamais une modification en place ----------

/** Au Nappomatic. En « Une seule sauce », la sauce remplit toutes les boîtes ; sinon elle passe seulement en main. */
export function choisirSauce(e: Etat, s: Sauce): Etat {
  if (!estSauce(s)) return e;
  return { ...e, sauce: s, pinceau: s, boite: e.mode === 'une' ? e.boite.map(() => s) : e.boite, numero: 0 };
}

/** Le cannelé sélectionné, s'il existe encore. */
const garde = (choisi: number, n: number): number => (choisi < n ? choisi : -1);

/** Ajouter un cannelé lui donne la sauce en main. */
export function ajouter(e: Etat): Etat {
  if (e.boite.length >= MAX) return e;
  return { ...e, boite: [...e.boite, e.pinceau], numero: 0 };
}

/** Retirer enlève le dernier. */
export function retirer(e: Etat): Etat {
  if (e.boite.length <= MIN) return e;
  return { ...e, boite: e.boite.slice(0, -1), choisi: garde(e.choisi, e.boite.length - 1), numero: 0 };
}

/**
 * Fixe directement le nombre (borné). Diminuer enlève les derniers et garde les autres.
 * Les cannelés ajoutés prennent la sauce en main en « Une seule sauce »,
 * et prolongent la répartition en cours en « Un peu de tout ».
 */
export function fixerNombre(e: Etat, n: number): Etat {
  const m = borne(n);
  if (m === e.boite.length) return e;
  if (m < e.boite.length) return { ...e, boite: e.boite.slice(0, m), choisi: garde(e.choisi, m), numero: 0 };
  const ajout = e.mode === 'mix'
    ? repartir(m, Math.max(0, e.tirage - 1)).slice(e.boite.length)
    : Array<Sauce>(m - e.boite.length).fill(e.pinceau);
  return { ...e, boite: [...e.boite, ...ajout], numero: 0 };
}

export const TROP = "On s'arrête à 50, c'est déjà une belle fournée.";

export interface Saisie {
  /** le nombre retenu, toujours entre 1 et 50 */
  nombre: number;
  /** message à montrer et à annoncer, vide s'il n'y a rien à dire */
  message: string;
}

/**
 * Ce qu'on a tapé (ou collé) dans le grand nombre.
 * Chiffres seulement, espaces tolérés autour et entre les milliers ; « 12,5 » garde 12.
 * Vide, 0 ou autre chose que des chiffres : l'ancien nombre revient. Au-dessus de 50 : 50, avec un mot.
 */
export function saisirNombre(texte: string, ancien: number): Saisie {
  const t = texte.replace(/[\s\u00a0\u202f]/g, '');
  const m = /^(\d+)(?:[.,]\d*)?$/.exec(t);
  const n = m ? Number(m[1]) : 0;
  if (!(n >= MIN)) return { nombre: borne(ancien), message: '' };
  if (n > MAX) return { nombre: MAX, message: TROP };
  return { nombre: n, message: '' };
}

/**
 * Toucher une sauce de la liste.
 * « Une seule sauce » : elle nappe tous les cannelés.
 * « Un peu de tout » : elle passe en main sans rien changer, sauf si un cannelé attend sa sauce : elle s'applique à lui seul.
 */
export function prendre(e: Etat, s: Sauce): Etat {
  if (!estSauce(s)) return e;
  if (e.mode === 'une') {
    if (s === e.pinceau && e.boite.every((x) => x === s)) return e;
    return { ...e, pinceau: s, boite: e.boite.map(() => s), numero: 0 };
  }
  if (e.choisi >= 0) {
    const i = e.choisi;
    return { ...e, pinceau: s, choisi: -1, boite: e.boite.map((x, k) => (k === i ? s : x)), numero: e.boite[i] === s ? e.numero : 0 };
  }
  if (s === e.pinceau) return e;
  return { ...e, pinceau: s };
}

/**
 * Toucher un cannelé. Une place vide en ajoute un.
 * En « Une seule sauce », on passe en « Un peu de tout » sans rien mélanger : le cannelé est sélectionné et attend sa sauce.
 * Tant qu'un cannelé attend, en toucher un autre déplace la sélection. Sinon, le cannelé prend la sauce en main.
 */
export function poser(e: Etat, i: number): Etat {
  if (!Number.isInteger(i) || i < 0) return e;
  if (i >= e.boite.length) return i < capacite(e.boite.length) ? ajouter(e) : e;
  if (e.mode === 'une') return { ...e, mode: 'mix', choisi: i, melange: false };
  if (e.choisi >= 0) return e.choisi === i ? e : { ...e, choisi: i };
  if (e.boite[i] === e.pinceau) return e;
  return { ...e, boite: e.boite.map((x, k) => (k === i ? e.pinceau : x)), numero: 0 };
}

/**
 * Une répartition des sept choix, différente à chaque tirage :
 * le 0 alterne dans l'ordre (caramel, chocolat, framboise…), les suivants décalent le départ et changent le pas.
 */
export function repartir(n: number, tirage: number): Sauce[] {
  const k = Math.max(0, Math.trunc(tirage));
  const pas = 1 + (Math.floor(k / SAUCES.length) % (SAUCES.length - 1));
  const depart = k % SAUCES.length;
  return Array.from({ length: borne(n) }, (_, i) => SAUCES[(depart + i * pas) % SAUCES.length] as Sauce);
}

/** Choisir (ou rechoisir) « Un peu de tout » : répartit les sept choix aussitôt, autrement à chaque fois. */
export function melanger(e: Etat): Etat {
  return { ...e, mode: 'mix', choisi: -1, melange: true, boite: repartir(e.boite.length, e.tirage), tirage: e.tirage + 1, numero: 0 };
}

/** Choisir un mode. Revenir à « Une seule sauce » nappe tout avec la sauce en main. */
export function choisirMode(e: Etat, m: Mode): Etat {
  if (m === 'mix') return e.mode === 'mix' ? e : melanger(e);
  if (m !== 'une' || e.mode === 'une') return e;
  return { ...e, mode: 'une', choisi: -1, melange: false, boite: e.boite.map(() => e.pinceau), numero: 0 };
}

export const AIDE = {
  une: 'Touchez une sauce, toute la commande la suit.',
  melange: 'On a mélangé pour vous. Pour changer, prenez une sauce et touchez un cannelé.',
  choisi: 'Ce cannelé attend sa sauce : touchez celle que vous voulez.',
  mix: 'Prenez une sauce, puis touchez les cannelés à napper.',
} as const;

/** Le texte d'aide sous le choix du mode. */
export function aide(e: Etat): string {
  if (e.mode === 'une') return AIDE.une;
  if (e.choisi >= 0) return AIDE.choisi;
  return e.melange ? AIDE.melange : AIDE.mix;
}

export function choisirComptoir(e: Etat, c: Comptoir): Etat {
  if (!estComptoir(c)) return e;
  return { ...e, comptoir: c, numero: 0 };
}

/** Numéro décoratif à quatre chiffres, tiré par crypto.getRandomValues. Rien n'est envoyé. */
export function tirerNumero(remplir: (t: Uint32Array<ArrayBuffer>) => void = (t) => { crypto.getRandomValues(t); }): number {
  const t = new Uint32Array(1);
  remplir(t);
  return 1000 + ((t[0] ?? 0) % 9000);
}

export function commander(e: Etat, numero = tirerNumero()): Etat {
  const n = Math.trunc(numero);
  return { ...e, numero: n >= 1000 && n <= 9999 ? n : 1000 };
}

/** « Modifier ma commande » : on revient aux boîtes ouvertes, composition intacte. */
export function modifier(e: Etat): Etat {
  return e.numero ? { ...e, numero: 0 } : e;
}

// ---------- ce qu'on en déduit ----------

/** Tant qu'il reste des cannelés : 13 à 18 → une boîte de 12 ; sinon la plus petite qui contient tout, ou 24. */
export function boites(n: number): TailleBoite[] {
  const r: TailleBoite[] = [];
  let reste = borne(n);
  while (reste > 0) {
    const t: TailleBoite = reste >= 13 && reste <= 18 ? 12 : (([3, 6, 12, 24] as const).find((x) => x >= reste) ?? 24);
    r.push(t);
    reste -= t;
  }
  return r;
}

export const capacite = (n: number): number => boites(n).reduce((a, x) => a + x, 0);
export const placesLibres = (n: number): number => capacite(n) - borne(n);

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const minuscule = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** « a », « a et b », « a, b et c » */
export function enumerer(l: readonly string[]): string {
  if (l.length <= 1) return l[0] ?? '';
  return l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1];
}

/** « une boîte de 12 et une boîte de 6 », « deux boîtes de 24 et une boîte de 3 » */
export function nommerBoites(tailles: readonly TailleBoite[]): string {
  const vues = [...new Set(tailles)];
  return enumerer(vues.map((t) => {
    const k = tailles.filter((x) => x === t).length;
    return k > 1 ? `${k === 2 ? 'deux' : k} boîtes de ${t}` : `une boîte de ${t}`;
  }));
}

/**
 * Sous le compteur, la phrase nomme toujours les boîtes :
 * « 12, pile ce qu'il fallait. Une boîte de 12, pleine à ras bord. »
 * « Une boîte de 12 et une boîte de 6. Il reste une place, ce serait dommage de la laisser vide. »
 * « Une boîte de 24. Il reste 4 places, si la gourmandise insiste. »
 */
export function phraseBoites(n: number): string {
  const m = borne(n);
  const tailles = boites(m);
  const libres = placesLibres(m);
  const noms = majuscule(nommerBoites(tailles));
  if (libres <= 0) return `${m}, pile ce qu'il fallait. ${noms}, ${tailles.length > 1 ? 'pleines' : 'pleine'} à ras bord.`;
  if (libres === 1) return `${noms}. Il reste une place, ce serait dommage de la laisser vide.`;
  return `${noms}. Il reste ${libres} places, si la gourmandise insiste.`;
}

/** Vrai quand les boîtes sont pleines : le message de réussite. */
export const pile = (n: number): boolean => placesLibres(n) === 0;

export const quantite = (n: number): string => (n > 1 ? `${n} cannelés` : 'Un cannelé');

export function compter(e: Etat, s: Sauce): number {
  return e.boite.filter((x) => x === s).length;
}

/** « 3 caramel au miso, 3 chocolat et piment fumé … et 2 nature » */
export function contenu(e: Etat): string {
  return enumerer(SAUCES.filter((s) => compter(e, s) > 0).map((s) => `${compter(e, s)} ${minuscule(s)}`));
}

export function emballage(e: Etat): string {
  return majuscule(nommerBoites(boites(e.boite.length)));
}

export interface Recapitulatif {
  titre: string;
  detail: string;
  contenu: string;
  emballage: string;
  lieu: string;
}

export function recapituler(e: Etat): Recapitulatif {
  const lieu = LIEUX[e.comptoir];
  return {
    titre: `${quantite(e.boite.length)} à retirer ${lieu}`,
    detail: `${contenu(e)}. ${emballage(e)}, sauce versée devant vous.`,
    contenu: contenu(e),
    emballage: emballage(e),
    lieu,
  };
}

// ---------- le magasin : un seul état, des abonnés ----------

export type Ecouteur = (e: Etat, avant: Etat) => void;

export function creerMagasin(depart: Etat = etatInitial()) {
  let etat = depart;
  const ecouteurs = new Set<Ecouteur>();
  return {
    lire: (): Etat => etat,
    agir(f: (e: Etat) => Etat): void {
      const avant = etat;
      const apres = f(etat);
      if (apres === avant) return;
      etat = apres;
      for (const ec of ecouteurs) ec(etat, avant);
    },
    ecouter(ec: Ecouteur): () => void {
      ecouteurs.add(ec);
      return () => ecouteurs.delete(ec);
    },
  };
}

export type Magasin = ReturnType<typeof creerMagasin>;
