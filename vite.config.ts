import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { editorialAiLocalApiPlugin } from "./scripts/editorial-ai/vite-plugin";

// Aplicação frontend estática: React + TypeScript + Vite + Firebase.
// Não há servidor Node.js em produção; o diretório `dist/public` é servido
// como site estático (Cloudflare Pages).
export default defineConfig({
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
});
