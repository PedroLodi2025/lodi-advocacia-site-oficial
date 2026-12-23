/**
 * S6-D-B — Tipos do modelo editorial estruturado.
 *
 * Estes tipos descrevem documentos futuros das coleções editoriais. Eles não
 * alteram a coleção legada `articles` nem fazem qualquer leitura ou escrita no
 * Firestore por conta própria.
 */

export const EDITORIAL_SCHEMA_VERSION = 1 as const;

export const EDITORIAL_STATUSES = [
  'draft',
  'review',
  'scheduled',
  'published',
  'archived',
] as const;

export type EditorialStatus = (typeof EDITORIAL_STATUSES)[number];

export const LEGAL_AREA_IDS = [
  'banking',
  'labor',
  'family',
  'consumer',
  'previdenciario',
  'digital',
] as const;

export type LegalAreaId = (typeof LEGAL_AREA_IDS)[number];

export interface EditorialTimestamp {
  seconds: number;
  nanoseconds: number;
}
export type EditorialAssetKind = 'local' | 'r2';

export interface EditorialAssetReference {
  kind: EditorialAssetKind;
  src: string;
  alt: string;
  format: 'webp';
  width: 1200;
  height: 800;
  watermarked: true;
}

export interface EditorialHeroReference extends EditorialAssetReference {
  mode: 'category-banner' | 'editorial-image';
}

export interface EditorialBlock {
  subtitle: string;
  text: string;
  image: EditorialAssetReference;
}

export interface EditorialFaqItem {
  question: string;
  answer: string;
}

export interface EditorialSeo {
  title: string;
  description: string;
  canonical_path: string;
  og_image?: EditorialAssetReference;
}

export interface EditorialContent {
  schema_version: typeof EDITORIAL_SCHEMA_VERSION;
  title: string;
  category_id: LegalAreaId;
  summary: string;
  slug: string;
  hero: EditorialHeroReference;
  blocks: [EditorialBlock, EditorialBlock, EditorialBlock];
  faq: EditorialFaqItem[];
  seo: EditorialSeo;
}

export interface EditorialArticleDraft extends EditorialContent {
  status: EditorialStatus;
  revision: number;
  created_at: EditorialTimestamp;
  updated_at: EditorialTimestamp;
  scheduled_at?: EditorialTimestamp;
  reviewed_at?: EditorialTimestamp;
  reviewed_by?: string;
  legacy_article_id?: string;
}

export interface EditorialPublication extends EditorialContent {
  status: 'published' | 'archived';
  /** Documento administrativo que identifica a revisão aprovada de origem. */
  source_draft_id: string;
  source_article_id: string;
  publication_version: number;
  published_at: EditorialTimestamp;
  reviewed_at: EditorialTimestamp;
  reviewed_by: string;
  legal_references?: Array<{
    id: string;
    documentId: string;
    title: string;
    issuer: string;
    url: string;
    publishedAt: string | null;
    snippets: Array<{ locator: string; excerpt: string }>;
  }>;
  unpublished_at?: EditorialTimestamp;
  unpublished_by?: string;
}
