import {
  detectInputImageType,
  MEDIA_INPUT_LIMIT_BYTES,
  readImageDimensions,
} from './mediaUpload';
import type { EditorialArticleDraft, EditorialAssetReference, EditorialBlock } from './editorialTypes';

export const EDITORIAL_IMAGE_WIDTH = 1200;
export const EDITORIAL_IMAGE_HEIGHT = 800;
export const EDITORIAL_IMAGE_OUTPUT_LIMIT_BYTES = 2 * 1024 * 1024;
export const EDITORIAL_WATERMARK_SOURCE = '/lodi-logo-transparent.png';
export const EDITORIAL_LOCAL_MEDIA_PREFIX = '/__editorial_media__/';
export const EDITORIAL_PROCESSING_VERSION = 'lodi-editorial-webp-v1';

export interface EditorialCropFocus {
  x: number;
  y: number;
}

export interface EditorialCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PreparedEditorialImage {
  blob: Blob;
  contentType: 'image/webp';
  dimensions: { width: 1200; height: 800 };
  sourceType: ReturnType<typeof detectInputImageType>;
  crop: EditorialCropRect;
  processingVersion: typeof EDITORIAL_PROCESSING_VERSION;
}

export interface StoredEditorialImage {
  key: string;
  src: string;
  blob: Blob;
  size: number;
  fileName?: string;
}

interface EditorialMediaRecord {
  key: string;
  blob: Blob;
  createdAt: number;
  processingVersion: typeof EDITORIAL_PROCESSING_VERSION;
  fileName?: string;
}

const DATABASE_NAME = 'lodi-editorial-media';
const DATABASE_VERSION = 1;
const OBJECT_STORE_NAME = 'processed-images';
const memoryMedia = new Map<string, EditorialMediaRecord>();
let databasePromise: Promise<IDBDatabase | null> | undefined;

const clamp = (value: number): number => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0.5));

export const isEditorialLocalMediaSource = (src: string): boolean => src.startsWith(EDITORIAL_LOCAL_MEDIA_PREFIX);

export const getEditorialMediaKey = (src: string): string | null => {
  if (!isEditorialLocalMediaSource(src)) return null;
  const key = src.slice(EDITORIAL_LOCAL_MEDIA_PREFIX.length);
  return /^[A-Za-z0-9-]+\.webp$/.test(key) ? key : null;
};

export const getEditorialCropRect = (
  sourceWidth: number,
  sourceHeight: number,
  focus: EditorialCropFocus = { x: 0.5, y: 0.5 },
): EditorialCropRect => {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Não foi possível identificar as dimensões da imagem.');
  }

  const targetRatio = EDITORIAL_IMAGE_WIDTH / EDITORIAL_IMAGE_HEIGHT;
  const sourceRatio = sourceWidth / sourceHeight;
  const cropWidth = sourceRatio > targetRatio ? sourceHeight * targetRatio : sourceWidth;
  const cropHeight = sourceRatio > targetRatio ? sourceHeight : sourceWidth / targetRatio;
  return {
    width: cropWidth,
    height: cropHeight,
    x: (sourceWidth - cropWidth) * clamp(focus.x),
    y: (sourceHeight - cropHeight) * clamp(focus.y),
  };
};

const canvasToBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('O navegador não conseguiu gerar WebP.'))),
      'image/webp',
      quality,
    );
  });

const decodeImage = async (blob: Blob): Promise<{ image: ImageBitmap | HTMLImageElement; close: () => void }> => {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return { image: bitmap, close: () => bitmap.close() };
    } catch {
      const bitmap = await createImageBitmap(blob);
      return { image: bitmap, close: () => bitmap.close() };
    }
  }

  if (typeof Image === 'undefined' || typeof URL?.createObjectURL !== 'function') {
    throw new Error('Este navegador não disponibiliza decodificação local de imagens.');
  }
  const objectUrl = URL.createObjectURL(blob);
  const image = new Image();
  image.decoding = 'async';
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
      image.src = objectUrl;
    });
    return { image, close: () => URL.revokeObjectURL(objectUrl) };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
};

const loadWatermark = async (): Promise<HTMLImageElement> => {
  if (typeof Image === 'undefined') throw new Error('O navegador não disponibiliza a marca d’água oficial.');
  const image = new Image();
  image.decoding = 'async';
  image.src = EDITORIAL_WATERMARK_SOURCE;
  if (typeof image.decode === 'function') {
    await image.decode();
  } else {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Não foi possível carregar a marca d’água oficial.'));
    });
  }
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('A marca d’água oficial não pôde ser validada.');
  return image;
};

const drawWatermark = (context: CanvasRenderingContext2D, watermark: HTMLImageElement): void => {
  const maxWidth = EDITORIAL_IMAGE_WIDTH * 0.18;
  const width = Math.min(maxWidth, watermark.naturalWidth);
  const height = width * (watermark.naturalHeight / watermark.naturalWidth);
  context.save();
  context.globalAlpha = 0.16;
  context.globalCompositeOperation = 'source-over';
  context.drawImage(
    watermark,
    (EDITORIAL_IMAGE_WIDTH - width) / 2,
    (EDITORIAL_IMAGE_HEIGHT - height) / 2,
    width,
    height,
  );
  context.restore();
};

export const prepareEditorialImage = async (
  file: File,
  options: { focus?: EditorialCropFocus } = {},
): Promise<PreparedEditorialImage> => {
  if (file.size <= 0) throw new Error('O arquivo está vazio.');
  if (file.size > MEDIA_INPUT_LIMIT_BYTES) throw new Error('A imagem original deve ter no máximo 10 MiB.');

  const bytes = new Uint8Array(await file.slice(0, Math.min(file.size, 1024 * 1024)).arrayBuffer());
  const sourceType = detectInputImageType(bytes);
  readImageDimensions(bytes, sourceType);
  const decoded = await decodeImage(file);
  const sourceWidth = 'naturalWidth' in decoded.image ? decoded.image.naturalWidth : decoded.image.width;
  const sourceHeight = 'naturalHeight' in decoded.image ? decoded.image.naturalHeight : decoded.image.height;
  const crop = getEditorialCropRect(sourceWidth, sourceHeight, options.focus);

  try {
    const canvas = document.createElement('canvas');
    canvas.width = EDITORIAL_IMAGE_WIDTH;
    canvas.height = EDITORIAL_IMAGE_HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('O navegador não disponibilizou o processamento de imagem.');
    context.clearRect(0, 0, EDITORIAL_IMAGE_WIDTH, EDITORIAL_IMAGE_HEIGHT);
    context.drawImage(
      decoded.image,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      EDITORIAL_IMAGE_WIDTH,
      EDITORIAL_IMAGE_HEIGHT,
    );
    drawWatermark(context, await loadWatermark());

    let quality = 0.86;
    let output = await canvasToBlob(canvas, quality);
    while (output.size > EDITORIAL_IMAGE_OUTPUT_LIMIT_BYTES && quality > 0.5) {
      quality = Math.max(0.5, quality - 0.08);
      output = await canvasToBlob(canvas, quality);
    }
    if (output.size > EDITORIAL_IMAGE_OUTPUT_LIMIT_BYTES) {
      throw new Error('Não foi possível gerar um WebP dentro do limite seguro de tamanho.');
    }
    return {
      blob: output,
      contentType: 'image/webp',
      dimensions: { width: EDITORIAL_IMAGE_WIDTH, height: EDITORIAL_IMAGE_HEIGHT },
      sourceType,
      crop,
      processingVersion: EDITORIAL_PROCESSING_VERSION,
    };
  } finally {
    decoded.close();
  }
};

const openDatabase = (): Promise<IDBDatabase | null> => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!databasePromise) databasePromise = new Promise<IDBDatabase | null>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => request.result.createObjectStore(OBJECT_STORE_NAME, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Não foi possível abrir o armazenamento local de imagens.'));
  }).catch((): IDBDatabase | null => null);
  return databasePromise;
};

const createLocalKey = (): string => {
  const id = typeof crypto?.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${id}.webp`;
};

export const createLocalEditorialAsset = (key: string, alt = ''): EditorialAssetReference => ({
  kind: 'local',
  src: `${EDITORIAL_LOCAL_MEDIA_PREFIX}${key}`,
  alt,
  format: 'webp',
  width: EDITORIAL_IMAGE_WIDTH,
  height: EDITORIAL_IMAGE_HEIGHT,
  watermarked: true,
});

/**
 * Produz uma sugestão factual para ativos próprios sem afirmar o que aparece
 * na imagem. O dado disponível no momento da importação é o nome do arquivo;
 * a revisão humana continua obrigatória antes do salvamento.
 */
export const suggestEditorialAltFromFilename = (fileName: string): string => {
  const baseName = fileName
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[A-Za-z0-9]+$/, '')
    .replace(/[._-]+/g, ' ')
    .replace(/[^A-Za-z0-9À-ÿ\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (baseName && baseName.length >= 2) return `Nome do arquivo: ${baseName}`.slice(0, 300);
  return 'Imagem própria selecionada pelo advogado';
};

export const storeEditorialImage = async (blob: Blob, fileName?: string): Promise<StoredEditorialImage> => {
  if (blob.type !== 'image/webp' || blob.size <= 0 || blob.size > EDITORIAL_IMAGE_OUTPUT_LIMIT_BYTES) {
    throw new Error('O armazenamento editorial aceita somente WebP processado dentro do limite seguro.');
  }
  const dimensions = readImageDimensions(new Uint8Array(await blob.arrayBuffer()), 'image/webp');
  if (dimensions.width !== EDITORIAL_IMAGE_WIDTH || dimensions.height !== EDITORIAL_IMAGE_HEIGHT) {
    throw new Error('A imagem editorial armazenada deve ter exatamente 1200 × 800 pixels.');
  }
  const key = createLocalKey();
  const record: EditorialMediaRecord = {
    key,
    blob,
    createdAt: Date.now(),
    processingVersion: EDITORIAL_PROCESSING_VERSION,
    ...(fileName ? { fileName } : {}),
  };
  memoryMedia.set(key, record);
  const database = await openDatabase();
  if (database) {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(OBJECT_STORE_NAME, 'readwrite');
      transaction.objectStore(OBJECT_STORE_NAME).put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Não foi possível armazenar a imagem localmente.'));
    });
  }
  return { key, src: `${EDITORIAL_LOCAL_MEDIA_PREFIX}${key}`, blob, size: blob.size, fileName };
};

export const getStoredEditorialImage = async (src: string): Promise<Blob | null> => {
  const key = getEditorialMediaKey(src);
  if (!key) return null;
  const database = await openDatabase();
  if (!database) return memoryMedia.get(key)?.blob ?? null;
  const record = await new Promise<EditorialMediaRecord | undefined>((resolve) => {
    const request = database.transaction(OBJECT_STORE_NAME, 'readonly').objectStore(OBJECT_STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result as EditorialMediaRecord | undefined);
    request.onerror = () => resolve(undefined);
  });
  return record?.blob ?? memoryMedia.get(key)?.blob ?? null;
};

export const listStoredEditorialImages = async (): Promise<StoredEditorialImage[]> => {
  const database = await openDatabase();
  let records: EditorialMediaRecord[] = [];
  if (database) {
    records = await new Promise<EditorialMediaRecord[]>((resolve) => {
      const request = database.transaction(OBJECT_STORE_NAME, 'readonly').objectStore(OBJECT_STORE_NAME).getAll();
      request.onsuccess = () => resolve((request.result as EditorialMediaRecord[]).sort((first, second) => second.createdAt - first.createdAt));
      request.onerror = () => resolve([]);
    });
  } else {
    records = Array.from(memoryMedia.values()).sort((first, second) => second.createdAt - first.createdAt);
  }
  return records.map((record) => ({
    key: record.key,
    src: `${EDITORIAL_LOCAL_MEDIA_PREFIX}${record.key}`,
    blob: record.blob,
    size: record.blob.size,
    fileName: record.fileName,
  }));
};

export const removeStoredEditorialImage = async (src: string): Promise<void> => {
  const key = getEditorialMediaKey(src);
  if (!key) return;
  memoryMedia.delete(key);
  const database = await openDatabase();
  if (!database) return;
  await new Promise<void>((resolve) => {
    const transaction = database.transaction(OBJECT_STORE_NAME, 'readwrite');
    transaction.objectStore(OBJECT_STORE_NAME).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
  });
};

export const resolveEditorialAssetPreview = async (asset: EditorialAssetReference): Promise<{ src: string; revoke: () => void } | null> => {
  if (!isEditorialLocalMediaSource(asset.src)) return null;
  const blob = await getStoredEditorialImage(asset.src);
  if (!blob || typeof URL?.createObjectURL !== 'function') return null;
  const src = URL.createObjectURL(blob);
  return { src, revoke: () => URL.revokeObjectURL(src) };
};

const resolveAsset = async (
  asset: EditorialAssetReference,
  objectUrls: Array<() => void>,
): Promise<EditorialAssetReference> => {
  const preview = await resolveEditorialAssetPreview(asset);
  if (!preview) {
    if (isEditorialLocalMediaSource(asset.src)) throw new Error('Uma imagem própria deste rascunho não está disponível neste dispositivo. Selecione-a novamente.');
    return asset;
  }
  objectUrls.push(preview.revoke);
  return { ...asset, src: preview.src };
};

export const resolveEditorialDraftMedia = async (
  draft: EditorialArticleDraft,
): Promise<{ draft: EditorialArticleDraft; revoke: () => void }> => {
  const revokers: Array<() => void> = [];
  const hero = { ...await resolveAsset(draft.hero, revokers), mode: draft.hero.mode };
  const blocks = await Promise.all(draft.blocks.map(async (block): Promise<EditorialBlock> => ({
    ...block,
    image: await resolveAsset(block.image, revokers),
  }))) as [EditorialBlock, EditorialBlock, EditorialBlock];
  const ogImage = draft.seo.og_image ? await resolveAsset(draft.seo.og_image, revokers) : undefined;
  return {
    draft: { ...draft, hero, blocks, seo: { ...draft.seo, ...(ogImage ? { og_image: ogImage } : {}) } },
    revoke: () => revokers.forEach((revoke) => revoke()),
  };
};
