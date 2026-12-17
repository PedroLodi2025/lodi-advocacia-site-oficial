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
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

const PROJECT_ID = process.env.FIRESTORE_RULES_TEST_PROJECT_ID ?? 'demo-lodi-advocacia-tests';
const FIRESTORE_HOST = '127.0.0.1';
const FIRESTORE_PORT = Number(process.env.FIRESTORE_RULES_TEST_PORT ?? '18085');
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

const validEditorialDraft = (status: string = 'draft', revision = 1) => ({
  ...VALID_EDITORIAL_CONTENT,
  faq: [1, 2, 3, 4].map((index) => ({
    question: `Pergunta sintética ${index}`,
    answer: 'Resposta editorial sintética para validar o item de perguntas frequentes.',
  })),
  status,
  revision,
  created_at: Timestamp.fromDate(new Date('2025-01-10T10:00:00Z')),
  updated_at: Timestamp.fromDate(new Date('2025-01-10T10:00:00Z')),
});

const validEditorialPublication = (version = 1) => ({
  ...VALID_EDITORIAL_CONTENT,
  status: 'published',
  source_article_id: 'synthetic-source-001',
  publication_version: version,
  published_at: Timestamp.fromDate(new Date('2025-01-10T10:00:00Z')),
  reviewed_at: Timestamp.fromDate(new Date('2025-01-10T10:00:00Z')),
  reviewed_by: ADMIN_UID,
});

let testEnv: RulesTestEnvironment;

const adminDb = () => testEnv.authenticatedContext(ADMIN_UID, { email: 'admin@demo.test' }).firestore();
const userDb = () => testEnv.authenticatedContext(USER_UID, { email: 'cliente@demo.test' }).firestore();
const ghostDb = () => testEnv.authenticatedContext(GHOST_UID, { email: 'fantasma@demo.test' }).firestore();
const anonDb = () => testEnv.unauthenticatedContext().firestore();

before(async () => {
  assertTestIsolation();
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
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
    await assertSucceeds(setDoc(draft, validEditorialDraft()));
    await assertFails(deleteDoc(doc(userDb(), 'editorial_articles', 'rascunho-para-exclusao')));
    await assertSucceeds(deleteDoc(draft));

    const publication = doc(adminDb(), 'editorial_publications', 'publicacao-preservada');
    await assertSucceeds(setDoc(publication, { ...validEditorialPublication(1), slug: 'publicacao-preservada' }));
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

  it('mantém publicações independentes e limita leitura pública a snapshots aprovados', async () => {
    const publication = doc(adminDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug);
    await assertSucceeds(setDoc(publication, validEditorialPublication(1)));
    await assertSucceeds(getDoc(doc(anonDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug)));
    await assertSucceeds(getDoc(doc(userDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug)));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), 'editorial_publications', 'snapshot-nao-publicado'),
        { ...validEditorialPublication(1), slug: 'snapshot-nao-publicado', status: 'draft' },
      );
    });
    await assertFails(getDoc(doc(anonDb(), 'editorial_publications', 'snapshot-nao-publicado')));

    // O slug é a chave do documento: não há segunda publicação para o mesmo
    // slug em outro caminho, e a versão precisa avançar monotonicamente.
    await assertFails(setDoc(
      doc(adminDb(), 'editorial_publications', 'outro-id'),
      validEditorialPublication(2),
    ));
    await assertFails(updateDoc(publication, { ...validEditorialPublication(1) }));
    await assertSucceeds(updateDoc(publication, { ...validEditorialPublication(2) }));
  });

  it('rejeita publicação não aprovada e preserva a coleção articles legada', async () => {
    await assertFails(setDoc(
      doc(adminDb(), 'editorial_publications', VALID_EDITORIAL_CONTENT.slug),
      { ...validEditorialPublication(1), status: 'draft' },
    ));
    await assertSucceeds(getDoc(doc(anonDb(), 'articles', 'artigo-publico')));
    await assertSucceeds(updateDoc(doc(adminDb(), 'articles', 'artigo-publico'), { title: 'Título legado revisado' }));
  });
});
