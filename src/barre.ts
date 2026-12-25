// Barre de navigation fine : absente sur l'accueil et quand on descend, elle revient dès qu'on remonte un peu.
// L'expérience garde ainsi tout l'écran, et le menu n'est jamais à plus d'un geste.

import { trouve } from './outils';

/** Distance à parcourir dans un sens avant de réagir, pour ignorer les tremblements du doigt. */
const DESCENTE = 12;
const REMONTEE = 24;

export function initBarre(): void {
  const racine = document.documentElement;
  const barre = trouve('[data-barre]');
  const accueil = trouve('.accueil');
  const liens = [...barre.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const etapes = liens
    .map((lien) => ({ lien, section: document.getElementById(lien.hash.slice(1)) }))
    .filter((e): e is { lien: HTMLAnchorElement; section: HTMLElement } => e.section !== null && e.section !== accueil);

  let repere = Math.max(0, scrollY); // dernier point où le sens a changé
  let avant = repere;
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
    // borné : l'effet élastique de l'iPhone en haut et en bas de page ne compte pas
    const y = Math.max(0, Math.min(scrollY, racine.scrollHeight - innerHeight));
    if ((y > avant) !== (avant > repere)) repere = avant;
    avant = y;
    let voulu = visible;
    if (y < accueil.offsetHeight * 0.6) voulu = false;
    else if (y - repere > DESCENTE) voulu = barre.matches(':focus-within:has(:focus-visible)');
    else if (repere - y > REMONTEE) voulu = true;
    if (voulu !== visible) { visible = voulu; racine.classList.toggle('barre-visible', visible); }
    if (visible) situer();
  };

  addEventListener('scroll', () => { if (!prevu) { prevu = true; requestAnimationFrame(suivre); } }, { passive: true });
}
