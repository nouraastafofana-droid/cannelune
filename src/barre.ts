// Barre de navigation fine : absente sur l'accueil, toujours là dès qu'on l'a quitté.
// L'accueil garde son grand logo et son menu ; ensuite, le menu n'est jamais à plus d'un geste.

import { trouve } from './outils';

export function initBarre(): void {
  const racine = document.documentElement;
  const barre = trouve('[data-barre]');
  const accueil = trouve('.accueil');
  const liens = [...barre.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const etapes = liens
    .map((lien) => ({ lien, section: document.getElementById(lien.hash.slice(1)) }))
    .filter((e): e is { lien: HTMLAnchorElement; section: HTMLElement } => e.section !== null && e.section !== accueil);

  let visible = false;
  let prevu = false;

  const situer = () => {
    const ligne = innerHeight * 0.4;
    let ici: HTMLAnchorElement | null = null;
    for (const { lien, section } of etapes) if (section.getBoundingClientRect().top <= ligne) ici = lien;
    for (const { lien } of etapes) {
      if (lien === ici) lien.setAttribute('aria-current', 'true'); else lien.removeAttribute('aria-current');
    }
  };

  const suivre = () => {
    prevu = false;
    const voulu = scrollY >= accueil.offsetHeight * 0.6;
    if (voulu !== visible) { visible = voulu; racine.classList.toggle('barre-visible', visible); }
    if (visible) situer();
  };

  addEventListener('scroll', () => { if (!prevu) { prevu = true; requestAnimationFrame(suivre); } }, { passive: true });
  // arrivée directe sur une section (ancre, retour arrière) : la barre est déjà là
  requestAnimationFrame(suivre);
}
