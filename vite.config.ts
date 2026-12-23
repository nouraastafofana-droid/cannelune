import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Une seule source pour les en-têtes : public/_headers (Netlify, Cloudflare Pages).
// L'aperçu local (npm run preview) les applique aussi, sauf :
// - upgrade-insecure-requests, qui casserait l'aperçu en http://localhost ;
// - Strict-Transport-Security, sans effet en http et à ne pas mémoriser pour localhost.
function lireEntetes(): Record<string, string> {
  const r: Record<string, string> = {};
  for (const ligne of readFileSync(new URL('./public/_headers', import.meta.url), 'utf8').split('\n')) {
    const m = /^\s+([\w-]+):\s*(.+)$/.exec(ligne);
    if (m?.[1] && m[2]) r[m[1]] = m[2].trim();
  }
  return r;
}

const production = lireEntetes();
const local: Record<string, string> = { ...production };
delete local['Strict-Transport-Security'];
if (local['Content-Security-Policy']) {
  local['Content-Security-Policy'] = local['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, '');
}
// Le serveur de développement injecte les styles en ligne pour le rechargement à chaud :
// la CSP n'y est donc pas appliquée. Elle l'est sur le site construit (npm run preview).
const developpement: Record<string, string> = { ...local };
delete developpement['Content-Security-Policy'];

export default defineConfig({
  server: { headers: developpement, host: '127.0.0.1' },
  preview: { headers: local, host: '127.0.0.1', port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    // une feuille par page : le site garde la sienne, les mentions légales n'ont que le strict nécessaire
    cssCodeSplit: true,
    // deux pages : le site et ses mentions légales
    rolldownOptions: { input: { index: 'index.html', 'mentions-legales': 'mentions-legales.html' } },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
