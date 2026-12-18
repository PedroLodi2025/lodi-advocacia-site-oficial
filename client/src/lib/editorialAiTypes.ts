import type { EditorialFaqItem, LegalAreaId } from './editorialTypes';

export const EDITORIAL_AI_THEME_REQUIRED = 'Informe o tema ou título do artigo para continuar.';

export const isEditorialAiTheme = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length >= 5 && value.length <= 180;

export type EditorialField = 'title' | 'summary' | 'subtitle' | 'text' | 'question' | 'answer';
export type EditorialAiInput = {
  area: LegalAreaId;
  theme: string;
} & (
  | { operation: 'category' }
  | { operation: 'article'; guidance?: string | null; reference?: string | null; search?: boolean }
  | { operation: 'faqs'; researchId?: string }
  | { operation: 'suggest' | 'improve' | 'proofread'; field: EditorialField; context: string; current: string; researchId?: string }
);

export interface AssistedBlock { subtitle: string; text: string; imageSuggestion: string }
export interface AssistedArticle { title: string; summary: string; blocks: AssistedBlock[]; faq: EditorialFaqItem[] }
export type EditorialResearchPhase = 'researching' | 'selecting' | 'generating' | 'preparing';
export interface EditorialEvidence {
  id: string;
  documentId: string;
  title: string;
  issuer: string;
  nature: string;
  number: string | null;
  publishedAt: string | null;
  validity: { inicio: string | null; clausula: string } | null;
  situation: string | null;
  url: string;
  consultedAt: string;
  locator: string;
  excerpt: string;
}
export interface EditorialGrounding {
  id: string;
  status: 'complete' | 'partial';
  area: LegalAreaId;
  theme: string;
  expiresAt: number;
  elapsedMs: number;
  evidence: EditorialEvidence[];
  sources: { source: string; recovered: string[]; limitations: string[] }[];
  references: Record<string, string[]>;
  disclosedReferenceIds?: string[];
  reviewWarnings?: string[];
  reviewCoverage?: { status: 'complete' | 'partial' | 'unavailable'; totalParts: number; reviewedParts: number; elapsedMs: number; maxContextBytes: number; limitations: string[]; referenceDate?: string | null };
}
export type EditorialGroundingDisplay = Pick<EditorialGrounding, 'status' | 'evidence' | 'sources' | 'references' | 'disclosedReferenceIds'>;
export type EditorialAiResult = ({ article: AssistedArticle } | { faq: EditorialFaqItem[] } | { text: string } | { category_id: LegalAreaId }) & { grounding?: EditorialGrounding };
