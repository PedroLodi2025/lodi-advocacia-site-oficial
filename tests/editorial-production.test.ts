import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveEditorialRuntimeConfig } from '../client/src/lib/editorialFeatureFlag';
import {
  archiveEditorialPublication,
  createMemoryEditorialDraftStore,
  resolveEditorialDraftStore,
  type EditorialDraftStore,
  type EditorialDraftStoreRuntime,
} from '../client/src/lib/editorialDrafts';
import { createInitialEditorialDraft } from '../client/src/lib/editorialEditorModel';
import { formatArticleDate } from '../client/src/lib/articleDates';
import {
  buildEditorialLocalProfileEnv,
  resolveEditorialLocalProfile,
} from '../scripts/editorial-local-profile';
import {
  resolveEditorialAiAuthConfig,
  verifyEditorialAdminToken,
  verifyEditorialSessionProof,
} from '../scripts/editorial-ai/local-api';

const root = process.cwd();
const timestamp = { seconds: 1_735_689_600, nanoseconds: 0 };

const completeDraft = () => {
  const draft = createInitialEditorialDraft('consumer');
  return {
    ...draft,
    title: 'Rascunho sintético de produção',
    summary: 'Informações gerais e sintéticas para validar o fluxo editorial de produção simulado.',
    slug: 'rascunho-sintetico-producao',
    hero: { ...draft.hero, alt: 'Imagem editorial sintética de destaque' },
    blocks: draft.blocks.map((block, index) => ({
      ...block,
      subtitle: `Subtítulo sintético ${index + 1}`,
      text: 'Conteúdo editorial sintético suficiente para validar o rascunho de produção.',
      image: { ...block.image, alt: `Imagem editorial sintética ${index + 1}` },
    })) as typeof draft.blocks,
    faq: draft.faq.map((_, index) => ({
      question: `Pergunta sintética ${index + 1}`,
      answer: 'Resposta editorial sintética para validar o item de produção.',
    })),
    seo: {
      title: 'Rascunho sintético de produção | Lodi Advocacia',
      description: 'Informações gerais e sintéticas para validar o fluxo editorial de produção.',
      canonical_path: '/artigos/rascunho-sintetico-producao',
    },
    status: 'draft' as const,
    revision: 1,
    created_at: timestamp,
    updated_at: timestamp,
  };
};

const fakeStore = () => {
  let publishes = 0;
  const store: EditorialDraftStore = {
    async create() { return 'id'; },
    async update() {},
    async delete() {},
    async get() { return null; },
    async list() { return []; },
    async getPublication() { return null; },
    async listPublications() { return []; },
    async publish() {
      publishes++;
      return { id: 'publicacao', status: 'published' } as never;
    },
    async archive() { return { id: 'publicacao', status: 'archived' } as never; },
  };
  return { store, publishes: () => publishes };
};

describe('S6-D-G-I — modo de produção explícito e proteção contra ativação acidental', () => {
  it('separa memory, emulator e production e rejeita configurações incompatíveis', () => {
    const memory = resolveEditorialRuntimeConfig({});
    assert.equal(memory.draftsMode, 'memory');
    assert.equal(memory.draftsConfigError, null);
    assert.equal(memory.panelEnabled, false);
    assert.equal(memory.publicationsEnabled, false);
    assert.equal(memory.indexingEnabled, false);
    assert.equal(memory.aiLocalEnabled, false);

    const emulator = resolveEditorialRuntimeConfig({
      DEV: true,
      VITE_EDITORIAL_DRAFTS_MODE: 'emulator',
      VITE_FIREBASE_EMULATOR: 'true',
      VITE_EDITORIAL_PUBLICATIONS_ENABLED: 'true',
      VITE_EDITORIAL_AI_LOCAL_ENABLED: 'true',
    });
    assert.equal(emulator.draftsMode, 'emulator');
    assert.equal(emulator.draftsConfigError, null);
    assert.equal(emulator.publicationsEnabled, true);
    assert.equal(emulator.indexingEnabled, false);
    assert.equal(emulator.aiLocalEnabled, true);

    const production = resolveEditorialRuntimeConfig({
      PROD: true,
      VITE_EDITORIAL_DRAFTS_MODE: 'production',
      VITE_EDITORIAL_PRODUCTION_ENABLED: 'true',
      VITE_MEDIA_API_URL: 'https://media.lodiadvocacia.com.br',
    });
    assert.equal(production.draftsMode, 'production');
    assert.equal(production.draftsConfigError, null);
    assert.equal(production.productionEnabled, true);
    assert.equal(production.mediaConfigured, true);
    assert.equal(production.publicationsEnabled, false);
    assert.equal(production.indexingEnabled, false);

    const publishedProduction = resolveEditorialRuntimeConfig({
      PROD: true,
      VITE_EDITORIAL_DRAFTS_MODE: 'production',
      VITE_EDITORIAL_PRODUCTION_ENABLED: 'true',
      VITE_MEDIA_API_URL: 'https://media.lodiadvocacia.com.br',
      VITE_EDITORIAL_PUBLICATIONS_ENABLED: 'true',
    });
    assert.equal(publishedProduction.publicationsEnabled, true);
    assert.equal(publishedProduction.indexingEnabled, false);
    const indexed = resolveEditorialRuntimeConfig({
      PROD: true,
      VITE_EDITORIAL_DRAFTS_MODE: 'production',
      VITE_EDITORIAL_PRODUCTION_ENABLED: 'true',
      VITE_MEDIA_API_URL: 'https://media.lodiadvocacia.com.br',
      VITE_EDITORIAL_PUBLICATIONS_ENABLED: 'true',
      VITE_EDITORIAL_INDEXING_ENABLED: 'true',
    });
    assert.equal(indexed.indexingEnabled, true);

    assert.match(resolveEditorialRuntimeConfig({
      VITE_EDITORIAL_DRAFTS_MODE: 'production',
      VITE_EDITORIAL_PRODUCTION_ENABLED: 'true',
      VITE_FIREBASE_EMULATOR: 'true',
    }).draftsConfigError ?? '', /não pode ser combinado com o Firebase Emulator/);
    assert.match(resolveEditorialRuntimeConfig({
      VITE_EDITORIAL_DRAFTS_MODE: 'production',
    }).draftsConfigError ?? '', /VITE_EDITORIAL_PRODUCTION_ENABLED=true/);
    assert.match(resolveEditorialRuntimeConfig({
      VITE_EDITORIAL_DRAFTS_MODE: 'emulator',
      VITE_EDITORIAL_PRODUCTION_ENABLED: 'true',
    }).draftsConfigError ?? '', /só pode ser usado com VITE_EDITORIAL_DRAFTS_MODE=production/);
    assert.match(resolveEditorialRuntimeConfig({
      VITE_EDITORIAL_DRAFTS_MODE: 'outro',
    }).draftsConfigError ?? '', /Modo de armazenamento editorial inválido/);
  });

  it('seleciona o store sem fallback silencioso e exige publicação e mídia durável no modo produção', async () => {
    const base = fakeStore();
    let memoryCalls = 0;
    let firestoreCalls = 0;
    let emulatorCalls = 0;
    const dependencies = {
      memory: () => { memoryCalls++; return base.store; },
      firestore: () => { firestoreCalls++; return base.store; },
      connectEmulator: () => { emulatorCalls++; },
    };
    const runtime = (overrides: Partial<EditorialDraftStoreRuntime> = {}): EditorialDraftStoreRuntime => ({
      draftsMode: 'memory',
      draftsConfigError: null,
      publicationsEnabled: false,
      mediaConfigured: false,
      ...overrides,
    });

    resolveEditorialDraftStore(runtime(), dependencies);
    assert.deepEqual({ memoryCalls, firestoreCalls, emulatorCalls }, { memoryCalls: 1, firestoreCalls: 0, emulatorCalls: 0 });

    resolveEditorialDraftStore(runtime({ draftsMode: 'emulator' }), dependencies);
    assert.deepEqual({ memoryCalls, firestoreCalls, emulatorCalls }, { memoryCalls: 1, firestoreCalls: 1, emulatorCalls: 1 });

    assert.throws(() => resolveEditorialDraftStore(runtime({
      draftsMode: 'production', draftsConfigError: 'Configuração produtiva incompleta.',
    }), dependencies), /Configuração produtiva incompleta/);
    assert.equal(memoryCalls, 1);
    assert.equal(firestoreCalls, 1);

    const blockedPublication = resolveEditorialDraftStore(runtime({
      draftsMode: 'production', publicationsEnabled: false, mediaConfigured: true,
    }), dependencies);
    await assert.rejects(blockedPublication.publish('id', 'admin'), /publicação oficial está desativada/);
    assert.equal(base.publishes(), 0);

    const blockedMedia = resolveEditorialDraftStore(runtime({
      draftsMode: 'production', publicationsEnabled: true, mediaConfigured: false,
    }), dependencies);
    await assert.rejects(blockedMedia.publish('id', 'admin'), /VITE_MEDIA_API_URL/);
    assert.equal(base.publishes(), 0);

    const allowed = resolveEditorialDraftStore(runtime({
      draftsMode: 'production', publicationsEnabled: true, mediaConfigured: true,
    }), dependencies);
    await allowed.publish('id', 'admin');
    assert.equal(base.publishes(), 1);
  });

  it('prepara o perfil local de produção simulado com IA local e mantém publicação oficial desligada por padrão', () => {
    assert.equal(resolveEditorialLocalProfile([], {}), 'emulator');
    assert.equal(resolveEditorialLocalProfile(['--profile', 'production'], {}), 'production');
    assert.equal(resolveEditorialLocalProfile([], { EDITORIAL_LOCAL_PROFILE: 'production' }), 'production');
    assert.throws(() => resolveEditorialLocalProfile(['--profile', 'outro'], {}), /Perfil local inválido/);

    const emulatorProfile = buildEditorialLocalProfileEnv('emulator', {});
    assert.equal(emulatorProfile.emulator, true);
    assert.equal(emulatorProfile.env.VITE_EDITORIAL_DRAFTS_MODE, 'emulator');
    assert.equal(emulatorProfile.env.VITE_FIREBASE_EMULATOR, 'true');
    assert.equal(emulatorProfile.env.VITE_EDITORIAL_AI_LOCAL_ENABLED, 'true');
    assert.equal(emulatorProfile.env.EDITORIAL_AI_AUTH_MODE, 'emulator');

    const productionProfile = buildEditorialLocalProfileEnv('production', {
      FIREBASE_PROJECT_ID: 'lodiadvocacia-79fd5',
      FIREBASE_API_KEY: 'chave-publica-simulada',
      VITE_MEDIA_API_URL: 'https://media.lodiadvocacia.com.br',
    });
    assert.equal(productionProfile.emulator, false);
    assert.equal(productionProfile.env.VITE_EDITORIAL_DRAFTS_MODE, 'production');
    assert.equal(productionProfile.env.VITE_EDITORIAL_PRODUCTION_ENABLED, 'true');
    assert.equal(productionProfile.env.VITE_FIREBASE_EMULATOR, 'false');
    assert.equal(productionProfile.env.VITE_EDITORIAL_AI_LOCAL_ENABLED, 'true');
    assert.equal(productionProfile.env.EDITORIAL_AI_AUTH_MODE, 'production');
    assert.equal(productionProfile.env.VITE_EDITORIAL_PUBLICATIONS_ENABLED, undefined);

    const simulatedRuntime = resolveEditorialRuntimeConfig({ ...productionProfile.env, DEV: true });
    assert.equal(simulatedRuntime.draftsMode, 'production');
    assert.equal(simulatedRuntime.draftsConfigError, null);
    assert.equal(simulatedRuntime.aiLocalEnabled, true);
    assert.equal(simulatedRuntime.panelEnabled, true);
    assert.equal(simulatedRuntime.publicationsEnabled, false);
    const withPublication = resolveEditorialRuntimeConfig({
      ...productionProfile.env, DEV: true, VITE_EDITORIAL_PUBLICATIONS_ENABLED: 'true',
    });
    assert.equal(withPublication.publicationsEnabled, true);
    assert.equal(withPublication.aiLocalEnabled, true);

    assert.throws(() => buildEditorialLocalProfileEnv('production', {}), /perfil local production incompleto|Perfil local production incompleto/i);
  });

  it('arquiva artigo publicado pelo administrador e permite republicar somente em revisão posterior', async () => {
    const store = createMemoryEditorialDraftStore();
    const draft = completeDraft();
    const id = await store.create(draft);
    const publication = await store.publish(id, 'admin-producao');
    assert.equal(publication.status, 'published');
    assert.equal((await store.listPublications()).filter((item) => item.status === 'published').length, 1);

    const archived = await archiveEditorialPublication(publication.slug, 'admin-producao', store);
    assert.equal(archived.status, 'archived');
    assert.equal(archived.unpublished_by, 'admin-producao');
    assert.equal((await store.getPublication(publication.slug))?.status, 'archived');
    await assert.rejects(archiveEditorialPublication(publication.slug, 'admin-producao', store), /Somente artigos publicados/);

    const nextRevision = { ...(await store.get(id))!, revision: 2, title: 'Rascunho sintético revisado de produção' };
    await store.update(id, nextRevision);
    const republished = await store.publish(id, 'admin-producao');
    assert.equal(republished.status, 'published');
    assert.equal(republished.publication_version, 2);
  });

  it('formata a data do card sem deslocamento de fuso e usa o timestamp quando disponível', () => {
    const originalTz = process.env.TZ;
    process.env.TZ = 'America/Sao_Paulo';
    try {
      assert.equal(formatArticleDate({ date: '2025-08-15' }), '15/08/2025');
      assert.equal(formatArticleDate({ date: '2025-01-02', created_at: { seconds: Date.parse('2025-01-02T02:00:00Z') / 1000 } }), '01/01/2025');
      assert.equal(formatArticleDate({ date: 'data-invalida' }), 'data-invalida');
    } finally {
      if (originalTz === undefined) delete process.env.TZ; else process.env.TZ = originalTz;
    }
    const list = fs.readFileSync(path.join(root, 'client/src/components/ArticlesList.tsx'), 'utf8');
    const admin = fs.readFileSync(path.join(root, 'client/src/pages/AdminPanel.tsx'), 'utf8');
    assert.match(list, /formatArticleDate\(article\)/);
    assert.match(admin, /formatArticleDate\(article\)/);
  });

  it('adapta a autenticação do middleware de IA para emulador e produção sem enfraquecer loopback/origem/sessão', async () => {
    assert.deepEqual(resolveEditorialAiAuthConfig({}), {
      mode: 'emulator', projectId: 'demo-lodi-advocacia', apiKey: 'demo-api-key', valid: true,
    });
    const invalidProduction = resolveEditorialAiAuthConfig({ EDITORIAL_AI_AUTH_MODE: 'production' });
    assert.equal(invalidProduction.mode, 'production');
    assert.equal(invalidProduction.valid, false);
    let calls = 0;
    const unexpectedlyCalled: typeof fetch = async () => { calls++; throw new Error('não deveria consultar'); };
    assert.equal(await verifyEditorialAdminToken('token', invalidProduction, unexpectedlyCalled), false);
    assert.equal(await verifyEditorialSessionProof('refresh', 'a.b.c', invalidProduction, unexpectedlyCalled), false);
    assert.equal(calls, 0);

    const production = resolveEditorialAiAuthConfig({
      EDITORIAL_AI_AUTH_MODE: 'production',
      FIREBASE_PROJECT_ID: 'lodiadvocacia-79fd5',
      FIREBASE_API_KEY: 'chave-publica',
    });
    assert.equal(production.valid, true);
    const payload = Buffer.from(JSON.stringify({
      sub: 'admin-real', aud: 'lodiadvocacia-79fd5', exp: Math.floor(Date.now() / 1000) + 300,
    })).toString('base64url');
    const idToken = `header.${payload}.signature`;
    const urls: string[] = [];
    const productionFetch: typeof fetch = async (input, init = {}) => {
      const url = String(input);
      urls.push(url);
      if (url === 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=chave-publica') {
        return Response.json({ users: [{ localId: 'admin-real', email: 'titular@exemplo.com' }] });
      }
      if (url === 'https://firestore.googleapis.com/v1/projects/lodiadvocacia-79fd5/databases/(default)/documents/users/admin-real') {
        assert.equal(new Headers(init.headers).get('Authorization'), `Bearer ${idToken}`);
        return Response.json({ fields: { role: { stringValue: 'admin' } } });
      }
      if (url === 'https://securetoken.googleapis.com/v1/token?key=chave-publica') {
        return Response.json({ user_id: 'admin-real' });
      }
      throw new Error(`URL inesperada: ${url}`);
    };
    assert.equal(await verifyEditorialAdminToken(idToken, production, productionFetch), true);
    assert.deepEqual(urls.slice(0, 2), [
      'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=chave-publica',
      'https://firestore.googleapis.com/v1/projects/lodiadvocacia-79fd5/databases/(default)/documents/users/admin-real',
    ]);
    assert.equal(await verifyEditorialSessionProof('refresh-token', idToken, production, productionFetch), true);
    const wrongAudience = Buffer.from(JSON.stringify({
      sub: 'admin-real', aud: 'outro-projeto', exp: Math.floor(Date.now() / 1000) + 300,
    })).toString('base64url');
    assert.equal(await verifyEditorialSessionProof('refresh-token', `header.${wrongAudience}.signature`, production, productionFetch), false);
    const expired = Buffer.from(JSON.stringify({
      sub: 'admin-real', aud: 'lodiadvocacia-79fd5', exp: Math.floor(Date.now() / 1000) - 60,
    })).toString('base64url');
    assert.equal(await verifyEditorialSessionProof('refresh-token', `header.${expired}.signature`, production, productionFetch), false);

    const emulator = resolveEditorialAiAuthConfig({ EDITORIAL_AI_AUTH_MODE: 'emulator' });
    const nonDemoFetch: typeof fetch = async (input) => {
      const url = String(input);
      assert.match(url, /^http:\/\/127\.0\.0\.1:9099\//);
      return Response.json({ users: [{ localId: 'admin-x', email: 'titular@exemplo.com' }] });
    };
    assert.equal(await verifyEditorialAdminToken(idToken, emulator, nonDemoFetch), false);
  });
});
