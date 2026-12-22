// Accueil : le cannelé pivote. 29 photos, de -7° à +7° par demi-degré, vue-14 de face.
// Au repos il balance (3,4 × sin(t × 0,55)) ; la souris ou le doigt l'oriente jusqu'à 6° de plus.
// On change la source de la photo plutôt que de dessiner dans un canvas : le navigateur la peint hors du fil
// principal, alors qu'un canvas 2D sans carte graphique bloquait la page 150 ms à chaque vue (mesuré au ralenti 4×).

import { amorti, boucle, calme, charger, plusTard, quandVisible, trouve } from './outils';

const VUES = Array.from({ length: 29 }, (_, i) => `/images/cannele-pivot/vue-${String(i).padStart(2, '0')}.webp`);

export function initAccueil(): void {
  const section = trouve('.accueil');
  const photo = trouve<HTMLImageElement>('[data-pivot-photo]');
  let vues: HTMLImageElement[] | null = null;
  let image = -1;
  let angle = 0;
  let sx = 0; // position du pointeur, de -1 à 1

  section.addEventListener('pointermove', (e) => {
    const r = section.getBoundingClientRect();
    sx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
  });
  const relache = () => { sx = 0; };
  section.addEventListener('pointerleave', relache);
  section.addEventListener('pointercancel', relache);

  const montre = (i: number) => {
    if (!vues || i === image) return;
    const v = vues[i];
    if (!v) return;
    image = i;
    // la vue est déjà chargée et décodée : le changement est immédiat, sans clignement
    photo.src = v.src;
  };

  boucle.ajouter('accueil', (t, dt) => {
    const cible = calme.actif ? 0 : 3.4 * Math.sin(t * 0.55) * (1 - Math.abs(sx) * 0.7) + sx * 6;
    angle = calme.actif ? 0 : amorti(angle, cible, 0.07, dt);
    montre(Math.max(0, Math.min(28, Math.round((angle + 7) * 2))));
  });

  // Les 28 autres vues attendent que la page soit affichée : la photo de face suffit au premier coup d'œil.
  plusTard(() => {
    Promise.all(VUES.map((src) => charger(src).catch(() => null))).then((v) => {
      const face = v[14];
      if (!face) return;
      vues = v.map((x) => x ?? face);
      quandVisible(section, (oui) => boucle.activer('accueil', oui));
    });
  });
}
