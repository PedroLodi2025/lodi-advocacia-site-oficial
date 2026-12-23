import { getLegalAreaCatalogEntry } from './legalCatalog';
import {
  conflictsWithLegacyArticle,
  isVisibleEditorialPublication,
  type LegacyArticleLike,
} from './editorialPublicationVisibility';
import type { EditorialAssetReference, EditorialPublication } from './editorialTypes';

export const PUBLIC_SITE_ORIGIN = 'https://lodiadvocacia.com.br';
export const PUBLIC_MEDIA_ORIGIN = 'https://media.lodiadvocacia.com.br';
export const EDITORIAL_NOT_FOUND_TITLE = 'Artigo não encontrado | Lodi Advocacia';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCAL_EDITORIAL_MEDIA_PREFIX = '/__editorial_media__/';

const escapeHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const escapeXml = escapeHtml;

const isDurableEditorialAsset = (asset: EditorialAssetReference, mediaOrigin = PUBLIC_MEDIA_ORIGIN): boolean => {
  if (!asset || typeof asset !== 'object' || typeof asset.src !== 'string') return false;
  if (asset.kind === 'r2') {
    return asset.src.startsWith(`${mediaOrigin}/v1/media/artigos/`);
  }
  if (asset.kind === 'local') {
    return asset.src.startsWith('/')
      && !asset.src.startsWith('//')
      && !asset.src.startsWith(LOCAL_EDITORIAL_MEDIA_PREFIX);
  }
  return false;
};

export const isPubliclyAvailableEditorialPublication = (
  value: unknown,
  documentId?: string,
  legacy: LegacyArticleLike[] = [],
  mediaOrigin = PUBLIC_MEDIA_ORIGIN,
): value is EditorialPublication => {
  if (!isVisibleEditorialPublication(value, documentId)) return false;
  if (conflictsWithLegacyArticle(value, legacy)) return false;
  const assets = [
    value.hero,
    ...value.blocks.map((block) => block.image),
    ...(value.seo.og_image ? [value.seo.og_image] : []),
  ];
  return assets.every(asset => isDurableEditorialAsset(asset, mediaOrigin));
};

const absoluteUrl = (value: string, origin: string): string => {
  if (/^https:\/\//.test(value)) return value;
  if (value.startsWith('/') && !value.startsWith('//')) return `${origin}${value}`;
  return `${origin}${value.startsWith('/') ? '' : '/'}${value}`;
};

export const publicationSocialImage = (
  publication: EditorialPublication,
  origin = PUBLIC_SITE_ORIGIN,
  mediaOrigin = PUBLIC_MEDIA_ORIGIN,
): { src: string; alt: string } => {
  const preferred = publication.seo.og_image ?? publication.hero;
  const selected = preferred && isDurableEditorialAsset(preferred, mediaOrigin)
    ? preferred
    : getLegalAreaCatalogEntry(publication.category_id).banner;
  return { src: absoluteUrl(selected.src, origin), alt: selected.alt };
};

const timestampToIso = (timestamp: { seconds: number; nanoseconds?: number }): string =>
  new Date(timestamp.seconds * 1000).toISOString();

export const buildEditorialJsonLd = (
  publication: EditorialPublication,
  origin = PUBLIC_SITE_ORIGIN,
  mediaOrigin = PUBLIC_MEDIA_ORIGIN,
): Record<string, unknown> => {
  const canonical = `${origin}${publication.seo.canonical_path}`;
  const socialImage = publicationSocialImage(publication, origin, mediaOrigin);
  const category = getLegalAreaCatalogEntry(publication.category_id);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: publication.title,
    description: publication.seo.description,
    url: canonical,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    image: [socialImage.src],
    datePublished: timestampToIso(publication.published_at),
    dateModified: timestampToIso(publication.reviewed_at),
    inLanguage: 'pt-BR',
    articleSection: category.label,
    author: { '@type': 'Organization', name: 'Lodi Advocacia', url: origin },
    publisher: {
      '@type': 'Organization',
      name: 'Lodi Advocacia',
      logo: { '@type': 'ImageObject', url: `${origin}/lodi-logo.png` },
    },
  };
};

export const buildEditorialSeoHead = (
  publication: EditorialPublication,
  origin = PUBLIC_SITE_ORIGIN,
  mediaOrigin = PUBLIC_MEDIA_ORIGIN,
): string => {
  const canonical = `${origin}${publication.seo.canonical_path}`;
  const socialImage = publicationSocialImage(publication, origin, mediaOrigin);
  const category = getLegalAreaCatalogEntry(publication.category_id);
  const jsonLd = JSON.stringify(buildEditorialJsonLd(publication, origin, mediaOrigin)).replace(/</g, '\\u003c');
  return [
    `<title>${escapeHtml(publication.seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(publication.seo.description)}" />`,
    '<meta name="robots" content="index,follow" />',
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    '<meta property="og:type" content="article" />',
    '<meta property="og:locale" content="pt_BR" />',
    '<meta property="og:site_name" content="Lodi Advocacia" />',
    `<meta property="og:title" content="${escapeHtml(publication.seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(publication.seo.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(socialImage.src)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(socialImage.alt)}" />`,
    '<meta property="og:image:type" content="image/webp" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="800" />',
    `<meta property="article:published_time" content="${escapeHtml(timestampToIso(publication.published_at))}" />`,
    `<meta property="article:modified_time" content="${escapeHtml(timestampToIso(publication.reviewed_at))}" />`,
    `<meta property="article:section" content="${escapeHtml(category.label)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(publication.seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(publication.seo.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(socialImage.src)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(socialImage.alt)}" />`,
    `<script type="application/ld+json">${jsonLd}</script>`,
  ].join('\n    ');
};

export const injectEditorialSeo = (
  template: string,
  publication: EditorialPublication,
  origin = PUBLIC_SITE_ORIGIN,
  indexingEnabled = true,
  mediaOrigin = PUBLIC_MEDIA_ORIGIN,
): string => {
  const head = buildEditorialSeoHead(publication, origin, mediaOrigin)
    .replace('<meta name="robots" content="index,follow" />', `<meta name="robots" content="${indexingEnabled ? 'index,follow' : 'noindex,nofollow'}" />`);
  const cleaned = template
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\b[^>]*\bname=["']description["'][^>]*>/gi, '')
    .replace(/<meta\b[^>]*\bname=["']robots["'][^>]*>/gi, '')
    .replace(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi, '')
    .replace(/<meta\b[^>]*\bproperty=["'](?:og:|article:)[^"']*["'][^>]*>/gi, '')
    .replace(/<meta\b[^>]*\bname=["']twitter:[^"']*["'][^>]*>/gi, '')
    .replace(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');
  const injection = `${head}\n  </head>`;
  return cleaned.includes('</head>') ? cleaned.replace('</head>', injection) : `${head}\n${cleaned}`;
};

export const renderEditorialNotFoundPage = (origin = PUBLIC_SITE_ORIGIN): string => `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex,nofollow,noarchive" />
    <title>${EDITORIAL_NOT_FOUND_TITLE}</title>
  </head>
  <body>
    <main>
      <h1>Artigo não encontrado</h1>
      <p>O artigo solicitado não está disponível.</p>
      <p><a href="${origin}/">Voltar ao início</a></p>
    </main>
  </body>
</html>`;

export const appendSitemapArticles = (
  baseXml: string,
  publications: EditorialPublication[],
  origin = PUBLIC_SITE_ORIGIN,
): string => {
  const seen = new Set<string>();
  const entries = [...publications]
    .filter((publication) => SLUG_PATTERN.test(publication.slug))
    .filter((publication) => {
      if (seen.has(publication.slug)) return false;
      seen.add(publication.slug);
      return true;
    })
    .sort((first, second) => first.slug.localeCompare(second.slug))
    .map((publication) => {
      const loc = `${origin}/artigos/${publication.slug}`;
      const lastmod = timestampToIso(publication.reviewed_at);
      return `  <url><loc>${escapeXml(loc)}</loc><lastmod>${escapeXml(lastmod)}</lastmod></url>`;
    });
  if (entries.length === 0) return baseXml;
  if (!baseXml.includes('</urlset>')) return baseXml;
  return baseXml.replace('</urlset>', `${entries.join('\n')}\n</urlset>`);
};
