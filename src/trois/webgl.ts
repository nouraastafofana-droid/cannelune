/** Vrai si le navigateur sait faire du WebGL 2. Sans three.js, pour ne pas le charger trop tôt. */
export function webglDisponible(): boolean {
  if (new URLSearchParams(location.search).has('sans-webgl')) return false;
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}
