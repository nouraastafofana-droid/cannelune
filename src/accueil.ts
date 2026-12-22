// Accueil : le cannelé pivote. Une seule photo et son relief (module fourni `cannele-vivant.ts`), angle libre :
// plus de paliers d'un demi-degré comme avec les 29 vues d'avant.
// Au repos il balance (3,4 × sin(t × 0,55)) ; la souris ou le doigt l'oriente jusqu'à 6° de plus.
// Photo fixe sans WebGL 2, avec les animations réduites, ou si le module échoue.

import { amorti, boucle, calme, plusTard, quandVisible, trouve } from './outils';
import { webglDisponible } from './trois/webgl';
import type { CanneleVivant } from './cannele-vivant';

const PHOTO = '/images/cannele-vivant/cannele.webp';
const RELIEF = '/images/cannele-vivant/relief.bin';

export function initAccueil(): void {
  const section = trouve('.accueil');
  const photo = trouve<HTMLImageElement>('[data-pivot-photo]');
  const canvas = trouve<HTMLCanvasElement>('[data-pivot-canvas]');
  let vivant: CanneleVivant | null = null;
  let angle = 0;
  let sx = 0; // position du pointeur, de -1 à 1

  section.addEventListener('pointermove', (e) => {
    const r = section.getBoundingClientRect();
    sx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
  });
  const relache = () => { sx = 0; };
  section.addEventListener('pointerleave', relache);
  section.addEventListener('pointercancel', relache);

  // le canvas ne remplace la photo que lorsqu'il bouge ; sinon la photo fixe reste visible
  const montrer = (anime: boolean) => {
    canvas.hidden = !anime;
    photo.classList.toggle('est-cachee', anime);
  };

  boucle.ajouter('accueil', (t, dt) => {
    if (!vivant) return;
    const cible = 3.4 * Math.sin(t * 0.55) * (1 - Math.abs(sx) * 0.7) + sx * 6;
    angle = amorti(angle, cible, 0.07, dt);
    vivant.tourner(angle); // angle libre, sans arrondi
  });

  let visible = false;
  const regler = () => {
    const anime = Boolean(vivant) && !calme.actif;
    montrer(anime);
    boucle.activer('accueil', anime && visible);
  };
  calme.ecouter(regler);

  if (!webglDisponible()) return;
  // après l'affichage de la page : la photo fixe suffit au premier coup d'œil
  plusTard(() => {
    if (calme.actif) return; // rien à charger : le module ne servirait pas
    import('./cannele-vivant')
      .then(({ creerCannele }) => creerCannele(canvas, PHOTO, RELIEF))
      .then((v) => {
        if (!v) return;
        vivant = v;
        canvas.hidden = false; // le canvas doit avoir sa taille pour être ajusté
        v.ajuster();
        new ResizeObserver(() => v.ajuster()).observe(canvas);
        quandVisible(section, (oui) => { visible = oui; regler(); });
        regler();
      })
      .catch((e: unknown) => { console.warn('Cannelé vivant indisponible, photo fixe conservée', e); montrer(false); });
  });
}
