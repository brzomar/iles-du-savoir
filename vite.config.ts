import { defineConfig } from 'vite';

// Chemins relatifs : le même build marche à la racine (Vercel) et dans /nom-du-repo/ (GitHub Pages).
export default defineConfig({ base: './' });
