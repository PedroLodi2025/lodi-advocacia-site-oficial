import { isAuthorizedAdmin } from './authorization';
import { extractBearerToken, InvalidTokenError, verifyFirebaseIdToken } from './auth';
import { corsHeaders, isAllowedOrigin } from './cors';
import {
  DEFAULT_UPLOAD_RATE_LIMIT,
  DEFAULT_UPLOAD_RATE_WINDOW_SECONDS,
  MAX_INPUT_BYTES,
} from './constants';
import type { MediaWorkerEnv, WorkerDependencies } from './types';
import {
  EditorialMediaConflictError,
  EditorialMediaNotFoundError,
  InvalidMediaError,
  MediaTooLargeError,
  isSafeMediaKey,
  promoteEditorialImage,
  putArticleImage,
  stageEditorialImage,
  validateImageBytes,
} from './storage';

const json = (
  body: Record<string, unknown>,
  status: number,
  env: MediaWorkerEnv,
  origin: string | null,
  extraHeaders: HeadersInit = {},
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(env, origin),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });

const enabled = (env: MediaWorkerEnv, requestUrl?: string): boolean => {
  if (env.MEDIA_API_ENABLED !== 'true') return false;
  if (env.EDITORIAL_ENVIRONMENT !== 'preview') return true;
  try {
    const site = new URL(env.PREVIEW_SITE_ORIGIN || '');
    const media = new URL(env.PREVIEW_MEDIA_ORIGIN || '');
    return Boolean(env.MEDIA_BUCKET)
      && !!env.FIREBASE_PROJECT_ID && env.FIREBASE_PROJECT_ID !== 'lodiadvocacia-79fd5'
      && site.protocol === 'https:' && media.protocol === 'https:'
      && !site.hostname.endsWith('lodiadvocacia.com.br')
      && !media.hostname.endsWith('lodiadvocacia.com.br')
      && env.ALLOWED_ORIGINS === site.origin
      && (!requestUrl || new URL(requestUrl).origin === media.origin);
  } catch { return false; }
};

const uploadRateState = new Map<string, { count: number; resetAt: number }>();

export const clearUploadRateLimitForTests = (): void => {
  uploadRateState.clear();
};

const positiveInteger = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const takeUploadSlot = (env: MediaWorkerEnv, uid: string, nowMs: number): number | null => {
  const limit = positiveInteger(env.UPLOAD_RATE_LIMIT, DEFAULT_UPLOAD_RATE_LIMIT);
  const windowMs = positiveInteger(env.UPLOAD_RATE_WINDOW_SECONDS, DEFAULT_UPLOAD_RATE_WINDOW_SECONDS) * 1000;
  for (const [key, state] of uploadRateState) {
    if (state.resetAt <= nowMs) uploadRateState.delete(key);
  }
  const current = uploadRateState.get(uid);
  if (!current || current.resetAt <= nowMs) {
    uploadRateState.set(uid, { count: 1, resetAt: nowMs + windowMs });
    return null;
  }
  if (current.count >= limit) return Math.max(1, Math.ceil((current.resetAt - nowMs) / 1000));
  current.count += 1;
  return null;
};

const contentLength = (request: Request): number | null => {
  const value = request.headers.get('Content-Length');
  if (!value) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : Number.POSITIVE_INFINITY;
};

const readMultipartForm = async (request: Request): Promise<FormData> => {
  const length = contentLength(request);
  if (length !== null && length > MAX_INPUT_BYTES) throw new MediaTooLargeError();

  if (!request.body) throw new InvalidMediaError('Corpo multipart ausente.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      totalBytes += chunk.value.byteLength;
      if (totalBytes > MAX_INPUT_BYTES) {
        await reader.cancel();
        throw new MediaTooLargeError();
      }
      chunks.push(chunk.value);
    }
  } catch (error) {
    if (error instanceof MediaTooLargeError) throw error;
    throw new InvalidMediaError('Corpo multipart inválido.');
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return await new Request(request, { body }).formData();
  } catch {
    throw new InvalidMediaError('Corpo multipart inválido.');
  }
};

const getFormImageFile = async (form: FormData): Promise<Uint8Array> => {
  const files = form.getAll('file');
  if (files.length !== 1) throw new InvalidMediaError('Envie exatamente um arquivo.');
  const candidate = files[0];
  if (!candidate || typeof candidate !== 'object' || typeof (candidate as Blob).arrayBuffer !== 'function') {
    throw new InvalidMediaError('Campo de arquivo ausente.');
  }
  if ((candidate as Blob).size > MAX_INPUT_BYTES) throw new MediaTooLargeError();

  const bytes = new Uint8Array(await (candidate as Blob).arrayBuffer());
  if (bytes.byteLength > MAX_INPUT_BYTES) throw new MediaTooLargeError();
  return bytes;
};

const getImageFile = async (request: Request): Promise<Uint8Array> =>
  getFormImageFile(await readMultipartForm(request));

const getEditorialStageInput = async (request: Request): Promise<{ bytes: Uint8Array; draftId: string }> => {
  const form = await readMultipartForm(request);
  const draftId = form.get('draftId');
  if (typeof draftId !== 'string' || !/^[A-Za-z0-9-]{1,128}$/.test(draftId)) {
    throw new InvalidMediaError('Identificador editorial inválido.');
  }
  return { bytes: await getFormImageFile(form), draftId };
};

const authorizeAdminRequest = async (
  request: Request,
  env: MediaWorkerEnv,
  origin: string | null,
  dependencies: WorkerDependencies,
): Promise<{ uid: string } | Response> => {
  const token = extractBearerToken(request);
  if (!token) return json({ error: 'unauthorized' }, 401, env, origin);

  let verified;
  try {
    verified = await verifyFirebaseIdToken(token, env, dependencies);
  } catch (error) {
    if (error instanceof InvalidTokenError) return json({ error: 'unauthorized' }, 401, env, origin);
    return json({ error: 'unauthorized' }, 401, env, origin);
  }

  const authorized = await isAuthorizedAdmin(env, verified.uid, token, dependencies.fetchImpl ?? fetch);
  if (!authorized) return json({ error: 'forbidden' }, 403, env, origin);
  return { uid: verified.uid };
};

const mediaErrorResponse = (error: unknown, env: MediaWorkerEnv, origin: string | null): Response => {
  if (error instanceof MediaTooLargeError) return json({ error: 'file_too_large' }, error.status, env, origin);
  if (error instanceof InvalidMediaError) return json({ error: 'invalid_file' }, error.status, env, origin);
  if (error instanceof EditorialMediaConflictError) return json({ error: 'editorial_conflict' }, error.status, env, origin);
  if (error instanceof EditorialMediaNotFoundError) return json({ error: 'editorial_staging_unavailable' }, error.status, env, origin);
  return json({ error: 'storage_unavailable' }, 502, env, origin);
};

const uploadArticleImage = async (
  request: Request,
  env: MediaWorkerEnv,
  origin: string | null,
  dependencies: WorkerDependencies,
): Promise<Response> => {
  const authorization = await authorizeAdminRequest(request, env, origin, dependencies);
  if (authorization instanceof Response) return authorization;

  const retryAfter = takeUploadSlot(env, authorization.uid, (dependencies.now ?? (() => Date.now()))());
  if (retryAfter !== null) {
    return json({ error: 'rate_limited' }, 429, env, origin, { 'Retry-After': String(retryAfter) });
  }

  if (!env.MEDIA_BUCKET) return json({ error: 'media_unavailable' }, 503, env, origin);

  try {
    const bytes = await getImageFile(request);
    const contentType = validateImageBytes(bytes);
    const key = await putArticleImage(env.MEDIA_BUCKET, bytes, contentType);
    const url = new URL(`/v1/media/${key}`, request.url).toString();
    return json({ key, url, contentType, size: bytes.byteLength }, 201, env, origin);
  } catch (error) {
    return mediaErrorResponse(error, env, origin);
  }
};

const stageEditorialImageRequest = async (
  request: Request,
  env: MediaWorkerEnv,
  origin: string | null,
  dependencies: WorkerDependencies,
): Promise<Response> => {
  const authorization = await authorizeAdminRequest(request, env, origin, dependencies);
  if (authorization instanceof Response) return authorization;

  const retryAfter = takeUploadSlot(env, authorization.uid, (dependencies.now ?? (() => Date.now()))());
  if (retryAfter !== null) {
    return json({ error: 'rate_limited' }, 429, env, origin, { 'Retry-After': String(retryAfter) });
  }
  if (!env.MEDIA_BUCKET) return json({ error: 'media_unavailable' }, 503, env, origin);

  try {
    const { bytes, draftId } = await getEditorialStageInput(request);
    const staged = await stageEditorialImage(env.MEDIA_BUCKET, draftId, bytes);
    return json({
      key: staged.key,
      publicKey: staged.publicKey,
      contentType: 'image/webp',
      size: bytes.byteLength,
    }, staged.created ? 201 : 200, env, origin);
  } catch (error) {
    return mediaErrorResponse(error, env, origin);
  }
};

const promoteEditorialImageRequest = async (
  request: Request,
  env: MediaWorkerEnv,
  origin: string | null,
  dependencies: WorkerDependencies,
): Promise<Response> => {
  const authorization = await authorizeAdminRequest(request, env, origin, dependencies);
  if (authorization instanceof Response) return authorization;
  if (!env.MEDIA_BUCKET) return json({ error: 'media_unavailable' }, 503, env, origin);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'invalid_request' }, 400, env, origin);
  }
  const key = payload && typeof payload === 'object' ? (payload as { key?: unknown }).key : null;
  const publicKey = payload && typeof payload === 'object' ? (payload as { publicKey?: unknown }).publicKey : null;
  if (typeof key !== 'string' || typeof publicKey !== 'string') {
    return json({ error: 'invalid_request' }, 400, env, origin);
  }

  try {
    const promoted = await promoteEditorialImage(env.MEDIA_BUCKET, key, publicKey);
    return json({
      key: publicKey,
      publicKey,
      url: new URL(`/v1/media/${publicKey}`, request.url).toString(),
    }, promoted.created ? 201 : 200, env, origin);
  } catch (error) {
    return mediaErrorResponse(error, env, origin);
  }
};

const serveArticleImage = async (
  request: Request,
  env: MediaWorkerEnv,
  origin: string | null,
): Promise<Response> => {
  if (!env.MEDIA_BUCKET) return json({ error: 'media_unavailable' }, 503, env, origin);
  const prefix = '/v1/media/';
  let key: string;
  try {
    key = decodeURIComponent(new URL(request.url).pathname.slice(prefix.length));
  } catch {
    return json({ error: 'invalid_path' }, 400, env, origin);
  }
  if (!isSafeMediaKey(key)) return json({ error: 'invalid_path' }, 400, env, origin);

  try {
    const object = await env.MEDIA_BUCKET.get(key);
    if (!object || object.customMetadata?.visibility !== 'public-authorized' || !object.body) {
      return json({ error: 'not_found' }, 404, env, origin);
    }
    const headers = new Headers(corsHeaders(env, origin));
    headers.set('Content-Type', object.httpMetadata?.contentType || 'application/octet-stream');
    headers.set('Cache-Control', object.httpMetadata?.cacheControl || 'public, max-age=31536000, immutable');
    headers.set('X-Content-Type-Options', 'nosniff');
    if (object.etag) headers.set('ETag', object.etag);
    if (object.etag && request.headers.get('If-None-Match') === object.etag) return new Response(null, { status: 304, headers });
    return new Response(object.body, { status: 200, headers });
  } catch {
    return json({ error: 'storage_unavailable' }, 502, env, origin);
  }
};

export const handleRequest = async (
  request: Request,
  env: MediaWorkerEnv,
  dependencies: WorkerDependencies = {},
): Promise<Response> => {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');

  if (request.method === 'OPTIONS') {
    if (!isAllowedOrigin(env, origin)) return json({ error: 'cors_forbidden' }, 403, env, origin);
    return new Response(null, { status: 204, headers: corsHeaders(env, origin) });
  }
  if (origin && !isAllowedOrigin(env, origin)) return json({ error: 'cors_forbidden' }, 403, env, origin);
  if (!enabled(env, request.url)) return json({ error: 'media_disabled' }, 503, env, origin);

  if (url.pathname === '/v1/media/articles' && request.method === 'POST') {
    if (!origin || !isAllowedOrigin(env, origin)) return json({ error: 'cors_forbidden' }, 403, env, origin);
    return uploadArticleImage(request, env, origin, dependencies);
  }
  if (url.pathname === '/v1/media/editorial/staging' && request.method === 'POST') {
    if (!origin || !isAllowedOrigin(env, origin)) return json({ error: 'cors_forbidden' }, 403, env, origin);
    return stageEditorialImageRequest(request, env, origin, dependencies);
  }
  if (url.pathname === '/v1/media/editorial/promote' && request.method === 'POST') {
    if (!origin || !isAllowedOrigin(env, origin)) return json({ error: 'cors_forbidden' }, 403, env, origin);
    return promoteEditorialImageRequest(request, env, origin, dependencies);
  }
  if (url.pathname.startsWith('/v1/media/') && request.method === 'GET') {
    return serveArticleImage(request, env, origin);
  }
  return json({ error: 'not_found' }, 404, env, origin);
};

export default { fetch: handleRequest };
