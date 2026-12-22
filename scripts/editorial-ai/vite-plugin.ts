import type { Plugin, ViteDevServer } from 'vite';
import {
  LocalAiApi,
  resolveEditorialAiAuthConfig,
  verifyEditorialAdminToken,
  verifyEditorialSessionProof,
} from './local-api';

export const editorialAiLocalApiPlugin = (): Plugin => ({
  name: 'lodi-editorial-ai-local-api',
  apply: 'serve',
  config() {
    return { server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/scripts/**'] } } };
  },
  configureServer(server: ViteDevServer) {
    if (server.config.server.host !== '127.0.0.1' || !process.env.EDITORIAL_AI_API_KEY) return;
    const port = server.config.server.port || 5174;
    const authConfig = resolveEditorialAiAuthConfig(process.env);
    const api = new LocalAiApi({
      allowedHost: `127.0.0.1:${port}`,
      aiPort: 12401,
      apiKey: process.env.EDITORIAL_AI_API_KEY,
      modelId: process.env.EDITORIAL_AI_MODEL || 'editorial-local',
      verifyAdminToken: (idToken) => verifyEditorialAdminToken(idToken, authConfig),
      verifySessionProof: (refreshToken, idToken) => verifyEditorialSessionProof(refreshToken, idToken, authConfig),
    });
    server.middlewares.use((request, response, next) => {
      if (!request.url?.startsWith('/api/editorial-ai')) return next();
      void api.handle(request, response, next);
    });
  },
});
