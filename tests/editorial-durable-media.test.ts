import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createLocalEditorialAsset, removeStoredEditorialImage, resolveEditorialDraftMedia, storeEditorialImage } from '../client/src/lib/editorialMedia';
import { getEditorialDraftStore } from '../client/src/lib/editorialDrafts';
import { workerEditorialMediaPreparation } from '../client/src/lib/editorialWorkerMedia';
import { hasAccessibleEditorialMedia, mergePublicArticleCards } from '../client/src/lib/editorialPublic';
import { buildEditorialPublicationPage } from '../client/src/lib/editorialPreview';
import type { Article } from '../client/src/lib/articles';
import type { EditorialResearchReceipt } from '../client/src/lib/editorialResearchReceipt';
import type { EditorialArticleDraft } from '../client/src/lib/editorialTypes';
import { clearUploadRateLimitForTests, handleRequest } from '../worker/src/index';
import type { MediaWorkerEnv, R2BucketLike, R2ObjectLike } from '../worker/src/types';

const cryptoApi = webcrypto;
const ALLOWED_ORIGIN = 'http://localhost:5173';
const PROJECT_ID = 'lodiadvocacia-79fd5';
const nowMs = 1_735_000_000_000;
const time = { seconds: 1_735_689_600, nanoseconds: 0 };
const image = createLocalEditorialAsset('ficticia.webp', 'Imagem sintética para homologação editorial');
const catalogImage = { ...image, src: '/images/legal/topics/bancario/bloqueio-valores.webp' };
const webp = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x16, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58,
  0x0a, 0, 0, 0, 0, 0, 0, 0, 0xaf, 0x04, 0, 0x1f, 0x03, 0,
]);

class FakeBucket implements R2BucketLike {
  data = new Map<string, { bytes: Uint8Array; metadata: R2ObjectLike }>();
  writes = 0;
  failPublic = false;
  failStaging = false;
  async head(key: string) { return this.data.get(key)?.metadata ?? null; }
  async get(key: string) {
    const stored = this.data.get(key);
    return stored ? {
      ...stored.metadata,
      body: new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(stored.bytes); controller.close(); } }),
    } : null;
  }
  async put(
    key: string,
    value: Uint8Array | ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string }; customMetadata?: Record<string, string> },
  ) {
    if ((this.failPublic && key.startsWith('artigos/')) || (this.failStaging && key.startsWith('editorial/'))) {
      throw new Error('Falha local simulada');
    }
    this.writes++;
    this.data.set(key, {
      bytes: new Uint8Array(value),
      metadata: { httpMetadata: options?.httpMetadata, customMetadata: options?.customMetadata },
    });
    return this.head(key);
  }
}

const base64url = (value: ArrayBuffer | Uint8Array | string): string => {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
  return Buffer.from(bytes).toString('base64url');
};

const keyPair = await cryptoApi.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true,
  ['sign', 'verify'],
);
const exportedJwk = await cryptoApi.subtle.exportKey('jwk', keyPair.publicKey);
const publicJwk = { ...exportedJwk, kid: 'g-e-test-key' } as JsonWebKey & { kid: string };

const makeToken = async (): Promise<string> => {
  const header = { alg: 'RS256', kid: publicJwk.kid, typ: 'JWT' };
  const payload = {
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    aud: PROJECT_ID,
    sub: 'admin-ficticio',
    auth_time: Math.floor(nowMs / 1000) - 60,
    iat: Math.floor(nowMs / 1000) - 30,
    exp: Math.floor(nowMs / 1000) + 3600,
  };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const signature = await cryptoApi.subtle.sign(
    { name: 'RSASSA-PKCS1-v1_5' },
    keyPair.privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64url(signature)}`;
};

const workerAuthFetch = async (input: RequestInfo | URL): Promise<Response> => {
  const url = String(input);
  if (url.includes('securetoken@system.gserviceaccount.com')) {
    return Response.json({ keys: [publicJwk] }, { headers: { 'Cache-Control': 'public, max-age=600' } });
  }
  if (url.includes('/documents/users/')) {
    return Response.json({ fields: { role: { stringValue: 'admin' } } });
  }
  return new Response('not found', { status: 404 });
};

const makeWorkerHarness = async () => {
  const bucket = new FakeBucket();
  const env: MediaWorkerEnv = {
    MEDIA_API_ENABLED: 'true',
    FIREBASE_PROJECT_ID: PROJECT_ID,
    ALLOWED_ORIGINS: ALLOWED_ORIGIN,
    MEDIA_BUCKET: bucket,
  };
  const token = await makeToken();
  const fetchImpl: typeof fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init.headers);
    if (!headers.has('Origin')) headers.set('Origin', ALLOWED_ORIGIN);
    return handleRequest(new Request(url, { ...init, headers }), env, {
      fetchImpl: workerAuthFetch,
      now: () => nowMs,
    });
  };
  const media = workerEditorialMediaPreparation({
    apiBaseUrl: 'https://media.lodiadvocacia.com.br',
    tokenProvider: async () => token,
    fetchImpl,
  });
  return { bucket, token, media, fetchImpl };
};

const draft = (): EditorialArticleDraft => ({
  schema_version: 1, title: 'Documentos em contas bancárias', category_id: 'banking',
  summary: 'Informações iniciais para organizar documentos bancários em uma situação fictícia.',
  slug: 'documentos-contas-bancarias', hero: { ...catalogImage, mode: 'category-banner' },
  blocks: [
    { subtitle: 'Análise inicial', text: 'A avaliação considera as informações e os documentos disponíveis em cada situação.', image },
    { subtitle: 'Documentação', text: 'Extratos e comunicações podem ajudar a entender os acontecimentos do caso concreto.', image },
    { subtitle: 'Avaliação individual', text: 'Um profissional pode examinar o contexto e orientar os próximos passos possíveis.', image: catalogImage },
  ],
  faq: [{ question: 'Quais documentos guardar?', answer: 'Organize os documentos disponíveis para análise individual.' }],
  seo: {
    title: 'Documentos bancários | Lodi Advocacia',
    description: 'Informações iniciais sobre documentos bancários e análise individual.',
    canonical_path: '/artigos/documentos-contas-bancarias',
  },
  status: 'review', revision: 2, created_at: time, updated_at: time, reviewed_at: time, reviewed_by: 'admin-ficticio',
});

const receipt = (): EditorialResearchReceipt => ({
  key: 'sintetico', owner: 'admin-ficticio', draftId: 'draft-ficticio', revision: 2, savedAt: '2025-01-01',
  generatedFieldHashes: {}, reviewState: {},
  grounding: {
    id: 'pesquisa-ficticia', status: 'complete', area: 'banking', expiresAt: Date.now() + 60_000, elapsedMs: 1,
    sources: [], references: { block1: ['ref-1'] }, disclosedReferenceIds: ['ref-1'],
    evidence: [{
      id: 'ref-1', documentId: 'lei-ficticia', title: 'Documento oficial sintético', issuer: 'Órgão fictício',
      nature: 'norma', number: null, publishedAt: '2025-01-01', validity: null, situation: null,
      url: 'https://www.planalto.gov.br/ccivil_03/teste', consultedAt: '2025-01-01',
      locator: 'art. 1', excerpt: 'Trecho sintético de teste.',
    }],
  },
});

const legacy = (): Article => ({
  id: 'vtkob30AbR7ZSAO8wqBm', user_id: 'admin-historico', title: 'Bloqueio de contas',
  description: 'Artigo histórico', category: 'Direito Bancário', date: '2024-01-01',
  button_text: 'Ler artigo', image_url: '/images/legal/topics/bancario/bloqueio-valores.webp',
});

beforeEach(() => {
  clearUploadRateLimitForTests();
});

describe('S6-D-G-E — armazenamento durável das imagens editoriais (Worker real + R2 simulado)', () => {
  it('publica com URLs duráveis e permite leitura posterior sem o IndexedDB original', async () => {
    const stored = await storeEditorialImage(new Blob([webp], { type: 'image/webp' }));
    const article = draft();
    article.slug = `artigo-duravel-${Date.now()}`;
    article.seo.canonical_path = `/artigos/${article.slug}`;
    article.blocks[0].image = { ...image, src: stored.src };
    article.blocks[1].image = { ...image, src: stored.src };
    const store = getEditorialDraftStore('memory');
    const id = await store.create(article);
    const selected = receipt();
    selected.draftId = id;
    const harness = await makeWorkerHarness();

    const publication = await store.publish(id, 'admin-ficticio', { receipt: selected, media: harness.media });
    const durableSource = publication.blocks[0].image.src;
    assert.match(durableSource, /^https:\/\/media\.lodiadvocacia\.com\.br\/v1\/media\/artigos\/editorial\/[a-f0-9]{64}\.webp$/);
    assert.equal(publication.blocks[1].image.src, durableSource);
    assert.equal(publication.blocks[0].image.kind, 'r2');
    assert.equal(publication.blocks[0].image.alt, image.alt);
    assert.equal(publication.blocks[1].image.alt, image.alt);
    assert.equal(publication.blocks[2].image.src, catalogImage.src);
    assert.equal(publication.blocks[2].image.kind, 'local');
    assert.equal(publication.hero.src, catalogImage.src);
    assert.equal(publication.legal_references?.length, 1);
    assert.equal(harness.bucket.data.size, 2);

    const stagedKey = [...harness.bucket.data.keys()].find((key) => key.startsWith('editorial/staging/'))!;
    const publicKey = [...harness.bucket.data.keys()].find((key) => key.startsWith('artigos/editorial/'))!;
    assert.equal(harness.bucket.data.get(stagedKey)?.metadata.customMetadata?.visibility, 'private-editorial');
    assert.equal(harness.bucket.data.get(publicKey)?.metadata.customMetadata?.visibility, 'public-authorized');
    const deniedStage = await handleRequest(
      new Request(`https://media.lodiadvocacia.com.br/v1/media/${stagedKey}`, { headers: { Origin: ALLOWED_ORIGIN } }),
      { MEDIA_API_ENABLED: 'true', ALLOWED_ORIGINS: ALLOWED_ORIGIN, MEDIA_BUCKET: harness.bucket },
    );
    assert.equal(deniedStage.status, 400);
    const publicRead = await handleRequest(
      new Request(durableSource, { headers: { Origin: ALLOWED_ORIGIN } }),
      { MEDIA_API_ENABLED: 'true', ALLOWED_ORIGINS: ALLOWED_ORIGIN, MEDIA_BUCKET: harness.bucket },
    );
    assert.equal(publicRead.status, 200);
    assert.equal(publicRead.headers.get('Content-Type'), 'image/webp');

    const currentDraft = await store.get(id);
    assert.equal(currentDraft?.blocks[0].image.src, durableSource);
    await removeStoredEditorialImage(stored.src);
    const resolved = await resolveEditorialDraftMedia(publication);
    assert.equal(resolved.draft.blocks[0].image.src, durableSource);
    resolved.revoke();
    assert.equal(await hasAccessibleEditorialMedia(publication), true);
    const page = buildEditorialPublicationPage(publication);
    assert.equal(page.sections[0].image?.src, durableSource);
    const cards = mergePublicArticleCards([legacy()], [publication]);
    assert.equal(cards.length, 2);
    assert.equal(cards.some((card) => card.url === `/artigos/${article.slug}`), true);
    assert.equal(cards.some((card) => card.id === legacy().id), true);
    await assert.rejects(store.publish(id, 'admin-ficticio', { receipt: selected, media: harness.media }), /já foi publicada/);
    assert.equal(harness.bucket.data.size, 2);
  });

  it('retoma após falha de promoção sem duplicar objetos e preserva o rascunho local', async () => {
    const stored = await storeEditorialImage(new Blob([webp], { type: 'image/webp' }));
    const article = draft();
    article.slug = `artigo-retomada-${Date.now()}`;
    article.seo.canonical_path = `/artigos/${article.slug}`;
    article.blocks[0].image = { ...image, src: stored.src };
    article.blocks[1].image = { ...image, src: stored.src };
    const store = getEditorialDraftStore('memory');
    const id = await store.create(article);
    const harness = await makeWorkerHarness();
    harness.bucket.failPublic = true;

    await assert.rejects(store.publish(id, 'admin-ficticio', { media: harness.media }), /serviço de mídia/);
    const preserved = await store.get(id);
    assert.equal(preserved?.status, 'review');
    assert.equal(preserved?.blocks[0].image.src, stored.src);
    assert.equal(await store.getPublication(article.slug), null);
    assert.equal(harness.bucket.data.size, 1);
    assert.equal(harness.bucket.writes, 1);

    harness.bucket.failPublic = false;
    const publication = await store.publish(id, 'admin-ficticio', { media: harness.media });
    assert.equal(publication.status, 'published');
    assert.equal(harness.bucket.data.size, 2);
    assert.equal(harness.bucket.writes, 2);
    assert.equal((await store.get(id))?.blocks[0].image.src, publication.blocks[0].image.src);
  });

  it('impede publicação quando a revisão muda durante a promoção durável', async () => {
    const stored = await storeEditorialImage(new Blob([webp], { type: 'image/webp' }));
    const article = draft();
    article.slug = `artigo-concorrente-${Date.now()}`;
    article.seo.canonical_path = `/artigos/${article.slug}`;
    article.blocks[0].image = { ...image, src: stored.src };
    article.blocks[1].image = { ...image, src: stored.src };
    const store = getEditorialDraftStore('memory');
    const id = await store.create(article);
    const harness = await makeWorkerHarness();
    const media = {
      stage: harness.media.stage.bind(harness.media),
      async promote(key: string, publicKey: string) {
        const current = await store.get(id);
        await store.update(id, { ...current!, revision: 3 });
        return harness.media.promote(key, publicKey);
      },
    };
    await assert.rejects(store.publish(id, 'admin-ficticio', { media }), /revisão foi alterada/);
    assert.equal(await store.getPublication(article.slug), null);
    assert.equal((await store.get(id))?.revision, 3);
    assert.equal(harness.bucket.data.has([...harness.bucket.data.keys()].find((key) => key.startsWith('artigos/editorial/'))!), true);
  });

  it('falha fechado quando o serviço de mídia está indisponível e preserva o rascunho', async () => {
    const stored = await storeEditorialImage(new Blob([webp], { type: 'image/webp' }));
    const article = draft();
    article.slug = `artigo-indisponivel-${Date.now()}`;
    article.seo.canonical_path = `/artigos/${article.slug}`;
    article.blocks[0].image = { ...image, src: stored.src };
    article.blocks[1].image = { ...image, src: stored.src };
    const store = getEditorialDraftStore('memory');
    const id = await store.create(article);
    const harness = await makeWorkerHarness();
    harness.bucket.failStaging = true;
    await assert.rejects(store.publish(id, 'admin-ficticio', { media: harness.media }), /serviço de mídia/);
    assert.equal(await store.getPublication(article.slug), null);
    assert.equal((await store.get(id))?.blocks[0].image.src, stored.src);
    assert.equal(harness.bucket.data.size, 0);
  });
});
