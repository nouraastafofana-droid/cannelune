import { defineConfig, devices } from '@playwright/test';

// Parcours testés sur le site construit, servi avec les en-têtes de sécurité (npm run preview).
export default defineConfig({
  testDir: 'e2e',
  // la 3D est rendue sans carte graphique (SwiftShader) : lent, donc moins de tests en parallèle
  timeout: 90_000,
  workers: 4,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4173/' },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'telephone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'ordinateur', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
});
