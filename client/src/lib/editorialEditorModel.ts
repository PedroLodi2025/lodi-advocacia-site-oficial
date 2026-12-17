import {
  getLegalAreaCatalogEntry,
  LEGAL_AREA_CATALOG,
} from './legalCatalog';
import { editorialArticleRoutes } from './editorialRouting';
import { isEditorialLocalMediaSource } from './editorialMedia';
import { validateEditorialDraft, type EditorialValidationIssue } from './editorialModel';
import {
  EDITORIAL_SCHEMA_VERSION,
  type EditorialArticleDraft,
  type EditorialAssetReference,
  type EditorialBlock,
  type EditorialFaqItem,
  type EditorialHeroReference,
  type EditorialStatus,
  type LegalAreaId,
} from './editorialTypes';

export type EditorialEditorStep = 1 | 2 | 3 | 4;

const SYNTHETIC_TIMESTAMP = { seconds: 1_735_689_600, nanoseconds: 0 };

export const slugifyEditorialTitle = (title: string): string =>
  title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);

export const isEditorialSlugReservedByHistoricalRoute = (slug: string): boolean =>
  Object.values(editorialArticleRoutes).some((route) => route.split('/').pop() === slug);

const getCatalogAssetAlt = (categoryId: LegalAreaId, src: string, currentAlt: string): string => {
  if (currentAlt.trim().length >= 5 && currentAlt.length <= 300) return currentAlt;
  const category = getLegalAreaCatalogEntry(categoryId);
  const catalogAsset = [category.banner, ...category.editorialImages].find((asset) => asset.src === src);
  return catalogAsset?.alt ?? currentAlt;
};

/**
 * Completa somente ALT de ativos que ainda pertencem ao catálogo selecionado.
 * Ativos próprios e descrições manuais válidas nunca são substituídos.
 */
export const hydrateCatalogImageAlts = (draft: EditorialArticleDraft): EditorialArticleDraft => {
  const hydrateAsset = <T extends EditorialAssetReference>(asset: T): T => ({
    ...asset,
    alt: getCatalogAssetAlt(draft.category_id, asset.src, asset.alt),
  });
  return {
    ...draft,
    hero: hydrateAsset(draft.hero),
    blocks: draft.blocks.map((block) => ({ ...block, image: hydrateAsset(block.image) })) as [EditorialBlock, EditorialBlock, EditorialBlock],
  };
};

const defaultBlocks = (images: readonly EditorialAssetReference[]): [EditorialBlock, EditorialBlock, EditorialBlock] => [
  {
    subtitle: '',
    text: '',
    image: { ...images[0] },
  },
  {
    subtitle: '',
    text: '',
    image: { ...images[1] },
  },
  {
    subtitle: '',
    text: '',
    image: { ...images[2] },
  },
];

const defaultFaq = (): EditorialFaqItem[] => [
  { question: '', answer: '' },
  { question: '', answer: '' },
  { question: '', answer: '' },
  { question: '', answer: '' },
];

export const createInitialEditorialDraft = (categoryId: LegalAreaId = 'banking'): EditorialArticleDraft => {
  const category = getLegalAreaCatalogEntry(categoryId);
  const slug = '';
  const hero: EditorialHeroReference = { ...category.editorialImages[0], mode: 'editorial-image' };
  return {
    schema_version: EDITORIAL_SCHEMA_VERSION,
    title: '',
    category_id: categoryId,
    summary: '',
    slug,
    hero,
    blocks: defaultBlocks(category.editorialImages),
    faq: defaultFaq(),
    seo: {
      title: '',
      description: '',
      canonical_path: '',
    },
    status: 'draft',
    revision: 1,
    created_at: SYNTHETIC_TIMESTAMP,
    updated_at: SYNTHETIC_TIMESTAMP,
  };
};

export const changeEditorialCategory = (draft: EditorialArticleDraft, categoryId: LegalAreaId): EditorialArticleDraft => {
  return hydrateCatalogImageAlts({
    ...draft,
    category_id: categoryId,
    seo: {
      ...draft.seo,
      canonical_path: draft.slug ? `/artigos/${draft.slug}` : '',
    },
  });
};

export const hydrateEditorialDraft = (draft: EditorialArticleDraft): EditorialArticleDraft => hydrateCatalogImageAlts(draft);

export const getEditorialCategoryImageIssues = (draft: EditorialArticleDraft): EditorialValidationIssue[] => {
  const category = getLegalAreaCatalogEntry(draft.category_id);
  const allowedHeroSources = new Set([category.banner.src, ...category.editorialImages.map((image) => image.src)]);
  const issues: EditorialValidationIssue[] = [];

  if (draft.hero.kind === 'local' && !allowedHeroSources.has(draft.hero.src) && !isEditorialLocalMediaSource(draft.hero.src)) {
    issues.push({ path: 'hero.src', message: 'selecione uma imagem do catálogo ou importe uma imagem própria processada' });
  }

  draft.blocks.forEach((block, index) => {
    if (block.image.kind === 'local'
      && !category.editorialImages.some((image) => image.src === block.image.src)
      && !isEditorialLocalMediaSource(block.image.src)) {
      issues.push({ path: `blocks[${index}].image.src`, message: 'selecione uma imagem do catálogo ou importe uma imagem própria processada para este bloco' });
    }
  });

  return issues;
};

export const getEditorialPublicationIssues = (draft: EditorialArticleDraft): EditorialValidationIssue[] => {
  if (!isEditorialSlugReservedByHistoricalRoute(draft.slug)) return [];
  return [{ path: 'slug', message: 'já é utilizado por uma rota histórica homologada' }];
};

export const formatEditorialIssue = ({ path, message }: EditorialValidationIssue): string => {
  const blockMatch = path.match(/^blocks\[(\d+)\]\.(?:image\.)?(.+)$/);
  if (blockMatch) {
    const field = blockMatch[2] === 'src' ? 'imagem' : blockMatch[2] === 'alt' ? 'texto alternativo da imagem' : blockMatch[2];
    return `Bloco ${Number(blockMatch[1]) + 1}: ${field} ${message}`;
  }
  if (path.startsWith('hero.')) {
    return `Imagem de destaque: ${message}`;
  }
  if (path.startsWith('seo.')) return `Metadados do artigo: ${message}`;
  if (path.startsWith('faq[')) return `Pergunta frequente: ${message}`;
  if (path === 'title') return `Título: ${message}`;
  if (path === 'summary') return `Resumo editorial: ${message}`;
  if (path === 'slug') return `URL sugerida: ${message}`;
  return message.charAt(0).toUpperCase() + message.slice(1);
};

export const getEditorialStepIssues = (
  draft: EditorialArticleDraft,
  step: EditorialEditorStep,
): EditorialValidationIssue[] => {
  const allIssues = [...validateEditorialDraft(draft).issues, ...getEditorialCategoryImageIssues(draft), ...getEditorialPublicationIssues(draft)];
  if (step === 4) return allIssues;
  const pathsByStep: Record<EditorialEditorStep, string[]> = {
    1: ['schema_version', 'title', 'category_id', 'summary', 'slug', 'hero', 'seo'],
    2: ['blocks'],
    3: ['faq'],
    4: [],
  };
  return allIssues.filter(({ path }) => pathsByStep[step].some((prefix) => path === prefix || path.startsWith(`${prefix}.`) || path.startsWith(`${prefix}[`)));
};

export const canAdvanceEditorialStep = (draft: EditorialArticleDraft, step: EditorialEditorStep): boolean =>
  getEditorialStepIssues(draft, step).length === 0;

export const editorialCategoryOptions = Object.values(LEGAL_AREA_CATALOG);

export const emptyEditorialStatus: EditorialStatus = 'draft';
