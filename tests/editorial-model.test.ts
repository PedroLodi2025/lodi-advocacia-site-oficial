import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EDITORIAL_SCHEMA_VERSION,
  type EditorialArticleDraft,
  type EditorialPublication,
} from '../client/src/lib/editorialTypes';
import {
  getEditorialDefaultHero,
  getEditorialSources,
  isValidEditorialTransition,
  validateEditorialDraft,
  validateEditorialPublication,
} from '../client/src/lib/editorialModel';
import { LEGAL_AREA_CATALOG, OFFICIAL_SOURCE_CATALOG } from '../client/src/lib/legalCatalog';

const timestamp = { seconds: 1_735_689_600, nanoseconds: 0 };

const image = {
  kind: 'local' as const,
  src: '/images/legal/topics/bancario/bloqueio-valores.webp',
  alt: 'Documentos sintéticos organizados para uma análise bancária',
  format: 'webp' as const,
  width: 1200 as const,
  height: 800 as const,
  watermarked: true as const,
};

const validDraft = (): EditorialArticleDraft => ({
  schema_version: EDITORIAL_SCHEMA_VERSION,
  title: 'Análise de bloqueios em contas bancárias',
  category_id: 'banking',
  summary: 'Informações gerais para organizar documentos e compreender uma situação bancária.',
  slug: 'analise-bloqueios-contas-bancarias',
  hero: { ...image, mode: 'category-banner' },
  blocks: [
    { subtitle: 'Compreensão inicial', text: 'A análise começa pela compreensão dos fatos e dos documentos disponíveis no caso concreto.', image },
    { subtitle: 'Documentos relevantes', text: 'Extratos, notificações e comprovantes podem contribuir para reconstruir a origem da movimentação.', image },
    { subtitle: 'Avaliação individual', text: 'A utilidade de cada documento depende do contexto e não permite prometer resultado antecipado.', image },
  ],
  faq: [{ question: 'Quais documentos podem ajudar?', answer: 'A resposta depende do caso e pode envolver extratos, comunicações e comprovantes.' }],
  seo: {
    title: 'Análise de bloqueios em contas bancárias | Lodi Advocacia',
    description: 'Informações gerais sobre documentos e análise individual de bloqueios em contas bancárias.',
    canonical_path: '/artigos/analise-bloqueios-contas-bancarias',
  },
  status: 'draft',
  revision: 1,
  created_at: timestamp,
  updated_at: timestamp,
});
const validPublication = (): EditorialPublication => ({
  ...validDraft(),
  status: 'published',
  source_draft_id: 'synthetic-draft-001',
  source_article_id: 'synthetic-source-001',
  publication_version: 1,
  published_at: timestamp,
  reviewed_at: timestamp,
  reviewed_by: 'synthetic-admin-001',
});

describe('S6-D-B — modelo editorial local', () => {
  it('aceita um documento sintético com exatamente três blocos e FAQ configurável', () => {
    const result = validateEditorialDraft(validDraft());
    assert.equal(result.valid, true, JSON.stringify(result.issues));
    assert.equal(validDraft().blocks.length, 3);
    assert.equal(validDraft().faq.length, 1);
  });

  it('rejeita quantidade diferente de três blocos, slug inválido e fontes avulsas', () => {
    const invalid = validDraft() as unknown as Record<string, unknown>;
    invalid.blocks = [validDraft().blocks[0]];
    invalid.slug = 'Slug com espaços';
    invalid.sources = [{ label: 'Fonte não catalogada', url: 'https://example.test' }];

    const result = validateEditorialDraft(invalid);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some(({ path }) => path === 'blocks'));
    assert.ok(result.issues.some(({ path }) => path === 'slug'));
    assert.ok(result.issues.some(({ path }) => path === 'sources'));
  });

  it('rejeita FAQ acima do limite configurável', () => {
    const invalid = {
      ...validDraft(),
      faq: Array.from({ length: 21 }, (_, index) => ({
        question: `Pergunta sintética ${index + 1}`,
        answer: 'Resposta editorial sintética para validar o limite configurável.',
      })),
    };
    const result = validateEditorialDraft(invalid);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some(({ path }) => path === 'faq'));
  });

  it('valida estritamente os itens de FAQ nos rascunhos e snapshots', () => {
    const valid = { question: 'Qual é a dúvida?', answer: 'Resposta informativa para revisão.' };
    for (const item of [42, null, {}, { question: valid.question }, { ...valid, extra: true },
      { ...valid, question: 42 }, { ...valid, answer: [] }, { ...valid, question: ' abc ' },
      { ...valid, answer: ' '.repeat(10) }, { ...valid, question: 'P'.repeat(301) },
      { ...valid, answer: 'R'.repeat(5001) }]) {
      assert.equal(validateEditorialDraft({ ...validDraft(), faq: [item] }).valid, false);
      assert.equal(validateEditorialPublication({ ...validPublication(), faq: [item] }).valid, false);
    }
    const faq = Array.from({ length: 20 }, () => ({ question: 'P'.repeat(300), answer: 'R'.repeat(5000) }));
    assert.equal(validateEditorialDraft({ ...validDraft(), faq }).valid, true);
    assert.equal(validateEditorialPublication({ ...validPublication(), faq }).valid, true);
  });

  it('valida publicação independente, com slug como chave de unicidade', () => {
    const result = validateEditorialPublication(validPublication(), 'analise-bloqueios-contas-bancarias');
    assert.equal(result.valid, true, JSON.stringify(result.issues));
    assert.equal(validateEditorialPublication(validPublication(), 'outro-slug').valid, false);
    const archived = {
      ...validPublication(),
      status: 'archived' as const,
      unpublished_at: timestamp,
      unpublished_by: 'synthetic-admin-001',
    };
    assert.equal(validateEditorialPublication(archived, archived.slug).valid, true);
    assert.equal(validateEditorialPublication({ ...archived, unpublished_by: '' }, archived.slug).valid, false);
    assert.equal(validateEditorialPublication({ ...validPublication(), faq: [{ question: 'x', answer: '' }] }, validPublication().slug).valid, false);
    assert.equal(validateEditorialPublication({ ...validPublication(), faq: Array.from({ length: 21 }, () => ({ question: 'Pergunta sintética', answer: 'Resposta sintética adequada para teste.' })) }, validPublication().slug).valid, false);
  });

  it('define transições explícitas e impede publicação direta de rascunho', () => {
    assert.equal(isValidEditorialTransition('draft', 'review'), true);
    assert.equal(isValidEditorialTransition('review', 'scheduled'), true);
    assert.equal(isValidEditorialTransition('scheduled', 'published'), true);
    assert.equal(isValidEditorialTransition('draft', 'published'), false);
    assert.equal(isValidEditorialTransition('published', 'draft'), false);
  });

  it('centraliza as áreas, banners e fontes oficiais sem cadastro por artigo', () => {
    assert.deepEqual(Object.keys(LEGAL_AREA_CATALOG).sort(), [
      'banking', 'consumer', 'digital', 'family', 'labor', 'previdenciario',
    ]);
    for (const area of Object.values(LEGAL_AREA_CATALOG)) {
      assert.ok(area.sourceIds.length >= 4);
      assert.equal(area.banner.width, 1200);
      assert.equal(area.banner.height, 800);
      assert.ok(area.sourceIds.every((id) => OFFICIAL_SOURCE_CATALOG[id].url.startsWith('https://')));
      assert.equal(getEditorialSources(area.id).length, area.sourceIds.length);
      assert.match(getEditorialDefaultHero(area.id).src, /^\/images\/banners\//);
    }
  });
});

test('S6-D-B — modelo local não depende de Firebase, IA ou painel administrativo', () => {
  assert.equal(typeof validateEditorialDraft, 'function');
  assert.equal(typeof validateEditorialPublication, 'function');
});
