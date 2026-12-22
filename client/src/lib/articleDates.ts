export interface ArticleDateInput {
  date?: string;
  created_at?: { seconds?: number } | null;
}

/**
 * Formata a data do card sem deslocar dias por interpretação UTC:
 * timestamps públicos/legados usam o fuso local; strings YYYY-MM-DD são
 * tratadas como datas civis locais.
 */
export const formatArticleDate = (article: ArticleDateInput, locale = 'pt-BR'): string => {
  const seconds = article.created_at?.seconds;
  if (typeof seconds === 'number' && Number.isFinite(seconds)) {
    const fromTimestamp = new Date(seconds * 1000);
    if (!Number.isNaN(fromTimestamp.getTime())) return fromTimestamp.toLocaleDateString(locale);
  }
  const value = article.date?.trim() ?? '';
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) {
    const civilDate = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    if (!Number.isNaN(civilDate.getTime())) return civilDate.toLocaleDateString(locale);
  }
  const parsed = new Date(value);
  return value && !Number.isNaN(parsed.getTime()) ? parsed.toLocaleDateString(locale) : value;
};
