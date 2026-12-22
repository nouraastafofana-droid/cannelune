import { expect, test, type Page } from '@playwright/test';

// Surveille la console et le réseau pendant chaque test.
function surveiller(page: Page) {
  const erreurs: string[] = [];
  const externes: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol !== 'data:' && u.hostname !== '127.0.0.1') externes.push(r.url());
  });
  return { erreurs, externes };
}

const nombre = (page: Page) => page.locator('[data-nombre]');
const phrase = (page: Page) => page.locator('[data-phrase-boites]');
const plus = (page: Page) => page.getByRole('button', { name: 'Ajouter un cannelé', exact: true });
const moins = (page: Page) => page.getByRole('button', { name: 'Retirer un cannelé', exact: true });

async function allerA(page: Page, n: number) {
  const actuel = Number(await nombre(page).textContent());
  const b = n > actuel ? plus(page) : moins(page);
  for (let i = 0; i < Math.abs(n - actuel); i++) await b.click();
  await expect(nombre(page)).toHaveText(String(n));
}

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('les six sauces et « Nature » au Nappomatic, nappage jusqu’au bout', async ({ page }) => {
  const s = surveiller(page);
  const groupe = page.getByRole('group', { name: 'Choisir une sauce' });
  for (const nom of ['Caramel au miso', 'Chocolat et piment fumé', 'Framboise et Timut', 'Citron', 'Pistache', 'Praliné sésame noir', 'Nature']) {
    await expect(groupe.getByRole('button', { name: nom })).toBeVisible();
  }
  await groupe.getByRole('button', { name: 'Citron' }).click();
  await expect(page.locator('[data-nappe-nom]')).toHaveText('Citron');
  const napper = page.locator('[data-napper]');
  await napper.click();
  await expect(napper).toHaveText('Nappage');
  await expect(napper).toHaveText('Recommencer', { timeout: 15_000 });
  await napper.click();
  await expect(napper).toHaveText('Napper');
  await groupe.getByRole('button', { name: 'Nature' }).click();
  await expect(napper).toHaveText('Servi nature');
  expect(s.erreurs).toEqual([]);
  expect(s.externes).toEqual([]);
});

test('le globe choisit une sauce et mène au Nappomatic', async ({ page }) => {
  await page.locator('#sauces').scrollIntoViewIfNeeded();
  // le globe 3D tourne : la bille peut être à l'arrière. Le focus clavier la ramène devant, puis Entrée
  const pistache = page.locator('[data-globe-billes]').getByRole('button', { name: 'Pistache' });
  await pistache.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-nappe-nom]')).toHaveText('Pistache');
  await expect(page.locator('#titre-nappomatic')).toBeFocused();
  // tant que rien n'est composé, la sauce remplit toutes les boîtes
  await expect(page.locator('[data-recap-detail]')).toHaveText('17 pistache. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
});

test('nombres, boîtes, places libres et accords', async ({ page }) => {
  const attendus: [number, string][] = [
    [1, 'Une boîte de 3. Il reste 2 places, si la gourmandise insiste.'],
    [3, "3, pile ce qu'il fallait. Une boîte de 3, pleine à ras bord."],
    [5, 'Une boîte de 6. Il reste une place, ce serait dommage de la laisser vide.'],
    [12, "12, pile ce qu'il fallait. Une boîte de 12, pleine à ras bord."],
    [13, 'Une boîte de 12 et une boîte de 3. Il reste 2 places, si la gourmandise insiste.'],
    [17, 'Une boîte de 12 et une boîte de 6. Il reste une place, ce serait dommage de la laisser vide.'],
    [18, "18, pile ce qu'il fallait. Une boîte de 12 et une boîte de 6, pleines à ras bord."],
    [19, 'Une boîte de 24. Il reste 5 places, si la gourmandise insiste.'],
    [20, 'Une boîte de 24. Il reste 4 places, si la gourmandise insiste.'],
    [30, "30, pile ce qu'il fallait. Une boîte de 24 et une boîte de 6, pleines à ras bord."],
    [48, "48, pile ce qu'il fallait. Deux boîtes de 24, pleines à ras bord."],
    [49, 'Deux boîtes de 24 et une boîte de 3. Il reste 2 places, si la gourmandise insiste.'],
    [50, 'Deux boîtes de 24 et une boîte de 3. Il reste une place, ce serait dommage de la laisser vide.'],
  ];
  for (const [n, texte] of attendus) {
    await allerA(page, n);
    await expect(phrase(page)).toHaveText(texte);
    const boites = (texte.match(/boîtes? de \d+/g) ?? []).length + (texte.includes('Deux boîtes') ? 1 : 0);
    await expect(page.locator('[data-vitrine] img')).toHaveCount(boites);
    await expect(page.locator('[data-recap-titre]')).toHaveText(`${n > 1 ? `${n} cannelés` : 'Un cannelé'} à retirer aux Arcades`);
  }
  await plus(page).click({ force: true }); // bouton inactif à 50 : rien ne doit bouger
  await expect(nombre(page)).toHaveText('50');
  await allerA(page, 1);
  await moins(page).click({ force: true });
  await expect(nombre(page)).toHaveText('1');
});

test('composer : une seule sauce, un peu de tout, un cannelé, place vide', async ({ page, isMobile }, info) => {
  const atelier = page.locator('[data-atelier]');
  const sauces = page.getByRole('group', { name: 'Sauce à poser' });
  const detail = page.locator('[data-recap-detail]');
  const mode = (nom: string) => page.locator('label.mode', { hasText: nom });
  await atelier.scrollIntoViewIfNeeded();
  // « Une seule sauce » au départ : toucher une sauce nappe tout
  await expect(page.getByRole('radio', { name: 'Une seule sauce' })).toBeChecked();
  await expect(page.locator('[data-aide]')).toHaveText('Touchez une sauce, toute la commande la suit.');
  await sauces.getByRole('button', { name: /Citron/ }).click();
  await expect(detail).toHaveText('17 citron. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
  // toucher un cannelé passe en « Un peu de tout » sans mélanger ; la sauce suivante ne nappe que lui
  await atelier.getByRole('button', { name: /^Cannelé 1,/ }).click();
  await expect(page.getByRole('radio', { name: 'Un peu de tout' })).toBeChecked();
  await expect(atelier.getByRole('button', { name: 'Cannelé 1, citron, attend sa sauce' })).toBeVisible();
  await expect(detail).toHaveText('17 citron. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
  await sauces.getByRole('button', { name: /Pistache/ }).click();
  await expect(atelier.getByRole('button', { name: 'Cannelé 1, pistache' })).toBeVisible();
  await expect(detail).toHaveText('16 citron et 1 pistache. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
  // ajouter un cannelé lui donne la sauce en main
  await atelier.getByRole('button', { name: 'Place libre, ajouter un cannelé' }).click();
  await expect(nombre(page)).toHaveText('18');
  await expect(atelier.getByRole('button', { name: 'Cannelé 18, pistache' })).toBeVisible();
  // en « Un peu de tout », le Nappomatic ne change que la sauce en main
  await page.getByRole('group', { name: 'Choisir une sauce' }).getByRole('button', { name: 'Framboise et Timut' }).click();
  await expect(detail).toHaveText('16 citron et 2 pistache. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
  // choisir « Un peu de tout » répartit les sept choix, rappuyer propose une autre répartition
  await mode('Un peu de tout').click();
  await expect(detail).toHaveText('3 caramel au miso, 3 chocolat et piment fumé, 3 framboise et Timut, 3 citron, 2 pistache, 2 praliné sésame noir et 2 nature. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
  await expect(page.locator('[data-aide]')).toContainText('On a mélangé pour vous. Pour changer, prenez une sauce et touchez un cannelé.');
  await mode('Un peu de tout').click();
  await expect(detail).not.toHaveText(/^3 caramel au miso, 3 chocolat/);
  // revenir à « Une seule sauce » nappe tout avec la sauce en main
  await mode('Une seule sauce').click();
  await expect(detail).toHaveText('18 framboise et Timut. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');

  if (info.project.name === 'ordinateur' && !isMobile) {
    // plusieurs en glissant, clic enfoncé
    await sauces.getByRole('button', { name: /Pistache/ }).click();
    await atelier.getByRole('button', { name: /^Cannelé 1,/ }).click();
    await sauces.getByRole('button', { name: /Pistache/ }).click();
    await sauces.getByRole('button', { name: /Framboise/ }).click();
    await atelier.scrollIntoViewIfNeeded();
    const a = await atelier.getByRole('button', { name: /^Cannelé 1,/ }).boundingBox();
    const b = await atelier.getByRole('button', { name: /^Cannelé 4,/ }).boundingBox();
    if (!a || !b) throw new Error('places introuvables');
    await page.mouse.move(a.x + a.width / 2, a.y + a.height - 6);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height - 6, { steps: 12 });
    await page.mouse.up();
    await expect(detail).toHaveText('4 framboise et Timut et 14 pistache. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
  }
});

test('composer au clavier', async ({ page }) => {
  const atelier = page.locator('[data-atelier]');
  const detail = page.locator('[data-recap-detail]');
  await atelier.scrollIntoViewIfNeeded();
  // les modes sont de vrais boutons radio : les flèches passent de l'un à l'autre
  await page.getByRole('radio', { name: 'Une seule sauce' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Un peu de tout' })).toBeChecked();
  await expect(detail).toContainText('3 caramel au miso, 3 chocolat et piment fumé');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Une seule sauce' })).toBeChecked();
  await expect(detail).toHaveText('17 caramel au miso. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
  await page.getByRole('group', { name: 'Sauce à poser' }).getByRole('button', { name: /Nature/ }).focus();
  await page.keyboard.press('Enter');
  await expect(detail).toHaveText('17 nature. Une boîte de 12 et une boîte de 6, sauce versée devant vous.');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Cannelé 1, nature' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Cannelé 2, nature' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Cannelé 2, nature, attend sa sauce' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Place libre, ajouter un cannelé' })).toBeFocused();
});

test('les trois comptoirs, commande, ticket et modification', async ({ page }) => {
  const s = surveiller(page);
  await page.locator('label.mode', { hasText: 'Un peu de tout' }).click();
  const detail = await page.locator('[data-recap-detail]').textContent();
  for (const [nom, lieu] of [['La Gare', 'à la Gare'], ['Les Arcades', 'aux Arcades'], ['Le Canal', 'au Canal']] as const) {
    await page.getByRole('button', { name: new RegExp(nom) }).click();
    await expect(page.getByRole('button', { name: new RegExp(nom) })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-recap-titre]')).toHaveText(`17 cannelés à retirer ${lieu}`);
  }
  await expect(page.locator('#commande')).toBeInViewport({ ratio: 0.3 });
  await page.getByRole('button', { name: 'Passer commande' }).click();
  const numero = page.locator('[data-ticket-numero]');
  await expect(numero).toHaveText(/^\d{4}$/);
  await expect(page.locator('[data-ticket-lieu]')).toHaveText('À retirer au Canal dans 15 minutes');
  await expect(page.locator('[data-fermees] img')).toHaveCount(2);
  await expect(page.getByText('Montrez ce ticket au comptoir')).toBeVisible();
  await expect(page.getByText('Cannelune est une marque fictive, créée pour un portfolio.')).toBeVisible();
  await page.getByRole('button', { name: 'Modifier ma commande' }).click();
  await expect(page.getByRole('button', { name: 'Passer commande' })).toBeVisible();
  await expect(page.locator('[data-recap-detail]')).toHaveText(detail ?? '');
  await expect(page.locator('[data-apercu] .place')).toHaveCount(18);
  // tout changement après commande annule le ticket
  await page.getByRole('button', { name: 'Passer commande' }).click();
  await expect(numero).toBeVisible();
  await plus(page).click();
  await expect(page.getByRole('button', { name: 'Passer commande' })).toBeVisible();
  await expect(numero).toBeHidden();
  expect(s.erreurs).toEqual([]);
  expect(s.externes).toEqual([]);
});

test('clics rapides et répétés sans blocage', async ({ page }) => {
  const napper = page.locator('[data-napper]');
  for (let i = 0; i < 8; i++) await napper.click({ delay: 0 });
  const groupe = page.getByRole('group', { name: 'Choisir une sauce' });
  for (const n of ['Citron', 'Pistache', 'Caramel au miso', 'Citron']) await groupe.getByRole('button', { name: n }).click({ delay: 0 });
  await napper.click();
  await expect(napper).toHaveText('Recommencer', { timeout: 15_000 });
  for (let i = 0; i < 40; i++) await plus(page).click({ delay: 0, force: true });
  await expect(nombre(page)).toHaveText('50');
  const commander = page.locator('[data-commander]');
  for (let i = 0; i < 7; i++) await commander.click({ delay: 0 });
  await expect(commander).toHaveText('Modifier ma commande');
  await expect(page.locator('[data-ticket-numero]')).toHaveText(/^\d{4}$/);
});

test('animations réduites : nappage terminé tout de suite', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const napper = page.locator('[data-napper]');
  await napper.click();
  await expect(napper).toHaveText('Recommencer', { timeout: 3_000 });
  const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.ticket') as Element).animationName);
  expect(anim).toBe('none');
});
