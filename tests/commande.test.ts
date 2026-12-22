import { describe, expect, it } from 'vitest';
import {
  ajouter, boites, choisirComptoir, choisirSauce, commander, creerMagasin, etatInitial, fixerNombre,
  modifier, nommerBoites, phraseBoites, placesLibres, poser, prendre, recapituler, retirer, SAUCES,
  tirerNumero, unir, varier, type Etat, type Sauce,
} from '../src/commande';

const avec = (n: number): Etat => fixerNombre(etatInitial(), n);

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
  // le tableau de docs/1-parcours.md, plus les cas limites de la recette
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

  it('détail de la commande, comme dans la maquette', () => {
    const e = varier(avec(18));
    expect(recapituler(e).detail).toBe(
      '3 caramel au miso, 3 chocolat et piment fumé, 3 framboise et Timut, 3 citron, 2 pistache, 2 praliné sésame noir et 2 nature. Une boîte de 12 et une boîte de 6, nappage sur place.',
    );
    expect(recapituler(avec(1)).detail).toBe('1 caramel au miso. Une boîte de 3, nappage sur place.');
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
  it('tant que la composition n’a pas été touchée, la sauce remplit toutes les boîtes', () => {
    const e = choisirSauce(etatInitial(), 'Pistache');
    expect(new Set(e.boite)).toEqual(new Set(['Pistache']));
    expect(e.pinceau).toBe('Pistache');
  });

  it('après composition, le Nappomatic ne change que la sauce en main', () => {
    const compose = poser(prendre(etatInitial(), 'Citron'), 0);
    expect(compose.touche).toBe(true);
    const e = choisirSauce(compose, 'Framboise et Timut');
    expect(e.boite).toEqual(compose.boite);
    expect(e.pinceau).toBe('Framboise et Timut');
  });

  it('ajouter donne la sauce en main, retirer enlève le dernier', () => {
    let e = prendre(etatInitial(), 'Citron');
    e = ajouter(e);
    expect(e.boite.at(-1)).toBe('Citron');
    expect(e.boite).toHaveLength(18);
    e = retirer(e);
    expect(e.boite).toHaveLength(17);
    expect(e.boite.at(-1)).toBe('Caramel au miso');
  });

  it('toucher une place vide ajoute un cannelé', () => {
    const e = prendre(etatInitial(), 'Pistache');
    const f = poser(e, 17); // 17 cannelés, la 18e place est libre
    expect(f.boite).toHaveLength(18);
    expect(f.boite[17]).toBe('Pistache');
    expect(poser(avec(18), 18)).toEqual(avec(18)); // plus de place libre
  });

  it('« Un peu de tout » alterne les sept choix, « Tout pareil » met la sauce en main partout', () => {
    const v = varier(avec(9));
    expect(v.boite).toEqual([...SAUCES, SAUCES[0], SAUCES[1]]);
    const u = unir(prendre(v, 'Nature'));
    expect(new Set(u.boite)).toEqual(new Set(['Nature']));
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
      ajouter(c), retirer(c), poser(prendre(c, 'Citron'), 0), varier(c), unir(c),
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
