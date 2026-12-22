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
  /** vrai dès que le visiteur a composé lui-même */
  readonly touche: boolean;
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
    touche: false,
    comptoir: 'arcades',
    numero: 0,
  };
}

// ---------- actions : chacune rend un nouvel état, jamais une modification en place ----------

/** Au Nappomatic. Tant que la composition n'a pas été touchée, la sauce remplit toutes les boîtes. */
export function choisirSauce(e: Etat, s: Sauce): Etat {
  if (!estSauce(s)) return e;
  return { ...e, sauce: s, pinceau: s, boite: e.touche ? e.boite : e.boite.map(() => s), numero: 0 };
}

/** Ajouter un cannelé lui donne la sauce en main. */
export function ajouter(e: Etat): Etat {
  if (e.boite.length >= MAX) return e;
  return { ...e, boite: [...e.boite, e.pinceau], numero: 0 };
}

/** Retirer enlève le dernier. */
export function retirer(e: Etat): Etat {
  if (e.boite.length <= MIN) return e;
  return { ...e, boite: e.boite.slice(0, -1), numero: 0 };
}

/** Fixe directement le nombre (borné), en complétant avec la sauce en main. */
export function fixerNombre(e: Etat, n: number): Etat {
  const m = borne(n);
  if (m === e.boite.length) return e;
  const boite = m < e.boite.length ? e.boite.slice(0, m) : [...e.boite, ...Array<Sauce>(m - e.boite.length).fill(e.pinceau)];
  return { ...e, boite, numero: 0 };
}

export function prendre(e: Etat, s: Sauce): Etat {
  if (!estSauce(s) || s === e.pinceau) return e;
  return { ...e, pinceau: s };
}

/** Toucher un cannelé lui donne la sauce en main ; toucher une place vide en ajoute un. */
export function poser(e: Etat, i: number): Etat {
  if (!Number.isInteger(i) || i < 0) return e;
  if (i >= e.boite.length) return i < capacite(e.boite.length) ? ajouter(e) : e;
  if (e.boite[i] === e.pinceau) return e;
  return { ...e, boite: e.boite.map((x, k) => (k === i ? e.pinceau : x)), touche: true, numero: 0 };
}

/** « Un peu de tout » alterne les sept choix. */
export function varier(e: Etat): Etat {
  return { ...e, boite: e.boite.map((_, i) => SAUCES[i % SAUCES.length] as Sauce), touche: true, numero: 0 };
}

/** « Tout pareil » met la sauce en main partout. */
export function unir(e: Etat): Etat {
  return { ...e, boite: e.boite.map(() => e.pinceau), touche: true, numero: 0 };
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
    detail: `${contenu(e)}. ${emballage(e)}, nappage sur place.`,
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
