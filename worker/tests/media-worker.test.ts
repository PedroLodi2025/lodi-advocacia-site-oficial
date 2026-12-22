import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { clearJwksCacheForTests } from '../src/auth';
import { clearUploadRateLimitForTests, handleRequest } from '../src/index';
import { validateImageBytes } from '../src/storage';
import type { MediaWorkerEnv, R2BucketLike, R2ObjectLike } from '../src/types';

const cryptoApi = webcrypto;
const PROJECT_ID = 'lodiadvocacia-79fd5';
const ALLOWED_ORIGIN = 'http://localhost:5173';
const nowMs = 1_735_000_000_000;

interface StoredObject {
  bytes: Uint8Array;
  metadata: R2ObjectLike;
}

class FakeR2 implements R2BucketLike {
  readonly objects = new Map<string, StoredObject>();
  failHead = false;
  failGet = false;
  failPut = false;

  async head(key: string): Promise<R2ObjectLike | null> {
    if (this.failHead) throw new Error('fake head failure');
    return this.objects.get(key)?.metadata || null;
  }

  async get(key: string): Promise<R2ObjectLike | null> {
    if (this.failGet) throw new Error('fake get failure');
    const stored = this.objects.get(key);
    if (!stored) return null;
    return {
      ...stored.metadata,
      body: new ReadableStream<Uint8Array>({
        start: (controller) => {
          controller.enqueue(stored.bytes);
          controller.close();
        },
      }),
    };
  }

  async put(key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: Record<string, string>; customMetadata?: Record<string, string> }): Promise<R2ObjectLike> {
    if (this.failPut) throw new Error('fake put failure');
    const bytes = value instanceof Uint8Array ? new Uint8Array(value) : new Uint8Array(value);
    this.objects.set(key, {
      bytes,
      metadata: {
        httpMetadata: options?.httpMetadata,
        customMetadata: options?.customMetadata,
        etag: '"fake-etag"',
      },
    });
    return {};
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
const publicJwk = { ...exportedJwk, kid: 's5-a-test-key' } as JsonWebKey & { kid: string };

const makeToken = async (claims: Record<string, unknown> = {}): Promise<string> => {
  const header = { alg: 'RS256', kid: publicJwk.kid, typ: 'JWT' };
  const payload = {
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    aud: PROJECT_ID,
    sub: 'admin-user-1',
    auth_time: Math.floor(nowMs / 1000) - 60,
    iat: Math.floor(nowMs / 1000) - 30,
    exp: Math.floor(nowMs / 1000) + 3600,
    ...claims,
  };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const signature = await cryptoApi.subtle.sign(
    { name: 'RSASSA-PKCS1-v1_5' },
    keyPair.privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64url(signature)}`;
};

const imageBytes = new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00,
  0xff, 0xd9,
]);

const pngBytes = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
  0, 0, 0, 1, 0, 0, 0, 1,
]);

const webpBytes = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x16, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58,
  0x0a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
]);

const makeFormRequest = async (token: string, bytes = imageBytes, origin = ALLOWED_ORIGIN): Promise<Request> => {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'article.jpg');
  return new Request('https://media.test/v1/media/articles', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Origin: origin },
    body: form,
  });
};

const editorialWebpBytes = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x16, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58,
  0x0a, 0, 0, 0, 0, 0, 0, 0, 0xaf, 0x04, 0, 0x1f, 0x03, 0,
]);

const digestHex = async (bytes: Uint8Array): Promise<string> =>
  Array.from(new Uint8Array(await cryptoApi.subtle.digest('SHA-256', bytes as BufferSource)))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');

const makeEditorialStageRequest = async (
  token: string,
  draftId = 'draft-ficticio',
  bytes = editorialWebpBytes,
  origin = ALLOWED_ORIGIN,
): Promise<Request> => {
  const form = new FormData();
  form.append('draftId', draftId);
  form.append('file', new Blob([bytes], { type: 'image/webp' }), 'editorial.webp');
  return new Request('https://media.test/v1/media/editorial/staging', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Origin: origin },
    body: form,
  });
};

const makeEditorialPromoteRequest = async (
  token: string,
  key: string,
  publicKey: string,
  origin = ALLOWED_ORIGIN,
): Promise<Request> => new Request('https://media.test/v1/media/editorial/promote', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify({ key, publicKey }),
});

const makeFetch = (state: { admin: boolean; firestoreFailure: boolean; profileDisabled: boolean; jwksCalls: number; rotateJwks: boolean }) => async (input: RequestInfo | URL): Promise<Response> => {
  const url = String(input);
  if (url.includes('securetoken@system.gserviceaccount.com')) {
    state.jwksCalls += 1;
    const key = state.rotateJwks && state.jwksCalls === 1 ? { ...publicJwk, kid: 'old-test-key' } : publicJwk;
    return new Response(JSON.stringify({ keys: [key] }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=7' } });
  }
  if (url.includes('/documents/users/')) {
    if (state.firestoreFailure) return new Response('failure', { status: 503 });
    return Response.json(state.profileDisabled
      ? { fields: { role: { stringValue: 'admin' }, disabled: { booleanValue: true } } }
      : state.admin ? { fields: { role: { stringValue: 'admin' } } } : { fields: { role: { stringValue: 'editor' } } });
  }
  return new Response('not found', { status: 404 });
};

const makeContext = (overrides: Partial<MediaWorkerEnv> = {}) => {
  const bucket = new FakeR2();
  const state = { admin: true, firestoreFailure: false, profileDisabled: false, jwksCalls: 0, rotateJwks: false };
  const env: MediaWorkerEnv = {
    MEDIA_API_ENABLED: 'true',
    FIREBASE_PROJECT_ID: PROJECT_ID,
    ALLOWED_ORIGINS: ALLOWED_ORIGIN,
    MEDIA_BUCKET: bucket,
    ...overrides,
  };
  const fetchImpl = makeFetch(state);
  return { bucket, state, env, fetchImpl };
};

const upload = async (token: string, context: ReturnType<typeof makeContext>, bytes = imageBytes): Promise<Response> =>
  handleRequest(await makeFormRequest(token, bytes), context.env, { fetchImpl: context.fetchImpl, now: () => nowMs });

beforeEach(() => {
  clearJwksCacheForTests();
  clearUploadRateLimitForTests();
});

describe('S5-B — Worker de mídia isolado', () => {
  it('autoriza administrador, gera chave artigos/ e grava metadados no R2 falso', async () => {
    const context = makeContext();
    const response = await upload(await makeToken(), context);
    assert.equal(response.status, 201);
    const payload = await response.json() as { key: string; url: string; contentType: string; size: number };
    assert.match(payload.key, /^artigos\/[0-9a-f-]+\.jpg$/);
    assert.match(payload.url, /^https:\/\/media\.test\/v1\/media\/artigos\//);
    assert.equal(payload.contentType, 'image/jpeg');
    assert.equal(payload.size, imageBytes.length);
    assert.equal(context.bucket.objects.size, 1);
    assert.equal(context.bucket.objects.get(payload.key)?.metadata.customMetadata?.visibility, 'public-authorized');
  });

  it('valida dimensões reais de JPEG, PNG e WebP antes do armazenamento', () => {
    assert.equal(validateImageBytes(imageBytes), 'image/jpeg');
    assert.equal(validateImageBytes(pngBytes), 'image/png');
    assert.equal(validateImageBytes(webpBytes), 'image/webp');
    const oversizedPng = new Uint8Array(pngBytes);
    oversizedPng[18] = 0x10;
    assert.throws(() => validateImageBytes(oversizedPng), /Dimensões/);
  });

  it('nega requisição sem autenticação', async () => {
    const context = makeContext();
    const response = await handleRequest(new Request('https://media.test/v1/media/articles', { method: 'POST', headers: { Origin: ALLOWED_ORIGIN } }), context.env, { fetchImpl: context.fetchImpl, now: () => nowMs });
    assert.equal(response.status, 401);
  });

  it('nega usuário autenticado que não possui role admin', async () => {
    const context = makeContext();
    context.state.admin = false;
    assert.equal((await upload(await makeToken(), context)).status, 403);
  });

  it('bloqueia perfil desabilitado e UID incluído no bloqueio emergencial', async () => {
    const profileDisabled = makeContext();
    profileDisabled.state.profileDisabled = true;
    assert.equal((await upload(await makeToken(), profileDisabled)).status, 403);

    const emergencyBlocked = makeContext({ ADMIN_EMERGENCY_BLOCK_UIDS: 'admin-user-1' });
    assert.equal((await upload(await makeToken(), emergencyBlocked)).status, 403);
  });

  it('nega token expirado e token de projeto diferente', async () => {
    const context = makeContext();
    assert.equal((await upload(await makeToken({ exp: Math.floor(nowMs / 1000) - 120 }), context)).status, 401);
    assert.equal((await upload(await makeToken({ aud: 'outro-projeto', iss: 'https://securetoken.google.com/outro-projeto' }), context)).status, 401);
    assert.equal((await upload(await makeToken({ auth_time: Math.floor(nowMs / 1000) + 120 }), context)).status, 401);
    assert.equal((await upload(await makeToken({ auth_time: undefined }), context)).status, 401);
  });

  it('atualiza o JWKS quando o kid muda e reutiliza o cache dentro do max-age', async () => {
    const context = makeContext();
    context.state.rotateJwks = true;
    assert.equal((await upload(await makeToken(), context)).status, 201);
    assert.equal(context.state.jwksCalls, 2);
    assert.equal((await upload(await makeToken(), context)).status, 201);
    assert.equal(context.state.jwksCalls, 2);
  });

  it('rejeita arquivo inválido e arquivo acima de 10 MiB', async () => {
    const context = makeContext();
    assert.equal((await upload(await makeToken(), context, new TextEncoder().encode('<svg></svg>'))).status, 415);
    assert.equal((await upload(await makeToken(), context, new Uint8Array(10 * 1024 * 1024 + 1))).status, 413);
  });

  it('limita o corpo em streaming mesmo sem Content-Length e aplica rate limit por UID', async () => {
    const context = makeContext();
    const token = await makeToken();
    const form = new FormData();
    form.append('file', new Blob([imageBytes], { type: 'image/jpeg' }), 'article.jpg');
    const source = new Request('https://media.test/v1/media/articles', { method: 'POST', headers: { Authorization: `Bearer ${token}`, Origin: ALLOWED_ORIGIN }, body: form });
    const streamedRequest = new Request('https://media.test/v1/media/articles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Origin: ALLOWED_ORIGIN, 'Content-Type': source.headers.get('Content-Type') || '' },
      body: new ReadableStream({ start: (controller) => { void source.arrayBuffer().then((body) => { controller.enqueue(new Uint8Array(body)); controller.close(); }); } }),
      duplex: 'half',
    } as RequestInit);
    assert.equal((await handleRequest(streamedRequest, context.env, { fetchImpl: context.fetchImpl, now: () => nowMs })).status, 201);

    const limited = makeContext({ UPLOAD_RATE_LIMIT: '1' });
    const rateToken = await makeToken({ sub: 'rate-user-1' });
    assert.equal((await upload(rateToken, limited)).status, 201);
    const limitedResponse = await upload(rateToken, limited);
    assert.equal(limitedResponse.status, 429);
    assert.equal(limitedResponse.headers.get('Retry-After'), '60');
  });

  it('rejeita path traversal e não expõe objeto fora do prefixo', async () => {
    const context = makeContext();
    const response = await handleRequest(new Request('https://media.test/v1/media/artigos/foo%2F..%2Fsecret', { headers: { Origin: ALLOWED_ORIGIN } }), context.env);
    assert.equal(response.status, 400);
  });

  it('aplica CORS explícito e mantém isolamento entre ambiente desabilitado e origem não autorizada', async () => {
    const context = makeContext();
    assert.equal((await handleRequest(new Request('https://media.test/v1/media/articles', { method: 'OPTIONS', headers: { Origin: ALLOWED_ORIGIN } }), context.env)).status, 204);
    assert.equal((await handleRequest(new Request('https://media.test/v1/media/articles', { method: 'OPTIONS', headers: { Origin: 'https://lodiadvocacia.com.br' } }), context.env)).status, 403);
    assert.equal((await upload(await makeToken(), context, imageBytes)).status, 201);
    const disabled = makeContext({ MEDIA_API_ENABLED: 'false' });
    assert.equal((await upload(await makeToken(), disabled)).status, 503);
  });

  it('falha fechado quando o Firestore ou o R2 não estão disponíveis', async () => {
    const firestoreFailure = makeContext();
    firestoreFailure.state.firestoreFailure = true;
    assert.equal((await upload(await makeToken(), firestoreFailure)).status, 403);

    const r2Failure = makeContext();
    r2Failure.bucket.failPut = true;
    assert.equal((await upload(await makeToken(), r2Failure)).status, 502);
  });

  it('permite substituir a referência do artigo sem sobrescrever nem excluir o objeto anterior', async () => {
    const context = makeContext();
    const first = await upload(await makeToken(), context);
    const second = await upload(await makeToken(), context);
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(context.bucket.objects.size, 2);
  });

  it('entrega somente objeto autorizado pelo Worker com metadados de conteúdo', async () => {
    const context = makeContext();
    const uploadResponse = await upload(await makeToken(), context);
    const { key } = await uploadResponse.json() as { key: string };
    const response = await handleRequest(new Request(`https://media.test/v1/media/${key}`), context.env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'image/jpeg');
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
    assert.equal(response.headers.get('ETag'), '"fake-etag"');
    const cached = await handleRequest(new Request(`https://media.test/v1/media/${key}`, { headers: { 'If-None-Match': '"fake-etag"' } }), context.env);
    assert.equal(cached.status, 304);
  });

  it('estagia imagem editorial privada e promove a URL pública durável com idempotência', async () => {
    const context = makeContext();
    const token = await makeToken();
    const digest = await digestHex(editorialWebpBytes);
    const draftId = 'draft-ficticio';
    const stagingRequest = await makeEditorialStageRequest(token, draftId);
    const stageResponse = await handleRequest(stagingRequest, context.env, { fetchImpl: context.fetchImpl, now: () => nowMs });
    assert.equal(stageResponse.status, 201);
    const staged = await stageResponse.json() as { key: string; publicKey: string };
    assert.equal(staged.key, `editorial/staging/${draftId}/${digest}.webp`);
    assert.equal(staged.publicKey, `artigos/editorial/${digest}.webp`);
    assert.equal(context.bucket.objects.size, 1);
    const stored = context.bucket.objects.get(staged.key)?.metadata;
    assert.equal(stored?.customMetadata?.visibility, 'private-editorial');
    assert.equal(stored?.customMetadata?.sha256, digest);
    assert.equal(stored?.httpMetadata?.cacheControl, 'private, no-store');

    const privateRead = await handleRequest(
      new Request(`https://media.test/v1/media/${staged.key}`, { headers: { Origin: ALLOWED_ORIGIN } }),
      context.env,
    );
    assert.equal(privateRead.status, 400);

    const promoteRequest = await makeEditorialPromoteRequest(token, staged.key, staged.publicKey);
    const promoteResponse = await handleRequest(promoteRequest, context.env, { fetchImpl: context.fetchImpl, now: () => nowMs });
    assert.equal(promoteResponse.status, 201);
    const promoted = await promoteResponse.json() as { url: string; publicKey: string };
    assert.equal(promoted.publicKey, staged.publicKey);
    assert.equal(promoted.url, `https://media.test/v1/media/${staged.publicKey}`);
    assert.equal(context.bucket.objects.size, 2);
    const publicObject = context.bucket.objects.get(staged.publicKey)?.metadata;
    assert.equal(publicObject?.customMetadata?.visibility, 'public-authorized');
    assert.equal(publicObject?.customMetadata?.sha256, digest);
    assert.equal(publicObject?.httpMetadata?.cacheControl, 'public, max-age=31536000, immutable');

    const publicRead = await handleRequest(new Request(promoted.url, { headers: { Origin: ALLOWED_ORIGIN } }), context.env);
    assert.equal(publicRead.status, 200);
    assert.equal(publicRead.headers.get('Content-Type'), 'image/webp');

    const repeatedStage = await handleRequest(await makeEditorialStageRequest(token, draftId), context.env, { fetchImpl: context.fetchImpl, now: () => nowMs });
    assert.equal(repeatedStage.status, 200);
    const repeatedPromote = await handleRequest(
      await makeEditorialPromoteRequest(token, staged.key, staged.publicKey),
      context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs },
    );
    assert.equal(repeatedPromote.status, 200);
    assert.equal(context.bucket.objects.size, 2);
  });

  it('nega estágio e promoção sem administração e rejeita formato, conflito e ausência do estágio', async () => {
    const context = makeContext();
    const token = await makeToken();
    const digest = await digestHex(editorialWebpBytes);
    const key = `editorial/staging/draft-ficticio/${digest}.webp`;
    const publicKey = `artigos/editorial/${digest}.webp`;

    const unauthenticated = new Request('https://media.test/v1/media/editorial/staging', {
      method: 'POST', headers: { Origin: ALLOWED_ORIGIN },
    });
    assert.equal((await handleRequest(unauthenticated, context.env, { fetchImpl: context.fetchImpl, now: () => nowMs })).status, 401);
    const nonAdmin = makeContext();
    nonAdmin.state.admin = false;
    assert.equal((await handleRequest(await makeEditorialStageRequest(token, 'draft-ficticio'), nonAdmin.env,
      { fetchImpl: nonAdmin.fetchImpl, now: () => nowMs })).status, 403);
    assert.equal((await handleRequest(await makeEditorialPromoteRequest(token, key, publicKey), nonAdmin.env,
      { fetchImpl: nonAdmin.fetchImpl, now: () => nowMs })).status, 403);

    assert.equal((await handleRequest(await makeEditorialStageRequest(token, 'draft-ficticio', imageBytes), context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs })).status, 415);
    assert.equal((await handleRequest(await makeEditorialStageRequest(token, '../perigo'), context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs })).status, 415);

    const missing = await handleRequest(await makeEditorialPromoteRequest(token, key, publicKey), context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs });
    assert.equal(missing.status, 404);
    const mismatch = await handleRequest(await makeEditorialPromoteRequest(token, key, `artigos/editorial/${'0'.repeat(64)}.webp`), context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs });
    assert.equal(mismatch.status, 415);

    context.bucket.objects.set(key, {
      bytes: editorialWebpBytes,
      metadata: { customMetadata: { visibility: 'private-editorial', sha256: 'f'.repeat(64) } },
    });
    const conflict = await handleRequest(await makeEditorialStageRequest(token, 'draft-ficticio'), context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs });
    assert.equal(conflict.status, 409);
  });

  it('reutiliza a chave pública para a mesma imagem compartilhada entre rascunhos', async () => {
    const context = makeContext();
    const token = await makeToken();
    const first = await handleRequest(await makeEditorialStageRequest(token, 'draft-a'), context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs });
    const second = await handleRequest(await makeEditorialStageRequest(token, 'draft-b'), context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs });
    const firstStage = await first.json() as { key: string; publicKey: string };
    const secondStage = await second.json() as { key: string; publicKey: string };
    assert.notEqual(firstStage.key, secondStage.key);
    assert.equal(firstStage.publicKey, secondStage.publicKey);
    const firstPromote = await handleRequest(
      await makeEditorialPromoteRequest(token, firstStage.key, firstStage.publicKey),
      context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs },
    );
    const secondPromote = await handleRequest(
      await makeEditorialPromoteRequest(token, secondStage.key, secondStage.publicKey),
      context.env,
      { fetchImpl: context.fetchImpl, now: () => nowMs },
    );
    assert.equal(firstPromote.status, 201);
    assert.equal(secondPromote.status, 200);
    assert.equal((await firstPromote.json() as { url: string }).url, (await secondPromote.json() as { url: string }).url);
    assert.equal(context.bucket.objects.has(firstStage.publicKey), true);
  });
});
