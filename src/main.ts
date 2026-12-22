import './styles/base.css';
import './styles/sections.css';
import { creerMagasin } from './commande';
import { initAccueil } from './accueil';
import { initGlobePlat } from './globe-plat';
import { initNappomatic } from './nappomatic';
import { initBoites } from './boites';
import { initComposer } from './composer';
import { initRecapitulatif } from './recapitulatif';

const magasin = creerMagasin();

initAccueil();
initGlobePlat(magasin);
initNappomatic(magasin);
initBoites(magasin);
initComposer(magasin);
initRecapitulatif(magasin);
