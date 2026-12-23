import { describe, expect, it } from 'vitest';
import {
  aide, AIDE, ajouter, boites, choisirComptoir, choisirMode, melanger, repartir, choisirSauce, commander, creerMagasin, etatInitial, fixerNombre,
  modifier, nommerBoites, phraseBoites, placesLibres, poser, prendre, recapituler, retirer, saisirNombre, SAUCES,
  tirerNumero, TROP, type Etat, type Sauce,
} from '../src/commande';

const avec = (n: number): Etat => fixerNombre(etatInitial(), n);
const varier = melanger;
const unir = (e: Etat): Etat => choisirMode(e, 'une');

describe('départ', () => {
  it('17 cannelés au caramel au miso, comptoir des Arcades, pas de ticket', () => {
    const e = etatInitial();
    expect(e.boite).toHaveLength(17);
    expect(new Set(e.boite)).toEqual(new Set(['Caramel au miso']));
    expect(e.pinceau).toBe('Caramel au miso');
    expect(e.comptoir).toBe('arcades');
    expect(e.numero).toBe(0);
  });
});

describe('règle des boîtes', () => {
  // la règle des boîtes, avec ses cas limites
  const cas: [number, number[], number][] = [
    [1, [3], 2], [3, [3], 0], [4, [6], 2], [5, [6], 1], [6, [6], 0], [7, [12], 5], [12, [12], 0],
    [13, [12, 3], 2], [17, [12, 6], 1], [18, [12, 6], 0], [19, [24], 5], [20, [24], 4], [24, [24], 0],
    [25, [24, 3], 2], [30, [24, 6], 0], [31, [24, 12], 5], [37, [24, 12, 3], 2], [42, [24, 12, 6], 0],
    [43, [24, 24], 5], [48, [24, 24], 0], [49, [24, 24, 3], 2], [50, [24, 24, 3], 1],
  ];
  it.each(cas)('%i cannelés → %j, %i places libres', (n, attendu, libres) => {
    expect(boites(n)).toEqual(attendu);
    expect(placesLibres(n)).toBe(libres);
  });

  it('toujours assez de place, jamais une boîte vide', () => {
    for (let n = 1; n <= 50; n++) {
      const b = boites(n), cap = b.reduce((a, x) => a + x, 0);
      expect(cap).toBeGreaterThanOrEqual(n);
      expect(cap - n).toBeLessThan(Math.min(...b));
    }
  });
});

describe('accords', () => {
  it('nomme les boîtes sans répéter « une boîte de 24 »', () => {
    expect(nommerBoites([24, 24, 3])).toBe('deux boîtes de 24 et une boîte de 3');
    expect(nommerBoites([24, 24])).toBe('deux boîtes de 24');
    expect(nommerBoites([12, 6])).toBe('une boîte de 12 et une boîte de 6');
    expect(nommerBoites([24, 12, 3])).toBe('une boîte de 24, une boîte de 12 et une boîte de 3');
  });

  it.each([
    [1, 'Une boîte de 3. Il reste 2 places, si la gourmandise insiste.'],
    [3, "3, pile ce qu'il fallait. Une boîte de 3, pleine à ras bord."],
    [5, 'Une boîte de 6. Il reste une place, ce serait dommage de la laisser vide.'],
    [12, "12, pile ce qu'il fallait. Une boîte de 12, pleine à ras bord."],
    [17, 'Une boîte de 12 et une boîte de 6. Il reste une place, ce serait dommage de la laisser vide.'],
    [18, "18, pile ce qu'il fallait. Une boîte de 12 et une boîte de 6, pleines à ras bord."],
    [20, 'Une boîte de 24. Il reste 4 places, si la gourmandise insiste.'],
    [30, "30, pile ce qu'il fallait. Une boîte de 24 et une boîte de 6, pleines à ras bord."],
    [48, "48, pile ce qu'il fallait. Deux boîtes de 24, pleines à ras bord."],
    [50, 'Deux boîtes de 24 et une boîte de 3. Il reste une place, ce serait dommage de la laisser vide.'],
  ])('%i → %s', (n, phrase) => {
    expect(phraseBoites(n)).toBe(phrase);
  });

  it('« Un cannelé » au singulier, « 17 cannelés » au pluriel, et les lieux', () => {
    expect(recapituler(avec(1)).titre).toBe('Un cannelé à retirer aux Arcades');
    expect(recapituler(etatInitial()).titre).toBe('17 cannelés à retirer aux Arcades');
    expect(recapituler(choisirComptoir(etatInitial(), 'gare')).lieu).toBe('à la Gare');
    expect(recapituler(choisirComptoir(etatInitial(), 'canal')).lieu).toBe('au Canal');
  });

  it('détail de la commande, avec tous les accords', () => {
    const e = varier(avec(18));
    expect(recapituler(e).detail).toBe(
      '3 caramel au miso, 3 chocolat et piment fumé, 3 framboise et Timut, 3 citron, 2 pistache, 2 praliné sésame noir et 2 nature. Une boîte de 12 et une boîte de 6, sauce versée devant vous.',
    );
    expect(recapituler(avec(1)).detail).toBe('1 caramel au miso. Une boîte de 3, sauce versée devant vous.');
  });
});

describe('bornes 1 à 50', () => {
  it('ne descend pas sous 1, ne dépasse pas 50', () => {
    expect(retirer(avec(1)).boite).toHaveLength(1);
    expect(ajouter(avec(50)).boite).toHaveLength(50);
    let e = etatInitial();
    for (let i = 0; i < 100; i++) e = ajouter(e);
    expect(e.boite).toHaveLength(50);
    for (let i = 0; i < 100; i++) e = retirer(e);
    expect(e.boite).toHaveLength(1);
  });

  it('borne aussi les valeurs fantaisistes', () => {
    expect(avec(0).boite).toHaveLength(1);
    expect(avec(-5).boite).toHaveLength(1);
    expect(avec(999).boite).toHaveLength(50);
    expect(avec(Number.NaN).boite).toHaveLength(1);
    expect(avec(Infinity).boite).toHaveLength(1);
    expect(avec(12.7).boite).toHaveLength(12);
  });

  it('refuse une sauce, un comptoir ou une place inconnus', () => {
    const e = etatInitial();
    expect(choisirSauce(e, 'Ketchup' as Sauce)).toBe(e);
    expect(prendre(e, '<img>' as Sauce)).toBe(e);
    expect(choisirComptoir(e, 'lune' as never)).toBe(e);
    expect(poser(e, -1)).toBe(e);
    expect(poser(e, 1.5)).toBe(e);
    expect(poser(e, 99)).toBe(e);
  });
});

describe('Nappomatic et composition', () => {
  it('en « Une seule sauce », la sauce du Nappomatic remplit toutes les boîtes', () => {
    const e = choisirSauce(etatInitial(), 'Pistache');
    expect(new Set(e.boite)).toEqual(new Set(['Pistache']));
    expect(e.pinceau).toBe('Pistache');
  });

  it('en « Un peu de tout », le Nappomatic ne change que la sauce en main', () => {
    const compose = poser(melanger(etatInitial()), 0);
    expect(compose.mode).toBe('mix');
    const e = choisirSauce(compose, 'Framboise et Timut');
    expect(e.boite).toEqual(compose.boite);
    expect(e.pinceau).toBe('Framboise et Timut');
  });

  it('ajouter donne la sauce en main, retirer enlève le dernier', () => {
    let e = prendre(melanger(etatInitial()), 'Citron');
    e = ajouter(e);
    expect(e.boite.at(-1)).toBe('Citron');
    expect(e.boite).toHaveLength(18);
    e = retirer(e);
    expect(e.boite).toHaveLength(17);
    expect(e.boite.at(-1)).toBe(melanger(etatInitial()).boite.at(-1));
  });

  it('toucher une place vide ajoute un cannelé', () => {
    const e = prendre(etatInitial(), 'Pistache');
    const f = poser(e, 17); // 17 cannelés, la 18e place est libre
    expect(f.boite).toHaveLength(18);
    expect(f.boite[17]).toBe('Pistache');
    expect(poser(avec(18), 18)).toEqual(avec(18)); // plus de place libre
  });

  it('la première répartition alterne les sept choix dans l’ordre', () => {
    const v = varier(avec(9));
    expect(v.boite).toEqual([...SAUCES, SAUCES[0], SAUCES[1]]);
  });
});

describe('modes : « Une seule sauce » et « Un peu de tout »', () => {
  it('au départ, « Une seule sauce » : toucher une sauce nappe tous les cannelés aussitôt', () => {
    const e = etatInitial();
    expect(e.mode).toBe('une');
    expect(aide(e)).toBe('Touchez une sauce, toute la commande la suit.');
    const f = prendre(e, 'Citron');
    expect(new Set(f.boite)).toEqual(new Set(['Citron']));
    expect(f.pinceau).toBe('Citron');
    expect(f.boite).toHaveLength(17);
  });

  it('choisir « Un peu de tout » répartit les sept choix aussitôt', () => {
    const e = choisirMode(etatInitial(), 'mix');
    expect(e.mode).toBe('mix');
    expect(new Set(e.boite)).toEqual(new Set(SAUCES));
    expect(aide(e)).toBe('On a mélangé pour vous. Pour changer, prenez une sauce et touchez un cannelé.');
  });

  it('en « Un peu de tout », toucher une sauce la prend en main sans rien changer, toucher un cannelé le nappe', () => {
    const e = melanger(etatInitial());
    const f = prendre(e, 'Pistache');
    expect(f.boite).toEqual(e.boite);
    expect(f.pinceau).toBe('Pistache');
    const g = poser(poser(f, 0), 2);
    expect(g.boite[0]).toBe('Pistache');
    expect(g.boite[2]).toBe('Pistache');
    expect(g.boite.slice(3)).toEqual(e.boite.slice(3));
  });

  it('rappuyer sur « Un peu de tout » propose une autre répartition, à chaque fois', () => {
    let e = melanger(avec(17));
    for (let k = 0; k < 60; k++) {
      const f = melanger(e);
      expect(f.boite).not.toEqual(e.boite);
      expect(new Set(f.boite)).toEqual(new Set(SAUCES)); // les sept choix restent présents
      e = f;
    }
    // même avec un seul cannelé, la sauce change
    expect(melanger(melanger(avec(1))).boite).not.toEqual(melanger(avec(1)).boite);
    expect(repartir(3, 0)).toEqual(SAUCES.slice(0, 3));
  });

  it('toucher un cannelé en « Une seule sauce » passe en « Un peu de tout » sans mélanger, la sauce suivante ne nappe que lui', () => {
    const e = prendre(etatInitial(), 'Citron');
    const f = poser(e, 4);
    expect(f.mode).toBe('mix');
    expect(f.choisi).toBe(4);
    expect(f.boite).toEqual(e.boite); // rien n'est mélangé
    expect(aide(f)).toBe(AIDE.choisi);
    const g = prendre(f, 'Framboise et Timut');
    expect(g.boite[4]).toBe('Framboise et Timut');
    expect(g.boite.filter((s) => s === 'Citron')).toHaveLength(16);
    expect(g.choisi).toBe(-1);
    expect(g.pinceau).toBe('Framboise et Timut');
    // ensuite, toucher un cannelé le nappe avec la sauce en main
    expect(poser(g, 0).boite[0]).toBe('Framboise et Timut');
  });

  it('tant qu’un cannelé attend sa sauce, en toucher un autre déplace la sélection', () => {
    const f = poser(poser(etatInitial(), 4), 7);
    expect(f.choisi).toBe(7);
    expect(new Set(f.boite)).toEqual(new Set(['Caramel au miso']));
  });

  it('revenir à « Une seule sauce » nappe tout avec la sauce en main', () => {
    const e = prendre(melanger(etatInitial()), 'Nature');
    const f = choisirMode(e, 'une');
    expect(f.mode).toBe('une');
    expect(new Set(f.boite)).toEqual(new Set(['Nature']));
    expect(f.choisi).toBe(-1);
    expect(choisirMode(f, 'une')).toBe(f);
  });

  it('la sauce du Nappomatic remplit les boîtes seulement en « Une seule sauce »', () => {
    expect(new Set(choisirSauce(etatInitial(), 'Pistache').boite)).toEqual(new Set(['Pistache']));
    const m = melanger(etatInitial());
    expect(choisirSauce(m, 'Pistache').boite).toEqual(m.boite);
    const s = poser(etatInitial(), 2); // passé en « Un peu de tout » par un cannelé
    expect(choisirSauce(s, 'Pistache').boite).toEqual(s.boite);
  });

  it('ajouter un cannelé lui donne la sauce en main, dans les deux modes', () => {
    expect(ajouter(prendre(etatInitial(), 'Citron')).boite.at(-1)).toBe('Citron');
    expect(ajouter(prendre(melanger(etatInitial()), 'Pistache')).boite.at(-1)).toBe('Pistache');
    expect(poser(prendre(melanger(etatInitial()), 'Pistache'), 17).boite.at(-1)).toBe('Pistache');
  });

  it('retirer le cannelé sélectionné annule la sélection', () => {
    const f = retirer(poser(etatInitial(), 16));
    expect(f.choisi).toBe(-1);
    expect(fixerNombre(poser(etatInitial(), 10), 5).choisi).toBe(-1);
  });
});

describe('nombre tapé au clavier', () => {
  const cas: [string, string, number, number, string][] = [
    ['1', '1', 17, 1, ''],
    ['17', '17', 5, 17, ''],
    ['50', '50', 17, 50, ''],
    ['51', '51', 17, 50, TROP],
    ['0', '0', 17, 17, ''],
    ['vide', '', 17, 17, ''],
    ['espaces seuls', '   ', 9, 9, ''],
    ['lettres', 'abc', 17, 17, ''],
    ['lettres et chiffres', '12a', 17, 17, ''],
    ['négatif', '-5', 17, 17, ''],
    ['virgule', '12,5', 17, 12, ''],
    ['point', '12.5', 17, 12, ''],
    ['virgule au-dessus de 50', '60,2', 17, 50, TROP],
    ['collage avec espaces et retour à la ligne', ' 24\n', 17, 24, ''],
    ['collage avec espace insécable', '2\u00a04', 17, 24, ''],
    ['collage d’un très grand nombre', '123456789012345678901234567890', 17, 50, TROP],
    ['zéros devant', '007', 17, 7, ''],
  ];
  it.each(cas)('%s', (_, texte, ancien, nombre, message) => {
    expect(saisirNombre(texte, ancien)).toEqual({ nombre, message });
  });
  it('l’ancien nombre revenu reste dans les bornes', () => {
    expect(saisirNombre('', 0).nombre).toBe(1);
    expect(saisirNombre('x', 99).nombre).toBe(50);
  });
});

describe('fixer le nombre', () => {
  it('« Une seule sauce » : les ajoutés prennent la sauce en main', () => {
    const e = fixerNombre(prendre(etatInitial(), 'Pistache'), 30);
    expect(e.boite).toHaveLength(30);
    expect(new Set(e.boite)).toEqual(new Set(['Pistache']));
  });
  it('« Un peu de tout » : les ajoutés suivent la répartition, les autres ne bougent pas', () => {
    const m = melanger(etatInitial());
    const e = fixerNombre(m, 24);
    expect(e.boite.slice(0, 17)).toEqual(m.boite);
    expect(e.boite).toEqual(repartir(24, m.tirage - 1));
    // une deuxième répartition se prolonge elle aussi
    const m2 = melanger(m);
    expect(fixerNombre(m2, 40).boite).toEqual(repartir(40, m2.tirage - 1));
  });
  it('« Un peu de tout » composé à la main : les cannelés touchés restent, les ajoutés suivent le motif', () => {
    const c = poser(prendre(poser(etatInitial(), 0), 'Citron'), 0);
    expect(c.mode).toBe('mix');
    const e = fixerNombre(c, 20);
    expect(e.boite.slice(0, 17)).toEqual(c.boite);
    expect(e.boite.slice(17)).toEqual(repartir(20, 0).slice(17));
  });
  it('diminuer enlève les derniers et garde les autres', () => {
    const m = melanger(etatInitial());
    expect(fixerNombre(m, 6).boite).toEqual(m.boite.slice(0, 6));
  });
});

describe('ticket', () => {
  it('numéro à quatre chiffres tiré avec crypto.getRandomValues', () => {
    for (let i = 0; i < 200; i++) {
      const n = tirerNumero();
      expect(n).toBeGreaterThanOrEqual(1000);
      expect(n).toBeLessThanOrEqual(9999);
    }
    expect(tirerNumero((t) => { t[0] = 0; })).toBe(1000);
    expect(tirerNumero((t) => { t[0] = 8999; })).toBe(9999);
  });

  it('tout changement après commande annule le ticket', () => {
    const c = commander(etatInitial(), 4760);
    expect(c.numero).toBe(4760);
    const changements = [
      ajouter(c), retirer(c), prendre(c, 'Citron'), poser(prendre(melanger(c), 'Citron'), 0), varier(c), unir(melanger(c)),
      choisirComptoir(c, 'canal'), choisirSauce(c, 'Pistache'), fixerNombre(c, 30),
    ];
    for (const x of changements) expect(x.numero).toBe(0);
  });

  it('« Modifier ma commande » garde la composition', () => {
    const e = varier(avec(20));
    const m = modifier(commander(e, 1234));
    expect(m.numero).toBe(0);
    expect(m.boite).toEqual(e.boite);
  });

  it('un numéro hors bornes est ramené à quatre chiffres', () => {
    expect(commander(etatInitial(), 12).numero).toBe(1000);
    expect(commander(etatInitial(), 123456).numero).toBe(1000);
  });
});

describe('magasin', () => {
  it('prévient les abonnés seulement quand l’état change', () => {
    const m = creerMagasin();
    let appels = 0;
    const stop = m.ecouter(() => appels++);
    m.agir(ajouter);
    m.agir((e) => e);
    m.agir((e) => prendre(e, 'Caramel au miso')); // déjà en main
    expect(appels).toBe(1);
    stop();
    m.agir(ajouter);
    expect(appels).toBe(1);
    expect(m.lire().boite).toHaveLength(19);
  });
});
