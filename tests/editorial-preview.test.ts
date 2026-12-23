import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialEditorialDraft } from '../client/src/lib/editorialEditorModel';
import { formatEditorialHeroTitle } from '../client/src/lib/editorialHeroTitle';
import { buildEditorialPreviewPage, editorialPreviewRobots } from '../client/src/lib/editorialPreview';
import { LEGAL_AREA_CATALOG } from '../client/src/lib/legalCatalog';
import type { EditorialArticleDraft } from '../client/src/lib/editorialTypes';
import type { EditorialGrounding } from '../client/src/lib/editorialAiTypes';

const root = process.cwd();

const completeDraft = (): EditorialArticleDraft => {
  const draft = createInitialEditorialDraft('consumer');
  return {
    ...draft,
    title: 'Partilha de Imóvel Financiado Antes do Casamento',
    summary: 'Informações gerais sobre documentos e critérios que podem orientar a análise individualizada.',
    slug: 'partilha-imovel-financiado-antes-casamento',
    hero: { ...draft.hero, alt: 'Imagem editorial sintética sobre imóvel financiado' },
    blocks: draft.blocks.map((block, index) => ({
      ...block,
      subtitle: `Bloco editorial ${index + 1}`,
      text: 'Conteúdo editorial sintético suficiente para validar a pré-visualização integral do artigo.',
      image: { ...block.image, alt: `Imagem editorial sintética do bloco ${index + 1}` },
    })) as EditorialArticleDraft['blocks'],
    faq: [1, 2, 3, 4].map((index) => ({
      question: `Pergunta sintética ${index}`,
      answer: 'Resposta editorial sintética para homologação do acordeão de perguntas frequentes.',
    })),
    legacy_article_id: 'legacy-consumer-test',
    seo: {
      title: 'Partilha de Imóvel Financiado Antes do Casamento | Lodi Advocacia',
      description: 'Informações gerais sobre partilha e financiamento, sem conclusão automática sobre o caso concreto.',
      canonical_path: '/artigos/partilha-imovel-financiado-antes-casamento',
    },
  };
};

describe('S6-D-D — pré-visualização e renderização editorial', () => {
  it('usa a categoria digital no banner, breadcrumb e fontes do catálogo', () => {
    const draft = createInitialEditorialDraft('digital');
    const page = buildEditorialPreviewPage(draft);

    assert.equal(page.navigation?.parent.href, '/servicos/digital-cibernetico');
    assert.equal(page.relatedArticleCategory, 'Direito Digital e Cibernético');
    assert.equal(page.image.src, LEGAL_AREA_CATALOG.digital.banner.src);
    assert.equal(page.sources.length, LEGAL_AREA_CATALOG.digital.sourceIds.length);
    assert.equal(page.sections.length, 3);
    assert.equal(page.faq.length, 4);
  });

  it('adapta o rascunho ao LegalPageLayout sem criar um segundo template', () => {
    const draft = completeDraft();
    const page = buildEditorialPreviewPage(draft);

    assert.equal(page.kind, 'topic');
    assert.equal(page.dynamicTitle, true);
    assert.equal(page.title, draft.title);
    assert.equal(page.image.src, LEGAL_AREA_CATALOG.consumer.banner.src);
    assert.equal(page.sections.length, 3);
    assert.equal(page.sections.filter((section) => section.image).length, 3);
    assert.equal(page.sections[0].image?.alt, draft.blocks[0].image.alt);
    assert.equal(page.sections[1].image?.alt, draft.blocks[1].image.alt);
    assert.equal(page.sections[2].image?.alt, draft.blocks[2].image.alt);
    assert.equal(page.faq.length, 4);
    assert.equal(page.sources.length, 4);
    assert.equal(page.navigation?.parent.href, '/servicos/consumidor');
    assert.equal(page.relatedArticleCategory, 'Direito do Consumidor');
    assert.deepEqual(page.excludedRelatedArticleIds, ['legacy-consumer-test']);
    assert.equal(page.seo.canonicalPath, draft.seo.canonical_path);
    assert.equal(page.seo.robots, editorialPreviewRobots);
    assert.equal(page.heroTitleLines?.join(' '), draft.title);
    assert.equal(page.heroTitleNeedsShortTitle, false);
  });

  it('mantém imagens 3:2, fontes catalogadas e metadados da prévia', () => {
    const page = buildEditorialPreviewPage(completeDraft());

    assert.ok(page.sections.every((section) => section.image?.src.startsWith('/images/')));
    assert.equal(page.sources.every((source) => source.url.startsWith('https://')), true);
    assert.equal(page.seo.title.includes('Lodi Advocacia'), true);
    assert.equal(page.seo.description.length >= 20, true);
  });

  it('exibe somente referências efetivamente selecionadas para divulgação', () => {
    const grounding: EditorialGrounding = {
      id: 'receipt-sintetico', status: 'partial', area: 'consumer', theme: 'Tema sintético', expiresAt: Date.now() + 60_000,
      elapsedMs: 1200, sources: [{ source: 'fonte-sintetica', recovered: ['doc-1', 'doc-2'], limitations: ['Fonte indisponível'] }],
      references: { identification: ['F1'], 'block-1': ['F2'] }, disclosedReferenceIds: ['F1'],
      evidence: [
        { id: 'F1', documentId: 'doc-1', title: 'Documento oficial 1', issuer: 'Órgão oficial', nature: 'norma', number: '1', publishedAt: '2026-01-01', validity: null, situation: null, url: 'https://www.planalto.gov.br/ccivil_03/exemplo', consultedAt: '2026-12-18', locator: 'Art. 1º', excerpt: 'Trecho oficial selecionado.' },
        { id: 'F2', documentId: 'doc-2', title: 'Documento oficial 2', issuer: 'Órgão oficial', nature: 'orientacao', number: null, publishedAt: null, validity: null, situation: null, url: 'https://www.gov.br/mds/pt-br/exemplo', consultedAt: '2026-12-18', locator: 'Página 2', excerpt: 'Trecho não divulgado.' },
      ],
    };
    const page = buildEditorialPreviewPage(completeDraft(), grounding);
    assert.deepEqual(page.researchReferences?.map((reference) => reference.id), ['F1']);
    assert.equal(page.sources.length, 4);
    assert.equal(page.researchReferences?.[0].excerpt, 'Trecho oficial selecionado.');
  });

  it('agrupa trechos do mesmo documento sem misturar documentos de títulos semelhantes', () => {
    const grounding: EditorialGrounding = {
      id: 'receipt-grouping', status: 'complete', area: 'consumer', theme: 'Tema sintético', expiresAt: Date.now() + 60_000,
      elapsedMs: 900, sources: [], references: { identification: ['F1', 'F2', 'F3'] },
      disclosedReferenceIds: ['F1', 'F2', 'F3'],
      evidence: [
        { id: 'F1', documentId: 'doc-same', title: 'Título semelhante', issuer: 'Órgão oficial', nature: 'norma', number: '1', publishedAt: '2026-01-01', validity: null, situation: null, url: 'https://www.gov.br/orgaos/documento#art-1', consultedAt: '2026-12-18', locator: 'Art. 1º', excerpt: 'Primeiro trecho do mesmo documento.' },
        { id: 'F2', documentId: 'doc-same', title: 'Título semelhante', issuer: 'Órgão oficial', nature: 'norma', number: '1', publishedAt: '2026-01-01', validity: null, situation: null, url: 'https://www.gov.br/orgaos/documento', consultedAt: '2026-12-18', locator: 'Art. 2º', excerpt: 'Segundo trecho do mesmo documento.' },
        { id: 'F3', documentId: 'doc-distinct', title: 'Título semelhante', issuer: 'Órgão oficial', nature: 'norma', number: '2', publishedAt: '2026-02-01', validity: null, situation: null, url: 'https://www.gov.br/orgaos/outro-documento', consultedAt: '2026-12-18', locator: 'Art. 1º', excerpt: 'Trecho de documento distinto.' },
      ],
    };
    const page = buildEditorialPreviewPage(completeDraft(), grounding);
    assert.equal(page.researchReferences?.length, 2);
    assert.equal(page.researchReferences?.[0].snippets.length, 2);
    assert.deepEqual(page.researchReferences?.[0].snippets.map((snippet) => snippet.id), ['F1', 'F2']);
    assert.equal(page.researchReferences?.[1].snippets[0].id, 'F3');
    assert.equal(new Set(page.researchReferences?.map((reference) => reference.documentId)).size, 2);
  });

  it('mantém a seleção parcial dos trechos ao agrupar a divulgação', () => {
    const grounding: EditorialGrounding = {
      id: 'receipt-partial-grouping', status: 'partial', area: 'consumer', theme: 'Tema sintético', expiresAt: Date.now() + 60_000,
      elapsedMs: 900, sources: [], references: { identification: ['F1', 'F2'] }, disclosedReferenceIds: ['F2'],
      evidence: [
        { id: 'F1', documentId: 'doc-same', title: 'Documento oficial', issuer: 'Órgão oficial', nature: 'norma', number: '1', publishedAt: null, validity: null, situation: null, url: 'https://www.gov.br/orgaos/documento', consultedAt: '2026-12-18', locator: 'Art. 1º', excerpt: 'Trecho não selecionado.' },
        { id: 'F2', documentId: 'doc-same', title: 'Documento oficial', issuer: 'Órgão oficial', nature: 'norma', number: '1', publishedAt: null, validity: null, situation: null, url: 'https://www.gov.br/orgaos/documento', consultedAt: '2026-12-18', locator: 'Art. 2º', excerpt: 'Trecho selecionado.' },
      ],
    };
    const page = buildEditorialPreviewPage(completeDraft(), grounding);
    assert.equal(page.researchReferences?.length, 1);
    assert.deepEqual(page.researchReferences?.[0].snippets.map((snippet) => snippet.id), ['F2']);
  });

  it('mantém a apresentação administrativa das referências separada do catálogo', () => {
    const editor = fs.readFileSync(path.join(root, 'client/src/components/admin/EditorialEditor.tsx'), 'utf8');
    const layout = fs.readFileSync(path.join(root, 'client/src/components/legal/LegalPageLayout.tsx'), 'utf8');
    assert.match(editor, /Fundamentação jurídica/);
    assert.match(editor, /Selecionar para divulgação/);
    assert.match(editor, /Uma fonte oficial ficou temporariamente indisponível/);
    assert.match(editor, /Indisponibilidade de fontes/);
    assert.match(editor, /Limitações conhecidas da pesquisa/);
    assert.match(layout, /Referências jurídicas/);
    assert.match(layout, /A vinculação não substitui a revisão jurídica/);
  });

  it('formata títulos jurídicos conhecidos em até três linhas sem alterar o conteúdo', () => {
    const examples = [
      'Golpes do Pix',
      'Bloqueio de Conta Bancária',
      'Revisão de Financiamentos Bancários',
      'Partilha de Imóvel Financiado Antes do Casamento',
      'Assédio Moral no Ambiente de Trabalho',
    ];

    for (const title of examples) {
      const layout = formatEditorialHeroTitle(title);
      assert.ok(layout.lines.length >= 1 && layout.lines.length <= 3);
      assert.equal(layout.lines.join(' ').replace(/\s+/g, ' '), title);
      assert.ok(layout.lineUnits.every((units) => units > 0));
      assert.ok(Math.max(...layout.lineUnits) - Math.min(...layout.lineUnits) < 7);
    }
  });

  it('quebra sequências contínuas de 15, 30 e 42 caracteres sem truncamento', () => {
    for (const length of [15, 30, 42]) {
      const title = 'A'.repeat(length);
      const layout = formatEditorialHeroTitle(title);
      assert.ok(layout.lines.length <= 3);
      assert.equal(layout.lines.join(''), title);
      assert.equal(layout.lines.join('').length, length);
    }

    const wideAndNarrow = formatEditorialHeroTitle('WWWiiiMMMlll');
    assert.ok(wideAndNarrow.lines.length <= 3);
    assert.equal(wideAndNarrow.lines.join(''), 'WWWiiiMMMlll');
  });
});

test('S6-D-D — rota administrativa, proteção e retorno ao editor', () => {
  const app = fs.readFileSync(path.join(root, 'client/src/App.tsx'), 'utf8');
  const preview = fs.readFileSync(path.join(root, 'client/src/pages/EditorialPreviewPage.tsx'), 'utf8');
  const adapter = fs.readFileSync(path.join(root, 'client/src/lib/editorialPreview.ts'), 'utf8');
  const editor = fs.readFileSync(path.join(root, 'client/src/components/admin/EditorialEditor.tsx'), 'utf8');
  const layout = fs.readFileSync(path.join(root, 'client/src/components/legal/LegalPageLayout.tsx'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'client/src/components/legal/legal-page.css'), 'utf8');

  assert.match(app, /admin\/editorial\/preview\/:id/);
  assert.match(app, /ProtectedRoute component=\{EditorialPreviewPage\}/);
  assert.match(preview, /EDITORIAL_PANEL_ENABLED/);
  assert.match(preview, /editorial-preview-page__admin-shell/);
  assert.match(preview, /editorial-preview-page__admin-bar/);
  assert.match(adapter, /noindex,nofollow,noarchive/);
  assert.match(preview, /Voltar ao editor/);
  assert.match(preview, /LegalPageLayout/);
  assert.match(editor, /Pré-visualizar artigo/);
  assert.match(editor, /Salve o rascunho antes da prévia/);
  assert.match(preview, /draft=.*step=4/);
  assert.match(layout, /page\.seo\.robots/);
  assert.match(styles, /editorial-preview-page \.legal-page__hero/);
  assert.match(styles, /editorial-preview-page__admin-shell[\s\S]*padding-top: 6rem/);
  assert.match(styles, /editorial-preview-page \.legal-page > header[\s\S]*background: #09090b !important/);
  assert.match(styles, /editorial-preview-page__admin-bar[\s\S]*background: #09090b/);
  assert.match(styles, /editorial-preview-page__admin-bar-inner[\s\S]*width: min\(80rem, 100%\)/);
  assert.match(styles, /legal-page__hero-title-content--dynamic h1/);
  assert.match(styles, /container-type: inline-size/);
  assert.match(styles, /legal-page__hero-title-content--dynamic[\s\S]*inset: 0 35%/);
  assert.match(styles, /legal-page__hero-title-content--dynamic[\s\S]*transform: translateX\(3cqw\)/);
  assert.match(styles, /font-size: clamp\(1\.05rem, 5\.1cqw, 2\.95rem\)/);
  assert.match(editor, /formatEditorialHeroTitle/);
  assert.match(editor, /título curto específico para o banner/);
  assert.match(styles, /editorial-preview-page \.legal-page__split-copy[\s\S]*min-width: 0/);
  assert.match(styles, /editorial-preview-page \.legal-page__body p[\s\S]*overflow-wrap: anywhere/);
  assert.match(styles, /editorial-preview-page \.legal-page__body p[\s\S]*word-break: normal/);
  assert.match(styles, /editorial-preview-page \.legal-page__faq-list details p/);
  assert.doesNotMatch(styles, /editorial-preview-page \.legal-page__body[\s\S]*text-overflow: ellipsis/);
  assert.doesNotMatch(preview, /Gemma|Qwen|Bionic|llama\.cpp/);
});

describe('S6-D-E-FIX-02 — conteúdo textual extenso na prévia', () => {
  it('preserva subtítulos, palavras contínuas e URLs longas no adaptador', () => {
    const draft = completeDraft();
    const longSubtitle = 'SubtítuloSemEspaçosQueDevePermanecerInteiroNoConteúdoEditorialSemInvadirAImagemAdjacente';
    const longUrl = `https://example.test/${'segmento-sem-quebra-'.repeat(30)}`;
    draft.blocks[0].subtitle = longSubtitle;
    draft.blocks[0].text = `Orientação editorial com URL longa ${longUrl} para validar a expansão vertical do bloco sem rolagem horizontal.`;
    const page = buildEditorialPreviewPage(draft);

    assert.equal(page.sections[0].heading, longSubtitle);
    assert.match(page.sections[0].paragraphs[0], new RegExp(longUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(page.sections.length, 3);
    assert.equal(page.sections[0].image?.src.startsWith('/images/'), true);
  });
});
