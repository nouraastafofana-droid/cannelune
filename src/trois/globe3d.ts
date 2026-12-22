// Amélioration 1 (revue avec les retouches de Nour) : les sauces font partie du globe.
// Un seul objet three.js : fils chromés et billes dans la même scène, sous la même lumière.
// Chaque bille est enfilée au croisement d'un méridien et d'un parallèle : le fil entre dans la bille
// et en ressort, en se courbant à peine. Trois billes à l'avant, trois à l'arrière, à des hauteurs
// différentes ; le globe tourne lentement pour que chaque sauce passe devant à son tour.

import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Fog, Group, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, type WebGLRenderer,
} from 'three';
import { choisirSauce, type Magasin, type Sauce } from '../commande';
import { INFOS, ORDRE_GLOBE } from '../donnees';
import { allerAuNappomatic } from '../globe-plat';
import { amorti, calme, el, large, trouve } from '../outils';
import { inscrire, reflets, siPerdu } from './moteur';

const RAD = Math.PI / 180;
const RECUL = 3.2; // distance de la caméra, en rayons du globe (comme la perspective de la maquette)

// Positions sur la grille de 20° (latitude, longitude) : trois devant (longitude proche de 0), trois derrière
// (proche de 180), six hauteurs différentes, longitudes espacées d'au moins 40°.
const GRILLE: Record<string, [number, number]> = {
  'Framboise et Timut': [40, -40],
  'Caramel au miso': [-20, 20],
  'Citron': [-60, 60],
  'Chocolat et piment fumé': [60, 140],
  'Pistache': [20, -140],
  'Praliné sésame noir': [-40, -180],
};
const VITESSE = (Math.PI * 2) / 50; // un tour en 50 secondes
const ECART = 14; // écart minimal, en px, entre la bille et son nom

const FORMATS = {
  // centre et rayon du globe dans le cadre de la maquette ; rayon d'une bille en rayons du globe
  // billes réduites d'environ 60 % par rapport à la première version (38 et 24 px de rayon)
  ordinateur: { W: 1440, H: 880, cx: 800, cy: 440, R: 330, bille: 0.4 * 38 / 330, fil: 0.0021 },
  telephone: { W: 390, H: 480, cx: 195, cy: 225, R: 138, bille: 0.4 * 24 / 138, fil: 0.0042 },
};

const unitaire = (lat: number, lon: number) => new Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD));

/** Le fil traverse la bille par son centre ; en approchant, il se soulève à peine (en rayons de bille). */
function bosse(x: number): number {
  return x >= 3 ? 0 : 0.12 * (0.5 + 0.5 * Math.cos((Math.PI * x) / 3));
}
const proche = (x: number) => (x >= 2.2 ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * x) / 2.2));

interface Bille { nom: Sauce; dir: Vector3; mesh: Mesh; li: HTMLLIElement; bouton: HTMLButtonElement; nomEl: HTMLElement; gonfle: number; cible: number; teinte: Color; }
interface Fil { points: Vector3[]; ferme: boolean; geo: BufferGeometry; billes: Bille[]; }

const COTES = 7;

/** Construit (ou met à jour) un tube de rayon variable, avec une teinte par sommet. */
function tube(f: Fil, rb: number, base: number): void {
  const n = f.points.length;
  const pos = (f.geo.getAttribute('position') as BufferAttribute | undefined)?.array as Float32Array | undefined ?? new Float32Array(n * COTES * 3);
  const nor = (f.geo.getAttribute('normal') as BufferAttribute | undefined)?.array as Float32Array | undefined ?? new Float32Array(n * COTES * 3);
  const col = (f.geo.getAttribute('color') as BufferAttribute | undefined)?.array as Float32Array | undefined ?? new Float32Array(n * COTES * 3);
  const centres: Vector3[] = [];
  const rayons: number[] = [];
  const teintes: Color[] = [];
  const blanc = new Color(1, 1, 1);
  for (const p of f.points) {
    let h = 0, e = 0;
    const c = blanc.clone();
    for (const b of f.billes) {
      const r = rb * b.gonfle;
      const x = Math.acos(Math.min(1, Math.max(-1, p.dot(b.dir)))) / r;
      h = Math.max(h, bosse(x) * r);
      const w = proche(x);
      e = Math.max(e, w);
      if (w > 0) c.lerp(b.teinte, 0.4 * w);
    }
    centres.push(p.clone().multiplyScalar(1 + h));
    rayons.push(base * (1 + 0.35 * e));
    teintes.push(c);
  }
  const t = new Vector3(), a = new Vector3(), b2 = new Vector3(), q = new Vector3();
  for (let i = 0; i < n; i++) {
    const prev = centres[(i - 1 + n) % n] as Vector3, next = centres[(i + 1) % n] as Vector3, c = centres[i] as Vector3;
    if (f.ferme) t.subVectors(next, prev); else t.subVectors(centres[Math.min(n - 1, i + 1)] as Vector3, centres[Math.max(0, i - 1)] as Vector3);
    t.normalize();
    a.copy(c).normalize(); // normale : vers l'extérieur du globe
    b2.crossVectors(t, a).normalize();
    a.crossVectors(b2, t).normalize();
    for (let k = 0; k < COTES; k++) {
      const ang = (k / COTES) * Math.PI * 2;
      q.copy(a).multiplyScalar(Math.cos(ang)).addScaledVector(b2, Math.sin(ang));
      const j = (i * COTES + k) * 3;
      const r = rayons[i] as number;
      pos[j] = c.x + q.x * r; pos[j + 1] = c.y + q.y * r; pos[j + 2] = c.z + q.z * r;
      nor[j] = q.x; nor[j + 1] = q.y; nor[j + 2] = q.z;
      const tc = teintes[i] as Color;
      col[j] = tc.r; col[j + 1] = tc.g; col[j + 2] = tc.b;
    }
  }
  if (!f.geo.getAttribute('position')) {
    f.geo.setAttribute('position', new BufferAttribute(pos, 3));
    f.geo.setAttribute('normal', new BufferAttribute(nor, 3));
    f.geo.setAttribute('color', new BufferAttribute(col, 3));
    const idx: number[] = [];
    const segs = f.ferme ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % n;
      for (let k = 0; k < COTES; k++) {
        const k2 = (k + 1) % COTES;
        const A = i * COTES + k, B = i2 * COTES + k, C = i2 * COTES + k2, D = i * COTES + k2;
        idx.push(A, B, D, B, C, D);
      }
    }
    f.geo.setIndex(idx);
  } else {
    (f.geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (f.geo.getAttribute('normal') as BufferAttribute).needsUpdate = true;
    (f.geo.getAttribute('color') as BufferAttribute).needsUpdate = true;
  }
  f.geo.computeBoundingSphere();
}

/** Le verre du globe : un léger liseré clair sur le bord, comme le dégradé de la maquette. */
function verre(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { teinte: { value: new Color('#e9dfe9') } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 teinte; varying vec3 vN; varying vec3 vV;
      void main() { float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0); gl_FragColor = vec4(teinte, pow(f, 3.2) * 0.2); }`,
  });
}

export function initGlobe3D(magasin: Magasin, arreterPlat: () => void): void {
  const section = trouve('.sauces');
  const stage = trouve('[data-globe]');
  const liste = trouve('[data-globe-billes]');

  const scene = new Scene();
  // le brouillard prune assombrit ce qui passe derrière : fils du fond, billes qui tournent
  scene.fog = new Fog('#35192f', RECUL - 0.75, RECUL + 1.8);
  const camera = new PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0, RECUL);
  const env = reflets();
  scene.environment = env;
  scene.add(new AmbientLight('#e9dfe9', 0.18));
  const soleil = new DirectionalLight('#ffffff', 1.7);
  soleil.position.set(-0.28, 0.4, 0.87).multiplyScalar(5); // la lumière de la maquette : en haut à gauche
  scene.add(soleil);

  const inclinaison = new Group();
  const lacet = new Group();
  inclinaison.add(lacet);
  scene.add(inclinaison);

  const enveloppe = new Mesh(new SphereGeometry(1.0, 64, 48), verre());
  enveloppe.renderOrder = 2;
  lacet.add(enveloppe);

  // la gravure au centre, toujours de face : les fils de devant passent devant, ceux de derrière derrière
  const gravure = new Mesh(new PlaneGeometry(226 / 330, 264 / 330), new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide, opacity: 0 }));
  new TextureLoader().load('/images/logo/gravure-claire.webp', (tx) => {
    tx.colorSpace = SRGBColorSpace;
    const m = gravure.material as MeshBasicMaterial;
    m.map = tx; m.opacity = 1; m.needsUpdate = true;
  });
  gravure.renderOrder = 1;
  scene.add(gravure);

  // ----- billes et boutons -----
  liste.replaceChildren();
  let format = large.actif ? FORMATS.ordinateur : FORMATS.telephone;
  const billes: Bille[] = ORDRE_GLOBE.map((nom) => {
    const g = GRILLE[nom] ?? [0, 0];
    const teinte = new Color(INFOS[nom].teinte);
    // sauce épaisse et brillante, aux teintes profondes de images/billes/ : peu de reflets diffus, un vernis net
    const mesh = new Mesh(new SphereGeometry(1, 40, 28), new MeshPhysicalMaterial({
      color: teinte, roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.3,
    }));
    lacet.add(mesh);
    const nomEl = el('span', { class: 'bille__nom', text: nom });
    const bouton = el('button', { type: 'button' },
      el('img', { src: INFOS[nom].pastille, alt: '', width: 76, height: 76, loading: 'lazy', decoding: 'async' }),
      nomEl);
    const li = el('li', { class: 'bille' }, bouton);
    li.style.opacity = '0'; // invisible jusqu'à ce que la première image 3D le place
    liste.append(li);
    const b: Bille = { nom, dir: unitaire(...g), mesh, li, bouton, nomEl, gonfle: 1, cible: 1, teinte };
    bouton.addEventListener('click', (ev) => {
      if (glisse) { ev.preventDefault(); return; }
      magasin.agir((e) => choisirSauce(e, nom));
      allerAuNappomatic();
    });
    const gonfle = (oui: boolean) => { b.cible = oui ? 1.16 : 1; };
    bouton.addEventListener('pointerenter', () => gonfle(true));
    bouton.addEventListener('pointerleave', () => gonfle(document.activeElement === bouton));
    // au clavier, le globe amène la sauce devant puis s'arrête : elle reste lisible même si elle était derrière
    bouton.addEventListener('focus', () => { gonfle(true); devant = b; });
    bouton.addEventListener('blur', () => { gonfle(false); if (devant === b) devant = null; });
    return b;
  });

  // ----- fils : 18 méridiens et 9 parallèles, tous les 20° -----
  const chrome = new MeshStandardMaterial({ color: '#c4b2c6', metalness: 1, roughness: 0.32, vertexColors: true, envMapIntensity: 0.85 });
  const fils: Fil[] = [];
  const ajouteFil = (points: Vector3[], ferme: boolean) => {
    const f: Fil = { points, ferme, geo: new BufferGeometry(), billes: [] };
    fils.push(f);
    lacet.add(new Mesh(f.geo, chrome));
  };
  for (let o = 0; o < 360; o += 20) ajouteFil(Array.from({ length: 161 }, (_, i) => unitaire(-80 + i, o)), false);
  for (let t = -80; t <= 80; t += 20) ajouteFil(Array.from({ length: 360 }, (_, i) => unitaire(t, i)), true);

  // largeur de chaque nom, pour choisir le côté où il tient sans être coupé ; relue à chaque image, avant
  // toute écriture (une seule lecture groupée), pour suivre les polices et les changements de mise en page
  const largeurs = new Map<Bille, number>();
  const mesurer = () => { for (const b of billes) largeurs.set(b, b.nomEl.offsetWidth); };
  const placer = () => {
    format = large.actif ? FORMATS.ordinateur : FORMATS.telephone;
    for (const b of billes) b.mesh.position.copy(b.dir);
    for (const f of fils) {
      f.billes = billes.filter((b) => f.points.some((p) => Math.acos(Math.min(1, p.dot(b.dir))) < format.bille * 1.16 * 3));
      tube(f, format.bille, format.fil);
    }
  };
  placer();
  large.ecouter(placer);

  // ----- rotation lente et continue ; on peut tirer le globe, avec un peu d'élan ; le défilement vertical reste prioritaire -----
  let tour = 0, tireTang = 0, vitesse = 0;
  let appui: { x: number; y: number; t: number; id: number } | null = null;
  let glisse = false;
  let devant: Bille | null = null; // sauce à amener devant (focus clavier)
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    appui = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    glisse = false; vitesse = 0;
  });
  stage.addEventListener('pointermove', (e) => {
    if (!appui || e.pointerId !== appui.id) return;
    const dx = e.clientX - appui.x, dy = e.clientY - appui.y;
    if (!glisse && Math.hypot(dx, dy) > 6) {
      glisse = true;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('est-tire');
    }
    if (!glisse) return;
    const R = format.R * (stage.clientWidth / format.W);
    const now = performance.now(), dt = Math.max(1, now - appui.t);
    tour += dx / R;
    if (e.pointerType === 'mouse') tireTang = Math.max(-0.35, Math.min(0.35, tireTang + dy / R));
    // vitesse lissée et plafonnée : un peu d'élan, pas une toupie
    const instant = (dx / R) / Math.max(0.016, dt / 1000);
    vitesse = Math.max(-5, Math.min(5, vitesse * 0.7 + instant * 0.3));
    appui = { x: e.clientX, y: e.clientY, t: now, id: e.pointerId };
  });
  const lache = (e: PointerEvent) => {
    if (!appui || e.pointerId !== appui.id) return;
    // doigt arrêté avant de lâcher : pas d'élan
    if (calme.actif || performance.now() - appui.t > 90) vitesse = 0;
    appui = null;
    stage.classList.remove('est-tire');
    // le clic qui suit un glissement ne choisit pas de sauce
    setTimeout(() => { glisse = false; }, 0);
  };
  stage.addEventListener('pointerup', lache);
  stage.addEventListener('pointercancel', (e) => { lache(e); vitesse = 0; });

  // ----- la souris effleure : légère réponse, comme dans la maquette -----
  const souris: [number, number] = [0, 0];
  const vue: [number, number] = [0, 0];
  section.addEventListener('pointermove', (e) => {
    const r = section.getBoundingClientRect();
    souris[0] = (e.clientX - r.left) / r.width - 0.5;
    souris[1] = (e.clientY - r.top) / r.height - 0.5;
  });
  section.addEventListener('pointerleave', () => { souris[0] = 0; souris[1] = 0; });

  // la rotation s'arrête quand on vise le globe (pointeur dessus ou bille au clavier) : une cible immobile se touche mieux
  let vise = false, temps = 0, balance = 1;
  stage.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') vise = true; });
  stage.addEventListener('pointerleave', () => { vise = false; });

  const p = new Vector3();
  const rendre = (r: WebGLRenderer, _t: number, dt: number, W: number, H: number) => {
    const k = W / format.W, cx = format.cx * k, cy = format.cy * k, R = format.R * k;
    const fullW = 2 * Math.max(cx, W - cx), fullH = 2 * Math.max(cy, H - cy);
    camera.fov = (2 * Math.atan(fullH / 2 / R / RECUL)) / RAD;
    camera.aspect = fullW / fullH;
    camera.setViewOffset(fullW, fullH, fullW / 2 - cx, fullH / 2 - cy, W, H);
    camera.updateProjectionMatrix();

    const immobile = calme.actif;
    balance = amorti(balance, immobile || vise || devant || stage.matches(':focus-within') ? 0 : 1, 0.08, dt);
    temps += dt * balance;
    const tt = immobile ? 0 : temps;
    for (const i of [0, 1] as const) vue[i] = amorti(vue[i], immobile ? 0 : souris[i], 0.06, dt);
    if (immobile) {
      tour = 0; tireTang = 0; vitesse = 0;
    } else if (!appui) {
      if (devant) {
        // la sauce choisie au clavier vient au plus court se placer devant
        const lon = Math.atan2(devant.dir.x, devant.dir.z);
        const but = -lon + Math.round((tour + lon) / (Math.PI * 2)) * Math.PI * 2;
        tour = amorti(tour, but, 0.12, dt);
        vitesse = 0;
      } else {
        tour += (VITESSE * balance + vitesse) * dt;
        vitesse *= Math.exp(-dt * 2.4);
        if (Math.abs(vitesse) < 0.02) vitesse = 0;
      }
      tireTang = amorti(tireTang, 0, 0.02, dt);
    }
    lacet.rotation.y = tour + vue[0] * 0.3;
    inclinaison.rotation.x = 0.3 + 0.035 * Math.sin(tt * 0.23) + vue[1] * 0.2 + tireTang;

    // les billes gonflent au survol, au toucher, au clavier ; les fils suivent
    for (const b of billes) {
      const avant = b.gonfle;
      b.gonfle = calme.actif ? b.cible : amorti(b.gonfle, b.cible, 0.25, dt);
      b.mesh.scale.setScalar(format.bille * b.gonfle);
      if (Math.abs(avant - b.gonfle) > 1e-4) for (const f of fils) if (f.billes.includes(b)) tube(f, format.bille, format.fil);
    }
    scene.updateMatrixWorld();

    mesurer();
    // les noms suivent leur bille, à 14 px au moins de son bord, et s'effacent quand elle passe derrière
    for (const b of billes) {
      b.mesh.getWorldPosition(p);
      const profondeur = p.z;
      // rayon de la bille à l'écran : plus petite derrière (perspective)
      const rayon = format.bille * b.gonfle * R * RECUL / Math.max(0.5, RECUL - profondeur);
      p.project(camera);
      const x = ((p.x + 1) / 2) * W, y = ((1 - p.y) / 2) * H;
      b.li.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      b.li.style.setProperty('--r', `${rayon.toFixed(1)}px`);
      // côté du nom : vers l'extérieur du globe, sauf s'il sortirait du cadre
      const w = (largeurs.get(b) ?? 0) + rayon + ECART + 6;
      const droite = x > cx ? x + w <= W : x - w < 0;
      b.li.classList.toggle('bille--droite', droite);
      b.li.classList.toggle('bille--gauche', !droite);
      const focus = document.activeElement === b.bouton;
      const o = immobile || focus ? 1 : Math.min(1, Math.max(0, (profondeur + 0.12) / 0.3));
      b.li.style.opacity = o.toFixed(2);
      b.li.classList.toggle('est-derriere', o < 0.3);
    }
    r.render(scene, camera);
  };

  stage.classList.add('globe--3d');
  arreterPlat();
  const desinscrire = inscrire({ hote: stage, rendre });
  siPerdu(() => {
    desinscrire();
    stage.classList.remove('globe--3d');
    // retour à la version de la maquette
    import('../globe-plat').then((m) => m.initGlobePlat(magasin));
  });
}
