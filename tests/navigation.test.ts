import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  editorialArticleRoutes,
  getEditorialArticleRoute,
  resolveEditorialArticleDestination,
} from '../client/src/lib/editorialRouting';
import {
  autisticBpcPage,
  bankingAccountBlockPage,
  financingReviewPage,
  workplaceHarassmentPage,
} from '../client/src/lib/legalPages';

const root = process.cwd();

describe('S6-C4-NAV-FIX — navegação editorial e institucional', () => {
  it('mapeia os quatro artigos reais pelos IDs estáveis do Firestore', () => {
    assert.deepEqual(editorialArticleRoutes, {
      vtkob30AbR7ZSAO8wqBm: '/servicos/bancario/bloqueio-de-contas',
      '3hcYTFbdztOQqyOkvfKB': '/servicos/trabalhista/assedio-moral',
      PYZUPSRm5buz8dwT84kN: '/servicos/consumidor/revisao-de-financiamentos',
      NJhnkTifh4PVWxuMzEhT: '/servicos/previdenciario/bpc-loas-autismo',
    });

    assert.equal(getEditorialArticleRoute('vtkob30AbR7ZSAO8wqBm'), '/servicos/bancario/bloqueio-de-contas');
    assert.equal(getEditorialArticleRoute('3hcYTFbdztOQqyOkvfKB'), '/servicos/trabalhista/assedio-moral');
    assert.equal(getEditorialArticleRoute('PYZUPSRm5buz8dwT84kN'), '/servicos/consumidor/revisao-de-financiamentos');
    assert.equal(getEditorialArticleRoute('NJhnkTifh4PVWxuMzEhT'), '/servicos/previdenciario/bpc-loas-autismo');
    assert.equal(getEditorialArticleRoute('unknown-article'), undefined);
    assert.deepEqual(
      resolveEditorialArticleDestination({ id: 'vtkob30AbR7ZSAO8wqBm', url: 'https://bancos.lodiadvocacia.com.br/' }),
      { href: '/servicos/bancario/bloqueio-de-contas', external: false },
    );
    assert.equal(
      resolveEditorialArticleDestination({ id: 'unknown-article', url: 'https://bancos.lodiadvocacia.com.br/' }),
      undefined,
    );
  });

  it('usa somente destinos internos temáticos para os quatro cards reais', () => {
    const thematicRoutes = [
      bankingAccountBlockPage.slug,
      workplaceHarassmentPage.slug,
      financingReviewPage.slug,
      autisticBpcPage.slug,
    ].map((slug) => `/${slug}`);

    assert.deepEqual(Object.values(editorialArticleRoutes).sort(), thematicRoutes.sort());
    assert.ok(Object.values(editorialArticleRoutes).every((route) => route.startsWith('/servicos/')));
    assert.ok(Object.values(editorialArticleRoutes).every((route) => !route.includes('lodiadvocacia.com.br')));
  });

  it('torna os cards da home links acessíveis e não reutiliza subdomínios antigos', () => {
    const articles = fs.readFileSync(path.join(root, 'client/src/components/ArticlesList.tsx'), 'utf8');
    assert.match(articles, /resolveEditorialArticleDestination/);
    assert.match(articles, /<a[\s\S]*href=\{href\}/);
    assert.match(articles, /focus-visible:ring-2/);
    assert.doesNotMatch(articles, /window\.open/);
    assert.doesNotMatch(articles, /bancos\.lodiadvocacia\.com\.br|trabalhista\.lodiadvocacia\.com\.br|familia\.lodiadvocacia\.com\.br|consumidor\.lodiadvocacia\.com\.br/);
  });

  it('remove a leitura temática das cinco páginas institucionais', () => {
    const legalPages = fs.readFileSync(path.join(root, 'client/src/lib/legalPages.ts'), 'utf8');
    const layout = fs.readFileSync(path.join(root, 'client/src/components/legal/LegalPageLayout.tsx'), 'utf8');
    const stylesheet = fs.readFileSync(path.join(root, 'client/src/components/legal/legal-page.css'), 'utf8');
    assert.doesNotMatch(legalPages, /featuredTopic/);
    assert.doesNotMatch(layout, /featuredTopic|Leitura temática|Acessar orientação/);
    assert.doesNotMatch(stylesheet, /topic-callout|gold-link/);
  });

  it('não cria cards vazios na leitura complementar', () => {
    const related = fs.readFileSync(path.join(root, 'client/src/components/legal/RelatedArticles.tsx'), 'utf8');
    assert.match(related, /if \(articles\.length === 0\) return null/);
    assert.match(related, /resolveEditorialArticleDestination/);
    assert.match(related, /currentRoute/);
    assert.match(related, /<a[\s\S]*href=\{destination\.href\}/);
    assert.doesNotMatch(related, /showEmptySlots|placeholder|Novo artigo em breve/);
  });

  it('exclui o próprio artigo da leitura complementar temática', () => {
    const related = fs.readFileSync(path.join(root, 'client/src/components/legal/RelatedArticles.tsx'), 'utf8');
    const layout = fs.readFileSync(path.join(root, 'client/src/components/legal/LegalPageLayout.tsx'), 'utf8');
    assert.match(related, /selectRelatedPublicArticles\(items, category, includeArticleIds, excludeArticleIds, currentRoute\)/);
    assert.match(layout, /currentRoute=\{page\.seo\.canonicalPath\}/);
    assert.equal(getEditorialArticleRoute('vtkob30AbR7ZSAO8wqBm'), bankingAccountBlockPage.seo.canonicalPath);
    assert.equal(getEditorialArticleRoute('NJhnkTifh4PVWxuMzEhT'), autisticBpcPage.seo.canonicalPath);
  });

  it('mantém o menu institucional e o salto editorial da home em páginas internas', () => {
    const header = fs.readFileSync(path.join(root, 'client/src/components/Header.tsx'), 'utf8');
    assert.match(header, /label: "Artigos", target: "articles"/);
    assert.match(header, /label: "Contato", target: "contact"/);
    assert.match(header, /label: "Início", target: "hero"/);
    assert.match(header, /service\.route/);
    assert.match(header, /window\.location\.assign\(`\/#\$\{sectionId\}`\)/);
  });

  it('preserva o acesso direto às quatro páginas temáticas e evita rota circular', () => {
    const app = fs.readFileSync(path.join(root, 'client/src/App.tsx'), 'utf8');
    for (const route of Object.values(editorialArticleRoutes)) {
      assert.match(app, new RegExp(`path="${route.replaceAll('/', '\\/')}"`));
      assert.notEqual(route, '/articles');
    }
  });
});

test('S6-C4-NAV-FIX — os documentos do Firestore permanecem somente como IDs de roteamento local', () => {
  const routing = fs.readFileSync(path.join(root, 'client/src/lib/editorialRouting.ts'), 'utf8');
  assert.match(routing, /não altera esses registros/i);
  assert.doesNotMatch(routing, /updateDoc|setDoc|deleteDoc|addDoc/);
});
