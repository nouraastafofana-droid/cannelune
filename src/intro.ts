// Intro : la lune s'éclaire, bascule en cannelé, puis le cannelé se pose à sa place dans l'accueil.
// `public/intro-depart.js` a déjà décidé si elle joue (classe `intro-joue` sur <html>).
// Un clic, un défilement, un doigt qui glisse ou une touche la passe. Si la vidéo tarde, on va droit au site.

import { trouve } from './outils';

const VIDEO = '/intro/lune.mp4';
const POSTER = '/intro/lune.webp';
const PHOTO = '/images/cannele-vivant/cannele.webp';
/** Au-delà, la vidéo est trop lente : on montre le site. */
const PATIENCE = 1800;
const POSE = 1000;

// Place du cannelé (centre et hauteur, en part de l'image) à la dernière image de la vidéo et sur la photo du site.
const DANS_VIDEO = { x: 0.4995, y: 0.5, h: 0.7083 };
const DANS_PHOTO = { x: 0.3763, y: 0.4683, h: 0.8778 };

/** Se résout quand le site est visible. Ne rejette jamais. */
export function jouerIntro(): Promise<void> {
  const racine = document.documentElement;
  const intro = trouve('[data-intro]');
  if (!racine.classList.contains('intro-joue')) { intro.remove(); return Promise.resolve(); }

  const nuit = trouve('[data-intro-nuit]', intro);
  const video = trouve<HTMLVideoElement>('[data-intro-video]', intro);
  const photo = trouve<HTMLImageElement>('[data-intro-photo]', intro);
  const hote = trouve('.accueil__cannele');

  return new Promise((fini) => {
    const ecoute = new AbortController();
    let etape: 'lune' | 'pose' | 'fin' = 'lune';

    const terminer = () => {
      if (etape === 'fin') return;
      etape = 'fin';
      ecoute.abort();
      clearTimeout(attente);
      racine.classList.remove('intro-joue', 'intro-pose', 'intro-arrive');
      intro.remove();
      fini();
    };

    const passer = () => {
      if (etape !== 'lune') return;
      etape = 'pose';
      racine.classList.add('intro-arrive');
      intro.animate({ opacity: [1, 0] }, { duration: 260, easing: 'ease-out', fill: 'forwards' });
      setTimeout(terminer, 280);
    };

    const poser = () => {
      if (etape !== 'lune') return;
      if (!video.getBoundingClientRect().height) { terminer(); return; } // intro déjà masquée par le filet de sécurité
      etape = 'pose';
      const ecran = intro.getBoundingClientRect();
      const v = video.getBoundingClientRect();
      const a = hote.getBoundingClientRect();
      Object.assign(photo.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });

      const depart = { x: v.left + DANS_VIDEO.x * v.width, y: v.top + DANS_VIDEO.y * v.height };
      const arrivee = { x: a.left + DANS_PHOTO.x * a.width, y: a.top + DANS_PHOTO.y * a.height };
      const k = (DANS_VIDEO.h * v.height) / (DANS_PHOTO.h * a.height);
      const dx = arrivee.x - depart.x;
      const dy = arrivee.y - depart.y;
      racine.classList.add('intro-pose'); // le cannelé de l'accueil attend, caché, que celui de l'intro se pose sur lui
      const temps = { duration: POSE, easing: 'cubic-bezier(.62,.02,.2,1)', fill: 'both' } as const;

      photo.style.transformOrigin = `${DANS_PHOTO.x * 100}% ${DANS_PHOTO.y * 100}%`;
      video.style.transformOrigin = `${DANS_VIDEO.x * 100}% ${DANS_VIDEO.y * 100}%`;
      const mouvement = photo.animate({ transform: [`translate(${-dx}px, ${-dy}px) scale(${k})`, 'none'] }, temps);
      video.animate({ transform: ['none', `translate(${dx}px, ${dy}px) scale(${1 / k})`] }, temps);
      // la photo du site recouvre celle du film pendant que le mouvement démarre, puis passe de la nuit au jour
      photo.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-in-out', fill: 'both' });
      photo.animate({ filter: ['brightness(.78)', 'brightness(1)'] }, { duration: 560, delay: 120, easing: 'ease-out', fill: 'both' });
      video.animate({ opacity: [1, 0] }, { duration: 90, delay: 260, fill: 'both' });

      // la nuit s'ouvre en rond depuis le cannelé
      nuit.style.setProperty('--intro-x', `${arrivee.x - ecran.left}px`);
      nuit.style.setProperty('--intro-y', `${arrivee.y - ecran.top}px`);
      const rayon = Math.hypot(Math.max(arrivee.x, ecran.width - arrivee.x), Math.max(arrivee.y, ecran.height - arrivee.y));
      nuit.animate(
        CSS.supports('mask-image', 'radial-gradient(#000, #000)') && 'registerProperty' in CSS
          ? { '--intro-r': ['0px', `${Math.ceil(rayon * 1.02)}px`] }
          : { opacity: [1, 0] },
        { duration: POSE - 270, delay: 270, easing: 'cubic-bezier(.45,.15,.65,.85)', fill: 'both' },
      );
      setTimeout(() => racine.classList.add('intro-arrive'), 480);
      mouvement.finished.then(terminer, terminer);
      setTimeout(terminer, POSE + 600); // onglet en arrière-plan : les animations y sont suspendues
    };

    const attente = setTimeout(() => { if (video.currentTime === 0) passer(); }, PATIENCE);
    const options = { passive: true, signal: ecoute.signal } as const;
    for (const nom of ['pointerdown', 'wheel', 'touchmove', 'keydown'] as const) addEventListener(nom, passer, options);
    trouve('[data-intro-passer]', intro).addEventListener('click', passer, options);
    video.addEventListener('ended', poser, options);
    video.addEventListener('error', passer, options);

    photo.src = PHOTO;
    video.poster = POSTER;
    video.src = VIDEO;
    video.muted = true;
    video.play().catch(passer); // lecture automatique refusée (économie d'énergie) : droit au site
  });
}
