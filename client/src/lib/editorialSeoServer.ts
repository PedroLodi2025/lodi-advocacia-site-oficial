import { PUBLIC_MEDIA_ORIGIN, PUBLIC_SITE_ORIGIN, isPubliclyAvailableEditorialPublication } from './editorialSeo';
import { PRODUCTION_MEDIA_ORIGIN, PRODUCTION_SITE_ORIGIN, requirePreviewOrigin, requirePreviewProject } from './previewEnvironment';
import {
  isVisibleEditorialPublication,
  type LegacyArticleLike,
} from './editorialPublicationVisibility';
import type { EditorialPublication } from './editorialTypes';

export interface EditorialSeoRuntimeEnv {
  EDITORIAL_PUBLICATIONS_ENABLED?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_API_KEY?: string;
  FIRESTORE_API_BASE_URL?: string;
  PUBLIC_SITE_ORIGIN?: string;
  PUBLIC_MEDIA_ORIGIN?: string;
  EDITORIAL_ENVIRONMENT?: string;
  EDITORIAL_INDEXING_ENABLED?: string;
}

export interface EditorialSeoConfig {
  projectId: string;
  apiKey: string;
  apiBaseUrl: string;
  origin: string;
  mediaOrigin?: string;
  fetchImpl: typeof fetch;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DEFAULT_FIREBASE_PROJECT_ID = 'lodiadvocacia-79fd5';
const DEFAULT_FIRESTORE_API_BASE_URL = 'https://firestore.googleapis.com/v1';

export const editorialSeoEnabled = (env: EditorialSeoRuntimeEnv): boolean =>
  env.EDITORIAL_PUBLICATIONS_ENABLED === 'true';

export const editorialSeoConfigFromEnv = (
  env: EditorialSeoRuntimeEnv,
  fetchImpl: typeof fetch = fetch,
): EditorialSeoConfig => {
  if (env.EDITORIAL_ENVIRONMENT === 'preview') {
    requirePreviewProject(env.FIREBASE_PROJECT_ID);
    requirePreviewOrigin(env.PUBLIC_SITE_ORIGIN, PRODUCTION_SITE_ORIGIN, 'PUBLIC_SITE_ORIGIN');
    requirePreviewOrigin(env.PUBLIC_MEDIA_ORIGIN, PRODUCTION_MEDIA_ORIGIN, 'PUBLIC_MEDIA_ORIGIN');
    if (!env.FIREBASE_API_KEY?.trim()) throw new Error('Preview: configure FIREBASE_API_KEY nas Pages Functions.');
    if (!['true', 'false'].includes(env.EDITORIAL_PUBLICATIONS_ENABLED || '')
      || env.EDITORIAL_INDEXING_ENABLED !== 'false') throw new Error('Preview: configure as flags de publicação e indexação explicitamente.');
  }
  return {
  projectId: env.FIREBASE_PROJECT_ID?.trim() || DEFAULT_FIREBASE_PROJECT_ID,
  apiKey: env.FIREBASE_API_KEY?.trim() || '',
  apiBaseUrl: (env.FIRESTORE_API_BASE_URL?.trim() || DEFAULT_FIRESTORE_API_BASE_URL).replace(/\/$/, ''),
  origin: (env.PUBLIC_SITE_ORIGIN?.trim() || PUBLIC_SITE_ORIGIN).replace(/\/$/, ''),
  mediaOrigin: (env.PUBLIC_MEDIA_ORIGIN?.trim() || PUBLIC_MEDIA_ORIGIN).replace(/\/$/, ''),
  fetchImpl: (input, init) => fetchImpl(input, init),
  };
};

interface FirestoreRestDocument {
  name?: unknown;
  fields?: unknown;
}

interface DecodedDocument {
  id: string;
  data: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const decodeFields = (fields: unknown): Record<string, unknown> => {
  if (!isRecord(fields)) return {};
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]));
};

const decodeValue = (value: unknown): unknown => {
  if (!isRecord(value)) return undefined;
  if ('nullValue' in value) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('timestampValue' in value) {
    if (typeof value.timestampValue !== 'string') return undefined;
    const milliseconds = Date.parse(value.timestampValue);
    if (!Number.isFinite(milliseconds)) return undefined;
    const seconds = Math.floor(milliseconds / 1000);
    return { seconds, nanoseconds: Math.round((milliseconds - seconds * 1000) * 1_000_000) };
  }
  if ('mapValue' in value && isRecord(value.mapValue)) return decodeFields(value.mapValue.fields);
  if ('arrayValue' in value && isRecord(value.arrayValue)) {
    const values = Array.isArray(value.arrayValue.values) ? value.arrayValue.values : [];
    return values.map(decodeValue);
  }
  return undefined;
};

const decodeDocument = (document: unknown): DecodedDocument | null => {
  if (!isRecord(document) || typeof document.name !== 'string') return null;
  const id = document.name.split('/').pop() || '';
  if (!id) return null;
  return { id, data: decodeFields((document as FirestoreRestDocument).fields) };
};

const firestoreBase = (config: EditorialSeoConfig): string =>
  `${config.apiBaseUrl}/projects/${encodeURIComponent(config.projectId)}/databases/(default)/documents`;

const firestoreKey = (config: EditorialSeoConfig): string =>
  `key=${encodeURIComponent(config.apiKey)}`;

const fetchEditorialDocument = async (
  slug: string,
  config: EditorialSeoConfig,
): Promise<DecodedDocument | null> => {
  const url = `${firestoreBase(config)}/editorial_publications/${encodeURIComponent(slug)}?${firestoreKey(config)}`;
  try {
    const response = await config.fetchImpl(url, { method: 'GET', headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    return decodeDocument(await response.json());
  } catch {
    return null;
  }
};

const runQuery = async (
  config: EditorialSeoConfig,
  structuredQuery: Record<string, unknown>,
): Promise<DecodedDocument[] | null> => {
  const url = `${firestoreBase(config)}:runQuery?${firestoreKey(config)}`;
  try {
    const response = await config.fetchImpl(url, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery }),
    });
    if (!response.ok) return null;
    const rows = await response.json();
    if (!Array.isArray(rows)) return null;
    return rows.flatMap((row) => isRecord(row) && row.document ? [decodeDocument(row.document)].filter((item): item is DecodedDocument => item !== null) : []);
  } catch {
    return null;
  }
};

const queryPublishedEditorialPublications = (config: EditorialSeoConfig): Promise<DecodedDocument[] | null> =>
  runQuery(config, {
    from: [{ collectionId: 'editorial_publications' }],
    where: {
      fieldFilter: {
        field: { fieldPath: 'status' },
        op: 'EQUAL',
        value: { stringValue: 'published' },
      },
    },
  });

const queryLegacyArticles = async (config: EditorialSeoConfig): Promise<LegacyArticleLike[] | null> => {
  const records = await runQuery(config, { from: [{ collectionId: 'articles' }] });
  if (!records) return null;
  return records.map((record) => {
    const data = isRecord(record.data) ? record.data : {};
    return {
      id: record.id,
      slug: typeof data.slug === 'string' ? data.slug : undefined,
      url: typeof data.url === 'string' ? data.url : undefined,
    };
  });
};

export const loadPublicEditorialSeo = async (
  slug: string,
  config: EditorialSeoConfig,
): Promise<EditorialPublication | null> => {
  if (!config.apiKey || !SLUG_PATTERN.test(slug) || slug.length > 120) return null;
  const record = await fetchEditorialDocument(slug, config);
  if (!record || !isVisibleEditorialPublication(record.data, slug)) return null;
  if (!isPubliclyAvailableEditorialPublication(record.data, slug, [], config.mediaOrigin)) return null;
  const legacy = await queryLegacyArticles(config);
  if (!legacy) return null;
  return isPubliclyAvailableEditorialPublication(record.data, slug, legacy, config.mediaOrigin) ? record.data : null;
};

export const loadSitemapEditorialPublications = async (
  config: EditorialSeoConfig,
): Promise<EditorialPublication[]> => {
  if (!config.apiKey) return [];
  const records = await queryPublishedEditorialPublications(config);
  if (!records) return [];
  const candidates = records.flatMap((record) =>
    isPubliclyAvailableEditorialPublication(record.data, record.id, [], config.mediaOrigin) ? [record.data] : []);
  if (candidates.length === 0) return [];
  const legacy = await queryLegacyArticles(config);
  if (!legacy) return [];
  return candidates.filter((publication) =>
    isPubliclyAvailableEditorialPublication(publication, publication.slug, legacy, config.mediaOrigin));
};
