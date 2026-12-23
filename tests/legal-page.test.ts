import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  autisticBpcPage,
  bankingAccountBlockPage,
  bankingPage,
  consumerPage,
  digitalCyberPage,
  financingReviewPage,
  familyPage,
  historicalArticleEditorialMap,
  laborPage,
  previdenciarioPage,
  workplaceHarassmentPage,
} from '../client/src/lib/legalPages';
import { siteConfig } from '../client/src/lib/siteConfig';

const root = process.cwd();

describe('S6-C1 — página piloto trabalhista', () => {
  it('define conteúdo, rota e SEO específicos sem dados reais embutidos', () => {
    assert.equal(laborPage.slug, 'servicos/trabalhista');
    assert.equal(laborPage.kind, 'service');
    assert.equal(laborPage.seo.canonicalPath, '/servicos/trabalhista');
    assert.equal(laborPage.relatedArticleCategory, 'Direito do Trabalho');
    assert.equal(laborPage.faq.length, 4);
    assert.ok(laborPage.sections.some((section) => section.heading === 'Principais áreas de atuação'));
    assert.ok(laborPage.sources.some((source) => source.url.includes('planalto.gov.br')));
    assert.ok(laborPage.sources.some((source) => source.url.includes('tst.jus.br')));
  });

  it('usa exclusivamente o banner oficial local e canais centralizados', () => {
    assert.equal(laborPage.image.src, '/images/banners/direito-trabalhista.webp');
    assert.match(laborPage.image.caption, /oficial/i);
    assert.equal(siteConfig.legalAreas.find((area) => area.key === 'labor')?.route, '/servicos/trabalhista');
  });

  it('associa imagens autorais e subtítulos editoriais aos três blocos principais', () => {
    assert.deepEqual(laborPage.sections.map((section) => section.eyebrow), [
      'Análise Profissional do Caso Concreto',
      'Atuação Especializada',
      'Importância da Produção de Prova Antecipada',
    ]);
    assert.equal(laborPage.sections.filter((section) => section.image).length, 3);
    assert.ok(laborPage.sections.every((section) => section.image?.src.startsWith('/images/legal/')));
  });

  it('registra a rota piloto e preserva as rotas administrativas', () => {
    const app = fs.readFileSync(path.join(root, 'client/src/App.tsx'), 'utf8');
    assert.match(app, /path="\/servicos\/trabalhista"/);
    assert.match(app, /path="\/servicos\/bancario"/);
    assert.match(app, /path="\/servicos\/familia"/);
    assert.match(app, /path="\/servicos\/consumidor"/);
    assert.match(app, /path="\/servicos\/previdenciario"/);
    assert.match(app, /path="\/auth"/);
    assert.match(app, /path="\/admin"/);
    assert.match(app, /path="\/privacidade"/);
  });

  it('mantém a navegação local das áreas jurídicas institucionais', () => {
    const header = fs.readFileSync(path.join(root, 'client/src/components/Header.tsx'), 'utf8');
    assert.match(header, /navigateToService/);
    assert.match(header, /service\.route/);
    assert.match(header, /scrollToSection\(service\.internalSection\)/);
    assert.equal(siteConfig.legalAreas.filter((area) => area.route).map((area) => area.key).join(','), 'banking,labor,family,consumer,previdenciario,digital');
    assert.equal(siteConfig.legalAreas.find((area) => area.key === 'digital')?.label, 'Direito Digital e Cibernético');
    assert.equal(siteConfig.legalAreas.find((area) => area.key === 'digital')?.route, '/servicos/digital-cibernetico');
  });

  it('implementa as quatro páginas adicionais com o template e ativos locais', () => {
    const pages = [bankingPage, familyPage, consumerPage, previdenciarioPage];

    for (const page of pages) {
      assert.equal(page.kind, 'service');
      assert.match(page.slug, /^servicos\/(bancario|familia|consumidor|previdenciario)$/);
      assert.match(page.image.src, /\/images\/banners\/(direito-bancario|direito-familia|direito-consumidor|direito-previdenciario)\.webp$/);
      assert.equal(page.sections.length, 3);
      assert.equal(page.sections.filter((section) => section.image).length, 3);
      assert.equal(page.faq.length, 4);
      assert.equal(page.sources.length, 4);
      assert.ok(page.sections.every((section) => section.image?.src.startsWith('/images/legal/')));
      assert.ok(page.seo.canonicalPath === `/${page.slug}`);
    }
  });

  it('mantém imagens autorais 3:2 e marcação da origem dos novos ativos', () => {
    const assetDirectory = path.join(root, 'client/public/images/legal');
    for (const area of ['bancario', 'familia', 'consumidor', 'previdenciario']) {
      const assets = fs.readdirSync(assetDirectory).filter((file) => file.startsWith(`${area}-`) && file.endsWith('.webp'));
      assert.equal(assets.length, 3, `ativos ausentes para ${area}`);
      for (const asset of assets) {
        assert.strictEqual(fs.existsSync(path.join(assetDirectory, asset)), true);
      }
    }

    const documentation = fs.readFileSync(path.join(root, 'docs/S6-C3-imagens-autorais.md'), 'utf8');
    assert.match(documentation, /geração nativa/i);
    assert.match(documentation, /marca d[’']água/i);
    assert.match(documentation, /1200 × 800/);

    const banners = fs.readdirSync(path.join(root, 'client/public/images/banners')).filter((file) => file.endsWith('.webp'));
    assert.equal(banners.length, 6);
    assert.equal(fs.readdirSync(assetDirectory).filter((file) => file.endsWith('.webp')).length, 15);
  });

  it('integra Direito Digital ao template, SEO, catálogo, checkout e sitemap', () => {
    const app = fs.readFileSync(path.join(root, 'client/src/App.tsx'), 'utf8');
    const header = fs.readFileSync(path.join(root, 'client/src/components/Header.tsx'), 'utf8');
    const sitemap = fs.readFileSync(path.join(root, 'client/public/sitemap.xml'), 'utf8');
    const bannerPath = path.join(root, 'client/public', digitalCyberPage.image.src);

    assert.equal(digitalCyberPage.kind, 'service');
    assert.equal(digitalCyberPage.slug, 'servicos/digital-cibernetico');
    assert.equal(digitalCyberPage.seo.canonicalPath, '/servicos/digital-cibernetico');
    assert.equal(digitalCyberPage.relatedArticleCategory, 'Direito Digital e Cibernético');
    assert.equal(digitalCyberPage.sections.length, 3);
    assert.equal(digitalCyberPage.faq.length, 4);
    assert.ok(digitalCyberPage.sources.length >= 4);
    assert.ok(digitalCyberPage.sections.every((section) => section.image?.src.startsWith('/images/legal/')));
    assert.ok(fs.existsSync(bannerPath));
    assert.ok(app.includes('path="/servicos/digital-cibernetico"'));
    assert.match(header, /siteConfig\.legalAreas/);
    assert.match(sitemap, /https:\/\/lodiadvocacia\.com\.br\/servicos\/digital-cibernetico/);
    assert.equal(digitalCyberPage.featuredPublication?.title, 'Escudo Digital para Pais e Teens');
    assert.equal(digitalCyberPage.featuredPublication?.href, 'https://pay.kiwify.com.br/GtoL4x3');
    assert.match(digitalCyberPage.featuredPublication?.description ?? '', /informativa voltada a famílias/i);
    assert.ok(digitalCyberPage.featuredPublication?.cover?.src.endsWith('.webp'));
    const layout = fs.readFileSync(path.join(root, 'client/src/components/legal/LegalPageLayout.tsx'), 'utf8');
    assert.match(layout, /Publicação informativa, disponível para leitura independente/);
    assert.match(layout, /target="_blank"/);
    assert.match(layout, /rel="noopener noreferrer"/);
    assert.match(layout, /Clique para acessar o conteúdo/);
  });

  it('registra a área previdenciária no rodapé e a pendência da S6-D', () => {
    const footer = fs.readFileSync(path.join(root, 'client/src/components/Footer.tsx'), 'utf8');
    const pending = fs.readFileSync(path.join(root, 'docs/S6-D-pendencias-editoriais.md'), 'utf8');
    assert.match(footer, /Direito Previdenciário/);
    assert.match(pending, /BPC\/LOAS para pessoas autistas/);
    assert.match(pending, /NJhnkTifh4PVWxuMzEhT/);
    assert.match(pending, /Firestore.*preservado/i);
  });

  it('roteia os dois artigos históricos sem alterar o Firestore', () => {
    assert.deepEqual(bankingPage.relatedArticleIds, [historicalArticleEditorialMap.bankingIllegalBlock]);
    assert.deepEqual(familyPage.excludedRelatedArticleIds, [historicalArticleEditorialMap.bpcAutisticBenefit]);
    assert.deepEqual(previdenciarioPage.relatedArticleIds, [historicalArticleEditorialMap.bpcAutisticBenefit]);
    assert.equal(previdenciarioPage.relatedArticleCategory, 'Direito Previdenciário');
    assert.match(previdenciarioPage.sections[1].bullets?.join(' ') ?? '', /BPC\/LOAS/);
  });

  it('mantém o layout híbrido isolado e o componente de artigos relacionados', () => {
    const layout = fs.readFileSync(path.join(root, 'client/src/components/legal/LegalPageLayout.tsx'), 'utf8');
    const stylesheet = fs.readFileSync(path.join(root, 'client/src/components/legal/legal-page.css'), 'utf8');
    const related = fs.readFileSync(path.join(root, 'client/src/components/legal/RelatedArticles.tsx'), 'utf8');

    assert.match(layout, /LegalPageLayout/);
    assert.match(layout, /RelatedArticles/);
    assert.match(layout, /meta\[name="description"\]/);
    assert.match(layout, /meta\[property="og:image"\]/);
    assert.match(layout, /meta\[name="twitter:image"\]/);
    assert.match(stylesheet, /\.legal-page/);
    assert.match(stylesheet, /#faf9f6/);
    assert.match(stylesheet, /#efeae2/);
    assert.match(stylesheet, /#292929/);
    assert.match(related, /getPublicArticles/);
    assert.match(layout, /SourceIcon/);
    assert.match(stylesheet, /legal-page__split/);
    assert.match(stylesheet, /legal-page__source-icon/);
    assert.match(stylesheet, /hero-title-content--three-lines/);
    assert.match(stylesheet, /overflow-wrap: anywhere/);
    assert.match(stylesheet, /white-space: normal/);
    assert.doesNotMatch(stylesheet, /legal-page__source > span:nth-child\(2\)[\s\S]*white-space: nowrap/);
    assert.doesNotMatch(layout, /featuredTopic|Leitura temática|Conteúdos relacionados/);
    assert.doesNotMatch(related, /showEmptySlots|Novo artigo em breve|placeholder/);
    assert.doesNotMatch(layout, /slug permanente|registro histórico/i);
    assert.doesNotMatch(related, /slug permanente|registro histórico/i);
  });
});

test('S6-C1 — o teste da página piloto é executável pelo Node test runner', () => {
  assert.ok(true);
});

describe('S6-C4-A — página temática bancária piloto', () => {
  it('define a rota temática, o vínculo com Direito Bancário e SEO individual', () => {
    assert.equal(bankingAccountBlockPage.kind, 'topic');
    assert.equal(bankingAccountBlockPage.slug, 'servicos/bancario/bloqueio-de-contas');
    assert.equal(bankingAccountBlockPage.parentService, '/servicos/bancario');
    assert.equal(bankingAccountBlockPage.seo.canonicalPath, '/servicos/bancario/bloqueio-de-contas');
    assert.equal(bankingAccountBlockPage.navigation?.parent.href, '/servicos/bancario');
    assert.equal(bankingAccountBlockPage.navigation?.home.href, '/');
  });

  it('reutiliza o banner bancário e estrutura editorial sem ativos novos', () => {
    assert.equal(bankingAccountBlockPage.image.src, bankingPage.image.src);
    assert.deepEqual(bankingAccountBlockPage.heroTitleLines, ['Bloqueio e Penhora', 'de Contas Bancárias']);
    assert.equal(bankingAccountBlockPage.sections.length, 3);
    assert.equal(bankingAccountBlockPage.sections.filter((section) => section.image).length, 3);
    assert.equal(bankingAccountBlockPage.faq.length, 4);
    assert.match(bankingAccountBlockPage.title, /Bloqueio e Penhora de Contas Bancárias/);
    assert.ok(bankingAccountBlockPage.sections.some((section) => /impenhor/i.test(`${section.eyebrow} ${section.heading}`)));
    assert.equal(bankingAccountBlockPage.sectionAction?.href, '#atendimento');
  });

  it('usa imagens editoriais exclusivas da página temática com marca d’água', () => {
    const expectedAssets = [
      'bloqueio-valores.webp',
      'analise-extratos-decisoes.webp',
      'origem-recursos-bloqueados.webp',
    ];
    const assetDirectory = path.join(root, 'client/public/images/legal/topics/bancario');
    const documentation = fs.readFileSync(path.join(root, 'docs/S6-C4-A-pagina-tematica-piloto.md'), 'utf8');

    assert.deepEqual(fs.readdirSync(assetDirectory).sort(), expectedAssets.sort());
    assert.ok(bankingAccountBlockPage.sections.every((section) => section.image?.src.includes('/topics/bancario/')));
    assert.match(documentation, /marca d[’']água/i);
    assert.match(documentation, /1200 × 800/);
  });

  it('fundamenta o conteúdo em fontes oficiais e preserva o artigo histórico', () => {
    const urls = bankingAccountBlockPage.sources.map((source) => source.url);
    assert.ok(urls.some((url) => url.includes('planalto.gov.br') && url.includes('l13105')));
    assert.ok(urls.some((url) => url.includes('cnj.jus.br') && /sisbajud/i.test(url)));
    assert.ok(urls.some((url) => url.includes('stj.jus.br')));
    assert.deepEqual(bankingAccountBlockPage.relatedArticleIds, [historicalArticleEditorialMap.bankingIllegalBlock]);
  });

  it('registra a referência contextual na página bancária e a rota no aplicativo', () => {
    const app = fs.readFileSync(path.join(root, 'client/src/App.tsx'), 'utf8');
    const layout = fs.readFileSync(path.join(root, 'client/src/components/legal/LegalPageLayout.tsx'), 'utf8');
    const related = fs.readFileSync(path.join(root, 'client/src/components/legal/RelatedArticles.tsx'), 'utf8');

    for (const page of [laborPage, bankingPage, familyPage, consumerPage, previdenciarioPage]) {
      assert.equal('featuredTopic' in page, false);
    }
    assert.match(app, /path="\/servicos\/bancario\/bloqueio-de-contas"/);
    assert.match(app, /bankingAccountBlockPage/);
    assert.match(layout, /context-nav/);
    assert.match(layout, /section-action/);
    assert.doesNotMatch(related, /showEmptySlots/);
  });
});

describe('S6-C4-B — páginas temáticas adicionais', () => {
  const pages = [workplaceHarassmentPage, financingReviewPage, autisticBpcPage];

  it('define as três rotas temáticas com vínculo hierárquico e SEO individual', () => {
    assert.deepEqual(
      pages.map((page) => ({
        slug: page.slug,
        kind: page.kind,
        parentService: page.parentService,
        canonicalPath: page.seo.canonicalPath,
      })),
      [
        {
          slug: 'servicos/trabalhista/assedio-moral',
          kind: 'topic',
          parentService: '/servicos/trabalhista',
          canonicalPath: '/servicos/trabalhista/assedio-moral',
        },
        {
          slug: 'servicos/consumidor/revisao-de-financiamentos',
          kind: 'topic',
          parentService: '/servicos/consumidor',
          canonicalPath: '/servicos/consumidor/revisao-de-financiamentos',
        },
        {
          slug: 'servicos/previdenciario/bpc-loas-autismo',
          kind: 'topic',
          parentService: '/servicos/previdenciario',
          canonicalPath: '/servicos/previdenciario/bpc-loas-autismo',
        },
      ],
    );
    assert.deepEqual(financingReviewPage.heroTitleLines, ['Revisão de', 'Financiamentos', 'Bancários']);

    for (const page of pages) {
      assert.equal(page.navigation?.home.href, '/');
      assert.equal(page.navigation?.parent.href, page.parentService);
      assert.equal(page.sectionAction?.href, '#atendimento');
      assert.notEqual(page.seo.canonicalPath, page.parentService);
    }
  });

  it('cobre os três blocos editoriais, FAQ, fontes oficiais e imagens exclusivas', () => {
    const expectedSources = [
      ['planalto.gov.br', 'tst.jus.br', 'gov.br/trabalho-e-emprego'],
      ['planalto.gov.br', 'stj.jus.br', 'bcb.gov.br'],
      ['planalto.gov.br', 'gov.br/inss'],
    ];

    pages.forEach((page, index) => {
      assert.equal(page.sections.length, 3);
      assert.equal(page.sections.filter((section) => section.image).length, 3);
      assert.equal(page.faq.length, 4);
      assert.ok(page.sections.every((section) => section.image?.src.includes('/images/legal/topics/')));
      assert.ok(expectedSources[index].every((domain) => page.sources.some((source) => source.url.includes(domain))));
      assert.ok(page.sections.every((section) => section.paragraphs.join(' ').length > 120));
    });
  });

  it('mantém artigos históricos e não cria referência circular nas páginas temáticas', () => {
    assert.deepEqual(autisticBpcPage.relatedArticleIds, [historicalArticleEditorialMap.bpcAutisticBenefit]);
    assert.equal(workplaceHarassmentPage.relatedArticleIds, undefined);
    assert.equal(financingReviewPage.relatedArticleIds, undefined);

    for (const page of pages) {
      assert.notEqual(page.relatedArticleIds?.includes(page.slug), true);
      assert.equal('featuredTopic' in page, false);
    }
  });

  it('registra as rotas, referências contextuais e nove ativos locais sem alterar o Firestore', () => {
    const app = fs.readFileSync(path.join(root, 'client/src/App.tsx'), 'utf8');
    const legalPages = fs.readFileSync(path.join(root, 'client/src/lib/legalPages.ts'), 'utf8');
    const expectedRoutes = [
      '/servicos/trabalhista/assedio-moral',
      '/servicos/consumidor/revisao-de-financiamentos',
      '/servicos/previdenciario/bpc-loas-autismo',
    ];

    for (const route of expectedRoutes) {
      assert.match(app, new RegExp(`path="${route.replaceAll('/', '\\/')}"`));
      assert.match(legalPages, new RegExp(route.replaceAll('/', '\\/')));
    }

    const assetDirectory = path.join(root, 'client/public/images/legal/topics');
    const assets = ['trabalhista', 'consumidor', 'previdenciario'].flatMap((area) => {
      const directory = path.join(assetDirectory, area);
      return fs.readdirSync(directory).filter((file) => file.endsWith('.webp')).map((file) => path.join(directory, file));
    });
    assert.equal(assets.length, 9);
    assert.ok(assets.every((asset) => fs.statSync(asset).size > 1000));
    assert.match(legalPages, /historicalArticleEditorialMap\.bpcAutisticBenefit/);
    assert.match(legalPages, /Não criar links circulares|relatedArticleIds/);
  });
});
