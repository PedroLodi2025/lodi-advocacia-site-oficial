import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  appendSitemapArticles,
  buildEditorialJsonLd,
  buildEditorialSeoHead,
  injectEditorialSeo,
  isPubliclyAvailableEditorialPublication,
  publicationSocialImage,
  PUBLIC_SITE_ORIGIN,
  renderEditorialNotFoundPage,
} from '../client/src/lib/editorialSeo';
import {
  editorialSeoConfigFromEnv,
  loadPublicEditorialSeo,
  loadSitemapEditorialPublications,
  type EditorialSeoConfig,
} from '../client/src/lib/editorialSeoServer';
import { buildEditorialPublicationPage } from '../client/src/lib/editorialPreview';
import { validateEditorialPublication } from '../client/src/lib/editorialModel';
import type { EditorialPublication } from '../client/src/lib/editorialTypes';
import { onRequestGet as articleGet } from '../functions/artigos/[slug]';
import { onRequestGet as sitemapGet } from '../functions/sitemap.xml';

const root = process.cwd();
const time = { seconds: 1_735_689_600, nanoseconds: 0 };
const durableAsset = (hash: string, alt = 'Imagem editorial sintética para teste de indexação') => ({
  kind: 'r2' as const,
  src: `https://media.lodiadvocacia.com.br/v1/media/artigos/editorial/${hash.repeat(64)}.webp`,
  alt,
  format: 'webp' as const,
  width: 1200 as const,
  height: 800 as const,
  watermarked: true as const,
});
const catalogAsset = {
  kind: 'local' as const,
  src: '/images/legal/topics/bancario/bloqueio-valores.webp',
  alt: 'Imagem do catálogo jurídico para teste de indexação',
  format: 'webp' as const,
  width: 1200 as const,
  height: 800 as const,
  watermarked: true as const,
};

const publication = (slug = 'documentos-contas-bancarias', overrides: Partial<EditorialPublication> = {}): EditorialPublication => {
  const content: EditorialPublication = {
    schema_version: 1,
    title: 'Documentos em contas bancárias',
    category_id: 'banking',
    summary: 'Informações iniciais para organizar documentos bancários em uma situação fictícia.',
    slug,
    hero: { ...durableAsset('a'), mode: 'editorial-image' },
    blocks: [
      { subtitle: 'Análise inicial', text: 'A avaliação considera as informações e os documentos disponíveis em cada situação.', image: durableAsset('b') },
      { subtitle: 'Documentação', text: 'Extratos e comunicações podem ajudar a entender os acontecimentos do caso concreto.', image: durableAsset('c') },
      { subtitle: 'Avaliação individual', text: 'Um profissional pode examinar o contexto e orientar os próximos passos possíveis.', image: catalogAsset },
    ],
    faq: [{ question: 'Quais documentos guardar?', answer: 'Organize os documentos disponíveis para análise individual.' }],
    seo: {
      title: 'Documentos bancários | Lodi Advocacia',
      description: 'Informações iniciais sobre documentos bancários e análise individual.',
      canonical_path: `/artigos/${slug}`,
      og_image: durableAsset('d'),
    },
    status: 'published',
    source_draft_id: 'draft-ficticio',
    source_article_id: 'source-ficticio',
    publication_version: 2,
    published_at: time,
    reviewed_at: time,
    reviewed_by: 'admin-ficticio',
  };
  return { ...content, ...overrides };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toRestValue = (value: unknown): Record<string, unknown> => {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toRestValue) } };
  if (isRecord(value) && typeof value.seconds === 'number' && typeof value.nanoseconds === 'number') {
    return { timestampValue: new Date(value.seconds * 1000).toISOString() };
  }
  if (isRecord(value)) {
    return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toRestValue(item)])) } };
  }
  return { nullValue: null };
};

const toRestDocument = (collection: string, id: string, data: Record<string, unknown>) => ({
  name: `projects/test-project/databases/(default)/documents/${collection}/${id}`,
  fields: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toRestValue(value)])),
});

interface FakeState {
  publications: Record<string, unknown>;
  legacy?: Array<{ id: string; slug?: string; url?: string }>;
  calls: Array<{ url: string; body?: string }>;
}

const fakeFetch = (state: FakeState): typeof fetch => async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  state.calls.push({ url, body: typeof init.body === 'string' ? init.body : undefined });
  if (url.includes('/documents/editorial_publications/')) {
    const slug = decodeURIComponent(url.split('/documents/editorial_publications/')[1].split('?')[0]);
    const data = state.publications[slug];
    if (!isRecord(data)) return new Response('not found', { status: 404 });
    if (data.status !== 'published') return new Response('forbidden', { status: 403 });
    return Response.json(toRestDocument('editorial_publications', slug, data));
  }
  if (url.includes(':runQuery')) {
    const parsed = JSON.parse(String(init.body)) as { structuredQuery?: { from?: Array<{ collectionId?: string }> } };
    const collectionId = parsed.structuredQuery?.from?.[0]?.collectionId;
    if (collectionId === 'editorial_publications') {
      const documents = Object.entries(state.publications)
        .filter(([, data]) => isRecord(data))
        .map(([id, data]) => ({ document: toRestDocument('editorial_publications', id, data as Record<string, unknown>) }));
      return Response.json(documents);
    }
    if (collectionId === 'articles') {
      const documents = (state.legacy ?? []).map((article) => ({
        document: toRestDocument('articles', article.id, {
          slug: article.slug ?? null,
          url: article.url ?? null,
        }),
      }));
      return Response.json(documents);
    }
  }
  return new Response('not found', { status: 404 });
};

const configFor = (state: FakeState, apiKey = 'test-key'): EditorialSeoConfig => ({
  projectId: 'test-project',
  apiKey,
  apiBaseUrl: 'https://firestore.test/v1',
  origin: PUBLIC_SITE_ORIGIN,
  fetchImpl: fakeFetch(state),
});

const fakeAssets = () => ({
  fetch: async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname === '/index.html') return new Response(fs.readFileSync(path.join(root, 'client/index.html'), 'utf8'));
    if (url.pathname === '/sitemap.xml') return new Response(fs.readFileSync(path.join(root, 'client/public/sitemap.xml'), 'utf8'));
    return new Response('not found', { status: 404 });
  },
});

describe('S6-D-G-F — SEO inicial e indexação dos artigos editoriais', () => {
  it('consulta o Firestore sem vincular fetch ao objeto de configuração no runtime do Cloudflare', async () => {
    const item = publication('artigo-runtime-cloudflare');
    const state: FakeState = { publications: { [item.slug]: item }, calls: [] };
    const read = fakeFetch(state);
    const strictFetch: typeof fetch = function (this: unknown, input, init) {
      if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
      return read(input, init);
    };
    const config = editorialSeoConfigFromEnv({
      FIREBASE_PROJECT_ID: 'test-project',
      FIREBASE_API_KEY: 'test-key',
    }, strictFetch);
    assert.equal((await loadPublicEditorialSeo(item.slug, config))?.slug, item.slug);
    assert.equal(state.calls.length, 2);
    assert.equal((await loadSitemapEditorialPublications(config)).length, 1);
  });

  it('considera indexável somente snapshot publicado, íntegro, durável e sem conflito histórico', () => {
    const item = publication();
    assert.equal(validateEditorialPublication(item, item.slug).valid, true);
    assert.equal(isPubliclyAvailableEditorialPublication(item, item.slug), true);
    assert.equal(isPubliclyAvailableEditorialPublication({ ...item, status: 'archived' }, item.slug), false);
    assert.equal(isPubliclyAvailableEditorialPublication({ ...item, blocks: item.blocks.slice(0, 2) }, item.slug), false);
    assert.equal(isPubliclyAvailableEditorialPublication({ ...item, source_article_id: 'vtkob30AbR7ZSAO8wqBm' }, item.slug), false);
    assert.equal(isPubliclyAvailableEditorialPublication(item, item.slug, [{ id: 'legado', slug: item.slug }]), false);
    assert.equal(isPubliclyAvailableEditorialPublication(item, item.slug, [{ id: 'legado', url: `/artigos/${item.slug}` }]), false);
    const localIndexedDb = publication('midia-local', {
      blocks: [
        { ...item.blocks[0], image: { ...item.blocks[0].image, kind: 'local', src: '/__editorial_media__/ficticia.webp' } },
        item.blocks[1],
        item.blocks[2],
      ],
    });
    assert.equal(isPubliclyAvailableEditorialPublication(localIndexedDb, localIndexedDb.slug), false);
  });

  it('gera head completo, canonical individual, imagem absoluta e JSON-LD válido', () => {
    const item = publication();
    const head = buildEditorialSeoHead(item);
    assert.match(head, /<title>Documentos bancários \| Lodi Advocacia<\/title>/);
    assert.match(head, /<meta name="description" content="Informações iniciais sobre documentos bancários e análise individual\." \/>/);
    assert.match(head, /<meta name="robots" content="index,follow" \/>/);
    assert.match(head, /<link rel="canonical" href="https:\/\/lodiadvocacia\.com\.br\/artigos\/documentos-contas-bancarias" \/>/);
    assert.match(head, /<meta property="og:type" content="article" \/>/);
    assert.match(head, /<meta property="og:url" content="https:\/\/lodiadvocacia\.com\.br\/artigos\/documentos-contas-bancarias" \/>/);
    assert.match(head, /<meta property="og:image" content="https:\/\/media\.lodiadvocacia\.com\.br\/v1\/media\/artigos\/editorial\/[a-f0-9]{64}\.webp" \/>/);
    assert.match(head, /<meta name="twitter:card" content="summary_large_image" \/>/);
    const script = head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(script);
    const jsonLd = JSON.parse(script[1]) as Record<string, any>;
    assert.equal(jsonLd['@type'], 'BlogPosting');
    assert.equal(jsonLd.headline, item.title);
    assert.equal(jsonLd.datePublished, '2025-01-01T00:00:00.000Z');
    assert.equal(jsonLd.mainEntityOfPage['@id'], `https://lodiadvocacia.com.br/artigos/${item.slug}`);
    assert.match(jsonLd.image[0], /^https:\/\/media\.lodiadvocacia\.com\.br\//);
    assert.equal(buildEditorialJsonLd(item).articleSection, 'Direito Bancário');
    const fallback = publication('fallback', { seo: { ...item.seo, og_image: { ...item.hero, kind: 'local', src: '/__editorial_media__/ficticia.webp' } } });
    assert.equal(publicationSocialImage(fallback).src, `${PUBLIC_SITE_ORIGIN}/images/banners/direito-bancario.webp`);
  });

  it('injeta metadados no HTML inicial sem duplicar title/description e preserva o escape', () => {
    const template = fs.readFileSync(path.join(root, 'client/index.html'), 'utf8');
    const item = publication();
    const html = injectEditorialSeo(template, item);
    assert.equal((html.match(/<title>/g) ?? []).length, 1);
    assert.equal((html.match(/name="description"/g) ?? []).length, 1);
    assert.doesNotMatch(html, /Lodi Advocacia — Dr\. Pedro Henrique Monteiro Lodi/);
    assert.match(html, /<link rel="canonical" href="https:\/\/lodiadvocacia\.com\.br\/artigos\/documentos-contas-bancarias" \/>/);
    assert.match(html, /<script type="application\/ld\+json">/);
    assert.match(html, /<div id="root"><\/div>/);
    const escaped = publication('artigo-escape', {
      title: 'Contas & <Bancos>',
      seo: { ...item.seo, title: 'Título "com" & <tags> | Lodi Advocacia', canonical_path: '/artigos/artigo-escape' },
    });
    const escapedHtml = injectEditorialSeo(template, escaped);
    assert.match(escapedHtml, /<title>Título &quot;com&quot; &amp; &lt;tags&gt; \| Lodi Advocacia<\/title>/);
    const script = escapedHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(script);
    assert.equal(JSON.parse(script[1]).headline, 'Contas & <Bancos>');
    assert.equal(renderEditorialNotFoundPage().includes('noindex,nofollow'), true);
  });

  it('preserva o robots padrão local e aceita indexação explícita no adaptador visual', () => {
    const item = publication();
    assert.equal(buildEditorialPublicationPage(item).seo.robots, 'noindex,nofollow');
    const page = buildEditorialPublicationPage(item, { robots: 'index,follow' });
    assert.equal(page.seo.robots, 'index,follow');
    assert.equal(page.seo.ogType, 'article');
  });

  it('carrega artigo público pelo REST e rejeita ausente, arquivado, inválido ou conflitante', async () => {
    const item = publication();
    const state: FakeState = { publications: { [item.slug]: item }, legacy: [{ id: 'legado', slug: 'outro-slug' }], calls: [] };
    const loaded = await loadPublicEditorialSeo(item.slug, configFor(state));
    assert.equal(loaded?.slug, item.slug);
    assert.equal(state.calls.some((call) => call.url.includes('/documents/editorial_publications/')), true);
    assert.equal(state.calls.some((call) => call.url.includes(':runQuery')), true);
    assert.equal(await loadPublicEditorialSeo('inexistente', configFor(state)), null);
    assert.equal(await loadPublicEditorialSeo('../admin', configFor(state)), null);
    const archived = publication('arquivado', { status: 'archived', unpublished_at: time, unpublished_by: 'admin-ficticio' });
    assert.equal(await loadPublicEditorialSeo(archived.slug, configFor({ publications: { [archived.slug]: archived }, calls: [] })), null);
    const local = publication('local-idb', { blocks: [item.blocks[0], item.blocks[1], { ...item.blocks[2], image: { ...item.blocks[2].image, kind: 'local', src: '/__editorial_media__/x.webp' } }] });
    assert.equal(await loadPublicEditorialSeo(local.slug, configFor({ publications: { [local.slug]: local }, calls: [] })), null);
    const conflict = publication('conflitante');
    assert.equal(await loadPublicEditorialSeo(conflict.slug, configFor({
      publications: { [conflict.slug]: conflict }, legacy: [{ id: 'legado', slug: 'conflitante' }], calls: [],
    })), null);
    const noKeyState: FakeState = { publications: { [item.slug]: item }, calls: [] };
    assert.equal(await loadPublicEditorialSeo(item.slug, configFor(noKeyState, '')), null);
    assert.equal(noKeyState.calls.length, 0);
  });

  it('monta sitemap com páginas existentes e somente artigos publicados e indexáveis', async () => {
    const valid = publication('artigo-publicado');
    const archived = publication('artigo-arquivado', { status: 'archived', unpublished_at: time, unpublished_by: 'admin-ficticio' });
    const local = publication('artigo-local', { seo: { ...valid.seo, canonical_path: '/artigos/artigo-local', og_image: { ...valid.hero, kind: 'local', src: '/__editorial_media__/x.webp' } } });
    const conflict = publication('artigo-conflitante');
    const invalid = { ...publication('artigo-invalido'), blocks: [] };
    const state: FakeState = {
      publications: { [valid.slug]: valid, [archived.slug]: archived, [local.slug]: local, [conflict.slug]: conflict, [invalid.slug as string]: invalid },
      legacy: [{ id: 'legado', slug: conflict.slug }],
      calls: [],
    };
    const entries = await loadSitemapEditorialPublications(configFor(state));
    assert.deepEqual(entries.map((item) => item.slug), [valid.slug]);
    const base = fs.readFileSync(path.join(root, 'client/public/sitemap.xml'), 'utf8');
    const xml = appendSitemapArticles(base, entries);
    assert.match(xml, /<loc>https:\/\/lodiadvocacia\.com\.br\/<\/loc>/);
    assert.match(xml, /<loc>https:\/\/lodiadvocacia\.com\.br\/servicos\/previdenciario\/bpc-loas-autismo<\/loc>/);
    assert.match(xml, /<loc>https:\/\/lodiadvocacia\.com\.br\/artigos\/artigo-publicado<\/loc>/);
    assert.doesNotMatch(xml, /artigo-arquivado|artigo-local|artigo-conflitante|artigo-invalido/);
    assert.doesNotMatch(xml, /\/admin|\/auth|pages\.dev/);
    const publishedQuery = state.calls.find((call) => call.url.includes(':runQuery') && call.body?.includes('editorial_publications'));
    assert.match(publishedQuery?.body ?? '', /"fieldPath":"status"/);
  });

  it('mantém a função de artigo 404/noindex com a feature flag desligada e injeta metadados com a flag ligada', async () => {
    const item = publication('artigo-seo');
    const state: FakeState = { publications: { [item.slug]: item }, calls: [] };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch(state) as typeof fetch;
    try {
      const request = new Request(`https://lodiadvocacia.com.br/artigos/${item.slug}`);
      const disabled = await articleGet({
        request,
        params: { slug: item.slug },
        env: { ASSETS: fakeAssets(), EDITORIAL_PUBLICATIONS_ENABLED: 'false' },
      });
      assert.equal(disabled.status, 404);
      assert.equal(disabled.headers.get('X-Robots-Tag'), 'noindex, nofollow');
      assert.match(await disabled.text(), /noindex,nofollow/);
      assert.equal(state.calls.length, 0);

      const enabledEnv = {
        ASSETS: fakeAssets(),
        EDITORIAL_PUBLICATIONS_ENABLED: 'true',
        FIREBASE_PROJECT_ID: 'test-project',
        FIREBASE_API_KEY: 'test-key',
      };
      const enabled = await articleGet({ request, params: { slug: item.slug }, env: enabledEnv });
      assert.equal(enabled.status, 200);
      const html = await enabled.text();
      assert.match(html, /<title>Documentos bancários \| Lodi Advocacia<\/title>/);
      assert.match(html, /<link rel="canonical" href="https:\/\/lodiadvocacia\.com\.br\/artigos\/artigo-seo" \/>/);
      assert.match(html, /<meta property="og:image" content="https:\/\/media\.lodiadvocacia\.com\.br\//);
      assert.match(html, /<script type="application\/ld\+json">/);

      const inferredSlug = await articleGet({ request, env: enabledEnv });
      assert.equal(inferredSlug.status, 200);
      assert.match(await inferredSlug.text(), /<title>Documentos bancários \| Lodi Advocacia<\/title>/);

      state.publications['artigo-arquivado'] = publication('artigo-arquivado', { status: 'archived', unpublished_at: time, unpublished_by: 'admin-ficticio' });
      const archived = await articleGet({ request: new Request('https://lodiadvocacia.com.br/artigos/artigo-arquivado'), params: { slug: 'artigo-arquivado' }, env: enabledEnv });
      assert.equal(archived.status, 404);
      assert.equal(archived.headers.get('X-Robots-Tag'), 'noindex, nofollow');
      const missing = await articleGet({ request: new Request('https://lodiadvocacia.com.br/artigos/nao-existe'), params: { slug: 'nao-existe' }, env: enabledEnv });
      assert.equal(missing.status, 404);
      assert.doesNotMatch(await missing.text(), /Lodi Advocacia — Dr\. Pedro/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('mantém sitemap base com a flag desligada e inclui somente artigos publicados com a flag ligada', async () => {
    const item = publication('artigo-sitemap');
    const archived = publication('artigo-sitemap-arquivado', { status: 'archived', unpublished_at: time, unpublished_by: 'admin-ficticio' });
    const state: FakeState = { publications: { [item.slug]: item, [archived.slug]: archived }, calls: [] };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch(state) as typeof fetch;
    try {
      const disabled = await sitemapGet({
        request: new Request('https://lodiadvocacia.com.br/sitemap.xml'),
        env: { ASSETS: fakeAssets(), EDITORIAL_PUBLICATIONS_ENABLED: 'false' },
      });
      assert.equal(disabled.status, 200);
      const disabledXml = await disabled.text();
      assert.match(disabledXml, /<loc>https:\/\/lodiadvocacia\.com\.br\/servicos\/bancario<\/loc>/);
      assert.doesNotMatch(disabledXml, /\/artigos\//);
      assert.equal(state.calls.length, 0);

      const enabled = await sitemapGet({
        request: new Request('https://lodiadvocacia.com.br/sitemap.xml'),
        env: {
          ASSETS: fakeAssets(),
          EDITORIAL_PUBLICATIONS_ENABLED: 'true',
          FIREBASE_PROJECT_ID: 'test-project',
          FIREBASE_API_KEY: 'test-key',
        },
      });
      assert.equal(enabled.status, 200);
      const enabledXml = await enabled.text();
      assert.match(enabledXml, /<loc>https:\/\/lodiadvocacia\.com\.br\/artigos\/artigo-sitemap<\/loc>/);
      assert.doesNotMatch(enabledXml, /artigo-sitemap-arquivado/);
      assert.doesNotMatch(enabledXml, /\/admin|\/auth|pages\.dev/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('mantém sitemap estático com páginas públicas e robots com sitemap e bloqueio administrativo', () => {
    const sitemap = fs.readFileSync(path.join(root, 'client/public/sitemap.xml'), 'utf8');
    for (const route of [
      '/', '/privacidade', '/servicos/bancario', '/servicos/bancario/bloqueio-de-contas',
      '/servicos/trabalhista', '/servicos/trabalhista/assedio-moral', '/servicos/familia',
      '/servicos/consumidor', '/servicos/consumidor/revisao-de-financiamentos',
      '/servicos/previdenciario', '/servicos/previdenciario/bpc-loas-autismo',
      '/servicos/digital-cibernetico',
    ]) {
      assert.equal(sitemap.includes(`<loc>${PUBLIC_SITE_ORIGIN}${route}</loc>`), true, `rota ausente: ${route}`);
    }
    assert.doesNotMatch(sitemap, /\/admin|\/auth|pages\.dev/);
    const robots = fs.readFileSync(path.join(root, 'client/public/robots.txt'), 'utf8');
    assert.match(robots, /^Sitemap: https:\/\/lodiadvocacia\.com\.br\/sitemap\.xml$/m);
    assert.match(robots, /^Disallow: \/admin$/m);
    assert.match(robots, /^Disallow: \/auth$/m);
  });
});
