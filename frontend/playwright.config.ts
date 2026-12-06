import { defineConfig, devices } from "@playwright/test";
import { variableDuEnv } from "./e2e/outils";

// Pas de `webServer` : un Vite seul, sans base ni API, ne prouverait rien.
const ADRESSE_DU_SITE = `http://127.0.0.1:${variableDuEnv("FRONTEND_PORT_DEV", "5173")}`;

export default defineConfig({
  testDir: "./e2e",

  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],

  use: {
    baseURL: ADRESSE_DU_SITE,
    trace: "retain-on-failure",
  },

  forbidOnly: !!process.env.CI,

  // Une reprise rejouerait inscription et connexion, que la pile de développement plafonne : un 429 masquerait l'échec.
  retries: 0,
  workers: 1,

  reporter: "list",
});
