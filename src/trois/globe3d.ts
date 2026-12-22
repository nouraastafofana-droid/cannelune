// Amélioration 1 : les sauces font partie du globe.
// Un seul objet three.js : fils chromés et billes dans la même scène, sous la même lumière.
// Chaque bille est au croisement exact d'un méridien et d'un parallèle ; près d'elle les fils
// se courbent et s'épaississent pour l'épouser, comme une goutte prise dans un filet.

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

// Positions arrondies à la grille de 20° (méridiens et parallèles), au plus près de la maquette.
const GRILLE: Record<string, { ordinateur: [number, number]; telephone: [number, number] }> = {
  'Framboise et Timut': { ordinateur: [40, 40], telephone: [40, 40] },
  'Caramel au miso': { ordinateur: [20, 60], telephone: [0, 60] },
  'Praliné sésame noir': { ordinateur: [-20, 40], telephone: [-40, 40] },
  'Chocolat et piment fumé': { ordinateur: [40, -40], telephone: [40, -40] },
  'Citron': { ordinateur: [0, -60], telephone: [0, -60] },
  'Pistache': { ordinateur: [-40, -40], telephone: [-40, -60] },
};

const FORMATS = {
  // centre et rayon du globe dans le cadre de la maquette ; rayon d'une bille en rayons du globe
  ordinateur: { W: 1440, H: 880, cx: 800, cy: 440, R: 330, bille: 38 / 330, fil: 0.0021 },
  telephone: { W: 390, H: 480, cx: 195, cy: 225, R: 138, bille: 24 / 138, fil: 0.0042 },
};

const unitaire = (lat: number, lon: number) => new Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD));

/** Hauteur du fil au-dessus du globe, à la distance x (en rayons de bille) du centre de la bille. */
function bosse(x: number): number {
  const x0 = 0.85, x1 = 1.75, k = 1.04;
  if (x <= x0) return k * Math.sqrt(1 - x * x);
  if (x >= x1) return 0;
  // raccord doux (Hermite) entre le bord de la bille et le globe
  const L = x1 - x0, t = (x - x0) / L;
  const y0 = k * Math.sqrt(1 - x0 * x0), m0 = (-k * x0) / Math.sqrt(1 - x0 * x0);
  return Math.max(0, (2 * t ** 3 - 3 * t ** 2 + 1) * y0 + (t ** 3 - 2 * t ** 2 + t) * m0 * L);
}
const proche = (x: number) => (x >= 1.9 ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * x) / 1.9));

interface Bille { nom: Sauce; dir: Vector3; mesh: Mesh; li: HTMLLIElement; gonfle: number; cible: number; teinte: Color; }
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
      if (w > 0) c.lerp(b.teinte, 0.5 * w);
    }
    centres.push(p.clone().multiplyScalar(1 + h));
    rayons.push(base * (1 + 0.7 * e));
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
  scene.fog = new Fog('#35192f', RECUL - 0.75, RECUL + 1.35);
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
    const g = GRILLE[nom] ?? { ordinateur: [0, 0], telephone: [0, 0] };
    const teinte = new Color(INFOS[nom].teinte);
    const mesh = new Mesh(new SphereGeometry(1, 40, 28), new MeshPhysicalMaterial({
      color: teinte, roughness: 0.42, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.55,
    }));
    lacet.add(mesh);
    const bouton = el('button', { type: 'button' },
      el('img', { src: INFOS[nom].pastille, alt: '', width: 76, height: 76, loading: 'lazy', decoding: 'async' }),
      el('span', { class: 'bille__nom', text: nom }));
    const li = el('li', { class: 'bille' }, bouton);
    liste.append(li);
    const b: Bille = { nom, dir: unitaire(...(large.actif ? g.ordinateur : g.telephone)), mesh, li, gonfle: 1, cible: 1, teinte };
    bouton.addEventListener('click', (ev) => {
      if (glisse) { ev.preventDefault(); return; }
      magasin.agir((e) => choisirSauce(e, nom));
      allerAuNappomatic();
    });
    const gonfle = (oui: boolean) => { b.cible = oui ? 1.16 : 1; };
    bouton.addEventListener('pointerenter', () => gonfle(true));
    bouton.addEventListener('pointerleave', () => gonfle(document.activeElement === bouton));
    bouton.addEventListener('focus', () => { gonfle(true); retour = 1; });
    bouton.addEventListener('blur', () => gonfle(false));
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

  const placer = () => {
    format = large.actif ? FORMATS.ordinateur : FORMATS.telephone;
    for (const b of billes) {
      const g = GRILLE[b.nom];
      if (g) b.dir.copy(unitaire(...(large.actif ? g.ordinateur : g.telephone)));
      b.mesh.position.copy(b.dir);
      b.li.classList.toggle('bille--droite', b.dir.x > 0);
      b.li.classList.toggle('bille--gauche', b.dir.x <= 0);
    }
    for (const f of fils) {
      f.billes = billes.filter((b) => f.points.some((p) => Math.acos(Math.min(1, p.dot(b.dir))) < format.bille * 1.16 * 1.9));
      tube(f, format.bille, format.fil);
    }
  };
  placer();
  large.ecouter(placer);

  // ----- tirer pour faire tourner, avec un peu d'élan ; le défilement vertical reste prioritaire -----
  let tireLacet = 0, tireTang = 0, vitesse = 0;
  let appui: { x: number; y: number; t: number; id: number } | null = null;
  let glisse = false;
  let retour = 0; // pousse le globe à revenir au repos
  let repos = 0;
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
    tireLacet += dx / R;
    if (e.pointerType === 'mouse') tireTang = Math.max(-0.35, Math.min(0.35, tireTang + dy / R));
    // vitesse lissée et plafonnée : un peu d'élan, pas une toupie
    const instant = (dx / R) / Math.max(0.016, dt / 1000);
    vitesse = Math.max(-5, Math.min(5, vitesse * 0.7 + instant * 0.3));
    appui = { x: e.clientX, y: e.clientY, t: now, id: e.pointerId };
    repos = 0;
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

  // le balancement s'arrête quand on vise le globe (pointeur dessus ou bille au clavier) : une cible immobile se touche mieux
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

    balance = amorti(balance, vise || stage.matches(':focus-within') ? 0 : 1, 0.08, dt);
    temps += dt * balance;
    const tt = calme.actif ? 0 : temps;
    for (const i of [0, 1] as const) vue[i] = amorti(vue[i], calme.actif ? 0 : souris[i], 0.06, dt);
    if (!appui) {
      tireLacet += vitesse * dt;
      vitesse *= Math.exp(-dt * 2.4);
      if (Math.abs(vitesse) < 0.02) vitesse = 0;
      repos += dt;
      // sans geste depuis 3 s (ou au clavier), le globe revient lentement au repos : toutes les billes lisibles
      if (repos > 3 || retour) {
        const but = Math.round(tireLacet / (Math.PI * 2)) * Math.PI * 2;
        tireLacet = amorti(tireLacet, but, retour ? 0.12 : 0.025, dt);
        tireTang = amorti(tireTang, 0, retour ? 0.12 : 0.025, dt);
        if (Math.abs(tireLacet - but) < 0.002) retour = 0;
      }
    }
    lacet.rotation.y = 0.13 * Math.sin(tt * 0.32) + vue[0] * 0.3 + tireLacet;
    inclinaison.rotation.x = 0.3 + 0.035 * Math.sin(tt * 0.23) + vue[1] * 0.2 + tireTang;

    // les billes gonflent au survol, au toucher, au clavier ; les fils suivent
    for (const b of billes) {
      const avant = b.gonfle;
      b.gonfle = calme.actif ? b.cible : amorti(b.gonfle, b.cible, 0.25, dt);
      b.mesh.scale.setScalar(format.bille * b.gonfle);
      if (Math.abs(avant - b.gonfle) > 1e-4) for (const f of fils) if (f.billes.includes(b)) tube(f, format.bille, format.fil);
    }
    scene.updateMatrixWorld();

    // les noms suivent leur bille et s'effacent quand elle passe derrière
    for (const b of billes) {
      b.mesh.getWorldPosition(p);
      const profondeur = p.z;
      p.project(camera);
      const x = ((p.x + 1) / 2) * W, y = ((1 - p.y) / 2) * H;
      b.li.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      // le nom se place du côté où la bille se trouve à l'écran, pas du côté de départ
      if (Math.abs(x - cx) > R * 0.12) { b.li.classList.toggle('bille--droite', x > cx); b.li.classList.toggle('bille--gauche', x <= cx); }
      const o = Math.min(1, Math.max(0, (profondeur + 0.05) / 0.25));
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
