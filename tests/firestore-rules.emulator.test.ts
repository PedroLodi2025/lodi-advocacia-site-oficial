/**
 * Testes reais das regras de segurança do Firestore contra o Firebase Emulator Suite.
 *
 * Execução (com o emulador):
 *   npm run test:rules
 *
 * Projeto exclusivamente fictício e exclusivo dos testes:
 * demo-lodi-advocacia-tests
 * Nenhuma conexão com o projeto real é realizada: initializeTestEnvironment aponta
 * explicitamente para 127.0.0.1:18085 e o ID do projeto inicia com "demo-".
 */

import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { loadPublicEditorialArticle } from '../client/src/lib/editorialPublic';
import { buildEditorialPublicationPage } from '../client/src/lib/editorialPreview';
import { createFirestoreDraftStore } from '../client/src/lib/editorialDrafts';

const PROJECT_ID = process.env.FIRESTORE_RULES_TEST_PROJECT_ID ?? 'demo-lodi-advocacia-tests';
const FIRESTORE_HOST = '127.0.0.1';
const FIRESTORE_PORT = Number(process.env.FIRESTORE_RULES_TEST_PORT ?? '18085');
const RULES_FILE = process.env.FIRESTORE_RULES_PROFILE === 'preview' ? 'firestore.preview.rules' : 'firestore.rules';
const MANUAL_PROJECT_ID = 'demo-lodi-advocacia';
const MANUAL_FIRESTORE_PORT = 8085;

const assertTestIsolation = (): void => {
  const guardedProjectId: string = PROJECT_ID;
  const guardedHost: string = FIRESTORE_HOST;
  const guardedPort: number = FIRESTORE_PORT;
  if (guardedProjectId !== 'demo-lodi-advocacia-tests' || guardedHost !== '127.0.0.1' || guardedPort !== 18085) {
    throw new Error('Execução interrompida: os testes de regras só podem usar demo-lodi-advocacia-tests em 127.0.0.1:18085.');
  }
  const forbiddenProjectIds: string[] = [MANUAL_PROJECT_ID];
  const forbiddenPorts: number[] = [MANUAL_FIRESTORE_PORT];
  if (forbiddenProjectIds.includes(guardedProjectId) || forbiddenPorts.includes(guardedPort)) {
    throw new Error('Execução interrompida: clearFirestore não pode atingir o ambiente manual.');
  }
}

const ADMIN_UID = 'admin-uid-0001';
const USER_UID = 'user-uid-0002';
const OTHER_UID = 'user-uid-0003';
const GHOST_UID = 'ghost-uid-0004';

const VALID_ARTICLE = {
  title: 'Decisão sobre Direito de Família',
  description: 'Análise objetiva sobre guarda compartilhada e alimentos.',
  category: 'Direito de Família',
  date: '2025-08-15',
  button_text: 'Saiba mais',
  url: 'https://exemplo.test/artigo',
  image_url: 'https://exemplo.test/imagem.jpg',
};

const VALID_EDITORIAL_IMAGE = {
  kind: 'local',
  src: '/images/legal/topics/bancario/bloqueio-valores.webp',
  alt: 'Imagem sintética para teste de conteúdo bancário',
  format: 'webp',
  width: 1200,
  height: 800,
  watermarked: true,
};

const VALID_EDITORIAL_CONTENT = {
  schema_version: 1,
  title: 'Análise de bloqueios em contas bancárias',
  category_id: 'banking',
  summary: 'Informações gerais para organizar documentos e compreender uma situação bancária.',
  slug: 'analise-bloqueios-contas-bancarias',
  hero: { ...VALID_EDITORIAL_IMAGE, mode: 'category-banner' },
  blocks: [
    { subtitle: 'Compreensão inicial', text: 'A análise começa pela compreensão dos fatos e dos documentos disponíveis no caso concreto.', image: VALID_EDITORIAL_IMAGE },
    { subtitle: 'Documentos relevantes', text: 'Extratos, notificações e comprovantes podem contribuir para reconstruir a origem da movimentação.', image: VALID_EDITORIAL_IMAGE },
    { subtitle: 'Avaliação individual', text: 'A utilidade de cada documento depende do contexto e não permite prometer resultado antecipado.', image: VALID_EDITORIAL_IMAGE },
  ],
  faq: [{ question: 'Quais documentos podem ajudar?', answer: 'A resposta depende do caso e pode envolver extratos, comunicações e comprovantes.' }],
  seo: {
    title: 'Análise de bloqueios em contas bancárias | Lodi Advocacia',
    description: 'Informações gerais sobre documentos e análise individual de bloqueios em contas bancárias.',
    canonical_path: '/artigos/analise-bloqueios-contas-bancarias',
  },
};

const validEditorialDraft = (status: string = 'draft', revision = 1, overrides: Record<string, unknown> = {}) => ({
  ...structuredClone(VALID_EDITORIAL_CONTENT),
  faq: [1, 2, 3, 4].map((index) => ({
    question: `Pergunta sintética ${index}`,
    answer: 'Resposta editorial sintética para validar o item de perguntas frequentes.',
  })),
  status,
  revision,
  created_at: Timestamp.fromDate(new Date('2025-01-10T10:00:00Z')),
  updated_at: Timestamp.fromDate(new Date('2025-01-10T10:00:00Z')),
  ...(status === 'review' ? {
    reviewed_at: Timestamp.fromDate(new Date('2025-01-10T10:00:00Z')),
    reviewed_by: ADMIN_UID,
  } : {}),
  ...overrides,
});

const editorialDraftWithSlug = (slug: string, status = 'draft', revision = 1, overrides: Record<string, unknown> = {}) => {
  const draft = validEditorialDraft(status, revision, overrides);
  return { ...draft, slug, seo: { ...draft.seo, canonical_path: `/artigos/${slug}` } };
};

const localEditorialDraft = (slug: string) => {
  const localImage = { ...VALID_EDITORIAL_IMAGE, src: '/__editorial_media__/ficticia.webp' };
  return editorialDraftWithSlug(slug, 'review', 1, {
    hero: { ...localImage, mode: 'category-banner' },
    blocks: VALID_EDITORIAL_CONTENT.blocks.map((block) => ({ ...block, image: localImage })),
    seo: { ...VALID_EDITORIAL_CONTENT.seo, canonical_path: `/artigos/${slug}`, og_image: localImage },
  });
};

const durableEditorialDraft = (draft: Record<string, any>, digit = 'a') => {
  const promoted = (asset: Record<string, any>) => ({
    ...asset,
    kind: 'r2',
    src: `https://media.lodiadvocacia.com.br/v1/media/artigos/editorial/${digit.repeat(64)}.webp`,
  });
  return {
    ...draft,
    hero: promoted(draft.hero),
    blocks: draft.blocks.map((block: Record<string, any>) => ({ ...block, image: promoted(block.image) })),
    seo: { ...draft.seo, og_image: promoted(draft.seo.og_image) },
  };
};

const publishWithPromotion = (
  db: any,
  draftId: string,
  promoted: Record<string, any>,
  publicationOverrides: Record<string, unknown> = {},
) => runTransaction(db, async (transaction) => {
  const draftReference = doc(db, 'editorial_articles', draftId);
  const current = await transaction.get(draftReference);
  if (!current.exists()) throw new Error('Test draft missing');
  transaction.update(draftReference, {
    hero: promoted.hero,
    blocks: promoted.blocks,
    seo: promoted.seo,
    updated_at: Timestamp.now(),
  });
  transaction.set(
    doc(db, 'editorial_publications', promoted.slug),
    validEditorialPublication(draftId, promoted, publicationOverrides),
  );
});

const validEditorialPublication = (draftId: string, draft: Record<string, any>, overrides: Record<string, unknown> = {}) => ({
  schema_version: draft.schema_version,
  title: draft.title,
  category_id: draft.category_id,
  summary: draft.summary,
  slug: draft.slug,
  hero: draft.hero,
  blocks: draft.blocks,
  faq: draft.faq,
  seo: draft.seo,
  status: 'published',
  source_draft_id: draftId,
  source_article_id: (draft.legacy_article_id as string | undefined) ?? draftId,
  publication_version: draft.revision,
  published_at: draft.reviewed_at,
  reviewed_at: draft.reviewed_at,
  reviewed_by: draft.reviewed_by,
  ...overrides,
});

const publishApprovedDraft = (
  db: any,
  draftId: string,
  options: {
    publicationPath?: string;
    reviewer?: string;
    revision?: number;
    publicationOverrides?: Record<string, unknown>;
    removePublicationFields?: string[];
  } = {},
) => runTransaction(db, async (transaction) => {
  const draftReference = doc(db, 'editorial_articles', draftId);
  const previousDraft = await transaction.get(draftReference);
  if (!previousDraft.exists()) throw new Error('Test draft missing');
  const reviewer = options.reviewer ?? ADMIN_UID;
  const reviewedAt = Timestamp.fromDate(new Date('2025-01-10T10:00:00Z'));
  const approvedDraft = {
    ...previousDraft.data(),
    status: 'review',
    revision: options.revision ?? previousDraft.data().revision,
    reviewed_at: reviewedAt,
    reviewed_by: reviewer,
  };
  transaction.set(draftReference, approvedDraft);
}).then(() => runTransaction(db, async (transaction) => {
  const draftReference = doc(db, 'editorial_articles', draftId);
  const previousDraft = await transaction.get(draftReference);
  if (!previousDraft.exists()) throw new Error('Test draft missing');
  const approvedDraft = previousDraft.data();
  const publication: Record<string, unknown> = validEditorialPublication(draftId, approvedDraft, options.publicationOverrides);
  for (const field of options.removePublicationFields ?? []) delete publication[field];
  transaction.set(doc(db, 'editorial_publications', options.publicationPath ?? approvedDraft.slug), publication);
}));

let testEnv: RulesTestEnvironment;

const adminDb = () => testEnv.authenticatedContext(ADMIN_UID, { email: 'admin@demo.test' }).firestore();
const userDb = () => testEnv.authenticatedContext(USER_UID, { email: 'cliente@demo.test' }).firestore();
const ghostDb = () => testEnv.authenticatedContext(GHOST_UID, { email: 'fantasma@demo.test' }).firestore();
const anonDb = () => testEnv.unauthenticatedContext().firestore();

before(async () => {
  assertTestIsolation();
  const rules = fs.readFileSync(path.resolve(process.cwd(), RULES_FILE), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules, host: FIRESTORE_HOST, port: FIRESTORE_PORT },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  assertTestIsolation();
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const now = Timestamp.fromDate(new Date('2025-01-10T10:00:00Z'));

    await setDoc(doc(db, 'users', ADMIN_UID), {
      email: 'admin@demo.test',
      role: 'admin',
      username: 'Administrador de Teste',
    });
    await setDoc(doc(db, 'users', USER_UID), {
      email: 'cliente@demo.test',
      role: 'user',
      username: 'Cliente de Teste',
    });
    await setDoc(doc(db, 'users', OTHER_UID), {
      email: 'outro@demo.test',
      role: 'user',
      username: 'Outro Usuário',
    });

    await setDoc(doc(db, 'articles', 'artigo-publico'), {
      ...VALID_ARTICLE,
      user_id: ADMIN_UID,
      created_at: now,
      updated_at: now,
    });
  });
});

describe('S2-B-FIX — Regras reais do Firestore no Emulator Suite', () => {
  it('1. Visitante não autenticado consegue ler artigos públicos', async () => {
    const db = anonDb();
    await assertSucceeds(getDoc(doc(db, 'articles', 'artigo-publico')));
    await assertSucceeds(getDocs(collection(db, 'articles')));
  });

  it('2. Visitante não autenticado não consegue criar, alterar ou excluir artigos', async () => {
    const db = anonDb();
    await assertFails(addDoc(collection(db, 'articles'), VALID_ARTICLE));
    await assertFails(updateDoc(doc(db, 'articles', 'artigo-publico'), { title: 'Alterado' }));
    await assertFails(deleteDoc(doc(db, 'articles', 'artigo-publico')));
  });

  it('3. Usuário autenticado comum não consegue criar, alterar ou excluir artigos', async () => {
    const db = userDb();
    await assertFails(addDoc(collection(db, 'articles'), VALID_ARTICLE));
    await assertFails(updateDoc(doc(db, 'articles', 'artigo-publico'), { title: 'Alterado' }));
    await assertFails(deleteDoc(doc(db, 'articles', 'artigo-publico')));
  });

  it('4. Usuário comum não consegue autoatribuir privilégio administrativo', async () => {
    const db = userDb();
    // Sobrescrever o próprio perfil elevando o papel
    await assertFails(
      setDoc(doc(db, 'users', USER_UID), {
        email: 'cliente@demo.test',
        role: 'admin',
        username: 'Cliente de Teste',
      }),
    );
    // Alterar somente o campo role
    await assertFails(updateDoc(doc(db, 'users', USER_UID), { role: 'admin' }));
    // Criar um perfil alternativo com privilégios
    await assertFails(setDoc(doc(db, 'users', GHOST_UID), { role: 'admin' }));
  });

  it('5. Usuário comum não consegue ler nem alterar perfis alheios', async () => {
    const db = userDb();
    await assertFails(getDoc(doc(db, 'users', OTHER_UID)));
    await assertFails(updateDoc(doc(db, 'users', OTHER_UID), { role: 'admin' }));
    await assertFails(deleteDoc(doc(db, 'users', OTHER_UID)));
    await assertFails(setDoc(doc(db, 'users', OTHER_UID), { role: 'admin' }));
  });

  it('5b. Usuário autenticado consegue ler o próprio perfil (necessário à autorização)', async () => {
    const snapshot = await assertSucceeds(getDoc(doc(userDb(), 'users', USER_UID)));
    assert.strictEqual(snapshot.exists(), true);
    assert.strictEqual(snapshot.data()?.role, 'user');
  });

  it('6. Administrador autorizado executa o CRUD de artigos válidos', async () => {
    const db = adminDb();

    const created = await assertSucceeds(
      addDoc(collection(db, 'articles'), {
        ...VALID_ARTICLE,
        user_id: ADMIN_UID,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      }),
    );

    const read = await assertSucceeds(getDoc(created));
    assert.strictEqual(read.data()?.title, VALID_ARTICLE.title);

    await assertSucceeds(updateDoc(created, { title: 'Título Atualizado', updated_at: serverTimestamp() }));

    const updated = await assertSucceeds(getDoc(created));
    assert.strictEqual(updated.data()?.title, 'Título Atualizado');

    await assertSucceeds(deleteDoc(created));
    const deleted = await assertSucceeds(getDoc(created));
    assert.strictEqual(deleted.exists(), false);
  });

  it('7. Dados inválidos são rejeitados pelas regras', async () => {
    const db = adminDb();
    const articles = collection(db, 'articles');

    // Título vazio
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, title: '' }));
    // Título acima do limite
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, title: 'A'.repeat(301) }));
    // Descrição vazia
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, description: '' }));
    // Categoria vazia
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, category: '' }));
    // Categoria ausente
    const { category: _ignored, ...withoutCategory } = VALID_ARTICLE;
    await assertFails(addDoc(articles, withoutCategory));
    // Tipo incorreto em url
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, url: 12345 }));
    // Protocolo inseguro em url
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, url: 'javascript:alert(1)' }));
    // Protocolo inseguro em image_url
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, image_url: 'data:image/png;base64,AAAA' }));
    // Campo não permitido
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, published: true }));
    // created_at com tipo incorreto
    await assertFails(addDoc(articles, { ...VALID_ARTICLE, created_at: '2025-01-01' }));
  });

  it('7b. Atualização não pode introduzir campos não permitidos', async () => {
    await assertFails(
      updateDoc(doc(adminDb(), 'articles', 'artigo-publico'), { isAdmin: true }),
    );
  });

  it('8. Usuário sem perfil não recebe autorização administrativa', async () => {
    const db = ghostDb();
    // Não pode escrever artigos
    await assertFails(addDoc(collection(db, 'articles'), VALID_ARTICLE));
    // O próprio documento inexistente é legível apenas como inexistente
    const profile = await assertSucceeds(getDoc(doc(db, 'users', GHOST_UID)));
    assert.strictEqual(profile.exists(), false);
  });

  it('9. Acesso a coleções não previstas é bloqueado por padrão', async () => {
    for (const db of [anonDb(), userDb(), adminDb()]) {
      await assertFails(getDoc(doc(db, 'configuracoes', 'site')));
      await assertFails(setDoc(doc(db, 'configuracoes', 'site'), { enabled: true }));
      await assertFails(getDocs(collection(db, 'logs')));
      await assertFails(addDoc(collection(db, 'logs'), { event: 'x' }));
      await assertFails(getDoc(doc(db, 'auditoria', 'registro')));
    }
  });

  it('10. Nenhum cliente (inclusive administrador) altera perfis administrativos', async () => {
    const db = adminDb();

    // Criar perfil
    await assertFails(setDoc(doc(db, 'users', GHOST_UID), { role: 'admin' }));
    // Alterar próprio perfil
    await assertFails(updateDoc(doc(db, 'users', ADMIN_UID), { role: 'user' }));
    // Alterar o perfil de outro usuário
    await assertFails(updateDoc(doc(db, 'users', USER_UID), { role: 'admin' }));
    // Remover perfil administrativo
    await assertFails(deleteDoc(doc(db, 'users', ADMIN_UID)));
  });

  it('11. Compatibilidade com artigos históricos representativos', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'articles', 'artigo-historico'), {
        title: 'Artigo Histórico',
        description: 'Registro legado sem campos opcionais.',
        category: 'Direito Civil',
        url: 'http://legado.demo.test/artigo',
        image_url: 'http://legado.demo.test/imagem.jpg',
        created_at: Timestamp.fromDate(new Date('2024-03-01T00:00:00Z')),
      });
    });

    const db = adminDb();

    // Leitura pública preservada
    await assertSucceeds(getDoc(doc(anonDb(), 'articles', 'artigo-historico')));

    // Edição de campos não-URL mantendo os links legados inalterados
    await assertSucceeds(
      updateDoc(doc(db, 'articles', 'artigo-historico'), {
        title: 'Artigo Histórico Revisado',
        updated_at: serverTimestamp(),
      }),
    );

    // Alteração do link para outro valor http:// é rejeitada
    await assertFails(
      updateDoc(doc(db, 'articles', 'artigo-historico'), {
        url: 'http://outro.demo.test/artigo',
      }),
    );

    // Migração para https:// é aceita
    await assertSucceeds(
      updateDoc(doc(db, 'articles', 'artigo-historico'), {
        url: 'https://legado.demo.test/artigo',
      }),
    );
  });

  it('12. Permissões administrativas são revogadas quando o perfil é alterado ou removido', async () => {
    const db = adminDb();
    await assertSucceeds(addDoc(collection(db, 'articles'), VALID_ARTICLE));

    // Rebaixar o perfil administrativo para usuário comum
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'users', ADMIN_UID), { role: 'user' });
    });
    await assertFails(addDoc(collection(db, 'articles'), VALID_ARTICLE));
    await assertFails(deleteDoc(doc(db, 'articles', 'artigo-publico')));

    // Restaurar e, em seguida, remover completamente o perfil
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'users', ADMIN_UID), { role: 'admin' });
    });
    await assertSucceeds(addDoc(collection(db, 'articles'), VALID_ARTICLE));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await deleteDoc(doc(context.firestore(), 'users', ADMIN_UID));
    });
    await assertFails(addDoc(collection(db, 'articles'), VALID_ARTICLE));

    // Leitura pública permanece disponível mesmo após a revogação
    await assertSucceeds(getDoc(doc(anonDb(), 'articles', 'artigo-publico')));
  });
});

describe('S6-D-B — Regras das coleções editoriais no Emulator Suite', () => {
  it('mantém rascunhos e revisões invisíveis para visitantes e usuários comuns', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', 'draft-sintetico'), validEditorialDraft()));

    await assertFails(getDoc(doc(anonDb(), 'editorial_articles', 'draft-sintetico')));
    await assertFails(getDoc(doc(userDb(), 'editorial_articles', 'draft-sintetico')));
    const read = await assertSucceeds(getDoc(doc(adminDb(), 'editorial_articles', 'draft-sintetico')));
    assert.equal(read.data()?.status, 'draft');
  });

  it('permite apenas administradores autorizados nas escritas editoriais', async () => {
    const draft = doc(adminDb(), 'editorial_articles', 'admin-only-draft');
    await assertFails(setDoc(doc(anonDb(), 'editorial_articles', 'anonymous-draft'), validEditorialDraft()));
    await assertFails(setDoc(doc(userDb(), 'editorial_articles', 'user-draft'), validEditorialDraft()));
    await assertSucceeds(setDoc(draft, validEditorialDraft()));
  });

  it('permite exclusão somente do rascunho autorizado e não afeta publicações', async () => {
    const draft = doc(adminDb(), 'editorial_articles', 'rascunho-para-exclusao');
    await assertSucceeds(setDoc(draft, editorialDraftWithSlug('publicacao-preservada')));
    await assertFails(deleteDoc(doc(userDb(), 'editorial_articles', 'rascunho-para-exclusao')));
    await assertSucceeds(deleteDoc(draft));

    const publication = doc(adminDb(), 'editorial_publications', 'publicacao-preservada');
    const publicationDraft = doc(adminDb(), 'editorial_articles', 'origem-publicacao-preservada');
    await assertSucceeds(setDoc(publicationDraft, editorialDraftWithSlug('publicacao-preservada')));
    await assertSucceeds(publishApprovedDraft(adminDb(), 'origem-publicacao-preservada'));
    await assertFails(deleteDoc(publication));
    await assertFails(deleteDoc(doc(userDb(), 'editorial_publications', 'publicacao-preservada')));
    await assertSucceeds(getDoc(publication));
  });

  it('executa o ciclo completo de rascunho com três blocos e quatro FAQs', async () => {
    const draft = doc(adminDb(), 'editorial_articles', 'ciclo-completo-editorial');
    const initial = validEditorialDraft('draft', 1);

    await assertSucceeds(setDoc(draft, initial));
    const reopened = await assertSucceeds(getDoc(draft));
    assert.equal(reopened.data()?.blocks.length, 3);
    assert.equal(reopened.data()?.faq.length, 4);

    await assertSucceeds(updateDoc(draft, {
      ...validEditorialDraft('draft', 2),
      title: 'Rascunho editorial reaberto e atualizado',
      updated_at: Timestamp.now(),
    }));
    const edited = await assertSucceeds(getDoc(draft));
    assert.equal(edited.data()?.title, 'Rascunho editorial reaberto e atualizado');
    assert.equal(edited.data()?.revision, 2);

    const listed = await assertSucceeds(getDocs(query(
      collection(adminDb(), 'editorial_articles'),
      orderBy('updated_at', 'desc'),
    )));
    assert.equal(listed.docs.some((item) => item.id === 'ciclo-completo-editorial'), true);
  });

  it('valida três blocos, estados e timestamps do modelo editorial', async () => {
    const invalidBlocks = validEditorialDraft();
    invalidBlocks.blocks = [invalidBlocks.blocks[0]] as typeof invalidBlocks.blocks;
    await assertFails(setDoc(doc(adminDb(), 'editorial_articles', 'invalid-blocks'), invalidBlocks));

    const invalidStatus = validEditorialDraft('unknown');
    await assertFails(setDoc(doc(adminDb(), 'editorial_articles', 'invalid-status'), invalidStatus));

    const valid = doc(adminDb(), 'editorial_articles', 'state-machine');
    await assertSucceeds(setDoc(valid, validEditorialDraft('draft')));
    await assertSucceeds(updateDoc(valid, { ...validEditorialDraft('review', 2) }));
    await assertFails(updateDoc(valid, { ...validEditorialDraft('published', 3) }));
    await assertSucceeds(updateDoc(valid, { ...validEditorialDraft('scheduled', 3) }));
    await assertSucceeds(updateDoc(valid, { ...validEditorialDraft('published', 4) }));

    const tooManyFaqs = validEditorialDraft();
    tooManyFaqs.faq = Array.from({ length: 21 }, (_, index) => ({
      question: `Pergunta ${index + 1}`,
      answer: 'Resposta sintética suficientemente longa para o limite do modelo.',
    }));
    await assertFails(setDoc(doc(adminDb(), 'editorial_articles', 'faq-acima-do-limite'), tooManyFaqs));

    const invalidNestedBlock = validEditorialDraft();
    invalidNestedBlock.blocks[0] = {
      ...invalidNestedBlock.blocks[0],
      image: { ...invalidNestedBlock.blocks[0].image, alt: '' },
    };
    await assertFails(setDoc(doc(adminDb(), 'editorial_articles', 'bloco-invalido'), invalidNestedBlock));
  });

  // Caracterização explícita de uma lacuna, não testes de proteção concluída.
  it('FIX-02: documenta a brecha de FAQs inválidas em escritas administrativas diretas', async () => {
    const db = adminDb();
    const invalid: unknown[] = [42, null, [], 'texto', {},
      { question: 'Pergunta válida' }, { answer: 'Resposta suficientemente longa' },
      { question: 'Pergunta válida', answer: 'Resposta suficientemente longa', extra: true },
      { question: 42, answer: 'Resposta suficientemente longa' },
      { question: 'Pergunta válida', answer: false },
      { question: 'abcd', answer: 'Resposta suficientemente longa' },
      { question: 'P'.repeat(301), answer: 'Resposta suficientemente longa' },
      { question: 'Pergunta válida', answer: 'R'.repeat(9) },
      { question: 'Pergunta válida', answer: 'R'.repeat(5001) },
      { question: ' '.repeat(5), answer: 'Resposta suficientemente longa' },
      { question: ' abc ', answer: 'Resposta suficientemente longa' },
      { question: 'Pergunta válida', answer: ' '.repeat(10) },
    ];
    for (const [index, item] of invalid.entries()) {
      const id = `faq-invalida-${index}`;
      const slug = `faq-invalida-${index}`;
      const ref = doc(db, 'editorial_articles', id);
      if (Array.isArray(item)) {
        // Limite nativo do Firestore, antes da avaliação das regras.
        await assert.rejects(async () => setDoc(ref, editorialDraftWithSlug(slug, 'draft', 1, { faq: [item] })), /Nested arrays/);
        continue;
      }
      await assertSucceeds(setDoc(ref, editorialDraftWithSlug(slug, 'draft', 1, { faq: [item] })));
      // O erro também escapa pela edição de uma revisão existente.
      await assertSucceeds(updateDoc(ref, { faq: [item, item], revision: 2 }));
      await assertSucceeds(publishApprovedDraft(db, id));
      const snapshot = await getDoc(doc(anonDb(), 'editorial_publications', slug));
      assert.deepEqual(snapshot.data()?.faq, [item, item]);
    }
  });

  it('FIX-02: confirma a brecha no último item de uma lista de 20', async () => {
    const db = adminDb();
    const id = 'faq-vinte-com-item-invalido';
    const faq: unknown[] = Array.from({ length: 20 }, () => ({
      question: 'P'.repeat(300), answer: 'R'.repeat(5000),
    }));
    faq[19] = 42;
    await assertSucceeds(setDoc(doc(db, 'editorial_articles', id), validEditorialDraft('draft', 1, { faq })));
    await assertSucceeds(publishApprovedDraft(db, id));
    const snapshot = await getDoc(doc(anonDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug));
    assert.equal(snapshot.data()?.faq[19], 42);
  });

  it('isola fixtures: uma imagem inválida não contamina os próximos rascunhos', () => {
    const invalid = validEditorialDraft();
    invalid.blocks[0].image.alt = '';
    invalid.hero.alt = '';
    invalid.seo.title = '';
    const next = validEditorialDraft();
    assert.equal(next.blocks[0].image.alt, VALID_EDITORIAL_IMAGE.alt);
    assert.equal(next.hero.alt, VALID_EDITORIAL_CONTENT.hero.alt);
    assert.equal(next.seo.title, VALID_EDITORIAL_CONTENT.seo.title);
  });

  it('cria, atualiza, aprova e publica os limites máximos sem estourar expressões', async () => {
    const db = adminDb();
    const id = 'limites-formulario';
    const draft = validEditorialDraft('draft', 1, {
      title: 'T'.repeat(180), summary: 'R'.repeat(500), slug: 's'.repeat(120),
      hero: { ...VALID_EDITORIAL_CONTENT.hero, alt: 'A'.repeat(300) },
      blocks: [1, 2, 3].map(() => ({
        subtitle: 'S'.repeat(160), text: 'C'.repeat(12000),
        image: { ...VALID_EDITORIAL_IMAGE, alt: 'A'.repeat(300) },
      })),
      faq: Array.from({ length: 20 }, () => ({ question: 'P'.repeat(300), answer: 'R'.repeat(5000) })),
      seo: { title: 'T'.repeat(180), description: 'D'.repeat(320),
        canonical_path: '/artigos/' + 's'.repeat(120), og_image: VALID_EDITORIAL_IMAGE },
    });
    const ref = doc(db, 'editorial_articles', id);
    await assertSucceeds(setDoc(ref, draft));
    await assertSucceeds(updateDoc(ref, { title: 'N'.repeat(180), revision: 2 }));
    await assertSucceeds(publishApprovedDraft(db, id));
    const snapshot = await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', draft.slug)));
    assert.equal(snapshot.data()?.publication_version, 2);
    assert.equal(snapshot.data()?.faq.length, 20);
    const publicationRef = doc(db, 'editorial_publications', draft.slug);
    await assertFails(updateDoc(publicationRef, { status: 'archived', unpublished_at: Timestamp.now(), unpublished_by: OTHER_UID }));
    await assertSucceeds(updateDoc(publicationRef, { status: 'archived', unpublished_at: Timestamp.now(), unpublished_by: ADMIN_UID }));
    await assertFails(getDoc(doc(anonDb(), 'editorial_publications', draft.slug)));
    await assertFails(deleteDoc(publicationRef));
    await assertFails(updateDoc(ref, { title: 'N'.repeat(181), revision: 3 }));
    await assertFails(updateDoc(ref, { category_id: 'inexistente', revision: 3 }));
    await assertFails(updateDoc(ref, { internal_prompt: 'indevido', revision: 3 }));
    await assertFails(updateDoc(doc(userDb(), 'editorial_articles', id), { revision: 3 }));
  });

  it('nega alteração de conteúdo na mesma revisão, regressão de revisão e aprovação com campo excedente', async () => {
    const db = adminDb();
    const ref = doc(db, 'editorial_articles', 'revisao-protegida');
    await assertSucceeds(setDoc(ref, validEditorialDraft()));
    await assertFails(updateDoc(ref, { title: 'Título trocado sem nova revisão' }));
    for (const tampered of [
      { hero: { ...VALID_EDITORIAL_CONTENT.hero, alt: '' } },
      { blocks: [{ ...VALID_EDITORIAL_CONTENT.blocks[0], text: '' }] },
      { faq: [] },
      { seo: { ...VALID_EDITORIAL_CONTENT.seo, canonical_path: '/artigos/falso' } },
    ]) await assertFails(updateDoc(ref, tampered));
    await assertSucceeds(updateDoc(ref, { revision: 2, title: 'Título novo com revisão incrementada' }));
    await assertFails(updateDoc(ref, { revision: 1 }));
    await assertFails(updateDoc(ref, { status: 'review', reviewed_by: ADMIN_UID,
      reviewed_at: Timestamp.now(), internal_prompt: 'indevido' }));
    await assertFails(updateDoc(ref, { status: 'review', reviewed_by: OTHER_UID, reviewed_at: Timestamp.now() }));
    await assertFails(updateDoc(ref, { status: 'published', revision: 3 }));
    await assertSucceeds(publishApprovedDraft(db, ref.id));
  });

  it('preserva todas as transições de estado do contrato editorial', async () => {
    const transitions: Record<string, string[]> = {
      draft: ['draft', 'review', 'archived'], review: ['review', 'draft', 'scheduled', 'archived'],
      scheduled: ['scheduled', 'published', 'review', 'archived'],
      published: ['published', 'archived'], archived: ['archived', 'draft'],
    };
    for (const from of Object.keys(transitions)) for (const to of Object.keys(transitions)) {
      const ref = doc(adminDb(), 'editorial_articles', `estado-${from}-${to}`);
      await assertSucceeds(setDoc(ref, validEditorialDraft(from)));
      const update = updateDoc(ref, validEditorialDraft(to, 2));
      if (transitions[from].includes(to)) await assertSucceeds(update);
      else await assertFails(update);
    }
  });

  it('nega snapshot obsoleto inclusive quando o rascunho muda no mesmo lote', async () => {
    const db = adminDb();
    const id = 'revisao-no-lote';
    const original = validEditorialDraft('review');
    await assertSucceeds(setDoc(doc(db, 'editorial_articles', id), original));
    const batch = writeBatch(db);
    batch.update(doc(db, 'editorial_articles', id), { status: 'draft', revision: 2 });
    batch.set(doc(db, 'editorial_publications', original.slug), validEditorialPublication(id, original));
    await assertFails(batch.commit());
    assert.equal((await getDoc(doc(db, 'editorial_articles', id))).data()?.revision, 1);
  });

  it('publica atomicamente o conteúdo e a revisão exata aprovada pelo administrador', async () => {
    const draftId = 'origem-transacional';
    const draft = doc(adminDb(), 'editorial_articles', draftId);
    const publication = doc(adminDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug);
    await assertSucceeds(setDoc(draft, validEditorialDraft()));
    await assertSucceeds(publishApprovedDraft(adminDb(), draftId));
    const published = await assertSucceeds(getDoc(publication));
    assert.equal(published.data()?.source_draft_id, draftId);
    assert.equal(published.data()?.publication_version, 1);
    assert.equal(published.data()?.reviewed_by, ADMIN_UID);
    assert.equal((await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug)))).data()?.status, 'published');
    await assertSucceeds(getDoc(doc(userDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug)));

    await assertFails(setDoc(doc(adminDb(), 'editorial_publications', 'publicacao-direta-sem-draft'), {
      ...VALID_EDITORIAL_CONTENT,
      status: 'published',
      source_draft_id: 'nao-existe',
      source_article_id: 'nao-existe',
      publication_version: 1,
      published_at: Timestamp.now(),
      reviewed_at: Timestamp.now(),
      reviewed_by: ADMIN_UID,
    }));
  });

  it('persiste, publica e arquiva pelo contrato Firestore no emulador isolado', async () => {
    const store = createFirestoreDraftStore(adminDb() as never);
    const draft = validEditorialDraft('draft', 1, {
      slug: 'fluxo-store-producao-simulado',
      seo: { ...VALID_EDITORIAL_CONTENT.seo, canonical_path: '/artigos/fluxo-store-producao-simulado' },
    });
    const id = await store.create(draft as never);
    const loaded = await store.get(id);
    assert.ok(loaded);
    const { id: _id, ...current } = loaded;
    await store.update(id, { ...current, title: 'Análise revisada de bloqueios em contas bancárias', revision: 2 } as never);
    const publication = await store.publish(id, ADMIN_UID);
    assert.equal(publication.status, 'published');
    assert.equal(publication.publication_version, 2);
    const publicSnapshot = await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', publication.slug)));
    assert.equal(publicSnapshot.data()?.status, 'published');

    const archived = await store.archive(publication.slug, ADMIN_UID);
    assert.equal(archived.status, 'archived');
    assert.equal(archived.unpublished_by, ADMIN_UID);
    await assertFails(getDoc(doc(anonDb(), 'editorial_publications', publication.slug)));
    const listed = await store.listPublications();
    assert.equal(listed.find((item) => item.id === publication.slug)?.status, 'archived');
  });

  it('promove ativos locais para URLs duráveis do Worker na mesma revisão e publica o snapshot', async () => {
    const draftId = 'draft-durable';
    const slug = 'publicacao-duravel';
    const local = localEditorialDraft(slug);
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', draftId), local));
    const durable = durableEditorialDraft(local);
    await assertSucceeds(publishWithPromotion(adminDb(), draftId, durable));
    const published = await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', slug)));
    assert.equal(published.data()?.hero.src, durable.hero.src);
    assert.equal(published.data()?.hero.kind, 'r2');
    assert.equal(published.data()?.blocks[0].image.src, durable.blocks[0].image.src);
    assert.equal(published.data()?.seo.og_image.src, durable.seo.og_image.src);
    assert.equal(published.data()?.blocks[0].image.alt, local.blocks[0].image.alt);
    const draft = await assertSucceeds(getDoc(doc(adminDb(), 'editorial_articles', draftId)));
    assert.equal(draft.data()?.hero.src, durable.hero.src);
    assert.equal(draft.data()?.revision, local.revision);
    assert.equal(draft.data()?.reviewed_by, ADMIN_UID);
  });

  it('aceita a URL do Worker apenas quando carrega as Rules específicas de preview', async () => {
    const draftId = 'draft-preview-media';
    const slug = 'publicacao-preview-media';
    const local = localEditorialDraft(slug);
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', draftId), local));
    const preview = durableEditorialDraft(local);
    const toPreviewUrl = (asset: Record<string, any>): { kind: string; src: string; [key: string]: any } => ({
      ...asset,
      kind: asset.kind,
      src: asset.src.replace(
        'https://media.lodiadvocacia.com.br',
        'https://editorial-preview.lodi-advocacia.pages.dev',
      ),
    });
    preview.hero = toPreviewUrl(preview.hero);
    preview.blocks = preview.blocks.map((block: Record<string, any>) => ({ ...block, image: toPreviewUrl(block.image) }));
    preview.seo = { ...preview.seo, og_image: toPreviewUrl(preview.seo.og_image) };
    const publish = publishWithPromotion(adminDb(), draftId, preview);
    if (RULES_FILE === 'firestore.preview.rules') {
      await assertSucceeds(publish);
      assert.equal((await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', slug)))).data()?.status, 'published');
    } else {
      await assertFails(publish);
    }
  });

  it('promove ativos locais no payload máximo sem estourar o orçamento de expressões', async () => {
    const slug = 's'.repeat(120);
    const draftId = 'draft-durable-maximo';
    const localImage = { ...VALID_EDITORIAL_IMAGE, src: '/__editorial_media__/ficticia.webp', alt: 'A'.repeat(300) };
    const local = validEditorialDraft('review', 1, {
      title: 'T'.repeat(180), summary: 'R'.repeat(500), slug,
      hero: { ...localImage, mode: 'category-banner' },
      blocks: [1, 2, 3].map(() => ({ subtitle: 'S'.repeat(160), text: 'C'.repeat(12000), image: localImage })),
      faq: Array.from({ length: 20 }, () => ({ question: 'P'.repeat(300), answer: 'R'.repeat(5000) })),
      seo: {
        title: 'T'.repeat(180), description: 'D'.repeat(320),
        canonical_path: `/artigos/${slug}`, og_image: localImage,
      },
    });
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', draftId), local));
    const durable = durableEditorialDraft(local);
    await assertSucceeds(publishWithPromotion(adminDb(), draftId, durable));
    const snapshot = await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', slug)));
    assert.equal(snapshot.data()?.hero.src, durable.hero.src);
    assert.equal(snapshot.data()?.faq.length, 20);
  });

  it('nega promoção de ativo com URL inválida ou alteração de conteúdo/atributos', async () => {
    const invalidPromotions: Array<{ name: string; mutate: (durable: Record<string, any>) => void }> = [
      { name: 'dominio', mutate: (durable) => { durable.hero.src = 'https://exemplo.test/v1/media/artigos/editorial/' + 'a'.repeat(64) + '.webp'; } },
      { name: 'formato-url', mutate: (durable) => { durable.hero.src = 'https://media.lodiadvocacia.com.br/v1/media/artigos/editorial/ficticia.webp'; } },
      { name: 'kind-local', mutate: (durable) => { durable.hero.kind = 'local'; } },
      { name: 'alt', mutate: (durable) => { durable.blocks[0].image.alt = 'Texto alternativo adulterado'; } },
      { name: 'texto', mutate: (durable) => { durable.blocks[0].text = 'Texto adulterado durante a promoção do ativo local.'; } },
      { name: 'og-ausente', mutate: (durable) => { delete durable.seo.og_image; } },
    ];
    for (const invalid of invalidPromotions) {
      const slug = `publicacao-duravel-invalida-${invalid.name}`;
      const draftId = `draft-durable-${invalid.name}`;
      const local = localEditorialDraft(slug);
      await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', draftId), local));
      const durable = durableEditorialDraft(local);
      invalid.mutate(durable);
      await assertFails(publishWithPromotion(adminDb(), draftId, durable));
    }

    const slug = 'publicacao-duravel-origem-catalogo';
    const draftId = 'draft-durable-catalogo';
    const local = localEditorialDraft(slug);
    local.blocks[1].image.src = '/images/legal/topics/bancario/bloqueio-valores.webp';
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', draftId), local));
    const durable = durableEditorialDraft(local);
    await assertFails(publishWithPromotion(adminDb(), draftId, durable));
  });

  it('nega snapshots inválidos, campos ausentes e campos excedentes', async () => {
    const invalidSnapshots: Array<{ name: string; override?: Record<string, unknown>; remove?: string[] }> = [
      { name: 'titulo', override: { title: '' } },
      { name: 'resumo', override: { summary: 'curto' } },
      { name: 'area', override: { category_id: 'inventada' } },
      { name: 'banner', override: { hero: { ...VALID_EDITORIAL_CONTENT.hero, alt: '', width: 900 } } },
      { name: 'bloco', override: { blocks: [{ ...VALID_EDITORIAL_CONTENT.blocks[0], text: 'curto' }, ...VALID_EDITORIAL_CONTENT.blocks.slice(1)] } },
      { name: 'imagem-bloco', override: { blocks: [{ ...VALID_EDITORIAL_CONTENT.blocks[0], image: { ...VALID_EDITORIAL_IMAGE, watermarked: false } }, ...VALID_EDITORIAL_CONTENT.blocks.slice(1)] } },
      { name: 'faq', override: { faq: [{ question: 'x', answer: '' }] } },
      { name: 'seo', override: { seo: { ...VALID_EDITORIAL_CONTENT.seo, canonical_path: '/artigos/outro-slug' } } },
      { name: 'slug', override: { slug: 'Slug Inválido' } },
      { name: 'campo-extra', override: { internal_prompt: 'não permitido' } },
      { name: 'campo-obrigatorio-ausente', remove: ['summary'] },
    ];

    for (const invalid of invalidSnapshots) {
      const draftId = `draft-invalid-${invalid.name}`;
      await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', draftId), validEditorialDraft()));
      await assertFails(publishApprovedDraft(adminDb(), draftId, {
        publicationOverrides: invalid.override,
        removePublicationFields: invalid.remove,
      }));
    }
  });

  it('rejeita autoria manipulada, revisão obsoleta e tentativa de usar slug ocupado por outro rascunho', async () => {
    const slug = VALID_EDITORIAL_CONTENT.slug;
    const firstDraftId = 'draft-slug-owner';
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', firstDraftId), validEditorialDraft()));
    await assertSucceeds(publishApprovedDraft(adminDb(), firstDraftId));

    const forgedDraftId = 'draft-forged-reviewer';
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', forgedDraftId), editorialDraftWithSlug('slug-forged-reviewer')));
    await assertFails(publishApprovedDraft(adminDb(), forgedDraftId, { reviewer: OTHER_UID }));

    const staleDraftId = 'draft-stale-revision';
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', staleDraftId), editorialDraftWithSlug('slug-stale-revision')));
    await assertFails(publishApprovedDraft(adminDb(), staleDraftId, { publicationOverrides: { publication_version: 2 } }));

    const collisionDraftId = 'draft-collision';
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', collisionDraftId), editorialDraftWithSlug(slug)));
    await assertFails(publishApprovedDraft(adminDb(), collisionDraftId));
    const existing = await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', slug)));
    assert.equal(existing.data()?.source_draft_id, firstDraftId);

    const unauthorizedDraftId = 'draft-unauthorized-publication';
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', unauthorizedDraftId), editorialDraftWithSlug('slug-unauthorized-publication')));
    await assertFails(publishApprovedDraft(userDb(), unauthorizedDraftId));
  });

  it('publica referências selecionadas somente com snapshot aprovado e limita o campo no contrato', async () => {
    const draftId = 'draft-com-referencias';
    const slug = 'publicacao-com-referencias';
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', draftId), editorialDraftWithSlug(slug)));
    await assertFails(getDoc(doc(anonDb(), 'editorial_articles', draftId)));
    await assertFails(getDoc(doc(anonDb(), 'editorial_publications', slug)));
    const reference = {
      id: 'ref-1', documentId: 'documento-oficial-1', title: 'Documento oficial sintético',
      issuer: 'Órgão público', url: 'https://www.planalto.gov.br/ccivil_03/teste',
      publishedAt: '2025-01-01', snippets: [{ locator: 'art. 1', excerpt: 'Trecho sintético.' }],
    };
    await assertSucceeds(publishApprovedDraft(adminDb(), draftId, { publicationOverrides: { legal_references: [reference] } }));
    const published = await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', slug)));
    assert.equal(published.data()?.legal_references?.[0].documentId, 'documento-oficial-1');
    const listed = await assertSucceeds(getDocs(query(collection(anonDb(), 'editorial_publications'), where('status', '==', 'published'))));
    assert.deepEqual(listed.docs.map((item) => item.id), [slug]);
    const loaded = await loadPublicEditorialArticle(true, slug, async (requestedSlug) => {
      const snapshot = await getDoc(doc(anonDb(), 'editorial_publications', requestedSlug));
      return snapshot.data();
    }, async () => [], async () => true);
    assert.equal(buildEditorialPublicationPage(loaded!).researchReferences?.[0].label, 'Documento oficial sintético');

    for (const [suffix, invalid] of [['tipo', 'inválido'], ['limite', Array(21).fill(reference)]] as const) {
      const otherId = `draft-referencias-${suffix}`;
      await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', otherId), editorialDraftWithSlug(`publicacao-referencias-${suffix}`)));
      await assertFails(publishApprovedDraft(adminDb(), otherId, { publicationOverrides: { legal_references: invalid } }));
    }
  });

  it('mantém estados intermediários privados, nega exclusão e permite despublicação lógica controlada', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      for (const status of ['draft', 'review', 'scheduled', 'archived']) {
        await setDoc(doc(context.firestore(), 'editorial_publications', `snapshot-${status}`), {
          ...VALID_EDITORIAL_CONTENT,
          status,
        });
      }
    });
    for (const status of ['draft', 'review', 'scheduled', 'archived']) {
      await assertFails(getDoc(doc(anonDb(), 'editorial_publications', `snapshot-${status}`)));
      await assertFails(getDoc(doc(userDb(), 'editorial_publications', `snapshot-${status}`)));
    }

    const draftId = 'draft-para-arquivar';
    await assertSucceeds(setDoc(doc(adminDb(), 'editorial_articles', draftId), validEditorialDraft()));
    await assertSucceeds(publishApprovedDraft(adminDb(), draftId));
    const publication = doc(adminDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug);
    await assertFails(deleteDoc(publication));
    await assertSucceeds(updateDoc(publication, {
      status: 'archived',
      unpublished_at: Timestamp.now(),
      unpublished_by: ADMIN_UID,
    }));
    await assertFails(getDoc(doc(anonDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug)));
    await assertSucceeds(getDoc(publication));
    await assertFails(deleteDoc(publication));
  });

  it('preserva a coleção articles legada e permite atualizar a publicação só com nova revisão aprovada', async () => {
    const draftId = 'draft-publication-versioning';
    const draftReference = doc(adminDb(), 'editorial_articles', draftId);
    await assertSucceeds(setDoc(draftReference, validEditorialDraft()));
    await assertSucceeds(publishApprovedDraft(adminDb(), draftId));
    await assertFails(updateDoc(doc(adminDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug), {
      ...validEditorialPublication(draftId, validEditorialDraft('review', 1)),
      publication_version: 1,
    }));

    await assertSucceeds(updateDoc(draftReference, validEditorialDraft('draft', 2)));
    await assertSucceeds(publishApprovedDraft(adminDb(), draftId, { revision: 2 }));
    const publication = await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug)));
    assert.equal(publication.data()?.publication_version, 2);
    await assertSucceeds(getDoc(doc(anonDb(), 'articles', 'artigo-publico')));
    await assertSucceeds(updateDoc(doc(adminDb(), 'articles', 'artigo-publico'), { title: 'Título legado revisado' }));
  });
});
