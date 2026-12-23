import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFirebaseClientConfig } from '../client/src/lib/firebase';
import { resolveEditorialRuntimeConfig } from '../client/src/lib/editorialFeatureFlag';
import { editorialSeoConfigFromEnv } from '../client/src/lib/editorialSeoServer';
import { onRequest as pagesMiddleware } from '../functions/_middleware';
import { onRequestGet as sitemapGet } from '../functions/sitemap.xml';
import { handleRequest } from '../worker/src/index';
import { workerEditorialMediaPreparation } from '../client/src/lib/editorialWorkerMedia';

const previewClient = {
  VITE_EDITORIAL_ENVIRONMENT: 'preview', VITE_FIREBASE_PROJECT_ID: 'demo-preview-123',
  VITE_FIREBASE_API_KEY: 'synthetic-key', VITE_FIREBASE_AUTH_DOMAIN: 'demo-preview-123.firebaseapp.com',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '000000000000', VITE_FIREBASE_APP_ID: '1:000000000000:web:synthetic',
  VITE_MEDIA_API_URL: 'https://media-preview.example.test', VITE_EDITORIAL_DRAFTS_MODE: 'production',
  VITE_EDITORIAL_PRODUCTION_ENABLED: 'true', VITE_EDITORIAL_PANEL_ENABLED: 'true',
  VITE_EDITORIAL_PUBLICATIONS_ENABLED: 'false', VITE_EDITORIAL_INDEXING_ENABLED: 'false',
};
const previewServer = {
  EDITORIAL_ENVIRONMENT: 'preview', FIREBASE_PROJECT_ID: 'demo-preview-123', FIREBASE_API_KEY: 'synthetic-key',
  PUBLIC_SITE_ORIGIN: 'https://preview.example.test', PUBLIC_MEDIA_ORIGIN: 'https://media-preview.example.test',
  EDITORIAL_PUBLICATIONS_ENABLED: 'false', EDITORIAL_INDEXING_ENABLED: 'false',
};

describe('S6-D-H-E — isolamento do preview', () => {
  it('usa Firebase separado e não aceita projeto, mídia ou flags produtivas no preview', () => {
    assert.equal(resolveFirebaseClientConfig(previewClient).projectId, 'demo-preview-123');
    assert.equal(resolveEditorialRuntimeConfig(previewClient).draftsConfigError, null);
    assert.equal(resolveEditorialRuntimeConfig(previewClient).indexingEnabled, false);
    assert.throws(() => resolveFirebaseClientConfig({ ...previewClient, VITE_FIREBASE_PROJECT_ID: undefined }), /projeto Firebase separado/);
    assert.match(resolveEditorialRuntimeConfig({ ...previewClient, VITE_MEDIA_API_URL: 'https://media.lodiadvocacia.com.br' }).draftsConfigError || '', /URL HTTPS própria/);
    assert.match(resolveEditorialRuntimeConfig({ ...previewClient, VITE_EDITORIAL_INDEXING_ENABLED: 'true' }).draftsConfigError || '', /indexação/);
    assert.equal(resolveEditorialRuntimeConfig({ VITE_EDITORIAL_DRAFTS_MODE: 'emulator', VITE_FIREBASE_EMULATOR: 'true', DEV: true }).draftsMode, 'emulator');
    assert.equal(resolveFirebaseClientConfig({}).projectId, 'lodiadvocacia-79fd5');
  });

  it('impede fallback das Functions e bloqueia host de preview sem configuração', async () => {
    const config = editorialSeoConfigFromEnv(previewServer);
    assert.equal(config.projectId, 'demo-preview-123');
    assert.equal(config.mediaOrigin, 'https://media-preview.example.test');
    assert.throws(() => editorialSeoConfigFromEnv({ ...previewServer, FIREBASE_PROJECT_ID: undefined }), /projeto Firebase separado/);
    assert.throws(() => editorialSeoConfigFromEnv({ ...previewServer, PUBLIC_MEDIA_ORIGIN: undefined }), /PUBLIC_MEDIA_ORIGIN/);
    const request = new Request('https://preview.example.test/');
    let called = 0;
    const denied = await pagesMiddleware({ request, env: {}, next: async () => { called++; return new Response('ok'); } });
    assert.equal(denied.status, 503);
    assert.equal(called, 0);
    const accepted = await pagesMiddleware({ request, env: previewServer, next: async () => new Response('ok') });
    assert.equal(accepted.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    const sitemap = await sitemapGet({ request: new Request('https://preview.example.test/sitemap.xml'), env: previewServer });
    assert.equal(sitemap.status, 200);
    assert.doesNotMatch(await sitemap.text(), /lodiadvocacia\.com\.br/);
  });

  it('bloqueia Worker de preview incompleto ou vinculado ao domínio oficial', async () => {
    const request = new Request('https://media-preview.example.test/rota-inexistente');
    const bucket = { head: async () => null, get: async () => null, put: async () => null };
    const base = {
      MEDIA_API_ENABLED: 'true', EDITORIAL_ENVIRONMENT: 'preview', FIREBASE_PROJECT_ID: 'demo-preview-123',
      PREVIEW_SITE_ORIGIN: 'https://preview.example.test', PREVIEW_MEDIA_ORIGIN: 'https://media-preview.example.test',
      ALLOWED_ORIGINS: 'https://preview.example.test', MEDIA_BUCKET: bucket,
    };
    assert.equal((await handleRequest(request, base)).status, 404);
    assert.equal((await handleRequest(request, { ...base, FIREBASE_PROJECT_ID: 'lodiadvocacia-79fd5' })).status, 503);
    assert.equal((await handleRequest(request, { ...base, PREVIEW_MEDIA_ORIGIN: 'https://media.lodiadvocacia.com.br' })).status, 503);
    assert.equal((await handleRequest(request, { ...base, ALLOWED_ORIGINS: 'https://lodiadvocacia.com.br' })).status, 503);
  });

  it('usa a origem configurada para a URL definitiva e rejeita resposta de mídia de outro ambiente', async () => {
    const hash = 'a'.repeat(64);
    const key = `editorial/staging/draft-ficticio/${hash}.webp`;
    const publicKey = `artigos/editorial/${hash}.webp`;
    const createMedia = (origin: string) => workerEditorialMediaPreparation({
      apiBaseUrl: 'https://media-preview.example.test', tokenProvider: async () => 'synthetic-token',
      fetchImpl: async () => Response.json({ url: `${origin}/v1/media/${publicKey}` }),
    });
    assert.equal(await createMedia('https://media-preview.example.test').promote(key, publicKey),
      `https://media-preview.example.test/v1/media/${publicKey}`);
    await assert.rejects(createMedia('https://media.lodiadvocacia.com.br').promote(key, publicKey), /fora do ambiente/);
  });
});
