import {
  ARTICLES_PREFIX,
  EDITORIAL_PUBLIC_PREFIX,
  EDITORIAL_STAGING_PREFIX,
  MAX_DECODE_PIXELS,
  MAX_STORED_BYTES,
  MAX_STORED_IMAGE_SIDE,
} from './constants';
import type { R2BucketLike } from './types';

export class InvalidMediaError extends Error {
  status = 415;

  constructor(message = 'Arquivo de imagem inválido.') {
    super(message);
    this.name = 'InvalidMediaError';
  }
}

export class MediaTooLargeError extends Error {
  status = 413;

  constructor() {
    super('Arquivo de imagem acima do limite permitido.');
    this.name = 'MediaTooLargeError';
  }
}

export type SupportedImageType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ImageDimensions {
  width: number;
  height: number;
}

const readAscii = (bytes: Uint8Array, offset: number, length: number): string =>
  String.fromCharCode(...bytes.slice(offset, offset + length));

const readUint32Le = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;

const readUint16Be = (bytes: Uint8Array, offset: number): number => (bytes[offset] << 8) | bytes[offset + 1];

const readUint24Le = (bytes: Uint8Array, offset: number): number =>
  bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);

const hasPngSignature = (bytes: Uint8Array): boolean =>
  bytes.length >= 24 &&
  readAscii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n' &&
  readAscii(bytes, 12, 4) === 'IHDR' &&
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(16) > 0 &&
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(20) > 0;

const hasJpegSignature = (bytes: Uint8Array): boolean => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

const hasWebpSignature = (bytes: Uint8Array): boolean =>
  bytes.length >= 16 &&
  readAscii(bytes, 0, 4) === 'RIFF' &&
  readAscii(bytes, 8, 4) === 'WEBP' &&
  readUint32Le(bytes, 4) + 8 <= bytes.length;

const validateDimensions = ({ width, height }: ImageDimensions): ImageDimensions => {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new InvalidMediaError('Dimensões de imagem inválidas.');
  }
  if (width > MAX_STORED_IMAGE_SIDE || height > MAX_STORED_IMAGE_SIDE || width * height > MAX_DECODE_PIXELS) {
    throw new InvalidMediaError('Dimensões de imagem acima do limite permitido.');
  }
  return { width, height };
};

const readPngDimensions = (bytes: Uint8Array): ImageDimensions => ({
  width: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(16),
  height: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(20),
});

const readJpegDimensions = (bytes: Uint8Array): ImageDimensions => {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset++];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;
    const segmentLength = readUint16Be(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof && offset + 7 < bytes.length) {
      return { width: readUint16Be(bytes, offset + 5), height: readUint16Be(bytes, offset + 3) };
    }
    offset += segmentLength;
  }
  throw new InvalidMediaError('JPEG sem dimensões legíveis.');
};

const readWebpDimensions = (bytes: Uint8Array): ImageDimensions => {
  if (bytes.length < 30) throw new InvalidMediaError('WebP incompleto.');
  const chunk = readAscii(bytes, 12, 4);
  if (chunk === 'VP8X') {
    return { width: readUint24Le(bytes, 24) + 1, height: readUint24Le(bytes, 27) + 1 };
  }
  if (chunk === 'VP8 ') {
    for (let offset = 20; offset + 7 < bytes.length; offset += 1) {
      if (bytes[offset] === 0x9d && bytes[offset + 1] === 0x01 && bytes[offset + 2] === 0x2a) {
        return { width: readUint16Le(bytes, offset + 3) & 0x3fff, height: readUint16Le(bytes, offset + 5) & 0x3fff };
      }
    }
  }
  if (chunk === 'VP8L' && bytes.length >= 26 && bytes[21] === 0x2f) {
    const bits = readUint32Le(bytes, 22);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  throw new InvalidMediaError('WebP sem dimensões legíveis.');
};

const readUint16Le = (bytes: Uint8Array, offset: number): number => bytes[offset] | (bytes[offset + 1] << 8);

export const readImageDimensions = (
  bytes: Uint8Array,
  contentType: SupportedImageType = detectImageType(bytes),
): ImageDimensions => {
  if (contentType === 'image/png') return validateDimensions(readPngDimensions(bytes));
  if (contentType === 'image/webp') return validateDimensions(readWebpDimensions(bytes));
  return validateDimensions(readJpegDimensions(bytes));
};

export const detectImageType = (bytes: Uint8Array): SupportedImageType => {
  if (hasJpegSignature(bytes)) return 'image/jpeg';
  if (hasPngSignature(bytes)) return 'image/png';
  if (hasWebpSignature(bytes)) return 'image/webp';
  throw new InvalidMediaError();
};

export const validateImageBytes = (bytes: Uint8Array): SupportedImageType => {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_STORED_BYTES) throw new MediaTooLargeError();
  const contentType = detectImageType(bytes);
  readImageDimensions(bytes, contentType);
  return contentType;
};

export const isSafeMediaKey = (key: string): boolean =>
  key.startsWith(ARTICLES_PREFIX) &&
  key.length > ARTICLES_PREFIX.length &&
  key.length <= 180 &&
  /^[A-Za-z0-9._/-]+$/.test(key) &&
  !key.includes('..') &&
  !key.includes('//') &&
  !key.endsWith('/');

const extensionForType = (contentType: SupportedImageType): string =>
  contentType === 'image/jpeg' ? 'jpg' : contentType === 'image/png' ? 'png' : 'webp';

export const makeArticleKey = (contentType: SupportedImageType = 'image/webp'): string =>
  `${ARTICLES_PREFIX}${crypto.randomUUID()}.${extensionForType(contentType)}`;

export const putArticleImage = async (
  bucket: R2BucketLike,
  bytes: Uint8Array,
  contentType: SupportedImageType,
): Promise<string> => {
  const key = makeArticleKey(contentType);
  if (await bucket.head(key)) throw new Error('Colisão inesperada de identificador.');

  const stored = await bucket.put(key, bytes, {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      purpose: 'article-image',
      visibility: 'public-authorized',
    },
  });
  if (stored === null) throw new Error('Falha ao armazenar a imagem.');
  return key;
};

export class EditorialMediaConflictError extends Error {
  status = 409;

  constructor(message = 'Ativo editorial em conflito.') {
    super(message);
    this.name = 'EditorialMediaConflictError';
  }
}

export class EditorialMediaNotFoundError extends Error {
  status = 404;

  constructor(message = 'Ativo editorial privado indisponível.') {
    super(message);
    this.name = 'EditorialMediaNotFoundError';
  }
}

const EDITORIAL_DRAFT_ID_PATTERN = /^[A-Za-z0-9-]{1,128}$/;
const EDITORIAL_STAGING_KEY_PATTERN = /^editorial\/staging\/([A-Za-z0-9-]{1,128})\/([a-f0-9]{64})\.webp$/;
const EDITORIAL_PUBLIC_KEY_PATTERN = /^artigos\/editorial\/([a-f0-9]{64})\.webp$/;

const sha256Hex = async (bytes: Uint8Array): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource)))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');

export const validateEditorialImageBytes = (bytes: Uint8Array): void => {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_STORED_BYTES) throw new MediaTooLargeError();
  if (detectImageType(bytes) !== 'image/webp') throw new InvalidMediaError('A imagem editorial deve ser WebP.');
  const dimensions = readImageDimensions(bytes, 'image/webp');
  if (dimensions.width !== 1200 || dimensions.height !== 800) {
    throw new InvalidMediaError('A imagem editorial deve medir 1200 × 800 pixels.');
  }
};

export const stageEditorialImage = async (
  bucket: R2BucketLike,
  draftId: string,
  bytes: Uint8Array,
): Promise<{ key: string; publicKey: string; created: boolean }> => {
  if (!EDITORIAL_DRAFT_ID_PATTERN.test(draftId)) throw new InvalidMediaError('Identificador editorial inválido.');
  validateEditorialImageBytes(bytes);
  const digest = await sha256Hex(bytes);
  const key = `${EDITORIAL_STAGING_PREFIX}${draftId}/${digest}.webp`;
  const publicKey = `${EDITORIAL_PUBLIC_PREFIX}${digest}.webp`;
  const existing = await bucket.head(key);
  if (existing) {
    if (existing.customMetadata?.visibility !== 'private-editorial' || existing.customMetadata?.sha256 !== digest) {
      throw new EditorialMediaConflictError('O ativo privado existente não corresponde ao conteúdo preparado.');
    }
    return { key, publicKey, created: false };
  }
  const stored = await bucket.put(key, bytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'private, no-store' },
    customMetadata: { visibility: 'private-editorial', purpose: 'editorial-stage', sha256: digest },
  });
  if (stored === null) throw new Error('Falha ao armazenar o ativo privado.');
  return { key, publicKey, created: true };
};

export const promoteEditorialImage = async (
  bucket: R2BucketLike,
  key: string,
  publicKey: string,
): Promise<{ created: boolean }> => {
  const stagingMatch = EDITORIAL_STAGING_KEY_PATTERN.exec(key);
  const publicMatch = EDITORIAL_PUBLIC_KEY_PATTERN.exec(publicKey);
  if (!stagingMatch || !publicMatch || stagingMatch[2] !== publicMatch[1]) {
    throw new InvalidMediaError('Destino editorial inválido.');
  }
  const digest = publicMatch[1];
  const existing = await bucket.head(publicKey);
  if (existing) {
    if (existing.customMetadata?.visibility !== 'public-authorized' || existing.customMetadata?.sha256 !== digest) {
      throw new EditorialMediaConflictError('A chave pública já pertence a outro ativo.');
    }
    return { created: false };
  }
  const staged = await bucket.get(key);
  if (!staged?.body || staged.customMetadata?.visibility !== 'private-editorial' || staged.customMetadata?.sha256 !== digest) {
    throw new EditorialMediaNotFoundError('Ativo privado indisponível para retomada.');
  }
  const bytes = new Uint8Array(await new Response(staged.body).arrayBuffer());
  validateEditorialImageBytes(bytes);
  if (await sha256Hex(bytes) !== digest) throw new EditorialMediaConflictError('O conteúdo do ativo privado foi alterado.');
  const stored = await bucket.put(publicKey, bytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
    customMetadata: { visibility: 'public-authorized', purpose: 'article-image', sha256: digest },
  });
  if (stored === null) throw new Error('Falha ao preparar o ativo para publicação.');
  return { created: true };
};
