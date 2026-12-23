import { appendSitemapArticles } from '../client/src/lib/editorialSeo';
import {
  editorialSeoConfigFromEnv,
  editorialSeoEnabled,
  loadSitemapEditorialPublications,
  type EditorialSeoRuntimeEnv,
} from '../client/src/lib/editorialSeoServer';

interface AssetBinding {
  fetch(input: Request): Promise<Response>;
}

interface SitemapPagesEnv extends EditorialSeoRuntimeEnv {
  ASSETS?: AssetBinding;
}

interface SitemapPagesContext {
  request: Request;
  env: SitemapPagesEnv;
}

const xmlResponse = (body: string, status = 200): Response => new Response(body, {
  status,
  headers: {
    'Content-Type': 'application/xml; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store',
  },
});

export const onRequestGet = async (context: SitemapPagesContext): Promise<Response> => {
  if (context.env.EDITORIAL_ENVIRONMENT === 'preview') {
    try { editorialSeoConfigFromEnv(context.env); }
    catch { return xmlResponse('Preview indisponível: configuração incompleta.', 503); }
    return xmlResponse('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
  }
  if (!context.env.ASSETS) return xmlResponse('Serviço temporariamente indisponível.', 503);
  const assetUrl = new URL('/sitemap.xml', context.request.url).toString();
  const assetResponse = await context.env.ASSETS.fetch(new Request(assetUrl, { method: 'GET' }));
  if (!assetResponse.ok) return xmlResponse('Serviço temporariamente indisponível.', 503);
  const base = await assetResponse.text();
  if (!editorialSeoEnabled(context.env)) return xmlResponse(base);

  const config = editorialSeoConfigFromEnv(context.env);
  const publications = await loadSitemapEditorialPublications(config);
  return xmlResponse(appendSitemapArticles(base, publications, config.origin));
};

export const onRequestHead = onRequestGet;
