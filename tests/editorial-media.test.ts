import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EDITORIAL_IMAGE_HEIGHT,
  EDITORIAL_IMAGE_WIDTH,
  EDITORIAL_LOCAL_MEDIA_PREFIX,
  createLocalEditorialAsset,
  getEditorialCropRect,
  getStoredEditorialImage,
  prepareEditorialImage,
  removeStoredEditorialImage,
  storeEditorialImage,
  suggestEditorialAltFromFilename,
} from '../client/src/lib/editorialMedia';

describe('S6-D-E — gestão local de imagens editoriais', () => {
  it('sugere texto alternativo factual a partir do nome do arquivo, sem descrever a imagem', () => {
    assert.equal(suggestEditorialAltFromFilename('documentos-familia_2026.png'), 'Nome do arquivo: documentos familia 2026');
    assert.equal(suggestEditorialAltFromFilename(''), 'Imagem própria selecionada pelo advogado');
  });

  it('calcula enquadramento central 3:2 sem deformar a imagem', () => {
    assert.deepEqual(getEditorialCropRect(2400, 1200), { x: 300, y: 0, width: 1800, height: 1200 });
    assert.deepEqual(getEditorialCropRect(1200, 2400), { x: 0, y: 800, width: 1200, height: 800 });
    assert.deepEqual(getEditorialCropRect(2400, 1200, { x: 0, y: 1 }), { x: 0, y: 0, width: 1800, height: 1200 });
  });

  it('cria referências estáveis locais sem Base64 ou URL temporária persistida', async () => {
    const asset = createLocalEditorialAsset('synthetic-editorial.webp', 'Imagem própria sintética para teste');
    assert.equal(asset.src, `${EDITORIAL_LOCAL_MEDIA_PREFIX}synthetic-editorial.webp`);
    assert.equal(asset.width, EDITORIAL_IMAGE_WIDTH);
    assert.equal(asset.height, EDITORIAL_IMAGE_HEIGHT);
    assert.equal(asset.watermarked, true);
    assert.equal(asset.src.startsWith('blob:'), false);
    assert.equal(asset.src.startsWith('data:'), false);

    const validWebpHeader = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x16, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58,
      0x0a, 0, 0, 0, 0, 0, 0, 0, 0xaf, 0x04, 0, 0x1f, 0x03, 0,
    ]);
    const stored = await storeEditorialImage(new Blob([validWebpHeader], { type: 'image/webp' }), 'documentos-familia.webp');
    assert.match(stored.src, new RegExp(`^${EDITORIAL_LOCAL_MEDIA_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[A-Za-z0-9-]+\\.webp$`));
    assert.equal(stored.fileName, 'documentos-familia.webp');
    assert.equal((await getStoredEditorialImage(stored.src))?.size, stored.size);
    await removeStoredEditorialImage(stored.src);
    assert.equal(await getStoredEditorialImage(stored.src), null);
  });

  it('rejeita conteúdo que não possui assinatura JPEG, PNG ou WebP', async () => {
    const invalid = new File([new TextEncoder().encode('<svg></svg>')], 'invalid.svg', { type: 'image/svg+xml' });
    await assert.rejects(() => prepareEditorialImage(invalid), /JPEG, PNG ou WebP/);
  });
});
