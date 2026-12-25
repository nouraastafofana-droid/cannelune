import './styles/base.css';
import './styles/sections.css';
import './styles/intro.css';
import './styles/barre.css';
import { creerMagasin } from './commande';
import { jouerIntro } from './intro';
import { initAccueil } from './accueil';
import { initBarre } from './barre';
import { initGlobePlat } from './globe-plat';
import { initNappomatic } from './nappomatic';
import { initBoites } from './boites';
import { initComposer } from './composer';
import { initRecapitulatif } from './recapitulatif';
import { plusTard, quandProche } from './outils';
import { webglDisponible } from './trois/webgl';

const magasin = creerMagasin();

// le balancement commence une fois l'intro terminée (tout de suite si elle ne joue pas)
void jouerIntro().then(initAccueil);
initBarre();
const arreterGlobePlat = initGlobePlat(magasin);
initNappomatic(magasin);
initBoites(magasin);
const composer = initComposer(magasin);
const recapitulatif = initRecapitulatif(magasin);

// La 3D (three.js) n'arrive qu'à l'approche du globe, une fois la page affichée, et seulement si WebGL est là.
// Sans WebGL, ou si elle échoue, la version 2D reste affichée.
if (webglDisponible()) plusTard(() => {
  quandProche(document.getElementById('sauces') ?? document.body, () => {
    import('./trois/globe3d')
      .then((m) => m.initGlobe3D(magasin, arreterGlobePlat))
      .catch((e: unknown) => console.warn('Globe 3D indisponible, version 2D conservée', e));
  }, '60% 0px');
});

// Les boîtes en relief arrivent à l'approche de « Composer ».
if (webglDisponible()) plusTard(() => {
  quandProche(document.getElementById('composer') ?? document.body, () => {
    import('./trois/boites3d')
      .then(({ Boites3D }) => {
        composer.brancher3D((hote) => new Boites3D(hote));
        recapitulatif.brancher3D((hote) => new Boites3D(hote));
      })
      .catch((e: unknown) => console.warn('Boîtes 3D indisponibles, version 2D conservée', e));
  }, '60% 0px');
});
