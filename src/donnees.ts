import type { Sauce } from './commande';

export interface InfoSauce {
  nom: Sauce;
  cle: string;
  /** description sous le nom de la sauce, au Nappomatic */
  texte: string;
  /** pastille ronde (bille), ou petit cannelé pour Nature */
  pastille: string;
  /** cannelé détouré, posé dans les boîtes */
  boite: string;
  /** deux planches de 25 images, pour la coulée */
  planches: readonly [string, string] | null;
  /** place sur le globe (degrés), ordinateur puis téléphone ; Nature n'y est pas */
  globe: { ordinateur: readonly [number, number]; telephone: readonly [number, number] } | null;
  /** teinte de la sauce pour la 3D : médiane des pixels opaques des billes (public/images/billes/*.webp) (plus profonde que la moyenne du centre, trop claire) */
  teinte: string;
}

const img = (dossier: string, cle: string) => `/images/${dossier}/${cle}.webp`;
// La version fait partie du nom de fichier : quand une image change, son nom change aussi,
// et un visiteur déjà venu ne peut pas mélanger anciennes et nouvelles images.
const planches = (cle: string) => [`/images/nappage/${cle}-1-v3.webp`, `/images/nappage/${cle}-2-v3.webp`] as const;
/** cannelé détouré posé dans les boîtes ; « Nature » n'a pas changé */
const dansBoite = (cle: string) => img('cannele-boite', cle === 'nature' ? cle : `${cle}-v2`);

export const INFOS: Record<Sauce, InfoSauce> = {
  'Caramel au miso': { nom: 'Caramel au miso', cle: 'caramel', texte: "Le sucre cuit jusqu'à l'ambre, puis un miso blanc vient le saler doucement. On le verse tiède, pour qu'il file.", pastille: img('billes', 'caramel'), boite: dansBoite('caramel'), planches: planches('caramel'), globe: { ordinateur: [18, 62], telephone: [3, 60] }, teinte: '#975c2e' },
  'Chocolat et piment fumé': { nom: 'Chocolat et piment fumé', cle: 'chocolat', texte: "Un chocolat noir intense, fondu dans la crème, et un piment fumé qui se réveille à la fin de la bouchée.", pastille: img('billes', 'chocolat'), boite: dansBoite('chocolat'), planches: planches('chocolat'), globe: { ordinateur: [31, -50], telephone: [42, -52] }, teinte: '#432b25' },
  'Framboise et Timut': { nom: 'Framboise et Timut', cle: 'framboise', texte: "Des framboises réduites en coulis brillant, relevées d'un poivre de Timut au parfum de pamplemousse.", pastille: img('billes', 'framboise'), boite: dansBoite('framboise'), planches: planches('framboise'), globe: { ordinateur: [48, 50], telephone: [50, 52] }, teinte: '#8b293f' },
  'Citron': { nom: 'Citron', cle: 'citron', texte: "Une crème de citron montée au beurre, dont les zestes réveillent la croûte caramélisée.", pastille: img('billes', 'citron'), boite: dansBoite('citron'), planches: planches('citron'), globe: { ordinateur: [-3, -68], telephone: [-6, -62] }, teinte: '#c2a140' },
  'Pistache': { nom: 'Pistache', cle: 'pistache', texte: "Des pistaches longuement torréfiées, broyées jusqu'à devenir une crème, avec une pincée de fleur de sel.", pastille: img('billes', 'pistache'), boite: dansBoite('pistache'), planches: planches('pistache'), globe: { ordinateur: [-33, -42], telephone: [-52, -46] }, teinte: '#777b43' },
  'Praliné sésame noir': { nom: 'Praliné sésame noir', cle: 'sesame', texte: "Un sésame noir grillé puis caramélisé, moulu en un praliné sombre au goût de noisette et de pain chaud.", pastille: img('billes', 'sesame'), boite: dansBoite('sesame'), planches: planches('sesame'), globe: { ordinateur: [-22, 48], telephone: [-44, 46] }, teinte: '#3f3d3b' },
  'Nature': { nom: 'Nature', cle: 'nature', texte: "La croûte au caramel, le cœur moelleux, le rhum et la vanille, sans rien par-dessus.", pastille: img('cannele-boite', 'nature'), boite: dansBoite('nature'), planches: null, globe: null, teinte: '#8a4a1c' },
};

/** l'ordre du globe dans le design d'origine (pour la tabulation et le lecteur d'écran) */
export const ORDRE_GLOBE: readonly Sauce[] = ['Framboise et Timut', 'Caramel au miso', 'Praliné sésame noir', 'Chocolat et piment fumé', 'Citron', 'Pistache'];
