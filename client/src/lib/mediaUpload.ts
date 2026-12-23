import { auth } from '@/lib/firebase';
import { PRODUCTION_MEDIA_ORIGIN, requirePreviewOrigin } from './previewEnvironment';

export const MEDIA_INPUT_LIMIT_BYTES = 10 * 1024 * 1024;
export const MEDIA_OUTPUT_LIMIT_BYTES = 1 * 1024 * 1024;
export const MEDIA_MAX_OUTPUT_SIDE = 1600;
export const MEDIA_INITIAL_QUALITY = 0.8;
export const MEDIA_MAX_DECODE_PIXELS = 40_000_000;

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface PreparedArticleImage {
  blob: Blob;
  contentType: 'image/webp';
  dimensions: ImageDimensions;
}

export interface UploadedArticleImage {
  key: string;
  url: string;
  contentType: string;
  size: number;
  previewBlob: Blob;
}

export interface MediaUploadConfig {
  apiBaseUrl: string;
  enabled: boolean;
}

const getViteEnv = (): Record<string, string | undefined> => {
  if (typeof import.meta === 'undefined') return {};
  return (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env || {};
};

const configuredApiBaseUrl = getViteEnv().VITE_EDITORIAL_ENVIRONMENT === 'preview'
  ? requirePreviewOrigin(getViteEnv().VITE_MEDIA_API_URL, PRODUCTION_MEDIA_ORIGIN, 'VITE_MEDIA_API_URL')
  : (getViteEnv().VITE_MEDIA_API_URL || '').trim().replace(/\/$/, '');

export const mediaConfig: MediaUploadConfig = {
  apiBaseUrl: configuredApiBaseUrl,
  enabled: configuredApiBaseUrl.length > 0,
};

export type SupportedInputImage = 'image/jpeg' | 'image/png' | 'image/webp';

const readAscii = (bytes: Uint8Array, offset: number, length: number): string => {
  let result = '';
  for (let index = offset; index < offset + length && index < bytes.length; index += 1) {
    result += String.fromCharCode(bytes[index]);
  }
  return result;
};

const readUint16Be = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] << 8) | bytes[offset + 1];

const readUint32Be = (bytes: Uint8Array, offset: number): number =>
  ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;

const readUint24Le = (bytes: Uint8Array, offset: number): number =>
  bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);

export const detectInputImageType = (bytes: Uint8Array): SupportedInputImage => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 24 && readAscii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n' && readAscii(bytes, 12, 4) === 'IHDR') {
    return 'image/png';
  }
  if (bytes.length >= 16 && readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') {
    return 'image/webp';
  }
  throw new Error('Selecione uma imagem JPEG, PNG ou WebP válida.');
};

const validateDimensions = ({ width, height }: ImageDimensions): ImageDimensions => {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('Não foi possível identificar as dimensões da imagem.');
  }
  if (width * height > MEDIA_MAX_DECODE_PIXELS) {
    throw new Error('A imagem excede o limite seguro de dimensões para processamento.');
  }
  return { width, height };
};

const readPngDimensions = (bytes: Uint8Array): ImageDimensions => ({
  width: readUint32Be(bytes, 16),
  height: readUint32Be(bytes, 20),
});

const readWebpDimensions = (bytes: Uint8Array): ImageDimensions => {
  if (bytes.length < 30) throw new Error('WebP incompleto.');
  const chunk = readAscii(bytes, 12, 4);
  if (chunk === 'VP8X') {
    return { width: readUint24Le(bytes, 24) + 1, height: readUint24Le(bytes, 27) + 1 };
  }
  if (chunk === 'VP8 ') {
    const startCode = bytes.findIndex((value, index) => index >= 23 && value === 0x9d && bytes[index + 1] === 0x01 && bytes[index + 2] === 0x2a);
    if (startCode < 0 || startCode + 7 >= bytes.length) throw new Error('WebP VP8 incompleto.');
    return { width: readUint16Le(bytes, startCode + 3) & 0x3fff, height: readUint16Le(bytes, startCode + 5) & 0x3fff };
  }
  if (chunk === 'VP8L' && bytes.length >= 25 && bytes[21] === 0x2f) {
    const bits = readUint32Le(bytes, 22);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  throw new Error('Formato WebP não suportado para leitura segura.');
};

const readUint16Le = (bytes: Uint8Array, offset: number): number => bytes[offset] | (bytes[offset + 1] << 8);
const readUint32Le = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;

const readJpegDimensions = (bytes: Uint8Array): ImageDimensions => {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset++];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;
    const segmentLength = readUint16Be(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof && offset + 7 < bytes.length) {
      return { width: readUint16Be(bytes, offset + 5), height: readUint16Be(bytes, offset + 3) };
    }
    offset += segmentLength;
  }
  throw new Error('JPEG incompleto ou sem dimensões legíveis.');
};

export const readImageDimensions = (bytes: Uint8Array, type = detectInputImageType(bytes)): ImageDimensions => {
  if (type === 'image/png') return validateDimensions(readPngDimensions(bytes));
  if (type === 'image/webp') return validateDimensions(readWebpDimensions(bytes));
  return validateDimensions(readJpegDimensions(bytes));
};

const decodeImage = async (blob: Blob): Promise<{ image: ImageBitmap | HTMLImageElement; close: () => void }> => {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    return { image: bitmap, close: () => bitmap.close() };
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

const canvasToBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('O navegador não conseguiu gerar WebP.'))), 'image/webp', quality);
  });

export const prepareArticleImage = async (file: File): Promise<PreparedArticleImage> => {
  if (file.size <= 0) throw new Error('O arquivo está vazio.');
  if (file.size > MEDIA_INPUT_LIMIT_BYTES) throw new Error('A imagem original deve ter no máximo 10 MiB.');

  const bytes = new Uint8Array(await file.slice(0, Math.min(file.size, 1024 * 1024)).arrayBuffer());
  const type = detectInputImageType(bytes);
  const dimensions = readImageDimensions(bytes, type);
  const decoded = await decodeImage(file);
  const sourceWidth = 'naturalWidth' in decoded.image ? decoded.image.naturalWidth : decoded.image.width;
  const sourceHeight = 'naturalHeight' in decoded.image ? decoded.image.naturalHeight : decoded.image.height;
  const safeSource = validateDimensions({ width: sourceWidth, height: sourceHeight });
  const scale = Math.min(1, MEDIA_MAX_OUTPUT_SIDE / Math.max(safeSource.width, safeSource.height));
  const outputDimensions = {
    width: Math.max(1, Math.round(safeSource.width * scale)),
    height: Math.max(1, Math.round(safeSource.height * scale)),
  };

  try {
    const canvas = document.createElement('canvas');
    canvas.width = outputDimensions.width;
    canvas.height = outputDimensions.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('O navegador não disponibilizou o processamento de imagem.');
    context.drawImage(decoded.image, 0, 0, outputDimensions.width, outputDimensions.height);

    let quality = MEDIA_INITIAL_QUALITY;
    let output = await canvasToBlob(canvas, quality);
    while (output.size > MEDIA_OUTPUT_LIMIT_BYTES && quality > 0.45) {
      quality = Math.max(0.45, quality - 0.1);
      output = await canvasToBlob(canvas, quality);
    }
    if (output.size > MEDIA_OUTPUT_LIMIT_BYTES) {
      throw new Error('Não foi possível reduzir a imagem para 1 MiB mantendo um resultado válido.');
    }
    return { blob: output, contentType: 'image/webp', dimensions: outputDimensions };
  } finally {
    decoded.close();
  }
};

const assertUploadResponse = (payload: unknown): UploadedArticleImage => {
  if (!payload || typeof payload !== 'object') throw new Error('Resposta inválida do serviço de mídia.');
  const data = payload as Record<string, unknown>;
  if (typeof data.key !== 'string' || !/^artigos\/[A-Za-z0-9-]+\.webp$/.test(data.key)) throw new Error('Chave de mídia inválida.');
  const responseUrl = typeof data.url === 'string' ? data.url : '';
  const isSecureProductionUrl = /^https:\/\//.test(responseUrl);
  const isLocalDevelopmentUrl = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(responseUrl);
  if (!isSecureProductionUrl && !isLocalDevelopmentUrl) throw new Error('URL de mídia inválida.');
  if (typeof data.contentType !== 'string' || typeof data.size !== 'number') throw new Error('Metadados de mídia inválidos.');
  return { key: data.key, url: responseUrl, contentType: data.contentType, size: data.size, previewBlob: new Blob() };
};

export const uploadArticleImage = async (
  file: File,
  options: { fetchImpl?: typeof fetch; tokenProvider?: () => Promise<string | null> } = {},
): Promise<UploadedArticleImage> => {
  if (!mediaConfig.enabled) throw new Error('O gerenciamento de imagens ainda não está habilitado neste ambiente.');
  const prepared = await prepareArticleImage(file);
  const token = await (options.tokenProvider || (() => auth.currentUser?.getIdToken() || Promise.resolve(null)))();
  if (!token) throw new Error('Sua sessão administrativa expirou. Entre novamente.');

  const body = new FormData();
  body.append('file', prepared.blob, 'article.webp');
  const response = await (options.fetchImpl || fetch)(`${mediaConfig.apiBaseUrl}/v1/media/articles`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  if (!response.ok) {
    if (response.status === 413) throw new Error('A imagem excede o limite permitido.');
    if (response.status === 401 || response.status === 403) throw new Error('A sessão não está autorizada para enviar imagens.');
    throw new Error('Não foi possível armazenar a imagem.');
  }
  const result = assertUploadResponse(await response.json());
  return { ...result, previewBlob: prepared.blob };
};

export const preserveExternalImageUrl = (value: string): string => value.trim();
