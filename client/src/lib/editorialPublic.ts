import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { getArticles, type Article } from './articles';
import { getStoredEditorialImage, isEditorialLocalMediaSource } from './editorialMedia';
import { EDITORIAL_PUBLICATIONS_ENABLED } from './editorialFeatureFlag';
import {
  conflictsWithLegacyArticle,
  isVisibleEditorialPublication,
  selectVisibleEditorialPublications,
} from './editorialPublicationVisibility';
import { resolveEditorialArticleDestination } from './editorialRouting';
import { getLegalAreaCatalogEntry } from './legalCatalog';
import type { EditorialPublication } from './editorialTypes';

export { conflictsWithLegacyArticle, isVisibleEditorialPublication, selectVisibleEditorialPublications };

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const hasAccessibleEditorialMedia = async (
  publication: EditorialPublication,
  readLocal: (src: string) => Promise<Blob | null> = getStoredEditorialImage,
): Promise<boolean> => {
  const assets = [publication.hero, ...publication.blocks.map((block) => block.image),
    ...(publication.seo.og_image ? [publication.seo.og_image] : [])];
  const local = Array.from(new Set(assets.map((asset) => asset.src).filter(isEditorialLocalMediaSource)));
  try {
    return (await Promise.all(local.map(readLocal))).every(Boolean);
  } catch {
    return false;
  }
};

export const mergePublicArticleCards = (legacy: Article[], publications: EditorialPublication[]): Article[] => {
  const editorial = selectVisibleEditorialPublications(publications, legacy).map((publication): Article => ({
    id: `editorial:${publication.slug}`,
    user_id: publication.reviewed_by,
    title: publication.title,
    description: publication.summary,
    category: getLegalAreaCatalogEntry(publication.category_id).label,
    date: new Date(publication.published_at.seconds * 1000).toISOString().slice(0, 10),
    button_text: 'Ler artigo',
    url: `/artigos/${publication.slug}`,
    image_url: publication.hero.src,
    image_alt: publication.hero.alt,
    slug: publication.slug,
    created_at: publication.published_at,
  }));
  return [...legacy, ...editorial].sort((first, second) =>
    (second.created_at?.seconds ?? Date.parse(second.date) / 1000)
    - (first.created_at?.seconds ?? Date.parse(first.date) / 1000));
};

export const selectRelatedPublicArticles = (
  articles: Article[], category: string, includeArticleIds: string[], excludeArticleIds: string[], currentRoute?: string,
): Article[] => {
  const normalized = category.trim().toLocaleLowerCase('pt-BR');
  const included = new Set(includeArticleIds);
  const excluded = new Set(excludeArticleIds);
  const matching = articles.filter((article) => {
    const destination = resolveEditorialArticleDestination(article);
    if (!destination || excluded.has(article.id) || destination.href === currentRoute) return false;
    return included.has(article.id) || article.category.trim().toLocaleLowerCase('pt-BR') === normalized;
  });
  return [...matching.filter((article) => included.has(article.id)),
    ...matching.filter((article) => !included.has(article.id))].slice(0, 3);
};

const getPublishedSnapshots = async (): Promise<EditorialPublication[]> => {
  const snapshot = await getDocs(query(collection(db, 'editorial_publications'), where('status', '==', 'published')));
  return snapshot.docs.flatMap((item) => isVisibleEditorialPublication(item.data(), item.id)
    ? [item.data() as EditorialPublication] : []);
};

export const loadPublicArticleCards = async (
  enabled: boolean,
  readLegacy: () => Promise<Article[]>,
  readPublished: () => Promise<EditorialPublication[]>,
  mediaAvailable: (publication: EditorialPublication) => Promise<boolean> = hasAccessibleEditorialMedia,
): Promise<Article[]> => {
  const legacy = await readLegacy();
  if (!enabled) return legacy;
  try {
    const publications = selectVisibleEditorialPublications(await readPublished(), legacy);
    const available = await Promise.all(publications.map(async (item) =>
      (await mediaAvailable(item)) ? item : null));
    return mergePublicArticleCards(legacy, available.filter((item): item is EditorialPublication => item !== null));
  } catch {
    return legacy;
  }
};

export const getPublicArticles = (): Promise<Article[]> =>
  loadPublicArticleCards(EDITORIAL_PUBLICATIONS_ENABLED, getArticles, getPublishedSnapshots);

export const loadPublicEditorialArticle = async (
  enabled: boolean,
  slug: string,
  readPublished: (slug: string) => Promise<unknown>,
  readLegacy: () => Promise<Article[]>,
  mediaAvailable: (publication: EditorialPublication) => Promise<boolean> = hasAccessibleEditorialMedia,
): Promise<EditorialPublication | null> => {
  if (!enabled || !SLUG_PATTERN.test(slug)) return null;
  try {
    const value = await readPublished(slug);
    if (!isVisibleEditorialPublication(value, slug)) return null;
    if (conflictsWithLegacyArticle(value, await readLegacy())) return null;
    return (await mediaAvailable(value)) ? value : null;
  } catch {
    return null;
  }
};

export const getPublicEditorialArticle = (slug: string): Promise<EditorialPublication | null> =>
  loadPublicEditorialArticle(EDITORIAL_PUBLICATIONS_ENABLED, slug, async (documentSlug) => {
    const snapshot = await getDoc(doc(db, 'editorial_publications', documentSlug));
    return snapshot.exists() ? snapshot.data() : null;
  }, getArticles);
