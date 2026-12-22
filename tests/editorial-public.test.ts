import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialEditorialDraft } from '../client/src/lib/editorialEditorModel';
import { buildEditorialPublicationPage } from '../client/src/lib/editorialPreview';
import {
  hasAccessibleEditorialMedia, isVisibleEditorialPublication, loadPublicArticleCards,
  loadPublicEditorialArticle, mergePublicArticleCards, selectRelatedPublicArticles,
  selectVisibleEditorialPublications,
} from '../client/src/lib/editorialPublic';
import { getEditorialArticleRoute, resolveEditorialArticleDestination } from '../client/src/lib/editorialRouting';
import type { Article } from '../client/src/lib/articles';
import type { EditorialPublication } from '../client/src/lib/editorialTypes';

const time = { seconds: 1_735_689_600, nanoseconds: 0 };
const publication = (slug = 'artigo-sintetico'): EditorialPublication => {
  const draft = createInitialEditorialDraft('banking');
  return {
    schema_version: 1,
    title: 'Documentos bancários para análise', category_id: 'banking',
    summary: 'Informações iniciais para organizar documentos bancários e buscar orientação individual.',
    slug,
    hero: draft.hero,
    blocks: draft.blocks.map((block, index) => ({
      ...block, subtitle: `Bloco ${index + 1} do artigo`,
      text: 'Conteúdo fictício informativo para análise individual de documentos bancários.',
    })) as EditorialPublication['blocks'],
    faq: [{ question: 'Quais documentos podem ser úteis?', answer: 'Documentos disponíveis podem ser analisados conforme cada caso.' }],
    seo: { title: 'Documentos bancários | Lodi Advocacia', description: 'Informações gerais sobre organização de documentos bancários para análise individual.', canonical_path: `/artigos/${slug}` },
    status: 'published', source_draft_id: 'rascunho-ficticio', source_article_id: 'artigo-ficticio',
    publication_version: 2, published_at: time, reviewed_at: time, reviewed_by: 'admin-ficticio',
    legal_references: [{
      id: 'ref-1', documentId: 'norma-ficticia', title: 'Documento oficial sintético', issuer: 'Órgão público',
      url: 'https://www.planalto.gov.br/ccivil_03/teste', publishedAt: '2025-01-01',
      snippets: [{ locator: 'art. 1', excerpt: 'Trecho sintético selecionado.' }],
    }],
  };
};

const legacy = (): Article => ({
  id: 'vtkob30AbR7ZSAO8wqBm', user_id: 'admin-historico', title: 'Bloqueio de contas',
  description: 'Artigo histórico', category: 'Direito Bancário', date: '2024-01-01',
  button_text: 'Ler artigo', image_url: '/images/legal/topics/bancario/bloqueio-valores.webp',
});

describe('S6-D-G-D — leitura local de snapshots públicos', () => {
  it('aceita somente snapshot publicado, íntegro e com slug idêntico ao documento', async () => {
    const item = publication();
    assert.equal(isVisibleEditorialPublication(item, item.slug), true);
    assert.equal((await loadPublicEditorialArticle(true, item.slug, async () => item, async () => [], async () => true))?.slug, item.slug);
    assert.equal(isVisibleEditorialPublication(item, 'outro-slug'), false);
    assert.equal(isVisibleEditorialPublication({ ...item, status: 'archived' }, item.slug), false);
    assert.equal(isVisibleEditorialPublication({ ...item, status: 'draft' }, item.slug), false);
    assert.equal(isVisibleEditorialPublication({ ...item, blocks: item.blocks.slice(0, 2) }, item.slug), false);
  });

  it('mantém os quatro destinos históricos e evita colidir com ID, slug ou URL legada', () => {
    const item = publication();
    const historical = legacy();
    assert.equal(getEditorialArticleRoute(historical.id), '/servicos/bancario/bloqueio-de-contas');
    assert.equal(selectVisibleEditorialPublications([item, item], [historical]).length, 1);
    assert.equal(selectVisibleEditorialPublications([{ ...item, source_article_id: historical.id }], [historical]).length, 0);
    assert.equal(selectVisibleEditorialPublications([item], [{ ...historical, slug: item.slug }]).length, 0);
    assert.equal(selectVisibleEditorialPublications([item], [{ ...historical, url: `/artigos/${item.slug}` }]).length, 0);
    const cards = mergePublicArticleCards([historical], [item]);
    assert.equal(cards.length, 2);
    assert.equal(resolveEditorialArticleDestination(cards.find((card) => card.id === historical.id)!)?.href, '/servicos/bancario/bloqueio-de-contas');
    assert.deepEqual(resolveEditorialArticleDestination(cards.find((card) => card.id === `editorial:${item.slug}`)!), { href: `/artigos/${item.slug}`, external: false });
    assert.deepEqual(selectRelatedPublicArticles(cards, 'Direito Bancário', [], [], `/artigos/${item.slug}`).map((card) => card.id), [historical.id]);
  });

  it('não consulta snapshots com a flag desligada e rejeita slug ausente, inválido ou conflitante', async () => {
    const item = publication();
    const historical = legacy();
    let reads = 0;
    const read = async () => { reads++; return item; };
    assert.deepEqual(await loadPublicArticleCards(false, async () => [historical], async () => { reads++; return [item]; }), [historical]);
    assert.equal(await loadPublicEditorialArticle(false, item.slug, read, async () => []), null);
    assert.equal(await loadPublicEditorialArticle(true, '../admin', read, async () => []), null);
    assert.equal(reads, 0);
    assert.equal(await loadPublicEditorialArticle(true, item.slug, async () => null, async () => []), null);
    assert.equal(await loadPublicEditorialArticle(true, item.slug, read, async () => [{ ...historical, slug: item.slug }]), null);
    for (const value of [{ ...item, status: 'archived' }, { ...item, status: 'draft' }, { ...item, blocks: [] }]) {
      assert.equal(await loadPublicEditorialArticle(true, item.slug, async () => value, async () => []), null);
    }
  });

  it('não lista mídia própria ausente e preserva os artigos legados quando a leitura falha', async () => {
    const item = publication();
    item.blocks[0].image = { ...item.blocks[0].image, src: '/__editorial_media__/imagem-ficticia.webp' };
    assert.equal(await hasAccessibleEditorialMedia(item, async () => null), false);
    assert.equal(await hasAccessibleEditorialMedia(item, async () => new Blob(['imagem sintética'])), true);
    assert.equal((await loadPublicArticleCards(true, async () => [legacy()], async () => [item], async () => false)).length, 1);
    assert.equal(await loadPublicEditorialArticle(true, item.slug, async () => item, async () => [], async () => false), null);
    assert.equal((await loadPublicArticleCards(true, async () => [legacy()], async () => { throw new Error('Emulador indisponível'); })).length, 1);
  });

  it('reutiliza o layout jurídico com imagens, FAQ, referências escolhidas e SEO local', () => {
    const item = publication();
    const page = buildEditorialPublicationPage(item);
    assert.equal(page.slug, `artigos/${item.slug}`);
    assert.equal(page.sections.length, 3);
    assert.equal(page.sections[0].image?.alt, item.blocks[0].image.alt);
    assert.equal(page.faq.length, 1);
    assert.equal(page.researchReferences?.length, 1);
    assert.equal(page.researchReferences?.[0].snippets[0].excerpt, 'Trecho sintético selecionado.');
    assert.equal(page.sources.length > 0, true);
    assert.equal(page.navigation?.parent.href, '/servicos/bancario');
    assert.equal(page.seo.canonicalPath, `/artigos/${item.slug}`);
    assert.equal(page.seo.robots, 'noindex,nofollow');
    assert.equal(page.seo.socialImage, item.hero.src);
    assert.equal(page.eyebrow.includes('Prévia'), false);
    const localImage = publication();
    localImage.seo.og_image = { ...localImage.hero, src: '/__editorial_media__/imagem-ficticia.webp' };
    assert.equal(buildEditorialPublicationPage(localImage).seo.socialImage, page.image.src);
  });
});
