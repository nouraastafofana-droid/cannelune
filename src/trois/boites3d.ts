// Des boîtes en relief.
// Chaque boîte est un vrai volume (fond, quatre parois avec épaisseur, couvercle ouvert sur sa charnière),
// carton prune dehors, lilas pâle dedans, nom imprimé dans le couvercle. Les cannelés sont les photos
// détourées, posées debout à leur vraie profondeur : la photo est ce qui donne faim.
// Chaque boîte est dessinée dans son rectangle de la mise en page 2D, sous une même caméra.

import {
  AmbientLight, BoxGeometry, BufferAttribute, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, SRGBColorSpace, TextureLoader,
  Vector3, type Material, type Texture, type WebGLRenderer,
} from 'three';
import { boites, SAUCES, type Etat, type Sauce, type TailleBoite } from '../commande';
import { INFOS } from '../donnees';
import { forme, range, type Caisse, type Format, type Partie, type Place, type Rangement } from '../disposition';
import { amorti, calme } from '../outils';
import { inscrire, reflets } from './moteur';

// ---------- mesures de la boîte, en largeurs de cannelé (u) ----------
const PAS_X = 0.92;          // écart entre deux cannelés côte à côte (comme le design d'origine)
let PAS_Z = 0.8;             // écart entre deux rangs (plus grand sur téléphone, voir regler)
const PAROI = 0.05;          // épaisseur du carton
const HAUT = 0.4;            // hauteur des parois : l'avant masque le pied des cannelés
const JEU = 0.06;            // un peu d'air entre les cannelés et les parois
let OUVERT = 2.04;           // couvercle ouvert (117°), en radians ; autrement sur téléphone (voir regler)
const PHOTO_H = 1.156;       // proportions des photos (320 × 370)
const PIED = 0.105;          // le pied du cannelé est à 9 % du bas de la photo
let PLONGEE = 27 * Math.PI / 180;

/** Part de la hauteur dessinée laissée au couvercle sur téléphone (0 : couvercle entier, comme sur ordinateur). */
let BANDE = 0;

/**
 * Sur téléphone, les rangs s’écartent et la vue plonge un peu plus : chaque cannelé garde une zone à toucher assez haute.
 * Le couvercle n'y est plus qu'une bande basse, presque droite, qui porte le nom : moins d'un cinquième de la hauteur.
 */
function regler(format: Format): void {
  const tel = format === 'telephone';
  PAS_Z = tel ? 1.75 : 0.8;
  PLONGEE = (tel ? 33 : 27) * Math.PI / 180;
  OUVERT = (tel ? 100 : 117) * Math.PI / 180;
  BANDE = tel ? 0.18 : 0;
}
const INCLINAISON_MAX = 5 * Math.PI / 180; // la vue bouge de quelques degrés, sous 8°

const interieur = (c: number, l: number) => ({ w: c * PAS_X + JEU, d: l * PAS_Z + JEU });

let textures: Map<Sauce, Texture> | null = null;
function photos(): Map<Sauce, Texture> {
  if (textures) return textures;
  const t = new Map<Sauce, Texture>();
  const chargeur = new TextureLoader();
  for (const s of SAUCES) {
    const tx = chargeur.load(INFOS[s].boite);
    tx.colorSpace = SRGBColorSpace;
    tx.anisotropy = 4;
    t.set(s, tx);
  }
  textures = t;
  return t;
}

/** Ombre de contact : une ellipse floue, dessinée une fois. */
let ombre: Texture | null = null;
function textureOmbre(): Texture {
  if (ombre) return ombre;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const d = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    d.addColorStop(0, 'rgba(53,25,47,0.55)');
    d.addColorStop(0.55, 'rgba(53,25,47,0.22)');
    d.addColorStop(1, 'rgba(53,25,47,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, 128, 128);
  }
  ombre = new CanvasTexture(c);
  return ombre;
}

/** Intérieur du couvercle : lilas pâle et le nom imprimé (le logo, jamais retapé). */
let logo: HTMLImageElement | null = null;
function textureCouvercle(rapport: number, bande: boolean): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round(1024 * rapport);
  const tx = new CanvasTexture(c);
  tx.colorSpace = SRGBColorSpace;
  const peindre = () => {
    const g = c.getContext('2d');
    if (!g) return;
    const d = g.createLinearGradient(0, 0, 0, c.height);
    d.addColorStop(0, '#efe5ef');
    d.addColorStop(1, '#d9c8d8');
    g.fillStyle = d;
    g.fillRect(0, 0, c.width, c.height);
    // la tranche du carton, prune, comme le bord du couvercle en 2D
    const bord = c.width * 0.012;
    g.strokeStyle = '#3f2039';
    g.lineWidth = bord * 2;
    g.strokeRect(0, 0, c.width, c.height);
    // l'ombre de la charnière, en bas du couvercle
    const o = g.createLinearGradient(0, c.height, 0, c.height * 0.8);
    o.addColorStop(0, 'rgba(53,25,47,0.22)');
    o.addColorStop(1, 'rgba(53,25,47,0)');
    g.fillStyle = o;
    g.fillRect(bord, c.height * 0.8, c.width - 2 * bord, c.height * 0.2 - bord);
    if (logo?.complete && logo.naturalWidth) {
      // sur une bande, le nom se loge dans la moitié haute : le haut des cannelés du fond passe devant le bas
      const w = bande ? Math.min(c.width * 0.62, c.height * 0.46 * (1212 / 238)) : c.width * 0.62, h = w * (238 / 1212);
      g.drawImage(logo, (c.width - w) / 2, c.height * (bande ? 0.3 : 0.42) - h / 2, w, h);
    }
    tx.needsUpdate = true;
  };
  if (!logo) { logo = new Image(); logo.src = '/images/logo/cannelune-prune.svg'; }
  if (logo.complete) peindre(); else logo.addEventListener('load', peindre, { once: true });
  peindre();
  return tx;
}

/** Colore les faces d'une paroi : lilas dedans (plus sombre vers le fond), prune dehors. */
function teindre(geo: BoxGeometry, dedans: Vector3, hauteur: number): void {
  const pos = geo.getAttribute('position') as BufferAttribute;
  const nor = geo.getAttribute('normal') as BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const lilasHaut = new Color('#f4eef4'), lilasBas = new Color('#c9b5c8'), pruneHaut = new Color('#5a3352'), pruneBas = new Color('#35192f'), tranche = new Color('#6b4463');
  const c = new Color(), n = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.set(nor.getX(i), nor.getY(i), nor.getZ(i));
    const t = Math.min(1, Math.max(0, (pos.getY(i) + hauteur / 2) / hauteur));
    if (n.y > 0.5) c.copy(tranche);
    else if (n.dot(dedans) > 0.5) c.copy(lilasBas).lerp(lilasHaut, t * t);
    else c.copy(pruneBas).lerp(pruneHaut, t);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
}

interface Cannele { groupe: Group; photo: Mesh; ombre: Mesh; sauce: Sauce | undefined; leve: number; }
interface Modele {
  scene: Scene;
  camera: PerspectiveCamera;
  colonnes: number; rangs: number;
  couvercle: Group;
  /** le carton du couvercle : sur téléphone, une bande qui se déplie en se refermant */
  plaque: Mesh;
  /** longueur du couvercle ouvert, en part de la profondeur de la boîte (1 : entier) */
  longueur: number;
  canneles: Cannele[];
  /** cadrage : la boîte remplit ce rectangle de l'hôte */
  rect: { x: number; y: number; w: number; h: number };
  plein: number; // taille de la vue complète (setViewOffset)
  decalage: [number, number];
}

const CIBLE = new Vector3(0, 0.35, 0);

function placerCamera(cam: PerspectiveCamera, d: number, lacet: number, tang: number): void {
  const p = PLONGEE + tang;
  cam.position.set(Math.sin(lacet) * Math.cos(p) * d, Math.sin(p) * d + CIBLE.y, Math.cos(lacet) * Math.cos(p) * d);
  cam.lookAt(CIBLE);
}

/** Les coins qui servent au cadrage : boîte, couvercle ouvert de longueur `lc`, haut des photos. */
function coins(c: number, l: number, lc: number): Vector3[] {
  const { w, d } = interieur(c, l);
  const W = w + 2 * PAROI, D = d + 2 * PAROI;
  const points: Vector3[] = [];
  for (const x of [-W / 2, W / 2]) for (const y of [-0.04, HAUT]) for (const z of [-D / 2, D / 2]) points.push(new Vector3(x, y, z));
  const dir = new Vector3(0, Math.sin(OUVERT), Math.cos(OUVERT));
  for (const x of [-W / 2, W / 2]) points.push(new Vector3(x, HAUT, -D / 2).addScaledVector(dir, lc));
  for (const x of [-w / 2, w / 2]) points.push(new Vector3(x, PHOTO_H - PIED, d / 2 - PAS_Z / 2));
  return points;
}

/**
 * Longueur du couvercle. Entier sur ordinateur ; sur téléphone, assez court pour que la bande
 * (du haut de la paroi arrière au bord du couvercle) ne prenne que la part BANDE de la hauteur à l'écran.
 */
const longueurs = new Map<string, number>();
function longueurCouvercle(c: number, l: number): number {
  const D = interieur(c, l).d + 2 * PAROI;
  if (!BANDE) return D;
  const cle = `${c}x${l}x${PAS_Z}x${OUVERT}x${PLONGEE}x${BANDE}`;
  const connue = longueurs.get(cle);
  if (connue !== undefined) return connue;
  const cam = camNeutre(c, l);
  const charniere = new Vector3(0, HAUT, -D / 2).project(cam).y;
  const part = (lc: number) => {
    const b = projeter(coins(c, l, lc), cam);
    const bord = new Vector3(0, HAUT, -D / 2).addScaledVector(new Vector3(0, Math.sin(OUVERT), Math.cos(OUVERT)), lc).project(cam).y;
    return (bord - charniere) / (b.y1 - b.y0);
  };
  let a = 0.05, z = D;
  for (let k = 0; k < 30; k++) { const m = (a + z) / 2; if (part(m) > BANDE) z = m; else a = m; }
  longueurs.set(cle, a);
  return a;
}

function construire(c: number, l: number): { scene: Scene; couvercle: Group; plaque: Mesh; longueur: number; canneles: Cannele[]; points: Vector3[] } {
  const scene = new Scene();
  scene.environment = reflets();
  scene.add(new HemisphereLight('#fbf6fb', '#6b4463', 1.1));
  scene.add(new AmbientLight('#ffffff', 0.25));
  const soleil = new DirectionalLight('#ffffff', 1.3);
  soleil.position.set(-2, 5, 4);
  scene.add(soleil);

  const { w, d } = interieur(c, l);
  const W = w + 2 * PAROI, D = d + 2 * PAROI;
  const carton = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 });

  // fond : il ne masque rien, pour que le pied des photos reste visible au-dessus de lui
  const fond = new Mesh(new PlaneGeometry(w, d), new MeshStandardMaterial({ color: '#d8c9d7', roughness: 0.9, depthWrite: false }));
  fond.rotation.x = -Math.PI / 2;
  fond.renderOrder = -2;
  scene.add(fond);
  const dessous = new Mesh(new BoxGeometry(W, 0.04, D), new MeshStandardMaterial({ color: '#35192f', roughness: 0.9 }));
  dessous.position.y = -0.021;
  dessous.renderOrder = -3; // dessiné avant le fond, qui le recouvre
  scene.add(dessous);

  const paroi = (sx: number, sz: number, x: number, z: number, dedans: Vector3) => {
    const g = new BoxGeometry(sx, HAUT, sz);
    teindre(g, dedans, HAUT);
    const m = new Mesh(g, carton);
    m.position.set(x, HAUT / 2, z);
    scene.add(m);
  };
  paroi(W, PAROI, 0, d / 2 + PAROI / 2, new Vector3(0, 0, -1));   // avant
  paroi(W, PAROI, 0, -d / 2 - PAROI / 2, new Vector3(0, 0, 1));   // arrière
  paroi(PAROI, d, -w / 2 - PAROI / 2, 0, new Vector3(1, 0, 0));   // gauche
  paroi(PAROI, d, w / 2 + PAROI / 2, 0, new Vector3(-1, 0, 0));   // droite

  // ombre des parois sur le fond : un liseré sombre le long des bords
  const liseré = textureOmbre();
  for (const [sx, sz, x, z] of [[w, 0.28, 0, -d / 2 + 0.1], [w, 0.22, 0, d / 2 - 0.08], [0.22, d, -w / 2 + 0.08, 0], [0.22, d, w / 2 - 0.08, 0]] as const) {
    const m = new Mesh(new PlaneGeometry(sx, sz), new MeshBasicMaterial({ map: liseré, transparent: true, depthWrite: false, opacity: 0.35, toneMapped: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.002, z);
    m.renderOrder = -1;
    scene.add(m);
  }

  // couvercle : charnière sur le haut de la paroi arrière, nom imprimé dedans
  const couvercle = new Group();
  couvercle.position.set(0, HAUT, -D / 2);
  const lc = longueurCouvercle(c, l);
  const geoC = new BoxGeometry(W, 0.05, lc);
  geoC.translate(0, 0, lc / 2);
  const dehors = new MeshStandardMaterial({ color: '#3f2039', roughness: 0.8 });
  const dedansC = new MeshStandardMaterial({ map: textureCouvercle(lc / W, lc < D), roughness: 0.85 });
  // ordre des faces de BoxGeometry : +x, -x, +y, -y, +z, -z ; l'intérieur est la face du dessous (-y)
  const mats: Material[] = [dehors, dehors, dehors, dedansC, dehors, dehors];
  const plaque = new Mesh(geoC, mats);
  couvercle.add(plaque);
  couvercle.rotation.x = -OUVERT;
  scene.add(couvercle);

  // cannelés, rang 0 au fond comme en 2D
  const canneles: Cannele[] = [];
  const geoPhoto = new PlaneGeometry(1, PHOTO_H);
  geoPhoto.translate(0, PHOTO_H / 2 - PIED, 0);
  const geoOmbre = new PlaneGeometry(0.78, 0.34);
  geoOmbre.rotateX(-Math.PI / 2);
  for (let r = 0; r < l; r++) {
    for (let k = 0; k < c; k++) {
      const groupe = new Group();
      groupe.position.set((k - (c - 1) / 2) * PAS_X, 0, (r - (l - 1) / 2) * PAS_Z);
      const o = new Mesh(geoOmbre, new MeshBasicMaterial({ map: textureOmbre(), transparent: true, depthWrite: false, toneMapped: false }));
      o.position.y = 0.004;
      o.renderOrder = 1;
      // la photo, sans retouche de couleur
      const photo = new Mesh(geoPhoto, new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, alphaTest: 0.02 }));
      photo.visible = false; // place vide tant qu’aucune sauce n’y est mise
      photo.renderOrder = 2;
      groupe.add(o, photo);
      scene.add(groupe);
      canneles.push({ groupe, photo, ombre: o, sauce: undefined, leve: 0 });
    }
  }

  return { scene, couvercle, plaque, longueur: lc / D, canneles, points: coins(c, l, lc) };
}

const DISTANCE = (c: number, l: number) => Math.max(c * PAS_X, l * PAS_Z) * 3.1 + 2;

/** Rectangle projeté d'une liste de points, en coordonnées normalisées (−1 à 1), caméra de rapport 1. */
function projeter(points: Vector3[], cam: PerspectiveCamera): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const p = new Vector3();
  for (const q of points) {
    p.copy(q).project(cam);
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  return { x0, x1, y0, y1 };
}

const camNeutre = (c: number, l: number) => {
  const cam = new PerspectiveCamera(26, 1, 0.1, 100);
  placerCamera(cam, DISTANCE(c, l), 0, 0);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
};

/** Rapport hauteur / largeur à l'écran d'une boîte de c colonnes et l rangs. */
const rapports = new Map<string, number>();
function rapport(c: number, l: number): number {
  const cle = `${c}x${l}x${PAS_Z}x${OUVERT}x${BANDE}`;
  let r = rapports.get(cle);
  if (r === undefined) {
    const { points } = construire(c, l);
    const b = projeter(points, camNeutre(c, l));
    // la largeur de la mise en page (c × 0,92 u + 0,18 u) correspond au carton extérieur
    r = (b.y1 - b.y0) / (b.x1 - b.x0);
    rapports.set(cle, r);
  }
  return r;
}

export class Boites3D {
  private modeles: Modele[] = [];
  private cle = '';
  private lacet = 0;
  private tang = 0;
  private souris: [number, number] = [0, 0];
  /** le cannelé qui attend sa sauce reste un peu soulevé (-1 : aucun) */
  private choisi = -1;
  private fermeture = -1; // 0 → 1 pendant que les couvercles se rabattent
  private ouverture = -1; // 0 → 1 pendant qu'un couvercle s'ouvre (changement de boîte sur téléphone)
  private quandFerme: (() => void) | null = null;
  /** index du premier cannelé dessiné (sur téléphone, une seule boîte de la commande est ouverte) */
  private debut = 0;
  private desinscrire: () => void;

  constructor(hote: HTMLElement) {
    photos();
    const bouge = (e: PointerEvent) => {
      const r = hote.getBoundingClientRect();
      this.souris = [((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2];
    };
    hote.addEventListener('pointermove', bouge);
    hote.addEventListener('pointerleave', () => { this.souris = [0, 0]; });
    this.desinscrire = inscrire({ hote, rendre: (r, t, dt, w, h) => this.rendre(r, t, dt, w, h) });
  }

  arreter(): void { this.desinscrire(); }

  /**
   * Disposition des boîtes et des cannelés pour un cadre L × H : la même règle qu'en 2D, aux proportions de la 3D.
   * Avec `partie`, seules ces boîtes sont dessinées, à partir du cannelé `debut`, dans un cadre de hauteur `haut`.
   */
  disposer(e: Etat, L: number, H: number, max: number, format: Format, echelle: number, partie?: Partie): Rangement {
    regler(format);
    const tailles = partie?.tailles ?? boites(e.boite.length);
    const rg = range(tailles, L, H, max, format, echelle, rapport, partie?.haut);
    const cle = `${tailles.join('+')}|${partie?.debut ?? 0}|${Math.round(L)}|${Math.round(H)}|${Math.round(partie?.haut ?? 0)}|${format}`;
    if (cle !== this.cle) {
      this.cle = cle;
      this.debut = partie?.debut ?? 0;
      this.modeles = rg.caisses.map((cs, i) => this.modele(tailles[i] as TailleBoite, cs, format));
      if (this.fermeture < 0) this.ouvrir();
    }
    this.appliquer(e, false);
    const places = this.projeterPlaces(rg).map((pl) => ({ ...pl, index: pl.index + this.debut }));
    return { ...rg, places };
  }

  /** Hauteur de la plus haute de ces boîtes dessinée seule : le cadre garde cette hauteur quand on passe de l'une à l'autre. */
  hauteur(tailles: readonly TailleBoite[], L: number, H: number, max: number, format: Format, echelle: number): number {
    regler(format);
    return Math.max(...[...new Set(tailles)].map((t) => range([t], L, H, max, format, echelle, rapport).haut));
  }

  /** Le couvercle s'ouvre et les cannelés apparaissent (on vient de choisir cette boîte). */
  animerOuverture(): void {
    if (calme.actif || this.fermeture >= 0) return;
    this.ouverture = 0;
    this.voiler(0);
    this.poserCouvercles(0);
  }

  /** Couvercles entre fermés (0) et ouverts (1) : la bande se déplie pour couvrir toute la boîte quand elle se rabat. */
  private poserCouvercles(k: number): void {
    for (const m of this.modeles) {
      m.couvercle.rotation.x = -OUVERT * k;
      m.plaque.scale.z = 1 / m.longueur + (1 - 1 / m.longueur) * k;
    }
  }

  private modele(t: TailleBoite, cs: Caisse, format: Format): Modele {
    const [c, l] = forme(t, format);
    const { scene, couvercle, plaque, longueur, canneles, points } = construire(c, l);
    const cam = camNeutre(c, l);
    const b = projeter(points, cam);
    // la boîte remplit la largeur de son rectangle et se pose sur son bas
    const plein = (2 * cs.w) / (b.x1 - b.x0);
    const decalage: [number, number] = [((b.x0 + 1) / 2) * plein, ((1 - b.y0) / 2) * plein - cs.h];
    return { scene, camera: cam, colonnes: c, rangs: l, couvercle, plaque, longueur, canneles, rect: { x: cs.x, y: cs.y, w: cs.w, h: cs.h }, plein, decalage };
  }

  /** Les zones à toucher : la photo de chaque cannelé à l'écran, coupée là où commence le rang de devant. */
  private projeterPlaces(rg: Rangement): Place[] {
    const p = new Vector3();
    return rg.places.map((pl) => {
      const m = this.modeles[pl.caisse];
      const can = m?.canneles[pl.rang * (m?.colonnes ?? 1) + pl.colonne];
      if (!m || !can) return pl;
      m.scene.updateMatrixWorld();
      const cam = m.camera.clone();
      placerCamera(cam, DISTANCE(m.colonnes, m.rangs), 0, 0);
      cam.aspect = 1;
      cam.setViewOffset(m.plein, m.plein, m.decalage[0], m.decalage[1], m.rect.w, m.rect.h);
      cam.updateProjectionMatrix();
      const ecran = (x: number, y: number, z: number) => {
        p.set(x, y, z).applyMatrix4(can.groupe.matrixWorld).project(cam);
        return [m.rect.x + ((p.x + 1) / 2) * m.rect.w, m.rect.y + ((1 - p.y) / 2) * m.rect.h] as const;
      };
      const [gx, haut] = ecran(-0.5, PHOTO_H - PIED, 0);
      const [dx, bas] = ecran(0.5, -PIED, 0);
      const [, pied] = ecran(0, 0, 0);
      const suivant = m.canneles[(pl.rang + 1) * m.colonnes + pl.colonne];
      let prise = pied - haut + 6;
      if (suivant && pl.rang < m.rangs - 1) {
        p.set(0, PHOTO_H - PIED, 0).applyMatrix4(suivant.groupe.matrixWorld).project(cam);
        // jusqu'au haut du rang de devant, sans le recouvrir
        prise = Math.max(24, m.rect.y + ((1 - p.y) / 2) * m.rect.h - haut);
      }
      const u = dx - gx;
      return {
        ...pl, x: gx, y: haut, u, v: bas - haut, prise: Math.min(prise, bas - haut),
        ex: u * 0.16, ey: (bas - haut) * 0.66, ew: u * 0.68, eh: (bas - haut) * 0.2,
      };
    });
  }

  /** Met les bonnes photos dans les boîtes ; ceux qui changent de sauce se soulèvent à peine. */
  /** Opacité des photos des cannelés et de leurs ombres (1 : visibles). */
  private voiler(a: number): void {
    for (const m of this.modeles) {
      for (const can of m.canneles) {
        (can.photo.material as MeshBasicMaterial).opacity = a;
        (can.ombre.material as MeshBasicMaterial).opacity = a * (can.sauce ? 1 : 0.45);
      }
    }
  }

  /** Composer seulement : le cannelé qui attend sa sauce reste soulevé. */
  selectionner(i: number): void { this.choisi = i; }

  appliquer(e: Etat, animer = true): void {
    const tx = photos();
    let i = this.debut;
    for (const m of this.modeles) {
      for (const can of m.canneles) {
        const s = e.boite[i++];
        if (s === can.sauce) continue;
        const mat = can.photo.material as MeshBasicMaterial;
        if (animer && can.sauce && s && !calme.actif) can.leve = 1;
        can.sauce = s;
        mat.map = s ? tx.get(s) ?? null : null;
        mat.needsUpdate = true;
        can.photo.visible = Boolean(s);
        // une place libre garde une ombre plus légère, pour qu'on la voie
        (can.ombre.material as MeshBasicMaterial).opacity = s ? 1 : 0.45;
      }
    }
  }

  /** À la commande, les couvercles se rabattent ; ensuite la photo de la boîte fermée prend le relais. */
  fermer(fini: () => void): void {
    if (calme.actif || !this.modeles.length) { fini(); return; }
    this.fermeture = 0;
    this.quandFerme = fini;
  }

  /** Couvercles rouverts (après « Modifier ma commande »). */
  ouvrir(): void {
    this.fermeture = -1;
    this.ouverture = -1;
    this.quandFerme = null;
    this.voiler(1);
    this.poserCouvercles(1);
  }

  private rendre(r: WebGLRenderer, _t: number, brut: number, W: number, H: number): void {
    if (!this.modeles.length) return;
    // pas plafonné : après une pause, l'animation reprend où elle était au lieu de sauter à la fin
    const dt = Math.min(brut, 0.05);
    const doux = calme.actif;
    this.lacet = doux ? 0 : amorti(this.lacet, this.souris[0] * INCLINAISON_MAX, 0.08, dt);
    this.tang = doux ? 0 : amorti(this.tang, -this.souris[1] * INCLINAISON_MAX * 0.6, 0.08, dt);
    if (this.fermeture >= 0) {
      this.fermeture = Math.min(1, this.fermeture + dt / 0.55);
      const k = this.fermeture < 0.5 ? 2 * this.fermeture ** 2 : 1 - (-2 * this.fermeture + 2) ** 2 / 2;
      this.poserCouvercles(1 - k);
      // les photos des cannelés dépassent du bord de la boîte : elles s'effacent pendant que le couvercle passe
      // au-dessus d'elles, sinon on les voit à travers lui, comme s'il était transparent
      const u = Math.min(1, Math.max(0, (k - 0.4) / 0.4));
      this.voiler(1 - u * u * (3 - 2 * u));
      if (this.fermeture >= 1) { const f = this.quandFerme; this.quandFerme = null; this.fermeture = 2; f?.(); }
    } else if (this.ouverture >= 0) {
      // l'inverse, en plus court : le couvercle se relève, puis les cannelés apparaissent
      this.ouverture = Math.min(1, this.ouverture + dt / 0.42);
      const o = this.ouverture;
      this.poserCouvercles(o * o * (3 - 2 * o));
      const u = Math.min(1, Math.max(0, (o - 0.3) / 0.6));
      this.voiler(u * u * (3 - 2 * u));
      if (o >= 1) this.ouverture = -1;
    }
    r.setScissorTest(true);
    const pr = 1;
    let n = 0;
    for (const m of this.modeles) {
      for (const can of m.canneles) {
        if (can.leve > 0) can.leve = Math.max(0, can.leve - dt / 0.36);
        const h = Math.max(Math.sin(can.leve * Math.PI) * 0.09, this.debut + n++ === this.choisi ? 0.07 : 0);
        can.photo.position.y = h;
        can.ombre.scale.setScalar(1 - h * 1.5);
      }
      placerCamera(m.camera, DISTANCE(m.colonnes, m.rangs), this.lacet, this.tang);
      // une marge autour du rectangle pour l'ombre et les petits mouvements de la vue
      const marge = Math.round(m.rect.w * 0.08);
      const vx = m.rect.x - marge, vy = m.rect.y - marge, vw = m.rect.w + 2 * marge, vh = m.rect.h + 2 * marge;
      m.camera.aspect = 1;
      m.camera.setViewOffset(m.plein, m.plein, m.decalage[0] - marge, m.decalage[1] - marge, vw, vh);
      m.camera.updateProjectionMatrix();
      r.setViewport(vx * pr, (H - vy - vh) * pr, vw * pr, vh * pr);
      r.setScissor(vx * pr, (H - vy - vh) * pr, vw * pr, vh * pr);
      r.render(m.scene, m.camera);
    }
    r.setScissorTest(false);
    void W;
  }
}
