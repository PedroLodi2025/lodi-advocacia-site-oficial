import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialEditorialDraft } from '../client/src/lib/editorialEditorModel';
import { formatEditorialHeroTitle } from '../client/src/lib/editorialHeroTitle';
import { buildEditorialPreviewPage, editorialPreviewRobots } from '../client/src/lib/editorialPreview';
import { LEGAL_AREA_CATALOG } from '../client/src/lib/legalCatalog';
import type { EditorialArticleDraft } from '../client/src/lib/editorialTypes';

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
