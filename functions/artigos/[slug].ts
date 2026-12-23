import {
  injectEditorialSeo,
  renderEditorialNotFoundPage,
} from '../../client/src/lib/editorialSeo';
import {
  editorialSeoConfigFromEnv,
  editorialSeoEnabled,
  loadPublicEditorialSeo,
  type EditorialSeoRuntimeEnv,
} from '../../client/src/lib/editorialSeoServer';

interface AssetBinding {
  fetch(input: Request): Promise<Response>;
}

interface EditorialPagesEnv extends EditorialSeoRuntimeEnv {
  ASSETS?: AssetBinding;
}

interface EditorialPagesContext {
  request: Request;
  params?: { slug?: string | string[] };
  env: EditorialPagesEnv;
}

const htmlResponse = (body: string, status: number, cacheControl: string): Response => new Response(body, {
  status,
  headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': cacheControl,
    ...(status === 200 ? {} : { 'X-Robots-Tag': 'noindex, nofollow' }),
  },
});

const notFoundResponse = (origin?: string): Response =>
  htmlResponse(renderEditorialNotFoundPage(origin), 404, 'no-store');

export const onRequestGet = async (context: EditorialPagesContext): Promise<Response> => {
  const config = editorialSeoConfigFromEnv(context.env);
  if (!editorialSeoEnabled(context.env)) return notFoundResponse(config.origin);

  const parameterSlug = typeof context.params?.slug === 'string'
    ? context.params.slug
    : Array.isArray(context.params?.slug) && context.params.slug.length === 1
      ? context.params.slug[0]
      : '';
  let pathSlug = '';
  try {
    const match = new URL(context.request.url).pathname.match(/^\/artigos\/([^/]+)\/?$/);
    pathSlug = match ? decodeURIComponent(match[1]) : '';
  } catch {
    pathSlug = '';
  }
  const slug = parameterSlug || pathSlug;
  const publication = await loadPublicEditorialSeo(slug, config);
  if (!publication) return notFoundResponse(config.origin);

  let template: string | null = null;
  if (context.env.ASSETS) {
    const assetUrl = new URL('/index.html', context.request.url).toString();
    const assetResponse = await context.env.ASSETS.fetch(new Request(assetUrl, { method: 'GET' }));
    if (assetResponse.ok) template = await assetResponse.text();
  }
  if (!template) {
    return htmlResponse('Serviço temporariamente indisponível.', 503, 'no-store');
  }
  return htmlResponse(injectEditorialSeo(template, publication, config.origin), 200, 'public, max-age=300');
};

export const onRequestHead = onRequestGet;
