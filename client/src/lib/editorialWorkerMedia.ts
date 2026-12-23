import { auth } from './firebase';
import { mediaConfig } from './mediaUpload';
import { getEditorialMediaKey } from './editorialMedia';
import {
  localEditorialMediaPreparation,
  verifyEditorialImageBytes,
  type EditorialMediaPreparation,
} from './editorialPublicationPackage';

export interface EditorialWorkerMediaOptions {
  apiBaseUrl: string;
  tokenProvider: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

const STAGING_KEY_SUFFIX = '/([a-f0-9]{64})\\.webp$';
const PUBLIC_KEY_PATTERN = /^artigos\/editorial\/([a-f0-9]{64})\.webp$/;

const messageForStatus = (status: number): string => {
  if (status === 401 || status === 403) return 'A sessão não está autorizada a publicar imagens editoriais.';
  if (status === 409) return 'O ativo editorial já existe com conteúdo diferente.';
  if (status === 404) return 'O ativo editorial privado não está disponível para retomada.';
  if (status === 413) return 'A imagem editorial excede o limite permitido pelo serviço de mídia.';
  if (status === 415) return 'A imagem editorial deve ser WebP 1200 × 800 dentro do limite de 1 MiB.';
  if (status === 429) return 'Muitas tentativas de envio de imagem. Aguarde e tente novamente.';
  return 'Não foi possível armazenar a imagem editorial no serviço de mídia.';
};

const assertStageResponse = (payload: unknown, draftId: string): { key: string; publicKey: string } => {
  const data = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  const keyPattern = new RegExp(`^editorial/staging/${draftId}${STAGING_KEY_SUFFIX}`);
  const keyMatch = typeof data.key === 'string' ? keyPattern.exec(data.key) : null;
  const publicMatch = typeof data.publicKey === 'string' ? PUBLIC_KEY_PATTERN.exec(data.publicKey) : null;
  if (!keyMatch || !publicMatch || keyMatch[1] !== publicMatch[1]) {
    throw new Error('Resposta inválida do estágio privado de mídia editorial.');
  }
  return { key: data.key as string, publicKey: data.publicKey as string };
};

const assertPromoteResponse = (payload: unknown, publicKey: string, apiBaseUrl: string): string => {
  const data = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  if (typeof data.url !== 'string') throw new Error('Resposta inválida da promoção de mídia editorial.');
  let url: URL;
  try {
    url = new URL(data.url);
  } catch {
    throw new Error('Resposta inválida da promoção de mídia editorial.');
  }
  if (url.username || url.password || url.search || url.hash || url.pathname !== `/v1/media/${publicKey}`) {
    throw new Error('Resposta inválida da promoção de mídia editorial.');
  }
  if (url.origin !== apiBaseUrl) throw new Error('Resposta de mídia fora do ambiente configurado.');
  return `${apiBaseUrl}/v1/media/${publicKey}`;
};

export const workerEditorialMediaPreparation = (options: EditorialWorkerMediaOptions): EditorialMediaPreparation => {
  const apiBaseUrl = options.apiBaseUrl.trim().replace(/\/$/, '');
  const fetchImpl = options.fetchImpl ?? fetch;
  if (!apiBaseUrl) throw new Error('O serviço de mídia não está configurado para imagens editoriais.');

  const send = async (path: string, init: RequestInit): Promise<unknown> => {
    const token = await options.tokenProvider();
    if (!token) throw new Error('Sua sessão administrativa expirou. Entre novamente.');
    const response = await fetchImpl(`${apiBaseUrl}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(messageForStatus(response.status));
    try {
      return await response.json();
    } catch {
      throw new Error('Resposta inválida do serviço de mídia editorial.');
    }
  };

  return {
    async stage(asset, draftId, blob) {
      if (!getEditorialMediaKey(asset.src) || asset.kind !== 'local' || asset.format !== 'webp' || !asset.watermarked) {
        throw new Error('Referência de imagem própria inválida.');
      }
      if (!/^[A-Za-z0-9-]{1,128}$/.test(draftId)) throw new Error('Identificador editorial inválido.');
      verifyEditorialImageBytes(new Uint8Array(await blob.arrayBuffer()));
      const form = new FormData();
      form.append('draftId', draftId);
      form.append('file', blob, 'editorial.webp');
      const payload = await send('/v1/media/editorial/staging', { method: 'POST', body: form });
      return assertStageResponse(payload, draftId);
    },
    async promote(key, publicKey) {
      const publicMatch = PUBLIC_KEY_PATTERN.exec(publicKey);
      const stagingPattern = new RegExp(`^editorial/staging/[A-Za-z0-9-]{1,128}${STAGING_KEY_SUFFIX}`);
      if (!stagingPattern.test(key)
        || !publicMatch || key.split('/').at(-1) !== publicKey.split('/').at(-1)) {
        throw new Error('Destino editorial inválido.');
      }
      const payload = await send('/v1/media/editorial/promote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, publicKey }),
      });
      return assertPromoteResponse(payload, publicKey, apiBaseUrl);
    },
  };
};

export const defaultEditorialMediaPreparation = (): EditorialMediaPreparation =>
  mediaConfig.enabled
    ? workerEditorialMediaPreparation({
        apiBaseUrl: mediaConfig.apiBaseUrl,
        tokenProvider: () => auth.currentUser?.getIdToken() ?? Promise.resolve(null),
      })
    : localEditorialMediaPreparation();
