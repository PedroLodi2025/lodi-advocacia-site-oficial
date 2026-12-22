import { validateEditorialPublication } from './editorialModel';
import { getEditorialArticleRoute } from './editorialRouting';
import type { EditorialPublication } from './editorialTypes';

export interface LegacyArticleLike {
  id: string;
  slug?: string;
  url?: string;
}

export const isVisibleEditorialPublication = (value: unknown, documentId?: string): value is EditorialPublication =>
  typeof value === 'object' && value !== null
  && (value as { status?: unknown }).status === 'published'
  && validateEditorialPublication(value, documentId).valid;

export const conflictsWithLegacyArticle = (
  publication: EditorialPublication,
  legacy: LegacyArticleLike[],
): boolean => Boolean(getEditorialArticleRoute(publication.source_article_id))
  || legacy.some((article) => article.id === publication.source_article_id
    || article.slug === publication.slug
    || article.url === `/artigos/${publication.slug}`);

export const selectVisibleEditorialPublications = (
  values: unknown[],
  legacy: LegacyArticleLike[],
): EditorialPublication[] => {
  const slugs = new Set<string>();
  return values.filter((value): value is EditorialPublication => {
    if (!isVisibleEditorialPublication(value)) return false;
    if (conflictsWithLegacyArticle(value, legacy) || slugs.has(value.slug)) return false;
    slugs.add(value.slug);
    return true;
  });
};
