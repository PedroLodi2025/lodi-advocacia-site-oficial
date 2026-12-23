import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  changeEditorialCategory,
  createInitialEditorialDraft,
  formatEditorialIssue,
  getEditorialCategoryImageIssues,
  getEditorialStepIssues,
  hydrateEditorialDraft,
  hydrateCatalogImageAlts,
  slugifyEditorialTitle,
} from '../client/src/lib/editorialEditorModel';
import {
  createEditorialDraft,
  createMemoryEditorialDraftStore,
  deleteEditorialDraft,
  getEditorialDraft,
  listEditorialPublications,
  publishEditorialDraft,
  updateEditorialDraft,
} from '../client/src/lib/editorialDrafts';
import { createLocalEditorialAsset, suggestEditorialAltFromFilename } from '../client/src/lib/editorialMedia';
import { LEGAL_AREA_CATALOG } from '../client/src/lib/legalCatalog';

const root = process.cwd();

const completeDraft = () => {
  const draft = createInitialEditorialDraft('consumer');
  const completed = {
    ...draft,
    title: 'Rascunho sintético de teste',
    summary: 'Informações gerais e sintéticas para validar o fluxo editorial local.',
    slug: 'rascunho-sintetico-de-teste',
    hero: { ...draft.hero, alt: 'Imagem editorial sintética de destaque' },
    blocks: draft.blocks.map((block, index) => ({
      ...block,
      subtitle: `Subtítulo sintético ${index + 1}`,
      text: 'Conteúdo editorial sintético suficiente para validar o rascunho.',
      image: { ...block.image, alt: `Imagem editorial sintética ${index + 1}` },
    })) as typeof draft.blocks,
    faq: draft.faq.map((_, index) => ({
      question: `Pergunta sintética ${index + 1}`,
      answer: 'Resposta editorial sintética para validar o item.',
    })),
    seo: {
      title: 'Rascunho sintético de teste | Lodi Advocacia',
      description: 'Informações gerais e sintéticas para validar o fluxo editorial local.',
      canonical_path: '/artigos/rascunho-sintetico-de-teste',
    },
  };
  return completed;
};

describe('S6-D-C — editor editorial manual', () => {
  it('gera slug permanente legível e mantém exatamente três blocos', () => {
    assert.equal(slugifyEditorialTitle('BPC/LOAS para Pessoas Autistas'), 'bpc-loas-para-pessoas-autistas');
    const draft = createInitialEditorialDraft('previdenciario');
    assert.equal(draft.blocks.length, 3);
    assert.equal(draft.faq.length, 4);
    assert.equal(draft.title, '');
    assert.equal(draft.summary, '');
    assert.equal(draft.hero.alt, LEGAL_AREA_CATALOG.previdenciario.editorialImages[0].alt);
    assert.equal(draft.blocks[0].text, '');
    assert.equal(draft.faq[0].question, '');
    assert.ok(getEditorialStepIssues(draft, 1).length > 0);
    assert.ok(getEditorialStepIssues(draft, 2).length > 0);
    assert.ok(getEditorialStepIssues(draft, 3).length > 0);
  });

  it('preserva conteúdo e imagens ao trocar de categoria, sinalizando incompatibilidades', () => {
    const banking = createInitialEditorialDraft('banking');
    const labor = changeEditorialCategory(banking, 'labor');
    assert.equal(labor.category_id, 'labor');
    assert.equal(labor.hero.src, banking.hero.src);
    assert.deepEqual(labor.blocks.map((block) => block.image.src), banking.blocks.map((block) => block.image.src));
    assert.equal(getEditorialCategoryImageIssues(labor).length, 4);
    assert.equal(labor.seo.og_image, undefined);
  });

  it('permite configurar FAQ e acusa a etapa que precisa de correção', () => {
    const draft = createInitialEditorialDraft();
    draft.faq = [];
    assert.deepEqual(getEditorialStepIssues(draft, 3), []);
    draft.blocks[1].text = '';
    assert.ok(getEditorialStepIssues(draft, 2).some(({ path }) => path === 'blocks[1].text'));
  });

  it('salva, recupera e atualiza rascunhos em adaptador isolado', async () => {
    const store = createMemoryEditorialDraftStore();
    const initial = completeDraft();
    const id = await createEditorialDraft(initial, store);
    const recovered = await getEditorialDraft(id, store);
    assert.equal(recovered?.title, initial.title);
    assert.equal(recovered?.category_id, 'consumer');

    const updated = { ...initial, title: 'Título revisado no rascunho', revision: 2 };
    await updateEditorialDraft(id, updated, store);
    const reread = await getEditorialDraft(id, store);
    assert.equal(reread?.title, 'Título revisado no rascunho');
    assert.equal(reread?.revision, 2);
  });

  it('exclui somente o rascunho autorizado e preserva os demais', async () => {
    const store = createMemoryEditorialDraftStore();
    const firstId = await createEditorialDraft(completeDraft(), store);
    const secondId = await createEditorialDraft({ ...completeDraft(), title: 'Segundo rascunho sintético' }, store);

    await deleteEditorialDraft(firstId, store);
    assert.equal(await getEditorialDraft(firstId, store), null);
    assert.equal((await getEditorialDraft(secondId, store))?.title, 'Segundo rascunho sintético');
  });

  it('aprova e publica localmente, controla revisão e impede duplicidade', async () => {
    const store = createMemoryEditorialDraftStore();
    const draft = completeDraft();
    const id = await createEditorialDraft(draft, store);

    const concurrent = await Promise.allSettled([
      publishEditorialDraft(id, 'admin-local', store),
      publishEditorialDraft(id, 'admin-local', store),
    ]);
    assert.equal(concurrent.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(concurrent.filter((result) => result.status === 'rejected').length, 1);
    const publication = (concurrent.find((result) => result.status === 'fulfilled') as PromiseFulfilledResult<Awaited<ReturnType<typeof publishEditorialDraft>>>).value;
    assert.equal(publication.status, 'published');
    assert.equal(publication.publication_version, 1);
    assert.equal((await getEditorialDraft(id, store))?.status, 'review');
    assert.equal((await listEditorialPublications(store)).length, 1);
    await assert.rejects(() => publishEditorialDraft(id, 'admin-local', store), /já foi publicada/);

    const revision = { ...draft, revision: 2, status: 'review' as const };
    await updateEditorialDraft(id, revision, store);
    const updatedPublication = await publishEditorialDraft(id, 'admin-local', store);
    assert.equal(updatedPublication.publication_version, 2);
    await assert.rejects(() => deleteEditorialDraft(id, store), /publicação/);
  });

  it('recupera texto alternativo do catálogo ao reabrir rascunho legado incompleto', () => {
    const legacyDraft = completeDraft();
    legacyDraft.hero.alt = '';
    const hydrated = hydrateEditorialDraft(legacyDraft);
    assert.equal(hydrated.hero.alt, LEGAL_AREA_CATALOG.consumer.editorialImages[0].alt);
    assert.equal(getEditorialStepIssues(hydrated, 1).some(({ path }) => path === 'hero.alt'), false);
    assert.equal(
      formatEditorialIssue({ path: 'hero.alt', message: 'deve ser texto entre 5 e 300 caracteres' }),
      'Imagem de destaque: deve ser texto entre 5 e 300 caracteres',
    );
  });

  it('preenche ALT dos três blocos pelo ativo efetivo e preserva ALT manual válido', () => {
    const draft = createInitialEditorialDraft('previdenciario');
    assert.deepEqual(draft.blocks.map((block) => block.image.alt), LEGAL_AREA_CATALOG.previdenciario.editorialImages.map((image) => image.alt));
    const incomplete = {
      ...draft,
      hero: { ...draft.hero, alt: '' },
      blocks: draft.blocks.map((block, index) => ({ ...block, image: { ...block.image, alt: index === 0 ? 'Descrição manual revisada pelo advogado' : '' } })) as typeof draft.blocks,
    };
    const hydrated = hydrateCatalogImageAlts(incomplete);
    assert.equal(hydrated.hero.alt, LEGAL_AREA_CATALOG.previdenciario.editorialImages[0].alt);
    assert.equal(hydrated.blocks[0].image.alt, 'Descrição manual revisada pelo advogado');
    assert.equal(hydrated.blocks[1].image.alt, LEGAL_AREA_CATALOG.previdenciario.editorialImages[1].alt);
    assert.equal(hydrateEditorialDraft(incomplete).blocks[2].image.alt, LEGAL_AREA_CATALOG.previdenciario.editorialImages[2].alt);
  });

  it('aceita imagem própria com sugestão editável e preserva o ALT durante a troca de categoria', () => {
    const draft = completeDraft();
    const alt = suggestEditorialAltFromFilename('partilha-imovel.webp');
    const withOwnHero = {
      ...draft,
      hero: { ...createLocalEditorialAsset('partilha-imovel.webp', alt), mode: 'editorial-image' as const },
    };
    assert.equal(withOwnHero.hero.alt, 'Nome do arquivo: partilha imovel');
    assert.equal(getEditorialCategoryImageIssues(withOwnHero).length, 0);
    const changed = changeEditorialCategory(withOwnHero, 'family');
    assert.equal(changed.hero.alt, alt);
    assert.equal(getEditorialStepIssues(changed, 1).some(({ path }) => path === 'hero.alt'), false);
  });

  it('mantém validação e mensagens em português para o ALT da imagem de destaque e dos três blocos', () => {
    const draft = completeDraft();
    draft.hero.alt = '';
    draft.blocks = draft.blocks.map((block) => ({ ...block, image: { ...block.image, alt: '' } })) as typeof draft.blocks;
    const issues = getEditorialStepIssues(draft, 1);
    assert.ok(issues.some(({ path }) => path === 'hero.alt'));
    assert.equal(formatEditorialIssue({ path: 'hero.alt', message: 'deve ser texto entre 5 e 300 caracteres' }), 'Imagem de destaque: deve ser texto entre 5 e 300 caracteres');
    assert.equal(getEditorialStepIssues(draft, 2).filter(({ path }) => path.endsWith('.image.alt')).length, 3);
  });

  it('mantém o editor oculto por padrão e preserva o CRUD legado do painel', () => {
    const panel = fs.readFileSync(path.join(root, 'client/src/pages/AdminPanel.tsx'), 'utf8');
    const flag = fs.readFileSync(path.join(root, 'client/src/lib/editorialFeatureFlag.ts'), 'utf8');
    const editor = fs.readFileSync(path.join(root, 'client/src/components/admin/EditorialEditor.tsx'), 'utf8');
    const media = fs.readFileSync(path.join(root, 'client/src/lib/editorialMedia.ts'), 'utf8');
    const firebase = fs.readFileSync(path.join(root, 'client/src/lib/firebase.ts'), 'utf8');

    assert.match(flag, /VITE_EDITORIAL_PANEL_ENABLED/);
    assert.match(flag, /=== 'true'/);
    assert.match(flag, /VITE_EDITORIAL_DRAFTS_MODE/);
    assert.match(firebase, /EDITORIAL_DRAFTS_MODE/);
    assert.match(firebase, /connectAuthEmulator/);
    assert.match(firebase, /connectFirestoreEmulator/);
    assert.match(panel, /EDITORIAL_PANEL_ENABLED/);
    assert.match(panel, /getArticles|createArticle|updateArticle|deleteArticle/);
    assert.match(panel, /user\.role !== 'admin'/);
    assert.match(editor, /Salvar rascunho/);
    assert.match(editor, /Aprovar e publicar/);
    assert.match(editor, /editorial-draft-card-actions/);
    assert.match(editor, /overflow-wrap:anywhere/);
    const editorStyles = fs.readFileSync(path.join(root, 'client/src/components/admin/editorial-editor.css'), 'utf8');
    assert.match(editorStyles, /grid-template-columns: minmax\(0, 1fr\) auto/);
    assert.match(editorStyles, /column-gap: 0\.75rem/);
    assert.match(editorStyles, /max-width: 24rem/);
    assert.match(editor, /Artigos editoriais/);
    assert.match(editor, /Rascunhos/);
    assert.match(editor, /Publicado em homologação/);
    assert.match(editor, /Excluir rascunho/);
    assert.match(editor, /Tem certeza de que deseja excluir este rascunho/);
    assert.match(editor, /Não poderá ser desfeita|não poderá ser desfeita/);
    assert.match(editor, /deleteEditorialDraft/);
    assert.match(editor, /publishEditorialDraft/);
    assert.match(editor, /archiveEditorialPublication/);
    assert.match(editor, /Arquivar artigo/);
    assert.match(editor, /Firebase de produção/);
    assert.match(editor, /Firebase de homologação/);
    assert.match(editor, /Publicação habilitada somente neste preview; não altera o site oficial/);
    assert.match(editor, /A aprovação cria uma publicação somente neste preview protegido\. O site oficial não será alterado/);
    assert.match(editor, /Aprovar e publicar no preview/);
    assert.match(editor, /Artigo publicado no preview/);
    assert.match(editor, /está disponível somente no preview protegido/);
    assert.match(editor, /Indexação desativada; dados e mídia permanecem isolados da produção/);
    assert.match(editor, /Nenhuma alteração pública/);
    assert.match(editor, /Lodi Editorial — Agente Editorial Jurídico/);
    assert.match(editor, /prepareEditorialImage/);
    assert.match(editor, /listStoredEditorialImages/);
    assert.match(editor, /Ajustar enquadramento/);
    assert.match(editor, /Remover imagem própria/);
    assert.match(editor, /editor-hero-alt/);
    assert.match(editor, /Texto alternativo da imagem/);
    assert.match(editor, /suggestEditorialAltFromFilename/);
    assert.match(media, /EDITORIAL_LOCAL_MEDIA_PREFIX/);
    assert.match(media, /EDITORIAL_WATERMARK_SOURCE/);
    assert.doesNotMatch(media, /btoa|data:image/);
    assert.doesNotMatch(editor, /Gemma|Qwen|Bionic|llama\.cpp/);
    assert.match(editor, /assistantEnabled = import\.meta\.env\.DEV && EDITORIAL_AI_LOCAL_ENABLED && Boolean\(user\?\.isAdmin\)/);
    assert.match(editor, /\{assistantEnabled && <EditorialAiAvailability/);
    assert.match(editor, /Sugerir área/);
    assert.match(editor, /Alterar área jurídica\?/);
    assert.match(editor, /editorial-assistant-menu/);
    assert.match(editor, /Editar com assistente/);
    assert.match(editor, /ChevronDown/);
    assert.match(editor, /Gere novamente/);
    assert.match(editor, /aria-describedby=\{`assistant-tooltip-\$\{target\}`\}/);
    assert.match(editor, /AutoResizeTextarea/);
    assert.match(editor, /Fontes oficiais recomendadas/);
    assert.match(editor, /não constituem resultado de pesquisa automatizada/);
    assert.match(editor, /EditorialConfirmationModal/);
    assert.match(editor, /Substituir conteúdo do artigo\?/);
    assert.match(editor, /Os textos atuais serão substituídos pelo conteúdo gerado/);
    assert.match(editor, /Substituir conteúdo/);
    assert.doesNotMatch(editor, /window\.confirm\('Substituir os textos preenchidos/);
    assert.doesNotMatch(editor, /Fontes oficiais automáticas/);
    assert.doesNotMatch(editor, /button[^>]*>[^<]*Agendar/i);
  });
});
test('S6-D-C — o editor não modifica a coleção pública legada', () => {
  const drafts = fs.readFileSync(path.join(root, 'client/src/lib/editorialDrafts.ts'), 'utf8');
  assert.match(drafts, /editorial_articles/);
  assert.doesNotMatch(drafts, /collection\(db, ['"]articles['"]\)/);
  assert.doesNotMatch(drafts, /upload|mediaUpload|R2/i);
});
