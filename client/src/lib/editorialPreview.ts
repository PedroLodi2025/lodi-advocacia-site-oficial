import { getLegalAreaCatalogEntry, getOfficialSourcesForArea } from './legalCatalog';
import { formatEditorialHeroTitle } from './editorialHeroTitle';
import type { EditorialArticleDraft } from './editorialTypes';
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

export const buildEditorialPreviewPage = (draft: EditorialArticleDraft): LegalPageModel => {
  const category = getLegalAreaCatalogEntry(draft.category_id);
  const sources = getOfficialSourcesForArea(draft.category_id);
  const parentPath = servicePaths[draft.category_id];
  const heroTitle = formatEditorialHeroTitle(draft.title);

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
    seo: {
      title: draft.seo.title,
      description: draft.seo.description,
      canonicalPath: draft.seo.canonical_path,
      robots: PREVIEW_ROBOTS,
    },
  };
};

export const editorialPreviewRobots = PREVIEW_ROBOTS;
