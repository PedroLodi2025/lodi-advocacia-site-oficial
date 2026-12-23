import { detectInputImageType, readImageDimensions } from './mediaUpload';
import { getEditorialMediaKey, getStoredEditorialImage, isEditorialLocalMediaSource } from './editorialMedia';
import { validateEditorialDraft, validateEditorialPublication } from './editorialModel';
import type { EditorialArticleDraft, EditorialAssetReference, EditorialPublication } from './editorialTypes';
import type { EditorialResearchReceipt } from './editorialResearchReceipt';
import type { R2BucketLike } from '../../../worker/src/types';

export interface PublishedLegalReference {
  id: string;
  documentId: string;
  title: string;
  issuer: string;
  url: string;
  publishedAt: string | null;
  snippets: { locator: string; excerpt: string }[];
}

export interface PreparedEditorialPublication extends EditorialPublication {
  legal_references: PublishedLegalReference[];
}

export const PUBLIC_MEDIA_ORIGIN = 'https://media.lodiadvocacia.com.br';
const MAX_STORED_BYTES = 1024 * 1024; // limite do Worker existente

export const selectedLegalReferences = (receipt: EditorialResearchReceipt | null, draft: EditorialArticleDraft): PublishedLegalReference[] => {
  if (!receipt || receipt.revision !== draft.revision || receipt.grounding.area !== draft.category_id) return [];
  const cited = new Set(Object.values(receipt.grounding.references).flat());
  const disclosed = new Set(receipt.grounding.disclosedReferenceIds ?? []);
  const documents = new Map<string, PublishedLegalReference>();
  for (const evidence of receipt.grounding.evidence) {
    if (!cited.has(evidence.id) || !disclosed.has(evidence.id)) continue;
    const url = new URL(evidence.url);
    if (url.protocol !== 'https:' || url.username || url.password || !/\.(gov|jus|leg)\.br$/.test(url.hostname)) {
      throw new Error('Uma referência selecionada não aponta para uma fonte oficial autorizada.');
    }
    url.hash = '';
    const identity = evidence.documentId.trim() || url.toString();
    const existing = documents.get(identity);
    const snippet = { locator: evidence.locator, excerpt: evidence.excerpt };
    if (existing) existing.snippets.push(snippet);
    else documents.set(identity, {
      id: evidence.id, documentId: evidence.documentId, title: evidence.title, issuer: evidence.issuer,
      url: url.toString(), publishedAt: evidence.publishedAt, snippets: [snippet],
    });
  }
  return Array.from(documents.values());
};

const digestHex = async (bytes: Uint8Array): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource)))
    .map(value => value.toString(16).padStart(2, '0')).join('');

export const verifyEditorialImageBytes = (bytes: Uint8Array): void => {
  if (!bytes.length || bytes.length > MAX_STORED_BYTES || detectInputImageType(bytes) !== 'image/webp') {
    throw new Error('A mídia editorial deve ser WebP e respeitar o limite de 1 MiB do Worker.');
  }
  const dimensions = readImageDimensions(bytes, 'image/webp');
  if (dimensions.width !== 1200 || dimensions.height !== 800) throw new Error('A imagem editorial deve medir 1200 × 800 pixels.');
};

export interface EditorialMediaPreparation {
  stage(asset: EditorialAssetReference, draftId: string, blob: Blob): Promise<{ key: string; publicKey: string }>;
  promote(key: string, publicKey: string): Promise<string>;
}

// Homologação local: o blob original já é persistido no IndexedDB privado do
// navegador. O estágio não possui rota pública; a prévia resolve a mesma chave.
export const localEditorialMediaPreparation = (): EditorialMediaPreparation => ({
  async stage(asset, draftId, blob) {
    if (!getEditorialMediaKey(asset.src) || !/^[A-Za-z0-9-]{1,128}$/.test(draftId)) throw new Error('Ativo editorial local inválido.');
    verifyEditorialImageBytes(new Uint8Array(await blob.arrayBuffer()));
    return { key: asset.src, publicKey: asset.src };
  },
  async promote(key, publicKey) {
    if (!getEditorialMediaKey(key) || key !== publicKey || !(await getStoredEditorialImage(key))) {
      throw new Error('O ativo local não está disponível para publicação.');
    }
    return publicKey;
  },
});

export const r2EditorialMediaPreparation = (bucket: R2BucketLike, mediaOrigin = PUBLIC_MEDIA_ORIGIN): EditorialMediaPreparation => ({
  async stage(asset, draftId, blob) {
    if (!getEditorialMediaKey(asset.src) || asset.kind !== 'local' || asset.format !== 'webp' || !asset.watermarked) {
      throw new Error('Referência de imagem própria inválida.');
    }
    if (!/^[A-Za-z0-9-]{1,128}$/.test(draftId)) throw new Error('Identificador editorial inválido.');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    verifyEditorialImageBytes(bytes);
    const digest = await digestHex(bytes);
    const key = `editorial/staging/${draftId}/${digest}.webp`;
    const publicKey = `artigos/editorial/${digest}.webp`;
    const existing = await bucket.head(key);
    if (existing && (existing.customMetadata?.visibility !== 'private-editorial' || existing.customMetadata?.sha256 !== digest)) {
      throw new Error('O ativo privado existente não corresponde ao conteúdo preparado.');
    }
    if (!existing && await bucket.put(key, bytes, {
      httpMetadata: { contentType: 'image/webp', cacheControl: 'private, no-store' },
      customMetadata: { visibility: 'private-editorial', purpose: 'editorial-stage', sha256: digest },
    }) === null) throw new Error('Não foi possível armazenar o ativo privado.');
    return { key, publicKey };
  },
  async promote(key, publicKey) {
    if (!/^editorial\/staging\/[A-Za-z0-9-]{1,128}\/[a-f0-9]{64}\.webp$/.test(key)
      || !/^artigos\/editorial\/[a-f0-9]{64}\.webp$/.test(publicKey)
      || key.split('/').at(-1) !== publicKey.split('/').at(-1)) throw new Error('Destino editorial inválido.');
    const existing = await bucket.head(publicKey);
    const digest = publicKey.split('/').at(-1)!.slice(0, -5);
    if (existing) {
      if (existing.customMetadata?.visibility !== 'public-authorized' || existing.customMetadata?.sha256 !== digest) {
        throw new Error('A chave pública já pertence a outro ativo.');
      }
      return `${mediaOrigin}/v1/media/${publicKey}`;
    }
    const staged = await bucket.get(key);
    if (!staged?.body || staged.customMetadata?.visibility !== 'private-editorial' || staged.customMetadata?.sha256 !== digest) {
      throw new Error('Ativo privado indisponível para retomada.');
    }
    const bytes = new Uint8Array(await new Response(staged.body).arrayBuffer());
    verifyEditorialImageBytes(bytes);
    if (await digestHex(bytes) !== digest) throw new Error('O conteúdo do ativo privado foi alterado.');
    if (await bucket.put(publicKey, bytes, {
      httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
      customMetadata: { visibility: 'public-authorized', purpose: 'article-image', sha256: digest },
    }) === null) throw new Error('Não foi possível preparar o ativo para publicação.');
    return `${mediaOrigin}/v1/media/${publicKey}`;
  },
});

export const prepareEditorialPublication = async (
  draftId: string,
  draft: EditorialArticleDraft,
  reviewedBy: string,
  receipt: EditorialResearchReceipt | null,
  media: EditorialMediaPreparation,
  commit: (snapshot: PreparedEditorialPublication) => Promise<void>,
  readLocal: (src: string) => Promise<Blob | null> = getStoredEditorialImage,
): Promise<PreparedEditorialPublication> => {
  const validation = validateEditorialDraft(draft);
  if (!validation.valid || draft.status !== 'review' || draft.reviewed_by !== reviewedBy || !draft.reviewed_at) {
    throw new Error('O artigo precisa de revisão humana válida antes da preparação.');
  }
  if (receipt && (receipt.draftId !== draftId || receipt.owner !== reviewedBy || receipt.revision !== draft.revision
    || receipt.grounding.area !== draft.category_id || Object.values(receipt.reviewState).includes('needs-review'))) {
    throw new Error('As referências selecionadas precisam de nova conferência nesta revisão.');
  }
  const slots = [draft.hero, ...draft.blocks.map(block => block.image), ...(draft.seo.og_image ? [draft.seo.og_image] : [])];
  const staged = new Map<string, { key: string; publicKey: string }>();
  for (const asset of slots) {
    if (!isEditorialLocalMediaSource(asset.src) || staged.has(asset.src)) continue;
    const blob = await readLocal(asset.src);
    if (!blob) throw new Error('Uma imagem própria está indisponível. O rascunho foi preservado.');
    staged.set(asset.src, await media.stage(asset, draftId, blob));
  }
  const urls = new Map<string, string>();
  for (const [src, entry] of Array.from(staged.entries())) urls.set(src, await media.promote(entry.key, entry.publicKey));
  const resolve = (asset: EditorialAssetReference): EditorialAssetReference => {
    const url = urls.get(asset.src);
    return url ? { ...asset, kind: url.startsWith('/__editorial_media__/') ? 'local' : 'r2', src: url } : { ...asset };
  };
  const snapshot: PreparedEditorialPublication = {
    schema_version: draft.schema_version, title: draft.title, category_id: draft.category_id,
    summary: draft.summary, slug: draft.slug, hero: { ...resolve(draft.hero), mode: draft.hero.mode },
    blocks: draft.blocks.map(block => ({ ...block, image: resolve(block.image) })) as EditorialPublication['blocks'],
    faq: structuredClone(draft.faq),
    seo: { ...draft.seo, ...(draft.seo.og_image ? { og_image: resolve(draft.seo.og_image) } : {}) },
    status: 'published', source_draft_id: draftId, source_article_id: draft.legacy_article_id ?? draftId,
    publication_version: draft.revision, published_at: draft.reviewed_at, reviewed_at: draft.reviewed_at,
    reviewed_by: reviewedBy, legal_references: selectedLegalReferences(receipt, draft),
  };
  if (!validateEditorialPublication(snapshot, snapshot.slug).valid) throw new Error('O pacote editorial está incompleto.');
  await commit(snapshot);
  return snapshot;
};
