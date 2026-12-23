import { getLegalAreaCatalogEntry, OFFICIAL_SOURCE_CATALOG } from './legalCatalog';
import {
  EDITORIAL_SCHEMA_VERSION,
  EDITORIAL_STATUSES,
  LEGAL_AREA_IDS,
  type EditorialArticleDraft,
  type EditorialAssetReference,
  type EditorialBlock,
  type EditorialContent,
  type EditorialFaqItem,
  type EditorialPublication,
  type EditorialStatus,
  type LegalAreaId,
} from './editorialTypes';

export interface EditorialValidationIssue {
  path: string;
  message: string;
}

export interface EditorialValidationResult {
  valid: boolean;
  issues: EditorialValidationIssue[];
}

const MAX_FAQ_ITEMS = 20;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ARTICLE_PATH_PATTERN = /^\/artigos\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PREVIEW_MEDIA_ASSET_PATTERN = /^https:\/\/editorial-preview\.lodi-advocacia\.pages\.dev\/v1\/media\/artigos\/editorial\/[0-9a-f]{64}\.webp$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isLegalAreaId = (value: unknown): value is LegalAreaId =>
  typeof value === 'string' && (LEGAL_AREA_IDS as readonly string[]).includes(value);

const isEditorialStatus = (value: unknown): value is EditorialStatus =>
  typeof value === 'string' && (EDITORIAL_STATUSES as readonly string[]).includes(value);

const isTimestamp = (value: unknown): boolean => {
  if (!isRecord(value)) return false;
  return typeof value.seconds === 'number' && Number.isFinite(value.seconds)
    && typeof value.nanoseconds === 'number' && Number.isInteger(value.nanoseconds);
};

const add = (issues: EditorialValidationIssue[], path: string, message: string): void => {
  issues.push({ path, message });
};

const validateString = (
  value: unknown,
  path: string,
  issues: EditorialValidationIssue[],
  min: number,
  max: number,
): value is string => {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max) {
    add(issues, path, `deve ser texto entre ${min} e ${max} caracteres`);
    return false;
  }
  return true;
};

const validateAsset = (value: unknown, path: string, issues: EditorialValidationIssue[]): value is EditorialAssetReference => {
  if (!isRecord(value)) {
    add(issues, path, 'deve ser uma referência de imagem');
    return false;
  }

  const srcOk = typeof value.src === 'string'
    && (value.src.startsWith('/') || value.src.startsWith('https://media.lodiadvocacia.com.br/')
      || PREVIEW_MEDIA_ASSET_PATTERN.test(value.src))
    && !value.src.startsWith('//');
  if (!srcOk) add(issues, `${path}.src`, 'deve ser um caminho local ou URL HTTPS pública do domínio de mídia');
  validateString(value.alt, `${path}.alt`, issues, 5, 300);
  if (value.kind !== 'local' && value.kind !== 'r2') add(issues, `${path}.kind`, 'tipo de ativo inválido');
  if (value.format !== 'webp') add(issues, `${path}.format`, 'o formato deve ser WebP');
  if (value.width !== 1200 || value.height !== 800) add(issues, path, 'a imagem deve ser 1200 × 800');
  if (value.watermarked !== true) add(issues, `${path}.watermarked`, 'a marca d’água oficial deve estar registrada');
  return issues.every((issue) => !issue.path.startsWith(`${path}.`) && issue.path !== path);
};

const validateBlock = (value: unknown, path: string, issues: EditorialValidationIssue[]): value is EditorialBlock => {
  if (!isRecord(value)) {
    add(issues, path, 'deve ser um bloco editorial');
    return false;
  }
  validateString(value.subtitle, `${path}.subtitle`, issues, 3, 160);
  validateString(value.text, `${path}.text`, issues, 20, 12000);
  validateAsset(value.image, `${path}.image`, issues);
  return true;
};

const validateFaq = (value: unknown, issues: EditorialValidationIssue[]): value is EditorialFaqItem[] => {
  if (!Array.isArray(value) || value.length > MAX_FAQ_ITEMS) {
    add(issues, 'faq', `deve ser uma lista com no máximo ${MAX_FAQ_ITEMS} itens`);
    return false;
  }
  value.forEach((item, index) => {
    if (!isRecord(item)) {
      add(issues, `faq[${index}]`, 'deve ser uma pergunta e resposta');
      return;
    }
    if (Object.keys(item).some((key) => key !== 'question' && key !== 'answer')) {
      add(issues, `faq[${index}]`, 'somente pergunta e resposta são permitidas');
    }
    validateString(item.question, `faq[${index}].question`, issues, 5, 300);
    validateString(item.answer, `faq[${index}].answer`, issues, 10, 5000);
  });
  return true;
};

const validateContent = (value: unknown, issues: EditorialValidationIssue[]): value is EditorialContent => {
  if (!isRecord(value)) {
    add(issues, '', 'o documento deve ser um objeto');
    return false;
  }
  if (value.schema_version !== EDITORIAL_SCHEMA_VERSION) add(issues, 'schema_version', 'versão de schema não suportada');
  validateString(value.title, 'title', issues, 5, 180);
  if (!isLegalAreaId(value.category_id)) add(issues, 'category_id', 'categoria jurídica inválida');
  validateString(value.summary, 'summary', issues, 20, 500);
  if (typeof value.slug !== 'string' || !SLUG_PATTERN.test(value.slug) || value.slug.length > 120) {
    add(issues, 'slug', 'deve ser um slug minúsculo, permanente e sem colisões');
  }
  if (!isRecord(value.hero)) {
    add(issues, 'hero', 'banner ou imagem de destaque ausente');
  } else {
    if (value.hero.mode !== 'category-banner' && value.hero.mode !== 'editorial-image') {
      add(issues, 'hero.mode', 'modo de destaque inválido');
    }
    validateAsset(value.hero, 'hero', issues);
  }
  if (!Array.isArray(value.blocks) || value.blocks.length !== 3) {
    add(issues, 'blocks', 'o conteúdo deve conter exatamente três blocos editoriais');
  } else {
    value.blocks.forEach((block, index) => validateBlock(block, `blocks[${index}]`, issues));
  }
  validateFaq(value.faq, issues);
  if (!isRecord(value.seo)) {
    add(issues, 'seo', 'metadados SEO ausentes');
  } else {
    validateString(value.seo.title, 'seo.title', issues, 5, 180);
    validateString(value.seo.description, 'seo.description', issues, 20, 320);
    if (typeof value.seo.canonical_path !== 'string' || !ARTICLE_PATH_PATTERN.test(value.seo.canonical_path)) {
      add(issues, 'seo.canonical_path', 'deve apontar para /artigos/{slug}');
    } else if (typeof value.slug === 'string' && value.seo.canonical_path !== `/artigos/${value.slug}`) {
      add(issues, 'seo.canonical_path', 'deve corresponder ao slug permanente');
    }
    if (value.seo.og_image !== undefined) validateAsset(value.seo.og_image, 'seo.og_image', issues);
  }
  if ('sources' in value || 'sourceUrls' in value) add(issues, 'sources', 'fontes devem vir do catálogo jurídico por categoria');
  return true;
};

export const validateEditorialDraft = (value: unknown): EditorialValidationResult => {
  const issues: EditorialValidationIssue[] = [];
  validateContent(value, issues);
  if (!isRecord(value)) return { valid: false, issues };
  if (!isEditorialStatus(value.status)) add(issues, 'status', 'estado editorial inválido');
  if (typeof value.revision !== 'number' || !Number.isInteger(value.revision) || value.revision < 1) {
    add(issues, 'revision', 'deve ser um número inteiro positivo');
  }
  for (const field of ['created_at', 'updated_at']) {
    if (!isTimestamp(value[field])) add(issues, field, 'deve ser um timestamp do Firestore');
  }
  for (const field of ['scheduled_at', 'reviewed_at']) {
    if (value[field] !== undefined && !isTimestamp(value[field])) add(issues, field, 'deve ser um timestamp do Firestore');
  }
  if (value.reviewed_by !== undefined) validateString(value.reviewed_by, 'reviewed_by', issues, 1, 128);
  if (value.legacy_article_id !== undefined) validateString(value.legacy_article_id, 'legacy_article_id', issues, 1, 128);
  return { valid: issues.length === 0, issues };
};

export const validateEditorialPublication = (value: unknown, documentId?: string): EditorialValidationResult => {
  const issues: EditorialValidationIssue[] = [];
  validateContent(value, issues);
  if (!isRecord(value)) return { valid: false, issues };
  if (value.status !== 'published' && value.status !== 'archived') add(issues, 'status', 'estado de publicação inválido');
  if (typeof value.source_draft_id !== 'string' || value.source_draft_id.length < 1 || value.source_draft_id.length > 128) {
    add(issues, 'source_draft_id', 'identificador do rascunho de origem inválido');
  }
  if (typeof value.source_article_id !== 'string' || value.source_article_id.length < 1 || value.source_article_id.length > 128) {
    add(issues, 'source_article_id', 'identificador de origem inválido');
  }
  if (typeof value.publication_version !== 'number' || !Number.isInteger(value.publication_version) || value.publication_version < 1) {
    add(issues, 'publication_version', 'deve ser um número inteiro positivo');
  }
  if (typeof value.slug === 'string' && documentId !== undefined && value.slug !== documentId) {
    add(issues, 'slug', 'o ID do documento deve ser o slug permanente');
  }
  for (const field of ['published_at', 'reviewed_at']) {
    if (!isTimestamp(value[field])) add(issues, field, 'deve ser um timestamp do Firestore');
  }
  if (value.status === 'archived') {
    if (!isTimestamp(value.unpublished_at)) add(issues, 'unpublished_at', 'deve registrar a data da despublicação');
    validateString(value.unpublished_by, 'unpublished_by', issues, 1, 128);
  } else if (value.unpublished_at !== undefined || value.unpublished_by !== undefined) {
    add(issues, 'unpublished_at', 'só pode existir em snapshots arquivados');
  }
  validateString(value.reviewed_by, 'reviewedBy', issues, 1, 128);
  if (value.legal_references !== undefined) {
    if (!Array.isArray(value.legal_references) || value.legal_references.length > 20) add(issues, 'legal_references', 'deve conter até 20 documentos oficiais');
    else value.legal_references.forEach((item, index) => {
      const path = `legal_references[${index}]`;
      if (!isRecord(item)) { add(issues, path, 'referência inválida'); return; }
      validateString(item.id, `${path}.id`, issues, 1, 128);
      validateString(item.title, `${path}.title`, issues, 5, 500);
      validateString(item.issuer, `${path}.issuer`, issues, 2, 200);
      if (typeof item.url !== 'string' || !/^https:\/\/[^\s]+\.(gov|jus|leg)\.br\//.test(item.url)) add(issues, `${path}.url`, 'URL oficial inválida');
      if (!Array.isArray(item.snippets) || item.snippets.length > 20) add(issues, `${path}.snippets`, 'trechos inválidos');
    });
  }
  return { valid: issues.length === 0, issues };
};

export const isValidEditorialTransition = (from: EditorialStatus, to: EditorialStatus): boolean => {
  const transitions: Record<EditorialStatus, readonly EditorialStatus[]> = {
    draft: ['draft', 'review', 'archived'],
    review: ['review', 'draft', 'scheduled', 'archived'],
    scheduled: ['scheduled', 'published', 'review', 'archived'],
    published: ['published', 'archived'],
    archived: ['archived', 'draft'],
  };
  return transitions[from].includes(to);
};

export const getEditorialSources = (categoryId: LegalAreaId) =>
  getLegalAreaCatalogEntry(categoryId).sourceIds.map(
    (sourceId) => OFFICIAL_SOURCE_CATALOG[sourceId as keyof typeof OFFICIAL_SOURCE_CATALOG],
  );

export const getEditorialDefaultHero = (categoryId: LegalAreaId): EditorialAssetReference =>
  getLegalAreaCatalogEntry(categoryId).banner;

export type { EditorialArticleDraft, EditorialPublication };
