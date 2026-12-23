import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from '../functions/v1/media/[[path]]';

const site = 'https://editorial-preview.lodi-advocacia.pages.dev';
const worker = 'https://lodi-editorial-preview-media.example.workers.dev';

const env = (fetch: (request: Request) => Promise<Response>) => ({
  EDITORIAL_ENVIRONMENT: 'preview',
  PUBLIC_SITE_ORIGIN: site,
  PREVIEW_WORKER_ORIGIN: worker,
  PREVIEW_MEDIA_SERVICE: { fetch },
});

test('gateway recusa produção, host incorreto e binding ausente', async () => {
  let calls = 0;
  const binding = env(async () => { calls++; return new Response('ok'); });
  for (const [url, settings] of [
    [`${site}/v1/media/articles`, { ...binding, EDITORIAL_ENVIRONMENT: 'production' }],
    ['https://lodiadvocacia.com.br/v1/media/articles', binding],
    [`${site}/v1/media/articles`, { ...binding, PREVIEW_MEDIA_SERVICE: undefined }],
  ] as const) {
    const response = await onRequest({ request: new Request(url), env: settings });
    assert.equal(response.status, 503);
  }
  assert.equal(calls, 0);
});

test('gateway exige origem correta para escrita e nunca chama serviço indevido', async () => {
  let calls = 0;
  const binding = env(async () => { calls++; return new Response('ok'); });
  for (const origin of [null, 'https://outro.example']) {
    const response = await onRequest({
      request: new Request(`${site}/v1/media/editorial/promote`, {
        method: 'POST', headers: origin ? { Origin: origin } : {}, body: '{}',
      }), env: binding,
    });
    assert.equal(response.status, 503);
  }
  assert.equal(calls, 0);
});

test('gateway entrega mídia e reescreve URL durável para a mesma origem do Pages', async () => {
  const path = '/v1/media/artigos/editorial/abc.webp';
  const get = await onRequest({
    request: new Request(`${site}${path}`),
    env: env(async request => {
      assert.equal(request.url, `${worker}${path}`);
      return new Response('imagem', { headers: { 'Content-Type': 'image/webp' } });
    }),
  });
  assert.equal(get.status, 200);
  assert.equal(get.headers.get('Cache-Control'), 'no-store');
  assert.equal(get.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(await get.text(), 'imagem');

  const post = await onRequest({
    request: new Request(`${site}/v1/media/editorial/promote`, {
      method: 'POST', headers: { Origin: site, 'Content-Type': 'application/json' }, body: '{}',
    }),
    env: env(async request => {
      assert.equal(request.url, `${worker}/v1/media/editorial/promote`);
      return Response.json({ url: `${worker}${path}` });
    }),
  });
  assert.equal((await post.json()).url, `${site}${path}`);
});

test('gateway não divulga URL inesperada devolvida pelo serviço', async () => {
  const response = await onRequest({
    request: new Request(`${site}/v1/media/editorial/promote`, {
      method: 'POST', headers: { Origin: site }, body: '{}',
    }),
    env: env(async () => Response.json({ url: 'https://outro.example/v1/media/a.webp' })),
  });
  assert.equal(response.status, 503);
});
