#!/usr/bin/env node

/**
 * Inicializa/restaura somente os dados fictícios do ambiente editorial local.
 *
 * Segurança deliberada:
 * - endpoints e projeto são constantes do ambiente manual;
 * - o projeto deve ser demo-lodi-advocacia;
 * - o host deve ser loopback;
 * - nenhuma operação de limpeza é realizada;
 * - o rascunho de demonstração só é criado quando não existe.
 */

const MANUAL_PROJECT_ID = 'demo-lodi-advocacia';
const MANUAL_HOST = '127.0.0.1';
const AUTH_PORT = 9099;
const FIRESTORE_PORT = 8085;
const API_KEY = 'demo-api-key';
const DEMO_EMAIL = process.env.EDITORIAL_DEMO_EMAIL ?? 'admin.editorial@demo.test';
const DEMO_PASSWORD = process.env.EDITORIAL_DEMO_PASSWORD ?? 'S6-D-C-Admin!2026';
const DEMO_DRAFT_ID = 'demo-partilha-imovel-financiado';

const authBase = `http://${MANUAL_HOST}:${AUTH_PORT}`;
const firestoreBase = `http://${MANUAL_HOST}:${FIRESTORE_PORT}`;
const firestoreDocumentBase = `${firestoreBase}/v1/projects/${MANUAL_PROJECT_ID}/databases/(default)/documents`;

const fail = (message) => {
  throw new Error(`Restauração interrompida: ${message}`);
};

const assertSafeEnvironment = () => {
  if (MANUAL_PROJECT_ID !== 'demo-lodi-advocacia' || MANUAL_HOST !== '127.0.0.1') {
    fail('o projeto ou host do ambiente manual não correspondem à allowlist local.');
  }
  if (MANUAL_PROJECT_ID === 'lodiadvocacia-79fd5' || [AUTH_PORT, FIRESTORE_PORT].some((port) => port < 1024)) {
    fail('o alvo se parece com produção ou usa uma porta insegura.');
  }
  if (!DEMO_EMAIL.endsWith('@demo.test')) fail('o usuário deve pertencer ao domínio fictício @demo.test.');
  if (DEMO_PASSWORD.length < 12) fail('a senha fictícia deve manter o tamanho mínimo esperado.');
};

const readJson = async (response) => {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
};

const requestJson = async (url, options = {}) => {
  const response = await fetch(url, options);
  const body = await readJson(response);
  return { response, body };
};

const ensureEmulators = async () => {
  for (const [name, url] of [['Auth Emulator', `${authBase}/`], ['Firestore Emulator', `${firestoreBase}/`]]) {
    try {
      const response = await fetch(url);
      if (!response.ok) fail(`${name} respondeu HTTP ${response.status}; inicie os emuladores locais.`);
    } catch (error) {
      fail(`${name} indisponível em ${url}. Inicie os emuladores locais antes da restauração.`);
    }
  }
};

const authenticateDemoUser = async () => {
  const signInUrl = `${authBase}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`;
  const signIn = await requestJson(signInUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD, returnSecureToken: true }),
  });
  if (signIn.response.ok) return signIn.body;

  if (signIn.body?.error?.message !== 'EMAIL_NOT_FOUND') {
    fail(`o usuário fictício existe, mas a autenticação falhou (${signIn.body?.error?.message ?? signIn.response.status}); a senha não será substituída.`);
  }

  const signUpUrl = `${authBase}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`;
  const signUp = await requestJson(signUpUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD, returnSecureToken: true }),
  });
  if (!signUp.response.ok) fail(`não foi possível criar o usuário fictício (${signUp.body?.error?.message ?? signUp.response.status}).`);
  return signUp.body;
};

const toFirestoreValue = (value) => {
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return { integerValue: String(value) };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (value && typeof value === 'object') {
    return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toFirestoreValue(item)])) } };
  }
  return { nullValue: null };
};

const toFirestoreFields = (value) => toFirestoreValue(value).mapValue.fields;

const getDocument = async (documentPath) => requestJson(`${firestoreDocumentBase}/${documentPath}`, {
  headers: { Authorization: 'Bearer owner' },
});

const adminProfile = () => ({
  email: DEMO_EMAIL,
  role: 'admin',
  username: 'Administrador Editorial Local',
});

const ensureDocument = async (documentPath, data, label) => {
  const existing = await getDocument(documentPath);
  if (existing.response.ok) {
    console.log(`${label}: preservado (já existente).`);
    return;
  }
  if (existing.response.status !== 404) fail(`não foi possível verificar ${label} (HTTP ${existing.response.status}).`);

  const created = await requestJson(`${firestoreDocumentBase}/${documentPath}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });
  if (!created.response.ok) fail(`não foi possível criar ${label} (HTTP ${created.response.status}).`);
  console.log(`${label}: criado.`);
};

const ensureAdminProfile = async (uid) => {
  const documentPath = `users/${encodeURIComponent(uid)}`;
  const existing = await getDocument(documentPath);
  if (existing.response.ok && existing.body?.fields?.role?.stringValue === 'admin') {
    console.log('perfil administrativo fictício: preservado (já existente).');
    return;
  }
  if (!existing.response.ok && existing.response.status !== 404) {
    fail(`não foi possível verificar o perfil administrativo (HTTP ${existing.response.status}).`);
  }
  const restored = await requestJson(`${firestoreDocumentBase}/${documentPath}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFirestoreFields(adminProfile()) }),
  });
  if (!restored.response.ok) fail(`não foi possível restaurar o perfil administrativo (HTTP ${restored.response.status}).`);
  console.log(existing.response.status === 404 ? 'perfil administrativo fictício: criado.' : 'perfil administrativo fictício: role admin restaurado.');
};

const createDemoDraft = () => {
  const timestamp = new Date('2026-12-17T12:00:00.000Z');
  const image = (src, alt) => ({ kind: 'local', src, alt, format: 'webp', width: 1200, height: 800, watermarked: true });
  return {
    schema_version: 1,
    title: 'Partilha de Imóvel Financiado Antes do Casamento',
    category_id: 'family',
    summary: 'Rascunho fictício para homologar o fluxo editorial de Direito de Família.',
    slug: 'partilha-imovel-financiado-antes-casamento',
    hero: {
      ...image('/images/legal/familia-analise-caso.webp', 'Documentos familiares organizados para análise individualizada'),
      mode: 'editorial-image',
    },
    blocks: [
      {
        subtitle: 'Compreensão inicial',
        text: 'A análise editorial começa pela compreensão dos fatos e dos documentos disponíveis no caso concreto.',
        image: image('/images/legal/familia-analise-caso.webp', 'Documentos familiares organizados para análise individualizada'),
      },
      {
        subtitle: 'Documentos relevantes',
        text: 'Contratos, comprovantes e registros podem contribuir para organizar a análise individualizada da situação.',
        image: image('/images/legal/familia-producao-prova.webp', 'Documentos e registros reunidos para uma análise de família'),
      },
      {
        subtitle: 'Avaliação individual',
        text: 'A utilidade de cada documento depende do contexto e não permite antecipar uma conclusão sobre o caso.',
        image: image('/images/legal/familia-atuacao.webp', 'Reunião profissional para avaliação cuidadosa de uma questão familiar'),
      },
    ],
    faq: [1, 2, 3, 4].map((index) => ({
      question: `Pergunta fictícia ${index} sobre o artigo`,
      answer: 'Resposta sintética para a homologação local do editor, sem publicação ou efeito jurídico real.',
    })),
    seo: {
      title: 'Partilha de Imóvel Financiado Antes do Casamento | Lodi Advocacia',
      description: 'Rascunho fictício para homologação local do editor editorial.',
      canonical_path: '/artigos/partilha-imovel-financiado-antes-casamento',
    },
    status: 'draft',
    revision: 1,
    created_at: timestamp,
    updated_at: timestamp,
    legacy_article_id: 'synthetic-family-test',
  };
};

const main = async () => {
  assertSafeEnvironment();
  await ensureEmulators();
  const auth = await authenticateDemoUser();
  const uid = auth.localId;
  if (!uid || !auth.idToken) fail('o Auth Emulator não retornou um identificador válido.');

  await ensureAdminProfile(uid);
  await ensureDocument(`editorial_articles/${DEMO_DRAFT_ID}`, createDemoDraft(), 'rascunho fictício de homologação');
  console.log(`Usuário restaurado: ${DEMO_EMAIL}`);
  console.log(`UID local: ${uid}`);
  console.log(`Prévia: http://127.0.0.1:5174/admin/editorial/preview/${DEMO_DRAFT_ID}`);
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
