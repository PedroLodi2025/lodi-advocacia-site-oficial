import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { editorialAiLocalApiPlugin } from "./scripts/editorial-ai/vite-plugin";
import { resolveEditorialRuntimeConfig } from './client/src/lib/editorialFeatureFlag';
import { requirePreviewOrigin, requirePreviewProject, PRODUCTION_MEDIA_ORIGIN } from './client/src/lib/previewEnvironment';

// Aplicação frontend estática: React + TypeScript + Vite + Firebase.
// Não há servidor Node.js em produção; o diretório `dist/public` é servido
// como site estático (Cloudflare Pages).
export default defineConfig(({ mode }) => {
  const branch = process.env.CF_PAGES_BRANCH;
  if (branch && branch !== 'main') {
    const env = loadEnv(mode, path.resolve(import.meta.dirname, 'client'), '');
    if (env.VITE_EDITORIAL_ENVIRONMENT !== 'preview') throw new Error('Preview: configure VITE_EDITORIAL_ENVIRONMENT=preview para esta branch.');
    const projectId = requirePreviewProject(env.VITE_FIREBASE_PROJECT_ID);
    requirePreviewOrigin(env.VITE_MEDIA_API_URL, PRODUCTION_MEDIA_ORIGIN, 'VITE_MEDIA_API_URL');
    for (const key of ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_APP_ID', 'VITE_FIREBASE_MESSAGING_SENDER_ID']) {
      if (!env[key]?.trim()) throw new Error(`Preview: configure ${key} antes do build.`);
    }
    if (env.VITE_FIREBASE_AUTH_DOMAIN !== `${projectId}.firebaseapp.com`
      && env.VITE_FIREBASE_AUTH_DOMAIN !== `${projectId}.web.app`) {
      throw new Error('Preview: o domínio de autenticação deve pertencer ao projeto Firebase separado.');
    }
    const editorial = resolveEditorialRuntimeConfig(env);
    if (editorial.draftsConfigError) throw new Error(editorial.draftsConfigError);
  }
  return {
  plugins: [react(), editorialAiLocalApiPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  };
});
