// Adresses et récapitulatif : choisir son comptoir, glisser vers la commande, puis le ticket.

import { boites, choisirComptoir, commander, estComptoir, modifier, recapituler, type Etat, type Magasin } from './commande';
import { dessinerFermees, dessinerOuvertes, type Plan } from './boites';
import { annoncer, calme, large, trouve } from './outils';
import type { Boites3D } from './trois/boites3d';

function planApercu(cadre: HTMLElement, nb: number): Plan {
  const r = cadre.getBoundingClientRect();
  if (large.actif) {
    const s = r.width / 640;
    return { L: r.width, H: r.height, max: 130 * s, format: 'ordinateur', echelle: s };
  }
  const s = r.width / 340;
  return { L: r.width, H: Infinity, max: (nb > 1 ? 47 : 84) * s, format: 'telephone', echelle: s };
}

export function initRecapitulatif(magasin: Magasin): { brancher3D(f: (hote: HTMLElement) => Boites3D): void } {
  const section = trouve('[data-commande]');
  const comptoirs = [...document.querySelectorAll<HTMLButtonElement>('[data-comptoir]')];
  const titre = trouve('[data-recap-titre]');
  const detail = trouve('[data-recap-detail]');
  const ouvertes = trouve('[data-apercu]');
  const fermees = trouve('[data-fermees]');
  const visuel = trouve('.commande__visuel');
  let relais = 0;
  const avantCommande = trouve('[data-avant-commande]');
  const apresCommande = trouve('[data-apres-commande]');
  const numero = trouve('[data-ticket-numero]');
  const lieu = trouve('[data-ticket-lieu]');
  const contenu = trouve('[data-ticket-contenu]');
  const bouton = trouve<HTMLButtonElement>('[data-commander]');

  // la page glisse vers le récapitulatif (en bas sur ordinateur, en haut sur téléphone)
  const glisse = () => section.scrollIntoView({ behavior: calme.actif ? 'auto' : 'smooth', block: large.actif ? 'end' : 'start' });

  for (const b of comptoirs) {
    b.addEventListener('click', () => {
      const k = b.dataset['comptoir'];
      if (!estComptoir(k)) return;
      magasin.agir((e) => choisirComptoir(e, k));
      glisse();
    });
  }

  bouton.addEventListener('click', () => {
    const e = magasin.lire();
    if (e.numero) {
      magasin.agir(modifier);
      annoncer('Commande rouverte, votre composition est intacte.');
    } else {
      magasin.agir((x) => commander(x));
      const r = recapituler(magasin.lire());
      annoncer(`Ticket ${magasin.lire().numero}, à retirer ${r.lieu} dans 15 minutes.`);
    }
    glisse();
  });

  let cleOuvertes = '';
  let troisD: Boites3D | null = null;
  const dessineOuvertes = (e: Etat, force = false) => {
    const plan = planApercu(ouvertes, boites(e.boite.length).length);
    if (!plan.L) return;
    const cle = `${e.boite.join(',')}|${Math.round(plan.L)}|${Math.round(plan.H)}|${plan.format}`;
    if (!force && cle === cleOuvertes) return;
    cleOuvertes = cle;
    dessinerOuvertes(ouvertes, e, plan, false, troisD);
  };

  const rendu = (e: Etat, avant?: Etat) => {
    for (const b of comptoirs) b.setAttribute('aria-pressed', String(b.dataset['comptoir'] === e.comptoir));
    const r = recapituler(e);
    titre.textContent = r.titre;
    detail.textContent = r.detail;
    ouvertes.setAttribute('aria-label', `Vos boîtes ouvertes : ${r.contenu}`);
    bouton.textContent = e.numero ? 'Modifier ma commande' : 'Passer commande';
    const commande = e.numero > 0;
    avantCommande.hidden = commande;
    apresCommande.hidden = !commande;
    const montrerFermees = () => {
      ouvertes.hidden = true;
      fermees.hidden = false;
      dessinerFermees(fermees, boites(e.boite.length), true);
    };
    if (commande) {
      numero.textContent = String(e.numero);
      lieu.textContent = `À retirer ${r.lieu} dans 15 minutes`;
      contenu.textContent = `${r.contenu}. ${r.emballage}.`;
      if (!avant || !avant.numero) {
        // en 3D : les couvercles se rabattent, puis les photos des boîtes fermées tombent
        // pendant que les boîtes en relief fondent (0,3 s), sans image vide entre les deux
        if (troisD && !ouvertes.hidden) {
          troisD.fermer(() => {
            if (magasin.lire().numero !== e.numero) return;
            visuel.classList.add('en-relais');
            fermees.hidden = false;
            dessinerFermees(fermees, boites(e.boite.length), true);
            const fin = () => {
              visuel.classList.remove('en-relais');
              if (magasin.lire().numero === e.numero) ouvertes.hidden = true;
            };
            clearTimeout(relais);
            if (calme.actif) fin(); else relais = window.setTimeout(fin, 300);
          });
        } else montrerFermees();
      }
    } else {
      clearTimeout(relais);
      visuel.classList.remove('en-relais');
      ouvertes.hidden = false;
      fermees.hidden = true;
      troisD?.ouvrir();
      if (avant && avant.boite !== e.boite) troisD?.appliquer(e);
      dessineOuvertes(e);
    }
  };

  magasin.ecouter((e, avant) => rendu(e, avant));
  let largeur = 0;
  new ResizeObserver(([x]) => {
    const w = Math.round(x?.contentRect.width ?? 0);
    if (w === largeur) return;
    largeur = w;
    dessineOuvertes(magasin.lire(), true);
  }).observe(section);
  large.ecouter(() => dessineOuvertes(magasin.lire(), true));
  rendu(magasin.lire());
  return {
    brancher3D(f) {
      troisD = f(ouvertes);
      dessineOuvertes(magasin.lire(), true);
    },
  };
}
