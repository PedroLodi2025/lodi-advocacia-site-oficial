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
  | { operation: 'article'; guidance?: string | null; reference?: string | null }
  | { operation: 'faqs' }
  | { operation: 'suggest' | 'improve' | 'proofread'; field: EditorialField; context: string; current: string }
);

export interface AssistedBlock { subtitle: string; text: string; imageSuggestion: string }
export interface AssistedArticle { title: string; summary: string; blocks: AssistedBlock[]; faq: EditorialFaqItem[] }
export type EditorialAiResult = { article: AssistedArticle } | { faq: EditorialFaqItem[] } | { text: string } | { category_id: LegalAreaId };
