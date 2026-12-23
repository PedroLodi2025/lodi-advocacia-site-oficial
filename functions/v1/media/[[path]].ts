/** Same-origin media gateway for the isolated Pages preview. */
interface PreviewMediaEnv {
  EDITORIAL_ENVIRONMENT?: string;
  PUBLIC_SITE_ORIGIN?: string;
  PREVIEW_WORKER_ORIGIN?: string;
  PREVIEW_MEDIA_SERVICE?: { fetch(request: Request): Promise<Response> };
}

interface PreviewMediaContext {
  request: Request;
  env: PreviewMediaEnv;
}

const unavailable = (): Response => new Response('Mídia de preview indisponível.', {
  status: 503,
  headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
});

const previewResponse = (body: BodyInit | null, response: Response): Response => {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
};

export const onRequest = async ({ request, env }: PreviewMediaContext): Promise<Response> => {
  const incoming = new URL(request.url);
  if (env.EDITORIAL_ENVIRONMENT !== 'preview' || incoming.origin !== env.PUBLIC_SITE_ORIGIN
    || !incoming.pathname.startsWith('/v1/media/') || !['GET', 'POST', 'OPTIONS'].includes(request.method)
    || !env.PREVIEW_MEDIA_SERVICE) return unavailable();

  let workerOrigin: string;
  try {
    const url = new URL(env.PREVIEW_WORKER_ORIGIN || '');
    if (url.protocol !== 'https:' || !url.hostname.startsWith('lodi-editorial-preview-media.')
      || !url.hostname.endsWith('.workers.dev') || url.pathname !== '/' || url.search || url.hash) return unavailable();
    workerOrigin = url.origin;
  } catch { return unavailable(); }

  if (request.method !== 'GET' && request.headers.get('Origin') !== incoming.origin) return unavailable();

  const target = new URL(incoming.pathname + incoming.search, workerOrigin);
  let response: Response;
  try { response = await env.PREVIEW_MEDIA_SERVICE.fetch(new Request(target, request)); }
  catch { return unavailable(); }

  if (response.ok && response.headers.get('Content-Type')?.includes('application/json')) {
    let data: unknown;
    try { data = await response.json(); } catch { return unavailable(); }
    if (data && typeof data === 'object' && 'url' in data && typeof data.url === 'string') {
      let assetUrl: URL;
      try { assetUrl = new URL(data.url); } catch { return unavailable(); }
      if (assetUrl.origin !== workerOrigin || !assetUrl.pathname.startsWith('/v1/media/')
        || assetUrl.username || assetUrl.password || assetUrl.search || assetUrl.hash) return unavailable();
      data = { ...data, url: `${incoming.origin}${assetUrl.pathname}` };
      return previewResponse(JSON.stringify(data), response);
    }
    return previewResponse(JSON.stringify(data), response);
  }
  return previewResponse(response.body, response);
};
