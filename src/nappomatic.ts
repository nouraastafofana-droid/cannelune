// Nappomatic : 50 images par sauce, sur deux planches de 5 × 5 cases de 720 px,
// jouées en 4 secondes dans un canvas, avec un fondu entre deux images. Pas de balise vidéo.

import { choisirSauce, SAUCES, type Etat, type Magasin, type Sauce } from './commande';
import { INFOS } from './donnees';
import { boucle, calme, charger, el, plusTard, quandProche, trouve } from './outils';

const DUREE = 4000;
const DERNIERE = 49;

/** Les deux planches d'une sauce, chargées une seule fois. */
function planches(s: Sauce): Promise<HTMLImageElement[]> | null {
  const p = INFOS[s].planches;
  return p ? Promise.all(p.map((src) => charger(src))) : null;
}

export function initNappomatic(magasin: Magasin): void {
  const scene = trouve('[data-nappe-scene]');
  const canvas = trouve<HTMLCanvasElement>('[data-nappe-canvas]');
  const choix = trouve('[data-nappe-choix]');
  const nom = trouve('[data-nappe-nom]');
  const texte = trouve('[data-nappe-texte]');
  const reserve = trouve('[data-nappe-reserve]');
  const bouton = trouve<HTMLButtonElement>('[data-napper]');
  const chrome = bouton.parentElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = 1080;
  canvas.height = 1080;

  let feuilles: HTMLImageElement[] | null = null;
  let sauceChargee: Sauce | null = null;
  let joue = false;
  let fini = false;
  let attente = false;
  let debut = -1;

  // 50 images de la coulée ; p va de 0 à 49
  const montre = (p: number) => {
    if (!feuilles) return;
    const i = Math.min(DERNIERE, Math.floor(p)), r = p - i;
    const pose = (k: number, o: number) => {
      const f = feuilles?.[Math.floor(k / 25)];
      if (!f) return;
      ctx.globalAlpha = o;
      // rogner 3 px autour de chaque case, sinon la voisine dépasse
      ctx.drawImage(f, (k % 5) * 720 + 3, Math.floor((k % 25) / 5) * 720 + 3, 714, 714, 4.5, 4.5, 1071, 1071);
    };
    ctx.clearRect(0, 0, 1080, 1080);
    pose(i, 1);
    if (r > 0.02 && i < DERNIERE) pose(i + 1, r);
    ctx.globalAlpha = 1;
  };

  const libelle = () => {
    const s = magasin.lire().sauce;
    bouton.textContent = s === 'Nature' ? 'Servi nature' : fini ? 'Recommencer' : joue ? 'Nappage' : 'Napper';
    bouton.setAttribute('aria-disabled', String(s === 'Nature' || joue));
    scene.classList.toggle('est-en-cours', joue);
    // le bouton reste enfoncé tant que la sauce coule, puis remonte avec un petit rebond
    chrome?.classList.toggle('est-enfonce', joue);
  };

  // le chrome accroche la lumière au moment de l'appui
  const reflet = () => {
    if (!chrome || calme.actif) return;
    chrome.classList.remove('est-reflet');
    void chrome.offsetWidth; // relance l'animation
    chrome.classList.add('est-reflet');
  };
  chrome?.addEventListener('animationend', () => chrome.classList.remove('est-reflet'));

  const demarre = () => {
    debut = -1;
    attente = false;
    if (calme.actif) { montre(DERNIERE); termine(); return; }
    boucle.activer('nappage', true);
  };
  const termine = () => {
    joue = false; fini = true; debut = -1;
    boucle.activer('nappage', false);
    libelle();
  };

  boucle.ajouter('nappage', (t) => {
    if (!joue || attente) return;
    const ms = t * 1000;
    if (debut < 0) debut = ms;
    const p = Math.min(DERNIERE, ((ms - debut) / DUREE) * DERNIERE);
    montre(p);
    if (p >= DERNIERE) termine();
  });

  const charge = (s: Sauce) => {
    const pr = planches(s);
    if (!pr) return;
    pr.then((v) => {
      if (magasin.lire().sauce !== s) return;
      feuilles = v;
      sauceChargee = s;
      if (attente) demarre();
    }, () => {
      if (magasin.lire().sauce !== s) return;
      attente = false; joue = false;
      libelle();
    });
  };

  const napper = () => {
    const s = magasin.lire().sauce;
    if (joue || s === 'Nature') return;
    if (fini) { ctx.clearRect(0, 0, 1080, 1080); fini = false; libelle(); return; }
    joue = true;
    libelle();
    reflet();
    if (feuilles && sauceChargee === s) demarre();
    else { attente = true; charge(s); }
  };
  bouton.addEventListener('click', napper);
  canvas.addEventListener('click', napper);

  // les sept pastilles
  const pastilles = new Map<Sauce, HTMLButtonElement>();
  for (const s of SAUCES) {
    const b = el('button', { type: 'button', class: 'pastille', 'aria-label': s, 'aria-pressed': 'false' },
      el('img', { src: INFOS[s].pastille, alt: '', width: 52, height: 52, loading: 'lazy', decoding: 'async' }));
    b.addEventListener('click', () => magasin.agir((e) => choisirSauce(e, s)));
    choix.append(b);
    pastilles.set(s, b);
  }

  // les sept fiches invisibles, empilées dans la même case : la zone prend la hauteur de la plus longue,
  // et le bouton Napper ne bouge plus quand on change de sauce
  for (const s of SAUCES) {
    reserve.append(el('div', {}, el('p', { class: 'nappomatic__nom', text: s }), el('p', { class: 'nappomatic__texte', text: INFOS[s].texte })));
  }

  const rendu = (e: Etat, avant?: Etat) => {
    for (const [s, b] of pastilles) b.setAttribute('aria-pressed', String(s === e.sauce));
    nom.textContent = e.sauce;
    texte.textContent = INFOS[e.sauce].texte;
    if (!avant || avant.sauce !== e.sauce) {
      // nouvelle sauce : on repart d'un cannelé nature
      boucle.activer('nappage', false);
      joue = false; fini = false; attente = false; debut = -1;
      feuilles = sauceChargee === e.sauce ? feuilles : null;
      ctx.clearRect(0, 0, 1080, 1080);
      if (avant) charge(e.sauce);
    }
    libelle();
  };
  magasin.ecouter((e, avant) => { if (e.sauce !== avant.sauce) rendu(e, avant); });
  rendu(magasin.lire());

  // le caramel d'abord, dès qu'on approche ; les autres sauces quand on les choisit
  // (après l'affichage de la page, pour ne pas ralentir la photo de l'accueil)
  plusTard(() => quandProche(trouve('#nappomatic'), () => charge(magasin.lire().sauce), '150% 0px'));
}
