import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createLocalEditorialAsset } from '../client/src/lib/editorialMedia';
import { storeEditorialImage } from '../client/src/lib/editorialMedia';
import { getEditorialDraftStore } from '../client/src/lib/editorialDrafts';
import { prepareEditorialPublication, r2EditorialMediaPreparation, selectedLegalReferences } from '../client/src/lib/editorialPublicationPackage';
import type { EditorialResearchReceipt } from '../client/src/lib/editorialResearchReceipt';
import type { EditorialArticleDraft } from '../client/src/lib/editorialTypes';
import { handleRequest } from '../worker/src/index';
import type { R2BucketLike, R2ObjectLike } from '../worker/src/types';

const time = { seconds: 1_735_689_600, nanoseconds: 0 };
const image = createLocalEditorialAsset('ficticia.webp', 'Imagem sintética para homologação editorial');
const catalogImage = { ...image, src: '/images/legal/topics/bancario/bloqueio-valores.webp' };
const webp = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x16, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58,
  0x0a, 0, 0, 0, 0, 0, 0, 0, 0xaf, 0x04, 0, 0x1f, 0x03, 0,
]);
const draft = (): EditorialArticleDraft => ({
  schema_version: 1, title: 'Documentos em contas bancárias', category_id: 'banking',
  summary: 'Informações iniciais para organizar documentos bancários em uma situação fictícia.',
  slug: 'documentos-contas-bancarias', hero: { ...catalogImage, mode: 'category-banner' },
  blocks: [
    { subtitle: 'Análise inicial', text: 'A avaliação considera as informações e os documentos disponíveis em cada situação.', image },
    { subtitle: 'Documentação', text: 'Extratos e comunicações podem ajudar a entender os acontecimentos do caso concreto.', image },
    { subtitle: 'Avaliação individual', text: 'Um profissional pode examinar o contexto e orientar os próximos passos possíveis.', image: catalogImage },
  ],
  faq: [{ question: 'Quais documentos guardar?', answer: 'Organize os documentos disponíveis para análise individual.' }],
  seo: { title: 'Documentos bancários | Lodi Advocacia', description: 'Informações iniciais sobre documentos bancários e análise individual.', canonical_path: '/artigos/documentos-contas-bancarias' },
  status: 'review', revision: 2, created_at: time, updated_at: time, reviewed_at: time, reviewed_by: 'admin-ficticio',
});

class FakeBucket implements R2BucketLike {
  data = new Map<string, { bytes: Uint8Array; metadata: R2ObjectLike }>();
  writes = 0;
  failPublic = false;
  async head(key: string) { return this.data.get(key)?.metadata ?? null; }
  async get(key: string) {
    const stored = this.data.get(key);
    return stored ? { ...stored.metadata, body: new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(stored.bytes); controller.close(); } }) } : null;
  }
  async put(key: string, value: Uint8Array | ArrayBuffer, options?: { httpMetadata?: { contentType?: string; cacheControl?: string }; customMetadata?: Record<string, string> }) {
    if (this.failPublic && key.startsWith('artigos/')) throw new Error('Falha local simulada');
    this.writes++;
    this.data.set(key, { bytes: new Uint8Array(value), metadata: { httpMetadata: options?.httpMetadata, customMetadata: options?.customMetadata } });
    return this.head(key);
  }
}

const receipt = (): EditorialResearchReceipt => ({
  key: 'sintetico', owner: 'admin-ficticio', draftId: 'draft-ficticio', revision: 2, savedAt: '2025-01-01', generatedFieldHashes: {}, reviewState: {},
  grounding: {
    id: 'pesquisa-ficticia', status: 'complete', area: 'banking', expiresAt: Date.now() + 60_000, elapsedMs: 1,
    sources: [], references: { block1: ['ref-1', 'ref-2'] }, disclosedReferenceIds: ['ref-1'],
    evidence: [
      { id: 'ref-1', documentId: 'lei-ficticia', title: 'Documento oficial sintético', issuer: 'Órgão fictício', nature: 'norma', number: null, publishedAt: '2025-01-01', validity: null, situation: null, url: 'https://www.planalto.gov.br/ccivil_03/teste', consultedAt: '2025-01-01', locator: 'art. 1', excerpt: 'Trecho sintético de teste.' },
      { id: 'ref-2', documentId: 'outra-lei', title: 'Outra referência', issuer: 'Órgão fictício', nature: 'norma', number: null, publishedAt: null, validity: null, situation: null, url: 'https://www.planalto.gov.br/ccivil_03/outro', consultedAt: '2025-01-01', locator: 'art. 2', excerpt: 'Outro trecho sintético.' },
    ],
  },
});

describe('S6-D-G-C — preparação local de mídia e referências', () => {
  it('aceita mídia durável no host exato do preview isolado', async () => {
    const bucket = new FakeBucket();
    const article = draft();
    let committed = false;
    const prepared = await prepareEditorialPublication(
      'draft-ficticio', article, 'admin-ficticio', null,
      r2EditorialMediaPreparation(bucket, 'https://editorial-preview.lodi-advocacia.pages.dev'),
      async () => { committed = true; },
      async () => new Blob([webp], { type: 'image/webp' }),
    );
    assert.equal(committed, true);
    assert.match(prepared.blocks[0].image.src, /^https:\/\/editorial-preview\.lodi-advocacia\.pages\.dev\/v1\/media\/artigos\/editorial\/[0-9a-f]{64}\.webp$/);
    assert.equal(prepared.blocks[0].image.kind, 'r2');
  });

  it('prepara imagem própria em estágio privado, retoma após falha e não duplica objetos', async () => {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
    const bucket = new FakeBucket();
    const media = r2EditorialMediaPreparation(bucket);
    const article = draft();
    let committed = 0;
    const run = () => prepareEditorialPublication('draft-ficticio', article, 'admin-ficticio', receipt(), media,
      async (snapshot) => { committed++; assert.equal(snapshot.legal_references.length, 1); },
      async () => new Blob([webp], { type: 'image/webp' }));
    bucket.failPublic = true;
    await assert.rejects(run, /Falha local simulada/);
    assert.equal(committed, 0);
    assert.equal(bucket.data.size, 1);
    const stageKey = [...bucket.data.keys()][0];
    assert.equal(bucket.data.get(stageKey)?.metadata.customMetadata?.visibility, 'private-editorial');
    const denied = await handleRequest(new Request(`https://media.lodiadvocacia.com.br/v1/media/${stageKey}`), { MEDIA_API_ENABLED: 'true', MEDIA_BUCKET: bucket });
    assert.equal(denied.status, 400);
    bucket.failPublic = false;
    const result = await run();
    assert.equal(committed, 1);
    assert.equal(result.blocks[0].image.src, result.blocks[1].image.src);
    assert.equal(result.blocks[2].image.src, catalogImage.src);
    assert.equal(result.legal_references[0].title, 'Documento oficial sintético');
    assert.equal(result.legal_references.some(reference => reference.documentId === 'outra-lei'), false);
    assert.equal(bucket.data.size, 2);
    const writes = bucket.writes;
    await run();
    assert.equal(bucket.writes, writes);
    assert.equal(article.blocks[0].image.src, image.src);
  });

  it('preserva rascunho e catálogo quando mídia está ausente ou inválida', async () => {
    const bucket = new FakeBucket();
    const article = draft();
    const media = r2EditorialMediaPreparation(bucket);
    let committed = false;
    await assert.rejects(prepareEditorialPublication('draft-ficticio', article, 'admin-ficticio', null, media, async () => { committed = true; }, async () => null), /indisponível/);
    await assert.rejects(prepareEditorialPublication('draft-ficticio', article, 'admin-ficticio', null, media, async () => { committed = true; }, async () => new Blob(['inválido'], { type: 'image/webp' })));
    assert.equal(committed, false);
    assert.equal(bucket.data.size, 0);
    assert.equal(article.blocks[2].image.src, catalogImage.src);
  });

  it('recusa divulgação de referência externa e preserva seleção explícita', () => {
    const article = draft();
    assert.equal(selectedLegalReferences(receipt(), article).length, 1);
    const modified = receipt();
    modified.grounding.evidence[0].url = 'https://exemplo.invalid/documento';
    assert.throws(() => selectedLegalReferences(modified, article));
    modified.grounding.disclosedReferenceIds = [];
    assert.deepEqual(selectedLegalReferences(modified, article), []);
    delete modified.grounding.disclosedReferenceIds;
    assert.deepEqual(selectedLegalReferences(modified, article), []);
  });

  it('retoma após falha de gravação do snapshot sem apagar ativo compartilhado', async () => {
    const bucket = new FakeBucket();
    const media = r2EditorialMediaPreparation(bucket);
    const article = draft();
    let attempts = 0;
    const run = () => prepareEditorialPublication('draft-ficticio', article, 'admin-ficticio', null, media,
      async () => { if (++attempts === 1) throw new Error('Firestore indisponível'); },
      async () => new Blob([webp], { type: 'image/webp' }));
    await assert.rejects(run, /Firestore indisponível/);
    const writes = bucket.writes;
    const snapshot = await run();
    assert.equal(bucket.writes, writes);
    assert.equal(bucket.data.size, 2);
    assert.equal(snapshot.legal_references.length, 0);
    assert.equal(article.blocks[0].image.src, image.src);
  });

  it('prepara imagens do catálogo sem upload e rejeita recibo de outro artigo', async () => {
    const bucket = new FakeBucket();
    const article = draft();
    article.blocks[0].image = catalogImage;
    article.blocks[1].image = catalogImage;
    let committed = false;
    const prepared = await prepareEditorialPublication('draft-ficticio', article, 'admin-ficticio', receipt(), r2EditorialMediaPreparation(bucket),
      async () => { committed = true; }, async () => { throw new Error('Não deve carregar imagem local'); });
    assert.equal(committed, true);
    assert.equal(bucket.data.size, 0);
    assert.equal(prepared.legal_references.length, 1);
    const wrongReceipt = receipt();
    wrongReceipt.draftId = 'outro-rascunho';
    await assert.rejects(prepareEditorialPublication('draft-ficticio', article, 'admin-ficticio', wrongReceipt, r2EditorialMediaPreparation(bucket),
      async () => { throw new Error('Não deve publicar'); }), /nova conferência/);
  });

  it('integra aprovação local ao snapshot com imagem própria e referência selecionada', async () => {
    const stored = await storeEditorialImage(new Blob([webp], { type: 'image/webp' }));
    const article = draft();
    article.slug = `artigo-local-${Date.now()}`;
    article.seo.canonical_path = `/artigos/${article.slug}`;
    article.blocks[0].image = { ...image, src: stored.src };
    article.blocks[1].image = { ...image, src: stored.src };
    const store = getEditorialDraftStore('memory');
    const id = await store.create(article);
    const oldReceipt = receipt();
    oldReceipt.draftId = 'outro-rascunho';
    await assert.rejects(store.publish(id, 'admin-ficticio', { receipt: oldReceipt }), /nova conferência/);
    assert.equal((await store.get(id))?.status, 'review');
    assert.equal(await store.getPublication(article.slug), null);
    const selected = receipt();
    selected.draftId = id;
    const publication = await store.publish(id, 'admin-ficticio', { receipt: selected });
    assert.equal(publication.status, 'published');
    assert.equal(publication.blocks[0].image.src, stored.src);
    assert.equal(publication.legal_references?.length, 1);
    assert.equal((await store.getPublication(article.slug))?.legal_references?.[0].documentId, 'lei-ficticia');
    await assert.rejects(store.publish(id, 'admin-ficticio', { receipt: selected }), /já foi publicada/);
    assert.equal((await store.listPublications()).filter(item => item.slug === article.slug).length, 1);
  });

  it('impede publicação se a revisão mudar durante a preparação local', async () => {
    const article = draft();
    article.slug = `concorrente-${Date.now()}`;
    article.seo.canonical_path = `/artigos/${article.slug}`;
    const store = getEditorialDraftStore('memory');
    const id = await store.create(article);
    const media = {
      async stage() { return { key: 'chave', publicKey: 'chave' }; },
      async promote() {
        const current = await store.get(id);
        await store.update(id, { ...current!, revision: 3 });
        return image.src;
      },
    };
    const stored = await storeEditorialImage(new Blob([webp], { type: 'image/webp' }));
    await store.update(id, { ...article, blocks: article.blocks.map((block, index) => index < 2 ? { ...block, image: { ...image, src: stored.src } } : block) as EditorialArticleDraft['blocks'] });
    await assert.rejects(store.publish(id, 'admin-ficticio', { media }), /revisão foi alterada/);
    assert.equal(await store.getPublication(article.slug), null);
    assert.equal((await store.get(id))?.revision, 3);
  });
});
