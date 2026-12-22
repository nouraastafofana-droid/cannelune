/**
 * Cannelé qui pivote en continu, à partir d'une seule photo et de son relief.
 * Aucun palier entre deux angles, et dix fois moins de données qu'une série de photos.
 *
 * relief.bin : grille de 121 x 110 points, 5 entiers 16 bits par point
 * (glissement x et y, correction x et y, lumière), calculés pour photo de 1200 x 1088.
 */
const COLONNES = 121;
const RANGS = 110;
const LARGEUR = 1200;
const HAUTEUR = 1088;

const SOMMETS = `#version 300 es
in vec2 place; in vec4 glisse; in float cote;
uniform float angle;
out vec2 uv; out float jour;
void main() {
  vec2 d = (glisse.xy * angle + glisse.zw * angle * angle) * 500.0;
  uv = place + d / vec2(${LARGEUR}.0, ${HAUTEUR}.0);
  jour = 1.0 + 0.01 * degrees(angle) * cote;
  gl_Position = vec4(place.x * 2.0 - 1.0, 1.0 - place.y * 2.0, 0.0, 1.0);
}`;

// La couleur glisse, le contour et l'ombre restent en place.
const POINTS = `#version 300 es
precision highp float;
in vec2 uv; in float jour;
uniform sampler2D photo; uniform vec2 taille;
out vec4 sortie;
void main() {
  vec4 c = texture(photo, uv);
  float a = texture(photo, gl_FragCoord.xy * vec2(1.0, -1.0) / taille + vec2(0.0, 1.0)).a;
  vec3 teinte = c.a > 0.004 ? c.rgb / c.a : vec3(0.0);
  sortie = vec4(min(teinte * jour, 1.0) * a, a);
}`;

export interface CanneleVivant {
  /** Dessine le cannelé tourné de `degres` (de -7 à 7, valeur libre). */
  tourner(degres: number): void;
  /** À appeler quand la taille du canvas change. */
  ajuster(): void;
  detruire(): void;
}

/** Renvoie null si WebGL 2 manque : garder alors la photo fixe. */
export async function creerCannele(canvas: HTMLCanvasElement, photoUrl: string, reliefUrl: string): Promise<CanneleVivant | null> {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;

  const image = new Image();
  image.src = photoUrl;
  const [reponse] = await Promise.all([fetch(reliefUrl), image.decode()]);
  if (!reponse.ok) return null;
  const relief = new Int16Array(await reponse.arrayBuffer());
  if (relief.length !== COLONNES * RANGS * 5) return null;

  const programme = gl.createProgram()!;
  for (const [genre, source] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, POINTS]] as const) {
    const nuanceur = gl.createShader(genre)!;
    gl.shaderSource(nuanceur, source);
    gl.compileShader(nuanceur);
    gl.attachShader(programme, nuanceur);
  }
  gl.linkProgram(programme);
  if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) return null;
  gl.useProgram(programme);

  const place = new Float32Array(COLONNES * RANGS * 2);
  const index = new Uint16Array((COLONNES - 1) * (RANGS - 1) * 6);
  for (let y = 0, i = 0, k = 0; y < RANGS; y++) {
    for (let x = 0; x < COLONNES; x++, i++) {
      place[i * 2] = x / (COLONNES - 1);
      place[i * 2 + 1] = y / (RANGS - 1);
      if (x < COLONNES - 1 && y < RANGS - 1) {
        index.set([i, i + 1, i + COLONNES, i + 1, i + COLONNES + 1, i + COLONNES], k);
        k += 6;
      }
    }
  }

  const brancher = (nom: string, nombre: number, type: number, normalise: boolean, pas: number, debut: number) => {
    const lieu = gl.getAttribLocation(programme, nom);
    gl.enableVertexAttribArray(lieu);
    gl.vertexAttribPointer(lieu, nombre, type, normalise, pas, debut);
  };
  // 6 entiers par point au lieu de 5 : les cartes graphiques lisent mieux des blocs de 4 octets.
  const aligne = new Int16Array(COLONNES * RANGS * 6);
  for (let i = 0; i < COLONNES * RANGS; i++) aligne.set(relief.subarray(i * 5, i * 5 + 5), i * 6);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, place, gl.STATIC_DRAW);
  brancher('place', 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, aligne, gl.STATIC_DRAW);
  brancher('glisse', 4, gl.SHORT, true, 12, 0);
  brancher('cote', 1, gl.SHORT, true, 12, 8);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const angle = gl.getUniformLocation(programme, 'angle');
  const taille = gl.getUniformLocation(programme, 'taille');
  let courant = 0;

  const tourner = (degres: number) => {
    courant = Math.max(-7, Math.min(7, degres));
    gl.uniform1f(angle, (courant * Math.PI) / 180);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
  };
  const ajuster = () => {
    const nettete = Math.min(2, window.devicePixelRatio || 1);
    const largeur = Math.min(LARGEUR, Math.round(canvas.clientWidth * nettete)) || LARGEUR;
    canvas.width = largeur;
    canvas.height = Math.round((largeur * HAUTEUR) / LARGEUR);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(taille, canvas.width, canvas.height);
    tourner(courant);
  };
  ajuster();
  return { tourner, ajuster, detruire: () => gl.getExtension('WEBGL_lose_context')?.loseContext() };
}
