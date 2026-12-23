import { editorialSeoConfigFromEnv, type EditorialSeoRuntimeEnv } from '../client/src/lib/editorialSeoServer';

interface Context {
  request: Request;
  env: EditorialSeoRuntimeEnv;
  next(): Promise<Response>;
}

export const onRequest = async ({ request, env, next }: Context): Promise<Response> => {
  const host = new URL(request.url).hostname;
  const official = host === 'lodiadvocacia.com.br' || host === 'www.lodiadvocacia.com.br';
  const local = host === 'localhost' || host === '127.0.0.1';
  if (!official && !local && env.EDITORIAL_ENVIRONMENT !== 'preview') {
    return new Response('Preview indisponível: configure o ambiente isolado.', { status: 503, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' } });
  }
  if (env.EDITORIAL_ENVIRONMENT === 'preview') {
    try { editorialSeoConfigFromEnv(env); }
    catch { return new Response('Preview indisponível: configuração incompleta.', { status: 503, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' } }); }
  }
  const response = await next();
  if (official && env.EDITORIAL_ENVIRONMENT !== 'preview') return response;
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};
