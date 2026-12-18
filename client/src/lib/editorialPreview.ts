import { getLegalAreaCatalogEntry, getOfficialSourcesForArea } from './legalCatalog';
import { formatEditorialHeroTitle } from './editorialHeroTitle';
import type { EditorialArticleDraft } from './editorialTypes';
import type { EditorialGroundingDisplay } from './editorialAiTypes';
import type { LegalPageModel } from './legalPages';

const PREVIEW_ROBOTS = 'noindex,nofollow,noarchive';

const servicePaths = {
  banking: '/servicos/bancario',
  labor: '/servicos/trabalhista',
  family: '/servicos/familia',
  consumer: '/servicos/consumidor',
  previdenciario: '/servicos/previdenciario',
} as const;

const mapSourceKind = (kind: 'government' | 'court' | 'regulator'): 'government' | 'court' | 'document' =>
  kind === 'court' ? 'court' : kind === 'government' ? 'government' : 'document';

const normalizeOfficialUrl = (value: string): string => {
  try {
    const url = new URL(value);
    url.protocol = url.protocol.toLowerCase();
    url.hostname = url.hostname.toLowerCase();
    url.hash = '';
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
    return url.toString();
  } catch {
    return value.trim().replace(/#.*$/, '').replace(/\/+$/, '');
  }
};

const researchDocumentIdentity = (documentId: string, url: string): string =>
  documentId.trim() || `url:${normalizeOfficialUrl(url)}`;

export const buildEditorialPreviewPage = (draft: EditorialArticleDraft, grounding?: EditorialGroundingDisplay): LegalPageModel => {
  const category = getLegalAreaCatalogEntry(draft.category_id);
  const sources = getOfficialSourcesForArea(draft.category_id);
  const parentPath = servicePaths[draft.category_id];
  const heroTitle = formatEditorialHeroTitle(draft.title);
  const researchReferences = grounding ? (() => {
    const selectedIds = new Set(grounding.disclosedReferenceIds ?? Object.values(grounding.references).flat());
    const grouped = new Map<string, {
      first: (typeof grounding.evidence)[number];
      snippets: Array<{ id: string; locator: string; excerpt: string }>;
    }>();

    for (const item of grounding.evidence) {
      if (!selectedIds.has(item.id)) continue;
      const identity = researchDocumentIdentity(item.documentId, item.url);
      const current = grouped.get(identity);
      const snippet = { id: item.id, locator: item.locator, excerpt: item.excerpt };
      if (current) current.snippets.push(snippet);
      else grouped.set(identity, { first: item, snippets: [snippet] });
    }

    return Array.from(grouped.values()).map(({ first, snippets }) => ({
      id: first.id,
      documentId: first.documentId || undefined,
      label: first.title,
      url: first.url,
      kind: first.nature === 'precedente' ? 'court' as const : first.nature === 'orientacao' || first.nature === 'comunicado' ? 'government' as const : 'document' as const,
      metadata: [first.issuer, first.number ? `nº ${first.number}` : '', first.publishedAt ? `publicação ${first.publishedAt}` : ''].filter(Boolean).join(' · '),
      snippets,
      excerpt: snippets[0].excerpt,
      locator: snippets[0].locator,
    }));
  })() : undefined;

  return {
    slug: `artigos/${draft.slug}`,
    kind: 'topic',
    parentService: parentPath,
    title: draft.title,
    heroTitleLines: heroTitle.lines,
    dynamicTitle: true,
    heroTitleNeedsShortTitle: heroTitle.needsShortTitle,
    eyebrow: `Prévia editorial · ${category.label}`,
    summary: draft.summary,
    image: {
      src: category.banner.src,
      alt: category.banner.alt,
      caption: 'Prévia administrativa do banner oficial da área jurídica.',
    },
    navigation: {
      home: { label: 'Início', href: '/' },
      parent: {
        label: category.label,
        href: parentPath,
      },
    },
    sectionAction: {
      label: 'Entre em contato com o escritório',
      href: '#atendimento',
    },
    sections: draft.blocks.map((block) => ({
      heading: block.subtitle,
      eyebrow: 'Conteúdo editorial',
      paragraphs: [block.text],
      image: {
        src: block.image.src,
        alt: block.image.alt,
      },
    })),
    faq: draft.faq,
    relatedArticleCategory: category.label,
    excludedRelatedArticleIds: draft.legacy_article_id ? [draft.legacy_article_id] : [],
    sources: sources.map((source) => ({
      label: source.label,
      url: source.url,
      kind: mapSourceKind(source.kind),
    })),
    researchReferences,
    seo: {
      title: draft.seo.title,
      description: draft.seo.description,
      canonicalPath: draft.seo.canonical_path,
      robots: PREVIEW_ROBOTS,
    },
  };
};

export const editorialPreviewRobots = PREVIEW_ROBOTS;
